import { beforeEach, describe, expect, it } from 'vitest'

import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { planDigest, type TestPlan } from '@/domain/plans/plan'
import type { Planner, PlannerOutcome } from '@/domain/plans/planner'
import { scriptedPlanner } from '@/domain/plans/planner'
import { RUN_TEXT_LIMIT } from '@/domain/plans/plan-view'
import { DEMO_TARGET } from '@/runner/target/target-url'
import {
  ArenaRuns,
  clearPendingPlans,
  summariseRun,
  type ExecutePlan,
} from '@/runner/orchestrator/arena-runs'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { fingerprint } from '@/runner/evidence/digest'
import { isRunInFlight } from '@/runner/orchestrator/run-progress'
import { findPendingPlan } from '@/runner/orchestrator/pending-plans'
import { unownedScope } from '@/domain/people/scope'

/**
 * The arena's way in: prepare a plan, then run it once it is confirmed.
 *
 * This is the seam behind `POST /api/runs`, and it is where D-035's two rules
 * about the plan become code:
 *
 * 1. **Nothing runs until a person says so.** `prepare` produces a plan and
 *    returns it for approval; the executor is not called until `confirm`, and
 *    `confirm` is what calls it. The test asserts the executor was never
 *    touched by `prepare` — not "the plan looked right", but "the thing that
 *    opens a browser did not happen".
 * 2. **The browser approves the plan the server issued.** The plan that runs
 *    is the server's own copy, and the approval is bound to that plan's
 *    digest. A client that could send a plan of its own making would make
 *    the confirmation a formality, so the browser never sends a plan at all.
 *
 * The third thing this file checks is the one the whole design rests on:
 * **the text a plan types never reaches the browser.** D-036 keeps it out of
 * the evidence because it may be a password; the view the person approves
 * travels to the browser, so it is kept out of there too.
 *
 * No browser is launched: the executor is injected, so the seam can be
 * tested on its own.
 */

/** A plan that types a password, and reads the page back. */
const WHOLE_FILL_PLAN: TestPlan = {
  missionId: 'm1-price-check',
  target: DEMO_TARGET,
  steps: [
    { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: 'correct-horse-battery' }, risk: 'read' },
    { action: { type: 'read_text', selector: '#welcome' }, risk: 'read' },
  ],
  checks: [{ kind: 'text_contains', step: 2, text: 'Welcome' }],
}

/** A planner that answers with whatever it is told to answer with. */
function plannerFor(outcome: PlannerOutcome): Planner {
  return { mode: 'scripted', plan: async () => outcome }
}

/** An executor that records what it was asked to run. */
function executorFor(run?: Partial<OrchestratedRun>): {
  execute: ExecutePlan
  calls: Parameters<ExecutePlan>[0][]
} {
  const calls: Parameters<ExecutePlan>[0][] = []
  const execute: ExecutePlan = async (input) => {
    calls.push(input)
    return {
      runId: input.runId,
      missionId: input.plan.missionId,
      targetUrl: input.plan.target.origin,
      startedAt: 1_700_000_000_000,
      plannerMode: input.plannerMode,
      budget: input.budget ?? DEFAULT_RUN_BUDGET,
      status: 'verifying',
      stop: { reason: 'plan_complete', detail: 'the plan finished' },
      outcomes: [],
      actionsUsed: 0,
      elapsedMs: 1,
      evidence: {
        plan: { saved: true, path: 'storage/runs/x/plan.json' },
        verification: { saved: true, path: 'storage/runs/x/verification.json' },
        logged: 0,
        refused: 0,
        items: [],
      },
      cleanup: { failures: [] },
      ...run,
    }
  }
  return { execute, calls }
}

/** A run with nothing in it, for the summary tests. */
function emptyRun(outcomes: readonly ActionOutcome[] = []): OrchestratedRun {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101',
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    budget: DEFAULT_RUN_BUDGET,
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes,
    actionsUsed: outcomes.length,
    elapsedMs: 42,
    evidence: {
      plan: { saved: true, path: 'storage/runs/x/plan.json' },
      verification: { saved: true, path: 'storage/runs/x/verification.json' },
      logged: outcomes.length,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
  }
}

