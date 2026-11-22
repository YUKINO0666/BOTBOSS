import { beforeEach, describe, expect, it } from 'vitest'

import { createRunsHandler } from '../../src/app/api/runs/route'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import type { PersonScope } from '@/domain/people/scope'
import {
  ArenaSuggestions,
  clearPendingSuggestions,
} from '@/runner/orchestrator/arena-suggestions'
import { ArenaRuns, clearPendingPlans } from '@/runner/orchestrator/arena-runs'
import { clearRunRecords, recordRun } from '@/runner/orchestrator/run-records'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The route that starts a run: who may call it, what it accepts, what it
 * refuses.
 *
 * The route does three things and the order is the design:
 *
 * 1. **It checks who is asking.** The same guard the reset route uses — the
 *    arena must be addressed as a loopback host, and the request must come
 *    from the arena's own page. A page on another site cannot drive a browser
 *    against the player's shop.
 * 2. **It understands the body.** `prepare` says which mission; `confirm`
 *    names the plan it approves and says who approves it. Anything else is
 *    refused — an action nobody wrote is not run (the rule the action schema
 *    applies to plans, applied here to requests).
 * 3. **It does the one thing it was asked.** Nothing else.
 *
 * The executor is injected, so this file never opens a browser: the route's
 * own decisions are what is under test, and the real browser is the e2e
 * test's job.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'

/**
 * A request shaped the way a browser sends it.
 *
 * The URL is the shape Next.js builds from the path alone — no host, no port —
 * and the `Origin` and `Host` headers are the ones the browser actually sent.
 * The route compares those two, never `request.url`; see
 * `src/runner/http/same-origin.ts` for why that distinction is load-bearing.
 */
function browserRequest(
  body: unknown,
  options: { origin?: string | null; host?: string; secFetchSite?: string } = {},
): Request {
  const headers = new Headers()
  if (options.origin !== null) headers.set('origin', options.origin ?? ARENA_ORIGIN)
  headers.set('host', options.host ?? '127.0.0.1:3025')
  if (options.secFetchSite) headers.set('sec-fetch-site', options.secFetchSite)

  return new Request('http://localhost/api/runs', {
    method: 'POST',
    headers: { ...Object.fromEntries(headers.entries()), 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

/** An arena whose runner never opens a browser. */
function fakeArena(): { arena: ArenaRuns; calls: unknown[] } {
  const calls: unknown[] = []
  const arena = new ArenaRuns({
    target: DEMO_TARGET,
    execute: async (input) => {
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
      }
    },
  })
  return { arena, calls }
}

/**
 * An arena whose **planner answers** (M11-T1).
 *
 * The scripted planner refuses an objective ✅ ✅ (rule 8 ✅ ✅) — so the route's
 * own success path needs a planner that writes one ✅ ✅, which is the model
 * path's shape ✅ ✅. The route's decisions are what this file is about ✅ ✅,
 * so the planner is a seam ✅ ✅.
 */
function objectiveArena(): { arena: ArenaRuns; calls: unknown[] } {
  const calls: unknown[] = []
  const arena = new ArenaRuns({
    target: DEMO_TARGET,
    execute: async (input) => {
      calls.push(input)
      throw new Error('the executor is never called by this test')
    },
    planner: {
      mode: 'llm',
      async plan(request) {
        return {
          ok: true as const,
          mode: 'llm' as const,
          repaired: [],
          plan: {
            missionId: request.kind === 'objective' ? 'objective:abcdef' : request.missionId,
            target: DEMO_TARGET,
            steps: [
              {
                action: { type: 'read_text', selector: 'tr.total td.num' },
                risk: 'read' as const,
                why: 'to read the total',
              },
            ],
            checks: [{ kind: 'text_contains' as const, step: 0, text: '฿' }],
          },
        }
      },
    },
  })
  return { arena, calls }
}

/**
 * The arena's suggestions, with a source that never answers.
 *
 * The route's own decisions are what this file is about, and the suggestion
 * path has its own file (`tests/unit/arena-suggestions.test.ts`). Here the
 * suggestions are a seam that says *"nothing to suggest"*, so the route's
 * refusals are the thing under test.
 */
const suggestions = new ArenaSuggestions({
  target: DEMO_TARGET,
  source: {
    mode: 'scripted',
    suggest: async () => ({
      ok: false as const,
      code: 'NO_SUGGESTION' as const,
      reason: 'this arena has nothing to suggest',
    }),
  },
})

beforeEach(() => {
  clearPendingPlans()
  clearPendingSuggestions()
  clearRunRecords()
})

describe('POST /api/runs — who may call it', () => {
  it('refuses a request from another site', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }, {
        origin: 'http://somewhere-else.example',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses a request addressed to somewhere that is not this machine', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }, {
        origin: 'http://10.0.0.5:3025',
        host: '10.0.0.5:3025',
      }),
    )

    expect(response.status).toBe(403)
    expect(calls).toHaveLength(0)
  })

  it('refuses a request with no Origin header', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }, { origin: null }),
    )

    expect(response.status).toBe(403)
  })

  it('accepts a request from the arena\'s own page', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }),
    )

    expect(response.status).toBe(200)
  })

  it('exports no GET, so a link or a prefetch cannot start a run', async () => {
    const exported = (await import('../../src/app/api/runs/route')) as unknown as Record<
      string,
      unknown
    >
    expect(exported.GET).toBeUndefined()
    expect(exported.PUT).toBeUndefined()
    expect(exported.DELETE).toBeUndefined()
    expect(typeof exported.POST).toBe('function')
  })
})

