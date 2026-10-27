import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import type { ActionFailureCode, ActionOutcome } from '@/domain/actions/action-outcome'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { statusForStop } from '@/domain/runs/budget'
import { PlanRunner, type ActionRunner } from '@/runner/plan/plan-runner'
import { confirmedRequest } from './helpers/plan'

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
function fakeRunner(options: { fails?: boolean; code?: ActionFailureCode; clock?: () => void } = {}) {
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
          code: options.code ?? 'NOT_FOUND',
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

    const result = await plan.run(confirmedRequest([read, read, read]))

    expect(result.outcomes).toHaveLength(3)
    expect(result.actionsUsed).toBe(3)
    expect(result.stop.reason).toBe('plan_complete')
    expect(calls).toHaveLength(3)
  })

  it('stops a plan that is longer than the budget', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 3, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read, read, read, read, read, read, read, read, read, read]))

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

    const result = await plan.run(confirmedRequest([read, read]))

    expect(statusForStop(result.stop.reason)).toBe('inconclusive')
    expect(statusForStop(result.stop.reason)).not.toBe('completed')
  })

  it('does not start a run whose budget is zero', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 0, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read, read]))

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

    await plan.run(confirmedRequest([read, read, read]))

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

    const result = await plan.run(confirmedRequest([read, read, read]))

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

    const result = await plan.run(confirmedRequest([read, read, read]))

    expect(result.outcomes).toHaveLength(3)
    expect(result.outcomes.every((outcome) => outcome.status === 'failed')).toBe(true)
    expect(result.stop.reason).toBe('plan_complete')
    expect(calls).toHaveLength(3)
  })

  it('counts the actions it spent, not the ones it was given', async () => {
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 4, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read, read, read, read, read, read]))

    expect(result.actionsUsed).toBe(4)
    expect(result.outcomes).toHaveLength(4)
  })
})

describe('the plan runner and a failure of the machinery', () => {
  it('stops the plan when the browser fell over', async () => {
    // A dead browser cannot run the next action, and the next action would
    // fail for the same reason. Running it would put two failures in the log
    // where one happened — and each would look like a defect of the shop.
    const { runner, calls } = fakeRunner({ fails: true, code: 'BROWSER_CRASHED' })
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read, read, read]))

    expect(result.outcomes).toHaveLength(1)
    expect(result.actionsUsed).toBe(1)
    expect(result.stop.reason).toBe('infra_failure')
    expect(calls).toHaveLength(1)
  })

  it('stops the plan when the target never answered', async () => {
    const { runner, calls } = fakeRunner({ fails: true, code: 'TARGET_UNREACHABLE' })
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read, read, read]))

    expect(result.outcomes).toHaveLength(1)
    expect(result.stop.reason).toBe('infra_failure')
    expect(statusForStop(result.stop.reason)).toBe('infra_failure')
    expect(calls).toHaveLength(1)
  })

  it('keeps going when the page is at fault', async () => {
    // A page that is there and does not do what it was asked is a fact about
    // the product. Stopping the run there would hide every later step of the
    // plan behind the first mistake.
    const { runner, calls } = fakeRunner({ fails: true, code: 'TIMED_OUT' })
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read, read, read]))

    expect(result.outcomes).toHaveLength(3)
    expect(result.stop.reason).toBe('plan_complete')
    expect(calls).toHaveLength(3)
  })

  it('says why it stopped, in words a report can quote', async () => {
    const { runner } = fakeRunner({ fails: true, code: 'BROWSER_CRASHED' })
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run(confirmedRequest([read]))

    expect(result.stop.detail.length).toBeGreaterThan(0)
    expect(result.stop.detail).toContain('the browser')
  })
})

