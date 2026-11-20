import { link, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import {
  EVIDENCE_LIVE_DIR_NAME,
  EVIDENCE_LOCK_NAME,
  EVIDENCE_LOCK_POLL_MS,
  EVIDENCE_LOCK_WAIT_MS,
  isLiveHolder,
  isStaleLock,
  lockContent,
  parseLock,
  type EvidenceLock,
} from '@/domain/evidence/evidence-lock'
import { safeRunId } from '@/domain/evidence/evidence-names'

/**
 * The evidence store's **lock** — the half that touches the disk.
 *
 * The rules are in `src/domain/evidence/evidence-lock.ts` and they are pure.
 * This module is the disk: it takes the lock, gives it back, and says which
 * runs are being written right now.
 *
 * ## Two things live in the store's root
 *
 * - **`.evidence.lock`** — the store-wide lock. One writer at a time, across
 *   processes, so two concurrent runs cannot decide about the store's size
 *   from two different indexes, and cannot prune each other's files.
 * - **`.live/`** — one marker per run that is being written. It is how a
 *   store learns that **another** store is in the middle of a run, so it
 *   leaves that run alone when it prunes.
 *
 * Neither is evidence: the store's scan reads `runs/`, so nothing here can
 * ever reach a report.
 *
 * ## The lock is taken atomically
 *
 * The lock is created with `link()` — a temporary file holding the content is
 * written first, and the link is what publishes it. A file that is created
 * empty and filled in afterwards has a window in which a reader sees a lock
 * with **no** content, cannot tell whether the holder is alive, and may take
 * it over from a store that is writing right now. Linking a finished file
 * closes that window: the lock's content is complete the moment it exists.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** A lock this store holds. */
export type EvidenceLockHandle = {
  /** Where the lock file is. */
  path: string
  /** The process holding it. */
  pid: number
  /** When it took it. */
  since: number
}

/**
 * Is this process still running?
 *
 * The signal `0` asks the operating system whether the process may be
 * signalled, without signalling it. A process that is gone answers with
 * `ESRCH`; a process that belongs to another user answers with `EPERM`,
 * which still means it is **there**.
 */
export function processAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Where the store-wide lock lives. */
function lockPath(root: string): string {
  return path.join(root, EVIDENCE_LOCK_NAME)
}

/** Where the live-run markers live. */
function liveDir(root: string): string {
  return path.join(root, EVIDENCE_LIVE_DIR_NAME)
}

/**
 * Take the store's lock, or say that it could not be taken.
 *
 * `undefined` means **no lock** — either the store could not wait it out, or
 * the lock itself could not be created (a root that cannot be written to will
 * not take the evidence either). The caller then does its work anyway:
 * losing a race is better than losing the evidence.
 */
export async function acquireEvidenceLock(
  root: string,
  now: () => number,
  alive: (pid: number) => boolean,
  waitMs: number = EVIDENCE_LOCK_WAIT_MS,
): Promise<EvidenceLockHandle | undefined> {
  const target = lockPath(root)
  const pid = process.pid
  const deadline = now() + waitMs
  let takeovers = 0

  for (;;) {
    const since = now()
    const temporary = path.join(root, `.${EVIDENCE_LOCK_NAME}.tmp-${pid}-${since}`)
    let taken = false
    try {
      await writeFile(temporary, lockContent(pid, since), 'utf8')
      // The link is the atomic step: it fails when the lock is already
      // there, and it never publishes a half-written lock.
      await link(temporary, target)
      taken = true
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'EEXIST') {
        // The lock could not be made. The caller works without it.
        return undefined
      }
    } finally {
      await rm(temporary, { force: true }).catch(() => undefined)
    }

    if (taken) return { path: target, pid, since }

    // Someone holds it. Is that holder still there?
    const existing = await readLock(target)
    if (existing !== undefined && isStaleLock(existing, now(), alive)) {
      if (takeovers >= 3) return undefined
      takeovers += 1
      // Only remove the lock if it is still the same stale one — a store that
      // took it over in the meantime must not be robbed of it.
      const again = await readLock(target)
      if (again === undefined || again.pid !== existing.pid || again.since !== existing.since) {
        continue
      }
      await rm(target, { force: true }).catch(() => undefined)
      continue
    }

    if (now() >= deadline) return undefined
    await sleep(EVIDENCE_LOCK_POLL_MS)
  }
}

/**
 * Give the lock back.
 *
 * The lock file is removed **only** when it is still ours: a store that was
 * taken over while it was away must not remove the successor's lock.
 */
export async function releaseEvidenceLock(
  root: string,
  handle: EvidenceLockHandle,
): Promise<void> {
  const current = await readLock(handle.path)
  if (current === undefined) return
  if (current.pid !== handle.pid || current.since !== handle.since) return
  await rm(handle.path, { force: true }).catch(() => undefined)
}

/**
 * Say that this run is being written right now.
 *
 * The marker is published with a **rename**, so a store reading the markers
 * sees either the old content or the new one — never half of either.
 */
export async function markRunLive(
  root: string,
  runId: string,
  pid: number,
  now: number,
): Promise<void> {
  const directory = liveDir(root)
  try {
    await mkdir(directory, { recursive: true })
    const target = path.join(directory, runId)
    const temporary = path.join(directory, `.tmp-${pid}-${now}-${runId}`)
    await writeFile(temporary, lockContent(pid, now), 'utf8')
    await rename(temporary, target)
  } catch {
    // A marker that could not be written is a run that is not protected.
    // The write itself must still happen: evidence that was not kept is
    // evidence that does not exist.
  }
}

/** Say that this run is no longer being written. */
export async function unmarkRunLive(root: string, runId: string): Promise<void> {
  try {
    await rm(path.join(liveDir(root), runId), { force: true })
  } catch {
    // A marker that could not be removed protects a run for longer than it
    // should. Nothing is lost by it.
  }
}

/**
 * The runs that another store is writing right now.
 *
 * A marker whose process is gone is not a live run — the run it named was
 * interrupted, and its evidence is prunable like any other.
 */
export async function listLiveRunIds(
  root: string,
  alive: (pid: number) => boolean,
): Promise<Set<string>> {
  const live = new Set<string>()
  let names: string[]
  try {
    names = await readdir(liveDir(root))
  } catch {
    return live
  }

  for (const name of names) {
    // The marker is named by the run id, and a name the store would refuse
    // is not a run.
    if (safeRunId(name) === null) continue
    const content = await readLock(path.join(liveDir(root), name))
    if (isLiveHolder(content, alive)) live.add(name)
  }

  return live
}

/** Read a lock file's content, or `undefined` when it cannot be read. */
async function readLock(full: string): Promise<EvidenceLock | undefined> {
  try {
    return parseLock(await readFile(full, 'utf8'))
  } catch {
    return undefined
  }
}

/** Wait a moment. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}