beforeEach(() => {
  clearPendingPlans()
})

describe('preparing a plan — nothing runs', () => {
  it('shows the plan the scripted planner wrote, and says where it came from', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const outcome = await arena.prepare('m1-price-check')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.prepared.missionId).toBe('m1-price-check')
    expect(outcome.prepared.plannerMode).toBe('scripted')
    expect(outcome.prepared.steps.length).toBeGreaterThan(0)
    expect(outcome.prepared.checks.length).toBeGreaterThan(0)
    expect(outcome.prepared.digest).not.toBe('')

    // Nothing ran. The executor opens a browser; it was never called.
    expect(calls).toHaveLength(0)
  })

  it('shows the two steps that change the shop, and says they do', async () => {
    const { execute } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const outcome = await arena.prepare('m1-price-check')
    if (!outcome.ok) throw new Error(outcome.reason)

    expect(outcome.prepared.readOnly).toBe(false)
    expect(outcome.prepared.risk.write).toBeGreaterThan(0)
    // The reason a step carries is shown — it is what the person reads before
    // saying yes (D-035).
    const writes = outcome.prepared.steps.filter((step) => step.risk === 'write')
    expect(writes.length).toBeGreaterThan(0)
    for (const step of writes) {
      expect(step.why).toBeDefined()
    }
  })

  it('shows the plan written for the objective a person wrote (M11-T1)', async () => {
    // **The objective door** ✅ ✅ — the person writes the question ✅ ✅ and
    // the planner writes the plan for it ✅ ✅. Nothing runs ✅ ✅.
    const { execute, calls } = executorFor()
    const planner: Planner = {
      mode: 'llm',
      async plan() {
        return {
          ok: true,
          mode: 'llm',
          repaired: [],
          plan: {
            missionId: 'objective:abcdef',
            target: DEMO_TARGET,
            steps: [
              {
                action: { type: 'navigate', url: 'http://127.0.0.1:3101/' },
                risk: 'read',
                why: 'to start at the shop',
              },
            ],
            checks: [],
          },
        }
      },
    }
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute, planner })

    const outcome = await arena.prepareObjective({
      objective: 'the discount code is not applied to my basket',
      expectations: [],
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.prepared.plannerMode).toBe('llm')
    expect(outcome.prepared.missionId).toBe('objective:abcdef')
    expect(calls).toHaveLength(0)
  })

  it('carries the refusal when the planner cannot write a plan for it', async () => {
    const { execute } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    // **The scripted planner refuses an objective** ✅ ✅ (rule 8 ✅ ✅) — and
    // the door says why ✅ ✅.
    const outcome = await arena.prepareObjective({
      objective: 'the discount code is not applied to my basket',
      expectations: [],
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(outcome.reason).toContain('objective')
  })

  it('refuses a mission the project ships no plan for', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const outcome = await arena.prepare('m1-not-a-mission')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(calls).toHaveLength(0)
  })

  it('refuses a check that names a step the plan does not have', async () => {
    // The plan's third step is gone, and the check still points at it. A check
    // that could never be judged is refused while the plan can still be fixed.
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      planner: plannerFor({
        ok: true,
        mode: 'scripted',
        plan: { ...WHOLE_FILL_PLAN, steps: WHOLE_FILL_PLAN.steps.slice(0, 2) } as TestPlan,
        repaired: [],
      }),
    })

    const outcome = await arena.prepare('m1-price-check')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_PLAN')
    expect(calls).toHaveLength(0)
  })

  it('refuses a step with no risk class, rather than guessing one', async () => {
    // A step with no risk class is a repair, not a plan. The arena refuses it;
    // the planner is where the repair belongs.
    const withoutRisk = {
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      steps: [{ action: { type: 'read_text', selector: '#total' } }],
      checks: [{ kind: 'text_contains', step: 0, text: '฿' }],
    }
    const { execute } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      planner: plannerFor({
        ok: true,
        mode: 'scripted',
        plan: withoutRisk as unknown as TestPlan,
        repaired: [],
      }),
    })

    const outcome = await arena.prepare('m1-price-check')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_PLAN')
    expect(outcome.reason).toContain('not whole')
    expect(outcome.reason).toContain('risk class')
  })
})