describe('the plan runner and the action log', () => {  it('writes one line per action, with what came back', async () => {
    const { runner } = fakeRunner()
    const lines: ActionLogEntry[] = []
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 10_000 },
      actionLog: {
        write: async (entry) => {
          lines.push(entry)
          return true
        },
      },
    })

    const result = await plan.run(confirmedRequest([read, read]))

    expect(lines).toHaveLength(2)
    expect(result.evidence.logged).toBe(2)
    expect(result.evidence.refused).toBe(0)
    expect(lines[0]?.action.selector).toBe('h1')
    expect(lines[0]?.outcome.status).toBe('ok')
  })

  it('never writes down the text the runner typed', async () => {
    const { runner } = fakeRunner()
    const lines: ActionLogEntry[] = []
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 10_000 },
      actionLog: {
        write: async (entry) => {
          lines.push(entry)
          return true
        },
      },
    })

    await plan.run(confirmedRequest([{ type: 'fill', selector: '#password', text: 'hunter2-the-password' }]))

    expect(JSON.stringify(lines)).not.toContain('hunter2-the-password')
    expect(lines[0]?.action.typed?.length).toBe('hunter2-the-password'.length)
  })

  it('counts a line the store refused, rather than dropping it in silence', async () => {
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 10_000 },
      actionLog: { write: async () => false },
    })

    const result = await plan.run(confirmedRequest([read, read]))

    expect(result.evidence.logged).toBe(0)
    expect(result.evidence.refused).toBe(2)
  })

  it('writes a line for an action the executor refused', async () => {
    // A plan that asked for something outside the permitted set is worth
    // seeing in the record, even though nothing was executed.
    const runner: ActionRunner = {
      execute: async () => ({
        status: 'failed',
        code: 'UNSUPPORTED_ACTION',
        reason: '"delete_everything" is not one of the permitted actions',
      }),
    }
    const lines: ActionLogEntry[] = []
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 10_000 },
      actionLog: {
        write: async (entry) => {
          lines.push(entry)
          return true
        },
      },
    })

    await plan.run(confirmedRequest([{ type: 'delete_everything' } as unknown as Action]))

    expect(lines).toHaveLength(1)
    expect(lines[0]?.action.type).toBe('unknown')
    expect(lines[0]?.action.attemptedType).toBe('delete_everything')
    expect(lines[0]?.outcome.status).toBe('failed')
  })

  it('refuses to change the target in a run that may not change anything', async () => {
    // The read-only default (spec §4): a run changes nothing until somebody
    // says it may. The plan here is confirmed and the click says why, so the
    // gate lets it through — the runner is the second line, and it stops the
    // step that would have changed the target.
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget: { maxActions: 5, maxDurationMs: 10_000 } })

    const result = await plan.run(
      confirmedRequest([read, { type: 'click', selector: '#add' } as Action, read]),
    )

    expect(result.stop.reason).toBe('blocked')
    expect(result.stop.detail).toContain("step 1 may change the target's state")
    // The read step before it ran; the click did not, and nothing after it
    // did either.
    expect(calls).toHaveLength(1)
    expect(calls[0]?.action.type).toBe('read_text')
    expect(result.outcomes).toHaveLength(1)
    expect(statusForStop(result.stop.reason)).toBe('blocked')
  })

  it('changes the target when the run is allowed to', async () => {
    // The same plan, the same runner, and the run says it may change
    // anything — so the click is performed.
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 10_000 },
      authorisesStateChanges: true,
    })

    const result = await plan.run(
      confirmedRequest([read, { type: 'click', selector: '#add' } as Action]),
    )

    expect(result.stop.reason).toBe('plan_complete')
    expect(calls).toHaveLength(2)
    expect(calls[1]?.action.type).toBe('click')
  })

  it('refuses a destructive step the plan did not authorise', async () => {
    // The gate refuses this plan before the runner's own step judgement is
    // ever asked, so the run is blocked with the gate's reason — the two
    // lines say the same thing. The step judgement itself is proved in
    // `step-authorisation.test.ts`.
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 5, maxDurationMs: 10_000 },
      authorisesStateChanges: true,
    })

    const request = confirmedRequest([{ type: 'click', selector: '#delete' } as Action], {
      risk: 'destructive',
    })
    const result = await plan.run(request)

    expect(result.stop.reason).toBe('blocked')
    expect(result.stop.detail).toContain('the plan does not allow destructive steps')
    expect(calls).toHaveLength(0)
  })
})
