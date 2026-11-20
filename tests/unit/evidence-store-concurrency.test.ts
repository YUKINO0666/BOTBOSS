import { existsSync, readdirSync, statSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  EVIDENCE_LIVE_DIR_NAME,
  EVIDENCE_LOCK_NAME,
  EVIDENCE_LOCK_STALE_MS,
  lockContent,
} from '@/domain/evidence/evidence-lock'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import {
  acquireEvidenceLock,
  processAlive,
  releaseEvidenceLock,
} from '@/runner/evidence/evidence-lock'

/**
 * Two stores, one root (LIMITATIONS §2.7).
 *
 * The store is opened **per run**, so two runs happening at the same time
 * are two stores — and each one keeps **its own index** of what the store
 * holds. The gap this file closes: two stores could disagree about the
 * store's size, and a store could prune the run another store was writing.
 *
 * **What is proved here** — each one a guard that can be broken on purpose:
 *
 * - the store **never goes over its budget**, however many stores write to
 *   it ✅ ✅;
 * - a run that is **being written** is not pruned by another store ✅ ✅;
 * - that protection **ends** when the run's store closes ✅ ✅ ✅;
 * - the **lock is given back** ✅ ✅ — a store that kept it would lock every
 *   other store out ✅ ✅ ✅;
 * - a lock **left behind** by a holder that is gone is taken over ✅ ✅;
 * - a store whose **wait runs out** still writes its evidence ✅ ✅ — losing
 *   a race is better than losing the evidence ✅ ✅ ✅;
 * - and **neither the lock nor the markers are evidence** ✅ ✅.
 */

let root = ''

/**
 * A process that is **not** there.
 *
 * The highest number a process id may hold — the operating system has never
 * given one out, so `process.kill` answers "no such process".
 */
const DEAD_PID = 2_147_483_647

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-evidence-lock-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** The bytes the store holds on the disk, as a number. */
function bytesOnDisk(): number {
  const runs = path.join(root, 'runs')
  if (!existsSync(runs)) return 0
  let total = 0
  for (const run of readdirSync(runs)) {
    const runDir = path.join(runs, run)
    if (!existsSync(runDir)) continue
    for (const file of readdirSync(runDir)) {
      const info = statSync(path.join(runDir, file))
      if (info.isFile()) total += info.size
    }
  }
  return total
}