describe('POST /api/runs — what it accepts', () => {
  it('refuses a body that is not JSON', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(browserRequest('not json at all'))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toBe('the request body was not JSON')
  })

  it('refuses an action nobody wrote', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(browserRequest({ action: 'run', plan: {} }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('"prepare"')
    expect(body.reason).toContain('"confirm"')
  })

  it('refuses a prepare that does not say which mission', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(browserRequest({ action: 'prepare' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which mission to plan for')
  })

  it('refuses a confirm that does not say which plan it approves', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(browserRequest({ action: 'confirm', by: 'the tester' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which plan it approves')
  })

  it('refuses a confirm that does not say who approves the plan', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(browserRequest({ action: 'confirm', planId: 'plan-1' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say who approves the plan')
  })
})

describe('POST /api/runs — preparing', () => {
  it('returns the plan to approve, and runs nothing', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.prepared.missionId).toBe('m1-price-check')
    expect(body.prepared.plannerMode).toBe('scripted')
    expect(body.prepared.steps.length).toBeGreaterThan(0)
    expect(calls).toHaveLength(0)
  })

  it('refuses a mission the project ships no plan for', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-not-a-mission' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('NO_PLAN')
    expect(calls).toHaveLength(0)
  })
})

describe('POST /api/runs — preparing from an objective a person wrote (M11-T1)', () => {
  it('asks the planner for the question, and returns the plan to approve', async () => {
    const { arena, calls } = objectiveArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        objective: 'the discount code is not applied to my basket',
        expectations: ['the discount shows on the basket'],
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.prepared.missionId).toBe('objective:abcdef')
    expect(body.prepared.plannerMode).toBe('llm')
    // Nothing ran — the executor opens a browser, and it was never called.
    expect(calls).toHaveLength(0)
  })

  it('refuses a prepare that names a mission and an objective at once', async () => {
    // **One question or the other** ✅ ✅ — a request that names both does not
    // know which question it is asking ✅ ✅.
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        missionId: 'm1-price-check',
        objective: 'the discount code is not applied to my basket',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses an objective that says nothing', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(browserRequest({ action: 'prepare', objective: '   ' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses expectations that are not a list of lines', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        objective: 'the discount code is not applied to my basket',
        expectations: 'the discount shows on the basket',
      }),
    )

    expect(response.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('carries the refusal when the planner cannot write a plan for it', async () => {
    // **The scripted planner refuses an objective** ✅ ✅ (rule 8 ✅ ✅), and
    // the route says why ✅ ✅ — it does not fall back to a mission's plan ✅ ✅.
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        objective: 'the discount code is not applied to my basket',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('NO_PLAN')
    expect(calls).toHaveLength(0)
  })
})

describe('POST /api/runs — preparing from a click in the shop (D-152)', () => {
  it('returns the plan the click became, and runs nothing', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        missionId: 'm1-price-check',
        click: { path: '/shop/', selector: 'button#buy' },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.prepared.plannerMode).toBe('player')
    expect(body.prepared.steps.map((step: { action: string }) => step.action)).toEqual([
      'navigate',
      'click',
      'screenshot',
    ])
    expect(calls).toHaveLength(0)
  })

  it('refuses a click that carries anything but the page and the element', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        missionId: 'm1-price-check',
        click: { path: '/shop/', selector: 'button#buy', plan: { steps: [] } },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses a click that does not say what was clicked', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        missionId: 'm1-price-check',
        click: { path: '/shop/', selector: '  ' },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses a request that asks for an item and a click at once', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        missionId: 'm1-price-check',
        itemId: 'compass',
        click: { path: '/shop/', selector: 'button#buy' },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })
})

