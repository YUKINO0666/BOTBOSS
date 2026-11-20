/**
 * The bound on how many runs a person keeps.
 *
 * ## Why a bound at all
 *
 * The arena's database grew by a row per run, and nothing ever took a row
 * back: every wave, every look, every re-verification added its run, its
 * steps, its checks, its report and its evidence index, and the file only
 * ever got bigger. Measured on the live database on 2026-11-21: **21.0 MiB**
 * for **2,870 runs** over **25 days** — about **7.7 KB a run**, and about
 * **115 runs a day** while the suites were running.
 *
 * A database that only grows is a database that will one day fill the disk
 * this machine shares with other people. So the arena keeps **the newest runs
 * of each person** and prunes the rest (D-143).
 *
 * ## The bound is per **person**, not per database
 *
 * The arena may be used by several people at once (M8), and **one person's
 * activity must never delete another person's rows**. So the bound is counted
 * **per owner**: the newest 200 runs of *this* person are kept, and the prune
 * only ever reaches into that person's own rows.
 *
 * The rows that belong to **nobody** are a bucket of their own (M8-T5: `NULL`,
 * `undefined` and the empty id all mean the same thing). They are pruned by an
 * unowned write — which in the room does not happen, and on loopback is the
 * operator's own business (D-025: the machine is the perimeter).
 *
 * ## The order is the one the reader already sees
 *
 * "The newest" is the order the run list uses — `started_at DESC, id DESC` —
 * so the bound keeps exactly the runs a reader would see at the top of their
 * own list. The tie-break on the id matters: two runs that started in the
 * same millisecond must have a **total** order, or the bound would keep a
 * different one on every call and the count would drift.
 *
 * ## The bound is a **refusal** when it is not a bound
 *
 * A cap below one, or a cap that is not a whole number, is **not a number of
 * runs** — and a bound that keeps nothing is a bound that deletes everything.
 * So the judgement refuses and prunes nothing: a rule that cannot be applied
 * safely is not applied at all (fail closed).
 *
 * Pure: runs in, a plan out. No database, no clock, no framework.
 */

/**
 * How many runs each person keeps.
 *
 * **A constant, not a row.** The PM chose a bound that needs no migration
 * (D-143): a number the operator cannot change without a code change is a
 * number that cannot be changed by accident, and the arena's own rule is that
 * a migration is a thing the PM approves.
 */
export const RETAINED_RUNS_PER_OWNER = 200

/** A run, as the bound sees it: its name and when it started. */
export type RetentionRun = {
  /** The run's own name. */
  readonly id: string
  /** When it started, in milliseconds. */
  readonly startedAt: number
}

/** What the bound says should go, and what it says should stay. */
export type RetentionPlan = {
  /** The runs to remove, **oldest first**. */
  readonly prune: readonly string[]
  /** How many runs are kept. */
  readonly kept: number
  /**
   * Why nothing may be removed, when nothing may.
   *
   * Present only when the bound itself could not be applied — and then
   * **nothing is pruned**: a bound that cannot be applied safely is not
   * applied at all.
   */
  readonly refusal?: string
}

/**
 * What the bound did, once it has been carried out.
 *
 * **One shape, for the whole application.** The writer answers with it, the
 * seam carries it, and the summary shows it — so the bound is one fact with
 * one shape, and a second copy of it would be a second answer to *"what does
 * the arena keep?"*.
 */
export type RetentionOutcome = {
  /** How many runs were removed. */
  readonly pruned: number
  /** Why nothing was removed, when nothing was. */
  readonly reason?: string
}

/**
 * The words the bound says, when it says something.
 *
 * **The screen writes none of its own** ✅ — every sentence is looked up here
 * ✅ ✅, and the room's rule is that a Thai written into a component is a
 * sentence no test could fail ✅ ✅.
 */
export const RETENTION_WORDS = {
  /** The bound held, and something was removed. */
  pruned: {
    en: 'The arena keeps the newest {count} runs; {removed} older ones were removed.',
    th: 'สนามเก็บรอบล่าสุดไว้ {count} รอบ; รอบเก่าถูกลบออก {removed} รอบ',
  },
  /** The bound could not be applied, and the reader is told. */
  refused: {
    en: 'The arena could not remove the runs beyond its bound: {reason}',
    th: 'สนามลบรอบที่เกินขอบเขตไม่ได้: {reason}',
  },
} as const

/**
 * What the bound says, in the room's two languages.
 *
 * **Nothing at all when the bound held and nothing was removed** ✅ — the
 * common case ✅, and a line about it would be noise ✅ ✅.
 *
 * The number of runs the arena keeps is **the bound's own number** ✅, so the
 * sentence cannot name a number the bound does not keep ✅ ✅.
 */
export function describeRetention(outcome: RetentionOutcome): { en: string; th: string } | undefined {
  if (outcome.reason !== undefined) {
    return {
      en: RETENTION_WORDS.refused.en.replace('{reason}', outcome.reason),
      th: RETENTION_WORDS.refused.th.replace('{reason}', outcome.reason),
    }
  }

  if (outcome.pruned <= 0) return undefined

  return {
    en: RETENTION_WORDS.pruned.en
      .replace('{count}', String(RETAINED_RUNS_PER_OWNER))
      .replace('{removed}', String(outcome.pruned)),
    th: RETENTION_WORDS.pruned.th
      .replace('{count}', String(RETAINED_RUNS_PER_OWNER))
      .replace('{removed}', String(outcome.pruned)),
  }
}

/**
 * What the bound says, for one owner's runs.
 *
 * The runs come in **any order** — the judgement sorts them itself, so the
 * answer does not depend on the caller's order and cannot disagree with
 * itself between two callers.
 *
 * @param runs The owner's own runs.
 * @param cap How many runs to keep. Must be a whole number of at least one.
 */
export function planRetention(
  runs: readonly RetentionRun[],
  cap: number = RETAINED_RUNS_PER_OWNER,
): RetentionPlan {
  if (!Number.isInteger(cap) || cap < 1) {
    return {
      prune: [],
      kept: runs.length,
      refusal: 'the bound must keep at least one run',
    }
  }

  // **The newest first** — the order the run list reads, and the order the
  // id breaks a tie in. The comparison is the same one SQLite does for
  // `ORDER BY started_at DESC, id DESC` on these ids: the ids are ASCII, so
  // the code-unit order and the byte order are one order.
  const newestFirst = [...runs].sort(
    (a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
  )

  const kept = newestFirst.slice(0, cap)
  // **Oldest first** — the order things are removed in, so the oldest row is
  // the first to go.
  const doomed = newestFirst.slice(cap).reverse()

  return { prune: doomed.map((run) => run.id), kept: kept.length }
}