describe('two stores, one root', () => {
  it('never goes over the budget, however many stores write to it', async () => {
    const quota = { maxTotalBytes: 1_000, maxRunBytes: 1_000 }
    // **Both stores open before either writes** ✅ ✅ — that is the gap: each
    // one holds an index that knows nothing about the other.
    const first = await EvidenceStore.open({ root, quota })
    const second = await EvidenceStore.open({ root, quota })

    const a = await first.writeScreenshot('run-a', 'a', Buffer.alloc(600, 1))
    expect(a.saved).toBe(true)

    // **The second store sees the first store's bytes** ✅ ✅ — it reads the
    // disk again under the lock instead of trusting its own index ✅ ✅ ✅.
    const b = await second.writeScreenshot('run-b', 'b', Buffer.alloc(600, 1))

    // **And the store does not go over its budget** ✅ ✅ — the write that
    // does not fit is refused, not quietly taken ✅ ✅ ✅.
    expect(bytesOnDisk()).toBeLessThanOrEqual(1_000)
    if (b.saved) {
      // The store stayed inside its budget by pruning the other run — and
      // the other run is still being written, so this is the failure.
      throw new Error('the store went over its budget')
    }
    expect(b.reason).toContain('1000')

    await first.close()
    await second.close()
  })

  it('does not prune a run that another store is writing', async () => {
    const quota = { maxTotalBytes: 1_000, maxRunBytes: 1_000 }
    const first = await EvidenceStore.open({ root, quota })
    const second = await EvidenceStore.open({ root, quota })

    const a = await first.writeScreenshot('run-a', 'a', Buffer.alloc(600, 1))
    expect(a.saved).toBe(true)

    await second.writeScreenshot('run-b', 'b', Buffer.alloc(600, 1))

    // **The first run's evidence is still there** ✅ ✅ — a run that is still
    // going does not lose its evidence to a run that started after it.
    if (!a.saved) return
    expect(existsSync(path.join(root, a.path))).toBe(true)

    await first.close()
    await second.close()
  })

  it('lets the evidence go once the run’s store closes', async () => {
    const quota = { maxTotalBytes: 1_000, maxRunBytes: 1_000 }
    const first = await EvidenceStore.open({ root, quota })
    const second = await EvidenceStore.open({ root, quota })

    const a = await first.writeScreenshot('run-a', 'a', Buffer.alloc(600, 1))
    expect(a.saved).toBe(true)

    // **The first run is over** ✅ ✅ — its store closed, so its evidence is
    // prunable again ✅ ✅ ✅.
    await first.close()

    const b = await second.writeScreenshot('run-b', 'b', Buffer.alloc(600, 1))

    // **And the older run goes first** ✅ ✅ — the rule the store has always
    // had: the oldest run's evidence goes when the store is full.
    expect(b.saved).toBe(true)
    expect(bytesOnDisk()).toBeLessThanOrEqual(1_000)
    if (!a.saved) return
    expect(existsSync(path.join(root, a.path))).toBe(false)

    await second.close()
  })

  it('gives the lock back', async () => {
    const handle = await acquireEvidenceLock(root, () => 1_000, processAlive)
    expect(handle).toBeDefined()
    if (handle === undefined) return

    expect(existsSync(path.join(root, EVIDENCE_LOCK_NAME))).toBe(true)
    await releaseEvidenceLock(root, handle)
    // **The lock is gone** ✅ ✅ — a store that kept it would lock every
    // other store out of the evidence.
    expect(existsSync(path.join(root, EVIDENCE_LOCK_NAME))).toBe(false)

    // **And it can be taken again** ✅ ✅ — nobody is holding it.
    const again = await acquireEvidenceLock(root, () => 2_000, processAlive)
    expect(again).toBeDefined()
    if (again !== undefined) await releaseEvidenceLock(root, again)
  })

  it('lets a run whose writer is gone be pruned again', async () => {
    const quota = { maxTotalBytes: 1_000, maxRunBytes: 1_000 }
    const first = await EvidenceStore.open({ root, quota })
    const second = await EvidenceStore.open({ root, quota })

    const a = await first.writeScreenshot('run-a', 'a', Buffer.alloc(600, 1))
    expect(a.saved).toBe(true)

    // **The writer is gone** ✅ ✅ — the store that was writing the run died,
    // and the marker it left names a process that is not there.
    await mkdir(path.join(root, EVIDENCE_LIVE_DIR_NAME), { recursive: true })
    await writeFile(
      path.join(root, EVIDENCE_LIVE_DIR_NAME, 'run-a'),
      lockContent(DEAD_PID, Date.now()),
      'utf8',
    )

    // **So the run's evidence may go** ✅ ✅ — a run nobody is writing is
    // prunable like any other ✅ ✅ ✅.
    const b = await second.writeScreenshot('run-b', 'b', Buffer.alloc(600, 1))
    expect(b.saved).toBe(true)
    if (!a.saved) return
    expect(existsSync(path.join(root, a.path))).toBe(false)

    await first.close()
    await second.close()
  })

  it('gives the lock back after a write', async () => {
    const store = await EvidenceStore.open({ root })
    await store.writeScreenshot('run-a', 'a', Buffer.from('a picture'))

    // **The lock is gone** ✅ ✅ — a store that kept it would lock every
    // other store out of the evidence.
    expect(existsSync(path.join(root, EVIDENCE_LOCK_NAME))).toBe(false)

    await store.close()
  })

  it('waits for the store that is writing', async () => {
    // **Another store is writing** ✅ ✅ — it holds the lock.
    const holder = await acquireEvidenceLock(root, Date.now, processAlive)
    expect(holder).toBeDefined()

    const store = await EvidenceStore.open({ root, lockWaitMs: 5_000 })
    let written = false
    const writing = store.writeScreenshot('run-a', 'a', Buffer.from('a picture')).then(
      (result) => {
        written = true
        return result
      },
    )

    // **The store waits** ✅ ✅ — it does not write while another store holds
    // the lock ✅ ✅ ✅.
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(written).toBe(false)

    // **And it writes as soon as the lock is free** ✅ ✅.
    if (holder !== undefined) await releaseEvidenceLock(root, holder)
    const saved = await writing
    expect(saved.saved).toBe(true)

    await store.close()
  })

  it('takes over a lock whose holder is gone', async () => {
    // **A lock left behind** ✅ ✅ — the holder took it and never gave it
    // back, and it is older than any honest write.
    await writeFile(
      path.join(root, EVIDENCE_LOCK_NAME),
      lockContent(process.pid, 0),
      'utf8',
    )

    const handle = await acquireEvidenceLock(
      root,
      () => EVIDENCE_LOCK_STALE_MS + 1,
      processAlive,
    )

    // **The store is not locked out by a lock nobody holds** ✅ ✅.
    expect(handle).toBeDefined()
    if (handle !== undefined) await releaseEvidenceLock(root, handle)
  })

  it('writes its evidence even when the lock cannot be waited out', async () => {
    // **A live holder that is not letting go** ✅ ✅ — the store waits, and
    // then it writes anyway ✅ ✅ ✅.
    const holder = await acquireEvidenceLock(root, Date.now, processAlive)
    expect(holder).toBeDefined()

    const store = await EvidenceStore.open({ root, lockWaitMs: 50 })
    const saved = await store.writeScreenshot('run-a', 'a', Buffer.from('a picture'))

    // **The evidence is kept** ✅ ✅ — losing a race is better than losing
    // the evidence.
    expect(saved.saved).toBe(true)
    await store.close()

    if (holder !== undefined) await releaseEvidenceLock(root, holder)
  })

  it('keeps the lock and the markers out of the evidence', async () => {
    const store = await EvidenceStore.open({ root })
    await store.writeScreenshot('run-a', 'a', Buffer.from('a picture'))

    // **Nothing in the store is the lock** ✅ ✅ — the lock is not evidence,
    // not a run, and not something a report could ever name.
    for (const item of store.list()) {
      expect(item.path).not.toContain(EVIDENCE_LOCK_NAME)
      expect(item.path.startsWith('runs/')).toBe(true)
    }

    await store.close()
  })
})
