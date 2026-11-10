import { findMission } from '@/domain/missions/catalog'
import type { LevelDifficulty, RunFacts } from './condition'

/**
 * The run's own facts, at one moment (M9-T15, D-073 §2).
 *
 * ## Why this is one file
 *
 * An item's condition is judged over **the run's facts**, and the run has two
 * sets of them: the ones it holds while it is walking its plan, and the ones
 * it holds when it is over. Both sets are built here, so both are built the
 * same way — and a run that judged its own item with a different meaning of
 * *"actions used"* than the report used would be a run that lied in two
 * places at once.
 *
 * ## What the numbers mean
 *
 * - **`actionsPerformed`** is how many actions the run **did**. It is the
 *   number the run's budget is checked against (D-034), and the number an
 *   item's *"the run is still in its opening"* condition is about. A free
 *   action is performed and counted here — the item pays for it, the run does
 *   not get it for nothing (M9-T15, D-073 §2).
 * - **`budgetLeft`** is how many actions the run may still perform.
 * - **`findings`** is how many findings the run has filed — and only
 *   findings that **could** be filed count (D-045: a finding that was never
 *   established is not a finding).
 * - **`checksPassed`** is how many of the plan's checks passed.
 *
 * Pure: no clock, no browser, no database. The caller hands over the numbers
 * it already holds.
 */

/** What a run knows about itself, at one moment. */
export type RunState = {
  /** How many actions the run has performed. */
  actionsPerformed: number
  /** How many actions the run may still perform. */
  budgetLeft: number
  /** How many findings the run has filed. */
  findings: number
  /** How many of the plan's checks have passed. */
  checksPassed: number
  /** The level's own difficulty. */
  levelDifficulty: LevelDifficulty
  /** Whether an action has already failed. */
  hasFailedAction: boolean
  /** Whether the run has been blocked against the policy. */
  isBlocked: boolean
}

/**
 * The facts, from the run's own numbers.
 *
 * The names are the language's own (`src/domain/rogue/item/condition.ts`),
 * and this is the one place that says what the run's numbers mean.
 */
export function factsOf(state: RunState): RunFacts {
  return {
    actionsUsed: state.actionsPerformed,
    budgetLeft: state.budgetLeft,
    findings: state.findings,
    checksPassed: state.checksPassed,
    levelDifficulty: state.levelDifficulty,
    hasFailedAction: state.hasFailedAction,
    isBlocked: state.isBlocked,
  }
}

/**
 * The difficulty of the level a run played.
 *
 * A run against a **known** mission carries that mission's own difficulty —
 * the catalogue's word, not a number anybody made up. A run whose mission is
 * not in the catalogue carries the **easiest** difficulty: the only item that
 * reads the difficulty is the purse, and the purse's six extra actions are a
 * bound change the PM has not approved (D-073 §2) — so an unknown level must
 * not be able to reach it by accident.
 */
export function difficultyOf(missionId: string | undefined): LevelDifficulty {
  if (missionId === undefined) return 'easy'
  return findMission(missionId)?.difficulty ?? 'easy'
}
