import type { RunStatus } from './run-status'

/**
 * The limits a run works inside.
 *
 * Spec §5 lists "Execution budget" as an input to the first stage, and §6
 * requires the planner to "respect the remaining action budget" and the UI to
 * show what is left of it. This module is where that budget lives.
 *
 * Two limits, because they fail differently:
 *
 * 1. **The action budget** — how many actions the run may perform. It is the
 *    limit a player can see and reason about: "you may take ten steps".
 * 2. **The wall clock** — how long the run may take. It is the limit that
 *    stops a run whose actions are individually fine but collectively endless.
 *
 * Both are *hard*. When either is gone the run stops; it does not "carry on
 * a bit". A soft limit is not a limit.
 *
 * Pure: it never reads a clock. The caller measures the time and hands the
 * number in, so a decision can be tested by handing it a number rather than
 * by waiting for one.
 */

/** The limits a run works inside. */
export type RunBudget = {
  /** The most actions the run may perform. */
  maxActions: number
  /** The most wall-clock time the run may take, in milliseconds. */
  maxDurationMs: number
}

/**
 * The budget a mission gets when nothing else is said.
 *
 * Thirty actions and two minutes: enough for a short mission to be walked
 * properly, small enough that a plan that loops cannot hold the arena open.
 */
export const DEFAULT_RUN_BUDGET: RunBudget = {
  maxActions: 30,
  maxDurationMs: 120_000,
}

/**
 * Why a run stopped.
 *
 * `plan_complete` is the only one of the six that means the plan finished.
 * The other five are ways a run ends without its plan being finished, and
 * each of them says so in words a report can quote.
 */
export const STOP_REASONS = [
  'plan_complete',
  'budget_exhausted',
  'wall_clock_exceeded',
  'cancelled',
  'infra_failure',
  'blocked',
] as const

export type StopReason = (typeof STOP_REASONS)[number]

/** What a run has spent so far. */
export type BudgetSpend = {
  /**
   * How many actions have been **performed**.
   *
   * This is the number the bound is checked against, and it counts **every**
   * action the run performed — the ones it paid for and the ones it did not
   * (M9-T15, D-073 §2). A free action is still an action the run did, and a
   * bound that did not count it would be a bound the item had widened — which
   * is the one thing an item may not do (D-035).
   */
  actionsUsed: number
  /** How long the run has been going, in milliseconds. */
  elapsedMs: number
  /**
   * How many of the performed actions were **free**.
   *
   * Absent means none. A free action was performed and was **not paid for**:
   * the hunt's pool keeps it (M9-T15). The count is what the pool is not
   * charged.
   */
  actionsFree?: number
}

/**
 * May the run do one more thing?
 *
 * The decision carries what is left, because the caller needs it: the
 * remaining time is the cap on the next action's timeout, and the remaining
 * actions are what the UI shows.
 */
export type BudgetDecision =
  | {
      allowed: true
      /** How many actions are still available. */
      remainingActions: number
      /** How much time is left, in milliseconds. */
      remainingMs: number
    }
  | {
      allowed: false
      /** Which limit stopped the run. */
      reason: 'budget_exhausted' | 'wall_clock_exceeded'
      /** The reason in words a report can quote. */
      detail: string
    }

/**
 * Decide whether the run may perform one more action.
 *
 * The action budget is checked first, and the wall clock second. When both
 * are gone the *action budget* is reported, because it is the deliberate
 * limit — the wall clock running out at the same moment is a coincidence, and
 * a report that named the coincidence would name neither of them clearly.
 */
export function decideNextAction(spend: BudgetSpend, budget: RunBudget): BudgetDecision {
  const remainingActions = budget.maxActions - spend.actionsUsed
  const remainingMs = budget.maxDurationMs - spend.elapsedMs

  if (remainingActions <= 0) {
    return {
      allowed: false,
      reason: 'budget_exhausted',
      detail: `the run used all ${budget.maxActions} of its actions`,
    }
  }

  if (remainingMs <= 0) {
    return {
      allowed: false,
      reason: 'wall_clock_exceeded',
      detail: `the run used all ${budget.maxDurationMs} ms of its time`,
    }
  }

  return { allowed: true, remainingActions, remainingMs }
}

/**
 * Record that one more action was performed, and paid for.
 *
 * Only the count changes; the elapsed time is the caller's to measure.
 */
export function spendAction(spend: BudgetSpend): BudgetSpend {
  return {
    actionsUsed: spend.actionsUsed + 1,
    elapsedMs: spend.elapsedMs,
    ...(spend.actionsFree === undefined ? {} : { actionsFree: spend.actionsFree }),
  }
}

/**
 * Record that one more action was performed, and **not** paid for.
 *
 * The action was performed — it is counted against the run's budget, because
 * the run really did it — and it was not charged to the hunt's pool (M9-T15,
 * D-073 §2: *"n reads of the document without paying an action"*).
 */
export function spendFreeAction(spend: BudgetSpend): BudgetSpend {
  return {
    actionsUsed: spend.actionsUsed + 1,
    elapsedMs: spend.elapsedMs,
    actionsFree: (spend.actionsFree ?? 0) + 1,
  }
}

/**
 * How many of the run's actions were **paid for**.
 *
 * The pool is charged this, and not the number of actions the run performed:
 * an action an item made free is free **for the hunt** (M9-T15). A run that
 * performed nothing free has paid for everything it did.
 *
 * **Only the two numbers are asked for.** The caller that settles the pool
 * holds a run's own result, not a `BudgetSpend` — and a policy that could
 * only be reached by inventing a spend it never made would be a policy that
 * one caller quietly could not use.
 */
export function paidActions(spend: Pick<BudgetSpend, 'actionsUsed' | 'actionsFree'>): number {
  return spend.actionsUsed - (spend.actionsFree ?? 0)
}

/**
 * The run status a stop implies.
 *
 * A run that ran out of budget did **not** finish its plan, so it must not be
 * reported as `completed` — that would claim the mission was checked when it
 * was not. It is not `failed` either: nothing about the product failed, the
 * run simply stopped early. `inconclusive` is the honest word, and it is the
 * one the classifier already uses for "we do not know".
 *
 * A run that stopped because the machinery broke is `infra_failure`: the
 * browser fell over, or the target never answered. Nothing about the product
 * was tested, and saying anything else would be claiming a finding the run
 * never made.
 *
 * A finished plan moves the run on to verification, which is the next stage
 * of the lifecycle in spec §6.
 *
 * A run that was **blocked** never started. The plan was not confirmed, or it
 * changed after it was confirmed, or it understated what it does — so the
 * gate refused it (D-035). Nothing was tested, and the honest word is
 * `blocked`: the run was not allowed to begin, not the product that failed.
 */
export function statusForStop(reason: StopReason): RunStatus {
  switch (reason) {
    case 'plan_complete':
      return 'verifying'
    case 'budget_exhausted':
    case 'wall_clock_exceeded':
      return 'inconclusive'
    case 'cancelled':
      return 'cancelled'
    case 'infra_failure':
      return 'infra_failure'
    case 'blocked':
      return 'blocked'
  }
}
