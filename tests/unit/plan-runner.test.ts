import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { statusForStop } from '@/domain/runs/budget'
import { PlanRunner, type ActionRunner } from '@/runner/plan/plan-runner'

/**
 * The plan runner, against a runner that is not a browser.
 *
 * The rules here are about *when a run stops*, and a rule about stopping is
 * best tested with a clock the test controls: a fake runner can be made to
 * take as long as the test says, so "the wall clock ran out" is a fact rather
 * than a wait.
 *
 * The browser-backed proofs live in `plan-runner-browser.test.ts`: that the
 * real executor obeys the cap, and that a run gives its browser back.
 */

/** One action the runner was asked to perform. */
type Call = {
  action: Action
  /** The cap the runner was given, if any. */
  capMs: number | undefined
}

/** A runner that records what it was asked to do. */
function fakeRunner(options: { fails?: boolean; clock?: () => void } = {}) {
  const calls: Call[] = []

  const runner: ActionRunner = {
    execute: async (action, opts): Promise<ActionOutcome> => {
      calls.push({ action, capMs: opts?.timeoutCapMs })
      // The action takes as long as the test says it takes.
      options.clock?.()
      if (options.fails) {
        return {
          status: 'failed',
          actionType: action.type,
          code: 'NOT_FOUND',
          reason: 'nothing on the page matches',
        }
      }
      return { status: 'ok', result: { type: 'read_text', selector: 'h1', text: 'Shop' } }
    },
  }

  return { runner, calls }
}

/** A clock the test moves by hand. */
function fakeClock() {
  let now = 0
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms
    },
  }
}

const read: Action = { type: 'read_text', selector: 'h1' }

describe('the plan runner', () => {
  it('runs every action of a plan that fits the budget', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run([read, read, read])

    expect(result.outcomes).toHaveLength(3)
    expect(result.actionsUsed).toBe(3)
    expect(result.stop.reason).toBe('plan_complete')
    expect(calls).toHaveLength(3)
  })

  it('stops a plan that is longer than the budget', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 3, maxDurationMs: 10_000 } })

    const result = await plan.run([read, read, read, read, read, read, read, read, read, read])

    // Three actions ran. The fourth was not attempted.
    expect(result.outcomes).toHaveLength(3)
    expect(result.actionsUsed).toBe(3)
    expect(result.stop.reason).toBe('budget_exhausted')
    expect(calls).toHaveLength(3)
    expect(result.stop.detail).toContain('3')
  })

  it('marks a run that stopped short as inconclusive, not completed', async () => {
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 1, maxDurationMs: 10_000 } })

    const result = await plan.run([read, read])

    expect(statusForStop(result.stop.reason)).toBe('inconclusive')
    expect(statusForStop(result.stop.reason)).not.toBe('completed')
  })

  it('does not start a run whose budget is zero', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 0, maxDurationMs: 10_000 } })

    const result = await plan.run([read, read])

    expect(result.outcomes).toHaveLength(0)
    expect(result.actionsUsed).toBe(0)
    expect(result.stop.reason).toBe('budget_exhausted')
    expect(calls).toHaveLength(0)
  })

  it('caps each action by the time the run has left', async () => {
    const clock = fakeClock()
    const { runner, calls } = fakeRunner({ clock: () => clock.advance(400) })
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 1_000 },
      now: clock.now,
    })

    await plan.run([read, read, read])

    // The first action may use the whole second; the second may use what is
    // left of it; the third may not start at all.
    expect(calls[0]?.capMs).toBe(1_000)
    expect(calls[1]?.capMs).toBe(600)
    expect(calls[2]?.capMs).toBe(200)
  })

  it('stops the run when the wall clock runs out', async () => {
    const clock = fakeClock()
    // The action takes exactly the time the run had left. "No time left" must
    // stop the run — a threshold that let one more action through would be a
    // run that can always go one step further than it was allowed to.
    const { runner, calls } = fakeRunner({ clock: () => clock.advance(300) })
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 10, maxDurationMs: 300 },
      now: clock.now,
    })

    const result = await plan.run([read, read, read])

    expect(result.outcomes).toHaveLength(1)
    expect(result.stop.reason).toBe('wall_clock_exceeded')
    // The second action never started.
    expect(calls).toHaveLength(1)
  })

  it('keeps going when an action fails', async () => {
    // A plan whose third step clicked the wrong thing still has six steps
    // worth taking; the budget is the bound on how much of a bad plan runs.
    const { runner, calls } = fakeRunner({ fails: true })
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run([read, read, read])

    expect(result.outcomes).toHaveLength(3)
    expect(result.outcomes.every((outcome) => outcome.status === 'failed')).toBe(true)
    expect(result.stop.reason).toBe('plan_complete')
    expect(calls).toHaveLength(3)
  })

  it('counts the actions it spent, not the ones it was given', async () => {
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 4, maxDurationMs: 10_000 } })

    const result = await plan.run([read, read, read, read, read, read])

    expect(result.actionsUsed).toBe(4)
    expect(result.outcomes).toHaveLength(4)
  })
})