describe('preparing a plan from a click in the shop — D-152', () => {
  it('shows the plan the click became, and runs nothing', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const outcome = await arena.prepare('m1-price-check', undefined, undefined, {
      path: '/shop/',
      selector: 'button#buy',
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // **The click is the plan's subject** — the page, the element, and the
    // picture of what the page says afterwards.
    expect(outcome.prepared.steps.map((step) => [step.action, step.target])).toEqual([
      ['navigate', `${DEMO_TARGET.origin}/`],
      ['click', 'button#buy'],
      ['screenshot', 'the page after the click'],
    ])

    // **Nothing ran.** The executor opens a browser; it was never called.
    expect(calls).toHaveLength(0)
  })

  it('says a person asked for it, and that it claims nothing', async () => {
    const { execute } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const outcome = await arena.prepare('m1-price-check', undefined, undefined, {
      path: '/shop/',
      selector: 'button#buy',
    })
    if (!outcome.ok) throw new Error(outcome.reason)

    // **Rule 8** — the plan says who asked for it.
    expect(outcome.prepared.plannerMode).toBe('player')
    // **And it claims nothing** — a peek can never come back with a finding
    // (the market's look follows the same rule, D-125).
    expect(outcome.prepared.checks).toEqual([])
  })

  it('refuses a click on a page the target did not declare, and says why', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const outcome = await arena.prepare('m1-price-check', undefined, undefined, {
      path: '/shop/__test__/reset',
      selector: 'button#reset',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_CLICK')
    expect(outcome.reason.length).toBeGreaterThan(0)
    expect(calls).toHaveLength(0)
  })
})

describe('the view a person approves — the plan\'s own text is not in it', () => {
  it('never carries the text a step types', async () => {
    const { execute } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      planner: plannerFor({
        ok: true,
        mode: 'scripted',
        plan: WHOLE_FILL_PLAN,
        repaired: [],
      }),
    })

    const outcome = await arena.prepare('m1-price-check')
    if (!outcome.ok) throw new Error(outcome.reason)

    // Not in any field, not in any string: the whole view, serialised.
    const serialised = JSON.stringify(outcome.prepared)
    expect(serialised).not.toContain('correct-horse-battery')
  })

  it('still says that the step types something', async () => {
    // The person approving is told there is a value, and told it is not one
    // they can read — rather than being handed a secret through the UI.
    const { execute } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      planner: plannerFor({
        ok: true,
        mode: 'scripted',
        plan: WHOLE_FILL_PLAN,
        repaired: [],
      }),
    })

    const outcome = await arena.prepare('m1-price-check')
    if (!outcome.ok) throw new Error(outcome.reason)

    const fill = outcome.prepared.steps.find((step) => step.action === 'fill')
    expect(fill).toBeDefined()
    expect(fill?.target).toBe('#password')
    expect(fill?.note).toContain('not shown')
  })
})

describe('confirming a plan — and running the server\'s copy of it', () => {
  it('runs the plan the server issued, bound to its digest', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    const outcome = await arena.confirm(prepared.prepared.id, 'the tester')

    expect(outcome.ok).toBe(true)
    expect(calls).toHaveLength(1)

    const call = calls[0]!
    // The approval names the plan that was shown.
    expect(call.confirmation.digest).toBe(prepared.prepared.digest)
    expect(call.confirmation.by).toBe('the tester')
    // And the plan that runs is the one the digest covers.
    expect(planDigest(call.plan, fingerprint)).toBe(prepared.prepared.digest)
  })

  it('refuses a plan id nobody prepared', async () => {
    // A plan *is* prepared first, so the refusal cannot be an empty store
    // refusing by accident: an id that was never issued must be refused even
    // when a real plan is sitting there waiting.
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    const outcome = await arena.confirm('plan-does-not-exist', 'the tester')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_PLAN')
    expect(calls).toHaveLength(0)
  })

  it('refuses a confirmation with nobody on it', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    const outcome = await arena.confirm(prepared.prepared.id, '   ')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_NAME')
    expect(calls).toHaveLength(0)
  })

  it('refuses a plan that has waited too long', async () => {
    // The person approved a plan they saw minutes ago; a plan that sits for
    // an hour is a plan the world has moved on from.
    let now = 1_000_000
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      now: () => now,
      pendingTtlMs: 1000,
    })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    now += 1001
    const outcome = await arena.confirm(prepared.prepared.id, 'the tester')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_PLAN')
    expect(calls).toHaveLength(0)
  })

  it('still has the plan a moment before it expires', async () => {
    let now = 1_000_000
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      now: () => now,
      pendingTtlMs: 1000,
    })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    now += 999
    const outcome = await arena.confirm(prepared.prepared.id, 'the tester')

    expect(outcome.ok).toBe(true)
    expect(calls).toHaveLength(1)
  })
})

