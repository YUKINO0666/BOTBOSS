import { beforeEach, describe, expect, it } from 'vitest'

import { createCampaignsHandler } from '@/app/api/campaigns/route'
import { createRunsHandler } from '@/app/api/runs/route'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { ArenaSuggestions, clearPendingSuggestions } from '@/runner/orchestrator/arena-suggestions'
import { ArenaRuns, clearPendingPlans } from '@/runner/orchestrator/arena-runs'
import { clearRunRecords } from '@/runner/orchestrator/run-records'
import { DEMO_TARGET } from '@/runner/target/target-url'
import type { ResolvedPerson } from '@/runner/http/person'

/**
 * The door in front of the routes that change something (M8-T1, D-071).
 *
 * On loopback the machine **is** the perimeter, so anybody at the machine is
 * the operator and no login is asked for. In the room the machine is not the
 * perimeter, so a request that carries no signed session belongs to **nobody**
 * — and a route that drives a browser against the player's shop, or that wipes
 * that shop, must not act for nobody.
 *
 * The **caller** is injected, so a test can hand in a caller that is nobody
 * and watch the route refuse, and hand in a caller that is somebody and watch
 * the route carry on.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3066'

/** A request shaped the way a browser sends it. */
function browserRequest(body: unknown): Request {
  return new Request('http://localhost/api/runs', {
    method: 'POST',
    headers: {
      origin: ARENA_ORIGIN,
      host: '127.0.0.1:3066',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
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

/** A person who is signed in. */
const somebody: ResolvedPerson = { id: 'person-1', name: 'Ada', isLocal: false }

/** Nobody at all. */
const nobody = (): ResolvedPerson | null => null

beforeEach(() => {
  clearPendingPlans()
  clearPendingSuggestions()
  clearRunRecords()
})

describe('the run route', () => {
  it('refuses a request from nobody', async () => {
    const { arena, calls } = fakeArena()
    const handle = createRunsHandler(arena, suggestions, nobody)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }),
    )
    const body = (await response.json()) as { ok: boolean; reason: string }

    expect(response.status).toBe(401)
    expect(body.ok).toBe(false)
    expect(body.reason).toBe('sign in first')
    // And nothing was started.
    expect(calls).toHaveLength(0)
  })

  it('lets a person through', async () => {
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions, () => somebody)

    const response = await handle(
      browserRequest({ action: 'prepare', missionId: 'm1-price-check' }),
    )

    expect(response.status).toBe(200)
  })

  it('checks the door before it looks at the body', async () => {
    // A body nobody wrote and a body that is not even JSON are both refused —
    // but the door is checked first, so the reason is the door's.
    const { arena } = fakeArena()
    const handle = createRunsHandler(arena, suggestions, nobody)

    const response = await handle(browserRequest({ action: 'destroy' }))
    const body = (await response.json()) as { reason: string }

    expect(response.status).toBe(401)
    expect(body.reason).toBe('sign in first')
  })
})

describe('the campaign route', () => {
  it('refuses a request from nobody', async () => {
    // The hunt buys probes and spends a shared pool of actions; nobody buys
    // a probe.
    const service = {
      start: () => {
        throw new Error('the route must not reach the campaign')
      },
    } as unknown as Parameters<typeof createCampaignsHandler>[0]
    const market = {} as unknown as Parameters<typeof createCampaignsHandler>[1]

    const handle = createCampaignsHandler(service, market, nobody)

    const response = await handle(browserRequest({ action: 'start', name: 'the first hunt' }))
    const body = (await response.json()) as { ok: boolean; reason: string }

    expect(response.status).toBe(401)
    expect(body.reason).toBe('sign in first')
  })
})