describe('POST /api/runs — confirming', () => {
  it('runs the prepared plan and returns what the run found', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const preparedResponse = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }),
    )
    const prepared = (await preparedResponse.json()).prepared

    const response = await handle(
      browserRequest({ action: 'confirm', planId: prepared.id, by: 'the tester' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.run.runId).toBeDefined()
    expect(body.run.plannerMode).toBe('scripted')
    expect(calls).toHaveLength(1)
    expect((calls[0] as { confirmation: { by: string } }).confirmation.by).toBe('the tester')
  })

  it('refuses a plan id nobody prepared', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'confirm', planId: 'plan-nobody-prepared', by: 'the tester' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('UNKNOWN_PLAN')
    expect(calls).toHaveLength(0)
  })

  it('refuses a confirmation with nobody on it', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const preparedResponse = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }),
    )
    const prepared = (await preparedResponse.json()).prepared

    const response = await handle(
      browserRequest({ action: 'confirm', planId: prepared.id, by: '  ' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('NO_NAME')
    expect(calls).toHaveLength(0)
  })

  it('refuses a request that carries a plan of its own making', async () => {
    // The route takes a plan *id*, not a plan. A request that also carries a
    // plan is a request nobody wrote, and it is refused outright — the body
    // is strict, for the same reason every action schema is.
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'confirm',
        planId: 'plan-nobody-prepared',
        by: 'the tester',
        plan: { missionId: 'm1-price-check', steps: [], checks: [] },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('plan')
    expect(calls).toHaveLength(0)
  })

  it('refuses a prepare that carries anything but a mission', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check', by: 'the tester' }),
    )

    expect(response.status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('refuses a prepare that carries an item of its own making', async () => {
    // The browser names the item by its **id** (D-044) — the server looks it
    // up, checks the person holds it, and binds it to the plan. A request that
    // carries the item itself is a request nobody wrote, and the body is
    // strict for the same reason every action schema is.
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({
        action: 'prepare',
        missionId: 'm1-price-check',
        item: {
          id: 'compass',
          nameEn: 'the compass',
          effect: { kind: 'retryFailedAction', count: 1 },
        },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('item')
    expect(calls).toHaveLength(0)
  })

  it('refuses a prepare that names an item with an empty name', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check', itemId: '  ' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('item')
    expect(calls).toHaveLength(0)
  })

  it('hands the item it was given to the arena, and says why it was refused', async () => {
    // The route does not decide what an item is worth — the arena does, with
    // the caller's own inventory. So the route passes the **id** through and
    // reports the arena's refusal.
    const asked: { scope: PersonScope; itemId: string }[] = []
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      equip: (input) => {
        asked.push(input)
        return {
          ok: false,
          code: 'NOT_OWNED',
          reason: 'you have not earned "compass" yet, so it is not yours to carry',
        }
      },
    })
    const handle = createRunsHandler(arena, suggestions)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check', itemId: 'compass' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('NOT_OWNED')
    expect(asked).toHaveLength(1)
    expect(asked[0]?.itemId).toBe('compass')
  })
})

/**
 * The suggestions the arena holds, with a source that answers.
 *
 * The route's own decisions are what this file is about, and the suggestion
 * path has its own file (`tests/unit/arena-suggestions.test.ts`). Here the
 * suggestions are a seam that answers, so the route's shape — what it accepts,
 * what it refuses, and what it hands back — is the thing under test.
 */
function fakeSuggestions(): {
  suggestions: ArenaSuggestions
  calls: { planId: string; by: string; reason?: string }[]
} {
  const calls: { planId: string; by: string; reason?: string }[] = []
  const suggestions = new ArenaSuggestions({
    target: DEMO_TARGET,
    source: {
      mode: 'scripted',
      suggest: async () => ({
        ok: true as const,
        mode: 'scripted' as const,
        suggestions: [
          {
            origin: 'explorer' as const,
            title: 'A suggestion',
            why: 'because the run found something worth looking at',
            ambiguous: false,
            steps: [
              { action: { type: 'navigate' as const, url: 'http://127.0.0.1:3101/' }, risk: 'read' as const },
              { action: { type: 'read_text' as const, selector: 'h1' }, risk: 'read' as const },
            ],
            checks: [{ kind: 'element_present' as const, step: 1 }],
          },
        ],
      }),
    },
    execute: async (input) => {
      calls.push({
        planId: input.runId,
        by: input.confirmation.by,
        ...(input.plan.steps[0]?.why === undefined ? {} : { reason: input.plan.steps[0].why }),
      })
      return {
        runId: input.runId,
        missionId: input.plan.missionId,
        targetUrl: input.plan.target.origin,
        startedAt: 1_700_000_000_000,
        plannerMode: input.plannerMode,
        budget: input.budget ?? DEFAULT_RUN_BUDGET,
        status: 'verifying' as const,
        stop: { reason: 'plan_complete' as const, detail: 'the plan finished' },
        outcomes: [],
        actionsUsed: 2,
        elapsedMs: 1,
        evidence: {
          plan: { saved: true, path: 'storage/runs/x/plan.json' },
          verification: { saved: true, path: 'storage/runs/x/verification.json' },
          logged: 2,
          refused: 0,
          items: [],
        },
        cleanup: { failures: [] },
      }
    },
  })
  return { suggestions, calls }
}

