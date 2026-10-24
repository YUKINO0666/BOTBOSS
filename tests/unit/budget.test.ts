import { describe, expect, it } from 'vitest'

import {
  decideNextAction,
  DEFAULT_RUN_BUDGET,
  spendAction,
  statusForStop,
  type BudgetSpend,
  type RunBudget,
} from '@/domain/runs/budget'
import { canTransition } from '@/domain/runs/run-status'

/**
 * The budget, tested without a browser and without a clock.
 *
 * The rules here decide when a run stops. A rule that decides "the run may
 * keep going" when it should stop is not a slow run — it is a run that never
 * ends, so each one is written as a function that can be handed a number
 * rather than by waiting for time to run out.
 */

const budget: RunBudget = { maxActions: 3, maxDurationMs: 1_000 }

const fresh: BudgetSpend = { actionsUsed: 0, elapsedMs: 0 }

describe('the action budget', () => {
  it('lets a run start', () => {
    const decision = decideNextAction(fresh, budget)
    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.remainingActions).toBe(3)
    expect(decision.remainingMs).toBe(1_000)
  })

  it('lets the run use its last action', () => {
    const decision = decideNextAction({ actionsUsed: 2, elapsedMs: 0 }, budget)
    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.remainingActions).toBe(1)
  })

  it('stops the run when the actions are gone', () => {
    const decision = decideNextAction({ actionsUsed: 3, elapsedMs: 0 }, budget)
    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toBe('budget_exhausted')
    // The reason says the number, so a report can quote it.
    expect(decision.detail).toContain('3')
  })

  it('stops a run whose budget is zero, before it does anything', () => {
    const decision = decideNextAction(fresh, { maxActions: 0, maxDurationMs: 1_000 })
    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toBe('budget_exhausted')
  })

  it('counts an action when it is spent', () => {
    expect(spendAction(fresh)).toEqual({ actionsUsed: 1, elapsedMs: 0 })
    expect(spendAction({ actionsUsed: 2, elapsedMs: 250 })).toEqual({
      actionsUsed: 3,
      elapsedMs: 250,
    })
  })
})

describe('the wall clock', () => {
  it('lets a run continue while there is time', () => {
    const decision = decideNextAction({ actionsUsed: 0, elapsedMs: 999 }, budget)
    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.remainingMs).toBe(1)
  })

  it('stops the run when the time is gone', () => {
    const decision = decideNextAction({ actionsUsed: 0, elapsedMs: 1_000 }, budget)
    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toBe('wall_clock_exceeded')
    expect(decision.detail).toContain('1000')
  })

  it('names the action budget when both limits are gone at once', () => {
    // Deterministic: the action budget is the deliberate limit, so it is the
    // one a report names when the two expire together.
    const decision = decideNextAction({ actionsUsed: 3, elapsedMs: 1_000 }, budget)
    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toBe('budget_exhausted')
  })

  it('stops a run whose clock is zero, before it does anything', () => {
    const decision = decideNextAction(fresh, { maxActions: 10, maxDurationMs: 0 })
    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toBe('wall_clock_exceeded')
  })
})

describe('the status a stop implies', () => {
  it('moves a finished plan on to verification', () => {
    expect(statusForStop('plan_complete')).toBe('verifying')
  })

  it('never calls a run that stopped short "completed"', () => {
    // The plan did not finish, so the run did not check the mission. Saying
    // "completed" would be a claim the run never earned.
    expect(statusForStop('budget_exhausted')).not.toBe('completed')
    expect(statusForStop('wall_clock_exceeded')).not.toBe('completed')
  })

  it('does not blame the product for a run that ran out of budget', () => {
    expect(statusForStop('budget_exhausted')).toBe('inconclusive')
    expect(statusForStop('wall_clock_exceeded')).toBe('inconclusive')
  })

  it('calls a cancelled run cancelled', () => {
    expect(statusForStop('cancelled')).toBe('cancelled')
  })

  it('names a status the run may actually reach', () => {
    // A run that stops is in `running` when it stops, so the status the budget
    // picks must be a legal transition out of it.
    for (const reason of ['plan_complete', 'budget_exhausted', 'wall_clock_exceeded', 'cancelled'] as const) {
      expect(
        canTransition('running', statusForStop(reason)),
        `${reason} must be reachable from running`,
      ).toBe(true)
    }
  })
})

describe('the default budget', () => {
  it('has both limits, and both are positive', () => {
    expect(DEFAULT_RUN_BUDGET.maxActions).toBeGreaterThan(0)
    expect(DEFAULT_RUN_BUDGET.maxDurationMs).toBeGreaterThan(0)
  })

  it('allows a mission to be walked', () => {
    const decision = decideNextAction(fresh, DEFAULT_RUN_BUDGET)
    expect(decision.allowed).toBe(true)
  })
})
