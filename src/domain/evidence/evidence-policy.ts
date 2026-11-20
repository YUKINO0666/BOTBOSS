/**
 * How much evidence may be kept, and what goes when there is too much.
 *
 * Pure: it takes a list of what is already stored and answers two questions —
 * may this piece of evidence be written, and what has to go first if it may.
 * No filesystem, no clock, no I/O.
 *
 * The quota is **global** and **per run**, and both were the PM's choice
 * (D-036):
 *
 * - **100 MB for the whole store**, so the disk cannot fill up however many
 *   runs happen. Measured: a 30-action run that photographs every action
 *   weighs about 1.6 MB, so 100 MB is roughly sixty runs.
 * - **10 MB for one run**, so one greedy run cannot push every other run's
 *   evidence off the disk. Ten megabytes is about six times the worst case of
 *   a single run, so a normal run never notices the cap.
 *
 * The rule that makes it fair: **the oldest run goes first.** A run's evidence
 * is pruned before a newer run's, and within a run the oldest artifact goes
 * first. The run that is running right now is pruned only when there is
 * nothing else left to prune, because a user reading a report should not have
 * the screenshot they are looking at disappear underneath them.
 *
 * There is no "do not record" branch for a piece that fits. Evidence that was
 * not kept is evidence that does not exist, and a report that says "there was
 * a screenshot" when there is not would be inventing evidence (spec §9 rule 7).
 * The only refusal is a piece that cannot fit even in an empty store.
 */

/** What kind of thing a piece of evidence is. */
export type EvidenceKind = 'screenshot' | 'action-log' | 'console-log' | 'plan' | 'verification'

/** One piece of evidence, as the policy sees it. */
export type EvidenceItem = {
  /** The run it belongs to. */
  runId: string
  /** What kind of thing it is. */
  kind: EvidenceKind
  /** Where it is, relative to the storage root. */
  path: string
  /** How many bytes it takes. */
  bytes: number
  /** When it was written. */
  createdAt: number
}

/** The limits the store works inside. */
export type EvidenceQuota = {
  /** The most bytes the whole store may hold. */
  maxTotalBytes: number
  /** The most bytes one run may hold. */
  maxRunBytes: number
}

/** The PM's numbers: 100 MB for the store, 10 MB for one run. */
export const DEFAULT_EVIDENCE_QUOTA: EvidenceQuota = {
  maxTotalBytes: 100 * 1024 * 1024,
  maxRunBytes: 10 * 1024 * 1024,
}

/** What the policy decided about one write. */
export type EvidenceWriteDecision =
  | {
      allowed: true
      /** The items that have to go before the write may happen. */
      prune: readonly EvidenceItem[]
      /** How many bytes the store will hold after the write. */
      bytesAfter: number
    }
  | {
      allowed: false
      /** Why the write was refused, in words a report can quote. */
      reason: string
    }

/**
 * The order evidence goes in, when something has to go.
 *
 * The oldest run first, and within a run the oldest artifact first. The run
 * that is running right now comes last: it is pruned only when there is
 * nothing else left.
 *
 * **The runs that another store is writing right now do not go at all.**
 * A store may be serving more than one run at a time — the arena opens a
 * store per run — so a run that is still going must not lose its evidence to
 * a run that started after it. `protectedRunIds` names those runs, and their
 * evidence is **not** in the order: it is not this store's to take away, and
 * the writer on the other side is still appending to it.
 *
 * So when the store is full of runs that are being written, the write that
 * does not fit is **refused** — with the reason — rather than taking the
 * evidence of a run that is still going.
 */
export function planPruneOrder(
  items: readonly EvidenceItem[],
  liveRunId: string,
  protectedRunIds: readonly string[] = [],
): EvidenceItem[] {
  const protectedIds = new Set(protectedRunIds)
  const byRun = new Map<string, EvidenceItem[]>()
  for (const item of items) {
    const list = byRun.get(item.runId)
    if (list === undefined) byRun.set(item.runId, [item])
    else list.push(item)
  }

  const runs = [...byRun.entries()]
    .map(([runId, list]) => ({
      runId,
      oldest: list.reduce((oldest, item) => Math.min(oldest, item.createdAt), Infinity),
      items: [...list].sort((a, b) => a.createdAt - b.createdAt),
    }))
    .sort((a, b) => a.oldest - b.oldest || a.runId.localeCompare(b.runId))

  const others = runs
    .filter((run) => run.runId !== liveRunId && !protectedIds.has(run.runId))
    .flatMap((run) => run.items)
  const live = runs.find((run) => run.runId === liveRunId)?.items ?? []
  return [...others, ...live]
}

/**
 * Decide whether a piece of evidence may be written, and what goes first.
 *
 * `incoming.replaces` is the item the write will overwrite or grow — the file
 * being appended to. It is left out of the totals (the new size replaces the
 * old one) and it is never pruned, because pruning the file that is about to
 * be written would delete the very thing being written.
 *
 * `protectedRunIds` names the **other** runs that are being written right now
 * — the ones another store is in the middle of. Their evidence is **not**
 * pruned: a run that is still going must not lose what it has written
 * because another run started later. So when the store is full of runs that
 * are being written, the write that does not fit is refused with the
 * reason, and nothing that exists is taken away.
 */
export function decideEvidenceWrite(
  items: readonly EvidenceItem[],
  incoming: { bytes: number; replaces?: EvidenceItem },
  quota: EvidenceQuota,
  liveRunId: string,
  protectedRunIds: readonly string[] = [],
): EvidenceWriteDecision {
  if (incoming.bytes < 0) {
    return { allowed: false, reason: 'the evidence has a negative size' }
  }

  if (incoming.bytes > quota.maxRunBytes) {
    return {
      allowed: false,
      reason: `the evidence is ${incoming.bytes} bytes, which is more than the whole per-run budget of ${quota.maxRunBytes} bytes`,
    }
  }

  if (incoming.bytes > quota.maxTotalBytes) {
    return {
      allowed: false,
      reason: `the evidence is ${incoming.bytes} bytes, which is more than the whole store's budget of ${quota.maxTotalBytes} bytes`,
    }
  }

  const others = incoming.replaces === undefined
    ? items
    : items.filter((item) => item !== incoming.replaces)

  let total = others.reduce((sum, item) => sum + item.bytes, 0) + incoming.bytes
  let live = others
    .filter((item) => item.runId === liveRunId)
    .reduce((sum, item) => sum + item.bytes, 0) + incoming.bytes

  const prune: EvidenceItem[] = []
  for (const item of planPruneOrder(others, liveRunId, protectedRunIds)) {
    if (total <= quota.maxTotalBytes && live <= quota.maxRunBytes) break
    prune.push(item)
    total -= item.bytes
    if (item.runId === liveRunId) live -= item.bytes
  }

  if (total > quota.maxTotalBytes) {
    return {
      allowed: false,
      reason: `the store would hold ${total} bytes, which is more than its budget of ${quota.maxTotalBytes} bytes, and there was nothing left to prune`,
    }
  }

  if (live > quota.maxRunBytes) {
    return {
      allowed: false,
      reason: `the run would hold ${live} bytes, which is more than its budget of ${quota.maxRunBytes} bytes, and there was nothing left to prune`,
    }
  }

  return { allowed: true, prune, bytesAfter: total }
}