describe('the run summary the arena shows afterwards', () => {
  it('never carries the text a step typed', async () => {
    const outcomes: ActionOutcome[] = [
      { status: 'ok', result: { type: 'navigate', url: '/', finalUrl: '/', hops: ['/'] } },
      { status: 'ok', result: { type: 'fill', selector: '#password', text: 'correct-horse-battery' } },
    ]

    const summary = summariseRun(emptyRun(outcomes))

    expect(JSON.stringify(summary)).not.toContain('correct-horse-battery')
    const fill = summary.steps.find((step) => step.action === 'fill')
    expect(fill?.text).toBeUndefined()
    expect(fill?.status).toBe('ok')
  })

  it("keeps the target's own words, and says when it cut them", () => {
    const long = '฿'.repeat(RUN_TEXT_LIMIT + 50)
    const outcomes: ActionOutcome[] = [
      { status: 'ok', result: { type: 'read_text', selector: '#total', text: long } },
    ]

    const summary = summariseRun(emptyRun(outcomes))

    const read = summary.steps[0]!
    expect(read.text).toHaveLength(RUN_TEXT_LIMIT)
    expect(read.truncated).toBe(true)
  })

  it('keeps a short read whole', () => {
    const outcomes: ActionOutcome[] = [
      { status: 'ok', result: { type: 'read_text', selector: '#total', text: '฿1,520.00' } },
    ]

    const summary = summariseRun(emptyRun(outcomes))

    expect(summary.steps[0]?.text).toBe('฿1,520.00')
    expect(summary.steps[0]?.truncated).toBeUndefined()
  })

  it('says why a step failed, and shows no text for it', () => {
    const outcomes: ActionOutcome[] = [
      {
        status: 'failed',
        actionType: 'read_text',
        code: 'NOT_FOUND',
        reason: 'nothing matched #total',
      },
    ]

    const summary = summariseRun(emptyRun(outcomes))

    expect(summary.steps[0]?.status).toBe('failed')
    expect(summary.steps[0]?.reason).toBe('nothing matched #total')
    expect(summary.steps[0]?.text).toBeUndefined()
  })
})

describe('the planner seam the arena uses by default', () => {
  it('is the scripted one, and it refuses the model path rather than pretending', async () => {
    // Rule 8: a run says where its plan came from. A run labelled `llm` whose
    // plan was written in the source is a lie the report would carry.
    const arena = new ArenaRuns({ target: DEMO_TARGET })

    const outcome = await arena.prepare('m1-price-check')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.prepared.plannerMode).toBe('scripted')
  })

  it('does not open a browser by itself', async () => {
    // The executor is optional; an arena with no runner refuses to run a
    // plan rather than pretending it did.
    const arena = new ArenaRuns({ target: DEMO_TARGET })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    const outcome = await arena.confirm(prepared.prepared.id, 'the tester')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_RUNNER')
  })
})

describe('the scripted planner, through the arena', () => {
  it('produces the same plan the mission ships', async () => {
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      planner: scriptedPlanner(),
    })

    const outcome = await arena.prepare('m1-price-check')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.prepared.checks[0]?.kind).toBe('amounts_match')
    // The check's strength is a property of its kind, in code — a plan cannot
    // promote its own guess into a confirmed bug.
    expect(outcome.prepared.checks[0]?.strength).toBe('rule')
  })
})