/** A run the server knows about, so a suggestion may follow it. */
function recordARun(): void {
  recordRun(
    {
      runId: 'run-1',
      missionId: 'm1-price-check',
      targetUrl: 'http://127.0.0.1:3101',
      startedAt: 1_700_000_000_000,
      plannerMode: 'scripted',
      budget: DEFAULT_RUN_BUDGET,
      status: 'verifying',
      stop: { reason: 'plan_complete', detail: 'the plan finished' },
      outcomes: [],
      actionsUsed: 11,
      elapsedMs: 42,
      evidence: {
        plan: { saved: true, path: 'storage/runs/x/plan.json' },
        verification: { saved: true, path: 'storage/runs/x/verification.json' },
        logged: 11,
        refused: 0,
        items: [],
      },
      cleanup: { failures: [] },
    },
    Date.now(),
  )
}

describe('POST /api/runs — asking for suggestions', () => {
  it('refuses a request that says how many actions the run used', async () => {
    // The bound is the run's remaining budget, and the number behind it lives
    // on the server. A browser that could state it would be stating the bound
    // itself, so a request that carries it is a request nobody wrote.
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(
      browserRequest({ action: 'suggest', runId: 'run-1', actionsUsed: 0 }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('actionsUsed')
  })

  it('refuses a request that names a role nobody wrote', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(
      browserRequest({ action: 'suggest', runId: 'run-1', origin: 'destroyer' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toContain('explorer')
  })

  it('refuses a request that does not say which run it wants suggestions for', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(browserRequest({ action: 'suggest' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which run it wants suggestions for')
  })

  it('refuses a run the server does not know', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(browserRequest({ action: 'suggest', runId: 'run-nobody-knows' }))
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('UNKNOWN_RUN')
  })

  it('returns the suggestions, and says where they came from', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)
    recordARun()

    const response = await handle(browserRequest({ action: 'suggest', runId: 'run-1' }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.mode).toBe('scripted')
    expect(body.suggestions).toHaveLength(1)
    expect(body.suggestions[0].title).toBe('A suggestion')
    expect(body.refused).toEqual([])
    expect(body.remainingActions).toBe(19)
  })
})

describe('POST /api/runs — approving a suggestion', () => {
  it('refuses a request that does not say which suggestion it approves', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(browserRequest({ action: 'confirm-suggestion', by: 'the tester' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which suggestion it approves')
  })

  it('refuses a request that does not say who approves the suggestion', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(browserRequest({ action: 'confirm-suggestion', suggestionId: 'sug-1' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say who approves the suggestion')
  })

  it('refuses a request that carries a suggestion of its own making', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(
      browserRequest({
        action: 'confirm-suggestion',
        suggestionId: 'sug-1',
        by: 'the tester',
        suggestion: { title: 'one of my own', steps: [] },
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('suggestion')
  })

  it('refuses a suggestion nobody prepared', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions, calls } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)

    const response = await handle(
      browserRequest({ action: 'confirm-suggestion', suggestionId: 'sug-nobody-prepared', by: 'the tester' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('UNKNOWN_SUGGESTION')
    expect(calls).toHaveLength(0)
  })

  it('runs the suggestion the server issued, and returns what the run found', async () => {
    const { arena } = fakeArena()
    const { suggestions: arenaSuggestions, calls } = fakeSuggestions()
    const handle = createRunsHandler(arena, arenaSuggestions)
    recordARun()

    const asked = await handle(browserRequest({ action: 'suggest', runId: 'run-1' }))
    const { suggestions } = (await asked.json()) as { suggestions: { id: string }[] }

    const response = await handle(
      browserRequest({ action: 'confirm-suggestion', suggestionId: suggestions[0]?.id ?? '', by: 'the tester' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.run.runId).toBeDefined()
    expect(calls).toHaveLength(1)
    expect(calls[0]?.by).toBe('the tester')
  })
})
