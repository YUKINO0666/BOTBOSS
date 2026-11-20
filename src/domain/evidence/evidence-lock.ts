/**
 * The evidence store's **lock** — the rules, without the disk.
 *
 * ## Why the store needs one
 *
 * The store is opened **per run** (`src/runner/orchestrator/browser-execution.ts`),
 * so two runs happening at the same time are **two stores** — and each one
 * keeps **its own index** of what the store holds. That index is read once,
 * when the store is opened, and every write decides against it.
 *
 * So two stores can disagree about the store's real size: the first store
 * writes 40 MB, the second store does not know about it, the second store
 * decides that its own write still fits inside the 100 MB the store is
 * allowed, and the store ends up **over its budget**. And worse: the second
 * store may decide to prune the run the first store is writing, because from
 * its own index that run looks like the oldest thing in the store.
 *
 * **One lock closes both.** While a store holds the lock, no other store may
 * prune, and every store reads the store's **real** state from the disk
 * before it decides anything. The lock is a file in the store's own root, so
 * it is held **across processes** — the arena is one process today, but the
 * store's rule is not "one process at a time".
 *
 * ## Why the rules live here
 *
 * They are pure: given the lock file's **content**, the clock, and whether a
 * process is alive, the question *"is this lock stale?"* has one answer. The
 * disk is the runner's half; the rule is the domain's.
 */

/**
 * The lock file's name, inside the store's own root.
 *
 * It sits in the root and **not** inside a run's directory — the store's
 * scan reads `runs/`, so the lock is not evidence, not a run, and not
 * something a report could ever name.
 */
export const EVIDENCE_LOCK_NAME = '.evidence.lock'

/**
 * The directory that holds the **live-run markers**, in the store's own root.
 *
 * One marker per run that is being written right now. It is how a store
 * learns that **another** store is writing a run — the marker names the run,
 * and the marker says whether the process holding it is still alive.
 *
 * It sits in the root for the same reason the lock does: it is not evidence.
 */
export const EVIDENCE_LIVE_DIR_NAME = '.live'

/**
 * How long a lock may be held before it is **assumed** stale.
 *
 * A write takes milliseconds — a screenshot, a line of a log — so five
 * minutes is far longer than any honest write. It is the backstop for the
 * case the process cannot answer for: the holder is gone.
 */
export const EVIDENCE_LOCK_STALE_MS = 300_000

/**
 * How long a store waits for the holder of the lock before it gives up and
 * does its work **without** the lock.
 *
 * The wait is long enough for a queue of honest writers and short enough that
 * a run never hangs on the disk. Giving up does not lose evidence: the write
 * happens anyway, exactly as it did before the lock existed.
 */
export const EVIDENCE_LOCK_WAIT_MS = 2_000

/** How often a waiting store looks at the lock again. */
export const EVIDENCE_LOCK_POLL_MS = 10

/** What the lock file holds. */
export type EvidenceLock = {
  /** The process that holds it. */
  pid: number
  /** When it took it. */
  since: number
}

/**
 * What the lock file says when a store takes it.
 *
 * The **pid** is there so a later reader can tell a **live** holder from a
 * **dead** one, and the **time** is there so a reader can tell a lock that is
 * merely **old** from one that is being held right now.
 */
export function lockContent(pid: number, now: number): string {
  return `${pid} ${now}\n`
}

/**
 * Read a lock file's content.
 *
 * A lock file that cannot be read is **not** a lock — it is a file that is
 * not ours — so it reads as `undefined` and the reader decides what to do
 * about that (the caller treats what it cannot read as a lock it may take
 * over).
 */
export function parseLock(content: string): EvidenceLock | undefined {
  const [pid, since, ...rest] = content.trim().split(/\s+/)
  if (pid === undefined || since === undefined || rest.length > 0) return undefined
  const pidNumber = Number.parseInt(pid, 10)
  const sinceNumber = Number.parseInt(since, 10)
  if (!Number.isInteger(pidNumber) || !Number.isInteger(sinceNumber)) return undefined
  return { pid: pidNumber, since: sinceNumber }
}

/**
 * Is this lock **stale** — may another store take it over?
 *
 * A lock is stale when **the holder is gone** — the process it names is not
 * alive, so nothing will ever release it — **or** when it is **too old**
 * (past `EVIDENCE_LOCK_STALE_MS`), which is the backstop for a holder that
 * cannot be asked.
 *
 * **A live holder with a young lock is never stale** — and that covers two
 * stores in **one** process: they share a pid, so the pid cannot tell them
 * apart, and the lock's **age** does.
 *
 * `alive` is the caller's answer to *"is this process still running?"* — it
 * is the one thing here that touches the machine, and it is passed in so the
 * rule stays pure.
 */
export function isStaleLock(
  lock: EvidenceLock | undefined,
  now: number,
  alive: (pid: number) => boolean,
): boolean {
  // A lock that cannot be read is a file that is not ours: it may be taken.
  if (lock === undefined) return true
  // The holder is gone: nothing will ever release it.
  if (!alive(lock.pid)) return true
  // It is too old to be an honest write.
  return now - lock.since > EVIDENCE_LOCK_STALE_MS
}

/**
 * Is the process holding this marker **still writing**?
 *
 * This is the question a **live-run marker** answers, and it is a different
 * question from the one the lock answers: the lock asks *"may I take this?"*,
 * the marker asks *"is that run still being written?"*.
 *
 * A marker is live while the process that wrote it is **alive**. There is no
 * age rule here, and that is deliberate: a run may be quiet for a long time
 * — one slow step is a step that does not write — and its evidence must not
 * be pruned while it is still going. The marker is removed when the store
 * closes, so a finished run is prunable again at once; and a process that
 * died takes its markers' aliveness with it.
 */
export function isLiveHolder(
  lock: EvidenceLock | undefined,
  alive: (pid: number) => boolean,
): boolean {
  if (lock === undefined) return false
  return alive(lock.pid)
}