/**
 * The two authorities, and the instant between them (M8-T5, D-071).
 *
 * The picture route asks **two** questions, in this order: the live registry
 * says whose run is happening **right now**, and the rows say whose run
 * **has been**. The row is written when the run is over, so there is a moment
 * where the two have to hand over — and a moment where they both say "I do
 * not know" is a moment where the picture of a run in flight belongs to
 * nobody, and is therefore served to nobody.
 *
 * So the row is written **while the run is still in flight**. The test below
 * watches the writer and asks: was the run still there when the row went
 * down? A writer that ran after the run was released would make the answer
 * "no".
 */
describe('the objective a person wrote — the plan keeps it, and so does the row', () => {
  it('keeps the question with the plan the server issued', async () => {
    // Mutation: the brief not being kept with the plan makes this red — the
    // approval would cover a plan whose question the server had forgotten.
    const { execute } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      planner: {
        mode: 'llm',
        async plan() {
          return {
            ok: true as const,
            mode: 'llm' as const,
            repaired: [],
            plan: {
              missionId: 'objective:abcdef',
              target: DEMO_TARGET,
              steps: [
                {
                  action: { type: 'read_text', selector: 'tr.total td.num' },
                  risk: 'read',
                  why: 'to read the total',
                },
              ],
              checks: [{ kind: 'text_contains', step: 0, text: '฿' }],
            },
          }
        },
      },
    })

    const prepared = await arena.prepareObjective({
      objective: 'the discount code is not applied to my basket',
      expectations: ['the discount shows on the basket'],
    })
    if (!prepared.ok) throw new Error(prepared.reason)

    const kept = findPendingPlan(prepared.prepared.id, Date.now(), unownedScope())
    expect(kept?.objective?.objective).toBe(
      'the discount code is not applied to my basket',
    )
    expect(kept?.objective?.expectations).toEqual([
      'the discount shows on the basket',
    ])
  })

  it('writes the question onto the run\'s row', async () => {
    // Mutation: the row not keeping the question makes this red — the report
    // would have nothing to name.
    let written: string | undefined
    const { execute } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      runId: () => 'run-1',
      planner: {
        mode: 'llm',
        async plan() {
          return {
            ok: true as const,
            mode: 'llm' as const,
            repaired: [],
            plan: {
              missionId: 'objective:abcdef',
              target: DEMO_TARGET,
              steps: [
                {
                  action: { type: 'read_text', selector: 'tr.total td.num' },
                  risk: 'read',
                  why: 'to read the total',
                },
              ],
              checks: [{ kind: 'text_contains', step: 0, text: '฿' }],
            },
          }
        },
      },
      persist: (_run, _plan, _by, where) => {
        written = where?.objective
        return { saved: true }
      },
    })

    const prepared = await arena.prepareObjective({
      objective: 'the discount code is not applied to my basket',
      expectations: [],
    })
    if (!prepared.ok) throw new Error(prepared.reason)

    const outcome = await arena.confirm(prepared.prepared.id, 'the tester')

    expect(outcome.ok).toBe(true)
    expect(written).toBe('the discount code is not applied to my basket')
  })
})

describe('the run’s row, and the run that is still happening', () => {
  it('writes the row while the run is still in flight', async () => {
    // Mutation: the live entry being released before the row is written makes
    // this red — the picture of a run that has just finished would belong to
    // nobody for an instant, and would be refused to the person who made it.
    let inFlightWhenWritten: boolean | undefined
    const { execute } = executorFor()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      execute,
      runId: () => 'run-1',
      persist: (run) => {
        inFlightWhenWritten = isRunInFlight(run.runId)
        return { saved: true }
      },
    })

    const prepared = await arena.prepare('m1-price-check')
    if (!prepared.ok) throw new Error(prepared.reason)

    const outcome = await arena.confirm(prepared.prepared.id, 'the tester')

    expect(outcome.ok).toBe(true)
    expect(inFlightWhenWritten).toBe(true)
    // And once the run is over, the run is over: the registry has let it go,
    // and the row is the only thing left to answer for it.
    expect(isRunInFlight('run-1')).toBe(false)
  })
})
