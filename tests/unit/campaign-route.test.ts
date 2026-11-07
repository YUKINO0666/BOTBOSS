import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createCampaignsHandler } from '../../src/app/api/campaigns/route'
import { openDatabase, type Db } from '@/db/database'
import { saveChecks } from '@/db/repositories/checks'
import { saveMission } from '@/db/repositories/missions'
import { saveBugReport } from '@/db/repositories/reports'
import { saveRun } from '@/db/repositories/runs'
import { findLead } from '@/domain/campaign/leads'
import { localScope } from '@/domain/people/scope'
import { replanForCheck } from '@/domain/plans/check-replans'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { clearPendingPlans } from '@/runner/orchestrator/pending-plans'
import { clearRunRecords } from '@/runner/orchestrator/run-records'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The campaign route: who may call it, what it accepts, what it refuses.
 *
 * The route does four things and the order is the design:
 *
 * 1. **It checks who is asking.** The same guard the reset route and the
 *    runs route use — the arena must be addressed as a loopback host, and the
 *    request must come from the arena's own page.
 * 2. **It understands the body.** `start`, `buy`, `confirm` and `reverify`.
 *    Anything else is refused, and so is a request that carries a field
 *    nobody asked for — nothing rides along with an otherwise-valid request.
 * 3. **It shows the probe before it runs it.** A `buy` returns the plan as
 *    the player will see it, and **nothing runs** until a `confirm` names the
 *    plan it approves (D-035).
 * 4. **It never shows the answer key.** The market says what a probe looks
 *    at; it never says which defect the probe is aimed at (D-023 rule 3).
 *
 * The market's executor is injected, so this file never opens a browser.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-campaign-route-'))
  db = openDatabase(path.join(root, 'arena.db'))
  clearPendingPlans()
  clearRunRecords()
})

afterEach(async () => {
  db.close()
  clearPendingPlans()
  clearRunRecords()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

/**
 * A request shaped the way a browser sends it.
 *
 * The URL is the shape Next.js builds from the path alone — no host, no port.
 * The route compares the `Origin` header with the `Host` header, never
 * `request.url`; see `src/runner/http/same-origin.ts` for why that
 * distinction is load-bearing.
 */
function browserRequest(
  body: unknown,
  options: { origin?: string | null; host?: string; secFetchSite?: string } = {},
): Request {
  const headers = new Headers()
  if (options.origin !== null) headers.set('origin', options.origin ?? ARENA_ORIGIN)
  headers.set('host', options.host ?? '127.0.0.1:3025')
  if (options.secFetchSite) headers.set('sec-fetch-site', options.secFetchSite)

  return new Request('http://localhost/api/campaigns', {
    method: 'POST',
    headers: { ...Object.fromEntries(headers.entries()), 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

/** A run that found nothing. */
function aRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    elapsedMs: 1_000,
    actionsUsed: 7,
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    stop: { reason: 'plan_complete', detail: 'the plan ran to the end' },
    outcomes: [],
    verification: { outcome: 'no_finding', summary: 'nothing was found', checks: [] },
    evidence: {
      plan: { saved: false },
      verification: { saved: false },
      logged: 0,
      refused: 0,
      items: [],
    },
    plannerMode: 'scripted',
    ...overrides,
  } as unknown as OrchestratedRun
}

/** The route, over a temporary database and a runner that never opens a browser. */
function aHandler(): {
  handle: (request: Request) => Promise<Response>
  calls: unknown[]
} {
  const campaigns = new CampaignService({ db, now: () => 1_700_000_000_000 })
  const calls: unknown[] = []
  const market = new LeadMarket({
    target: DEMO_TARGET,
    campaigns,
    now: () => 1_700_000_000_000,
    runId: () => 'run-1',
    execute: async (input) => {
      calls.push(input)
      return aRun({ runId: input.runId, actionsUsed: input.plan.steps.length })
    },
  })

  return { handle: createCampaignsHandler(campaigns, market), calls }
}

describe('POST /api/campaigns — who may call it', () => {
  it('refuses a request from another site', async () => {
    const { handle, calls } = aHandler()

    const response = await handle(
      browserRequest({ action: 'start', name: 'the hunt' }, {
        origin: 'http://somewhere-else.example',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses a request addressed to somewhere that is not this machine', async () => {
    const { handle, calls } = aHandler()

    const response = await handle(
      browserRequest({ action: 'start', name: 'the hunt' }, {
        origin: 'http://10.0.0.5:3025',
        host: '10.0.0.5:3025',
      }),
    )

    expect(response.status).toBe(403)
    expect(calls).toHaveLength(0)
  })

  it('refuses a request with no Origin header', async () => {
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'start', name: 'the hunt' }, { origin: null }),
    )

    expect(response.status).toBe(403)
  })

  it('refuses a cross-site request even when its Origin looks right', async () => {
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'start', name: 'the hunt' }, { secFetchSite: 'cross-site' }),
    )

    expect(response.status).toBe(403)
  })

  it('accepts a request from the arena\'s own page', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    expect(response.status).toBe(200)
  })
})

describe('POST /api/campaigns — what it accepts', () => {
  it('refuses a body that is not JSON', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest('not json at all'))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toBe('the request body was not JSON')
  })

  it('refuses an action nobody wrote', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'buy-everything' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('this route knows only')
  })

  it('refuses a request that carries a field nobody asked for', async () => {
    // The rule every action schema in this project follows: nothing rides
    // along with an otherwise-valid request.
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'start', name: 'the hunt', budget: 1000 }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('budget')
  })

  it('refuses a start request that does not say what the hunt is called', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'start' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say what the hunt is called')
  })

  it('refuses a buy request that does not say which probe it wants', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'buy' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which probe it wants')
  })

  it('refuses a confirm request whose approver is not a name', async () => {
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'confirm', planId: 'plan-1', by: 42 }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say who approves the probe')
  })

  it('refuses a reverify request that does not say which check it wants proved', async () => {
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'reverify', runId: 'run-1', by: 'the player' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which check it wants proved')
  })

  it('refuses a check number that is not a whole number', async () => {
    // Mutation: the `Number.isInteger` half of the check-number gate being
    // dropped makes this red — a check is counted from zero, and a check
    // number of 1.5 names nothing.
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'reverify', runId: 'run-1', checkIndex: 1.5, by: 'the player' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which check it wants proved')
  })

  it('refuses a check number that is not one', async () => {
    // Mutation: the `checkIndex < 0` half of the check-number gate being
    // dropped makes this red — a check is counted from zero, so a negative
    // number names nothing.
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'reverify', runId: 'run-1', checkIndex: -1, by: 'the player' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which check it wants proved')
  })
})

describe('POST /api/campaigns — what it does', () => {
  it('starts a hunt, and answers with the hunt', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'start', name: 'the first hunt' }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.campaign.name).toBe('the first hunt')
    expect(body.campaign.budget).toEqual({
      total: 150,
      spent: 0,
      reserved: 0,
      remaining: 150,
    })
    expect(body.campaign.boss).toEqual({ shields: 5, broken: 0 })
  })

  it('shows a probe with its price, and runs nothing', async () => {
    // The plan-confirm gate: a probe is shown before it runs (D-035).
    const { handle, calls } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    const response = await handle(browserRequest({ action: 'buy', leadId: 'price-one-line-total' }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.cost).toBe(7)
    expect(body.remainingAfter).toBe(143)
    expect(body.prepared.steps).toHaveLength(7)
    // Nothing ran.
    expect(calls).toHaveLength(0)
  })

  it('never shows which defect a probe is aimed at', async () => {
    const { handle } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    const response = await handle(browserRequest({ action: 'buy', leadId: 'price-one-line-total' }))
    const body = await response.json()

    expect(JSON.stringify(body)).not.toContain('cart-total-omits-shipping')
  })

  it('refuses a probe the market does not sell, and says so', async () => {
    const { handle } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    const response = await handle(browserRequest({ action: 'buy', leadId: 'no-such-probe' }))
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('UNKNOWN_LEAD')
  })

  it('refuses to sell anything when there is no hunt', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'buy', leadId: 'price-one-line-total' }))
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('NO_CAMPAIGN')
  })

  it('runs the probe when the player approves the plan it was shown', async () => {
    const { handle, calls } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    const bought = await (
      await handle(browserRequest({ action: 'buy', leadId: 'price-one-line-total' }))
    ).json()

    const response = await handle(
      browserRequest({ action: 'confirm', planId: bought.prepared.id, by: 'the player' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(calls).toHaveLength(1)
    // The run may not spend more than the probe costs.
    const call = calls[0] as { budget?: { maxActions: number } }
    expect(call.budget?.maxActions).toBe(7)
    // And the pool is charged with what the run spent.
    expect(body.campaign.budget.spent).toBe(7)
    expect(body.campaign.budget.remaining).toBe(143)
  })

  it('refuses an approval that names a plan the server never issued', async () => {
    const { handle, calls } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    const response = await handle(
      browserRequest({ action: 'confirm', planId: 'plan-nope', by: 'the player' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('UNKNOWN_PLAN')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval that names nobody', async () => {
    const { handle, calls } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))
    const bought = await (
      await handle(browserRequest({ action: 'buy', leadId: 'price-one-line-total' }))
    ).json()

    const response = await handle(
      browserRequest({ action: 'confirm', planId: bought.prepared.id, by: '   ' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('NO_NAME')
    expect(calls).toHaveLength(0)
    // And the pool is whole: nothing was claimed for a run that never began.
    expect(body.campaign).toBeUndefined()
  })

  it('refuses to prove again a run that is not there', async () => {
    const { handle, calls } = aHandler()
    await handle(browserRequest({ action: 'start', name: 'the hunt' }))

    const response = await handle(
      browserRequest({ action: 'reverify', runId: 'run-nope', checkIndex: 0, by: 'the player' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('UNKNOWN_PLAN')
    expect(calls).toHaveLength(0)
  })
})

// --- the review -------------------------------------------------------------

/**
 * The review, at the route's edge (M4-T4).
 *
 * The route's job here is small and important: it understands a decision —
 * *"this suspicion is confirmed"* or *"this is not a bug"* — and hands it to
 * the market, which judges it. The route may not decide anything itself: it
 * parses, it guards, and it answers with the judge's own code.
 */

/** The probe the review's fixtures use: one value check, at the end. */
const LEAD_ID = 'inventory-oversell-refused-by-quantity'

/** The mission that probe walks. */
const MISSION_ID = 'm1-invisible-inventory'

/**
 * How long the proof's plan is.
 *
 * A re-verification runs the prefix of the probe's plan that reaches its
 * check, so the proof's budget is that prefix's length — the fact
 * `check-replans.test.ts` proves. Here it is the shape the proof search
 * looks for.
 */
const PROOF_STEPS = (() => {
  const lead = findLead(LEAD_ID)
  if (lead === undefined) throw new Error('the catalogue lost a probe the review needs')
  const replanned = replanForCheck(lead.build(DEMO_TARGET), 0)
  if (!replanned.ok) throw new Error('the probe cannot be re-planned')
  return replanned.steps
})()

/**
 * A hunt with a finding, and — when asked for — the proof of it.
 *
 * The finding is a **value** check, so it is a suspected defect waiting for a
 * person, which is the only kind of finding a person may decide about.
 */
function aHuntUnderReview(options: { proved?: boolean } = {}): {
  handle: (request: Request) => Promise<Response>
} {
  const campaigns = new CampaignService({ db, now: () => 1_700_000_000_000 })
  const market = new LeadMarket({
    target: DEMO_TARGET,
    campaigns,
    now: () => 1_700_000_000_000,
  })
  const campaign = campaigns.start('the hunt', localScope('local'))

  saveMission(db, {
    id: MISSION_ID,
    title: 'The invisible inventory',
    description: 'the shop says it has four',
    objective: 'find what the shop hides',
    targetType: 'web',
    difficulty: 'medium',
    createdAt: 1_700_000_000_000,
  })

  saveRun(db, {
    id: 'run-1',
    missionId: MISSION_ID,
    campaignId: campaign.id,
    leadId: LEAD_ID,
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    actionCount: 6,
    resultSummary: 'the shop refused the fifth coffee',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: 6,
    elapsedMs: 1_000,
    confirmedBy: 'the tester',
  })
  saveChecks(db, [
    {
      id: 'check-1',
      runId: 'run-1',
      index: 1,
      kind: 'element_present',
      strength: 'value',
      verdict: 'fail',
      reason: 'the page did not say the order was refused',
      evidenceCount: 1,
    },
  ])
  saveBugReport(db, {
    id: 'report-1',
    runId: 'run-1',
    title: 'The shop did not refuse the fifth coffee',
    description: 'the page did not say the order was refused',
    severity: 'medium',
    confidence: 0.4,
    verificationStatus: 'needs_review',
    reproductionSteps: [],
    expectedBehavior: 'the page says the order was refused',
    actualBehavior: 'the page did not say the order was refused',
    evidenceIds: [],
    createdAt: 1_700_000_001_000,
  })

  if (options.proved === true) {
    saveRun(db, {
      id: 'run-2',
      missionId: MISSION_ID,
      campaignId: campaign.id,
      leadId: LEAD_ID,
      parentRunId: 'run-1',
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_002_000,
      actionCount: PROOF_STEPS,
      resultSummary: 'the shop refused the fifth coffee again',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: PROOF_STEPS,
      elapsedMs: 900,
      confirmedBy: 'the witness',
    })
    saveChecks(db, [
      {
        id: 'check-2',
        runId: 'run-2',
        index: 1,
        kind: 'element_present',
        strength: 'value',
        verdict: 'fail',
        reason: 'the page did not say the order was refused',
        evidenceCount: 1,
      },
    ])
  }

  return { handle: createCampaignsHandler(campaigns, market) }
}

describe('POST /api/campaigns — the review', () => {
  it('refuses a decision that does not say who is deciding', async () => {
    // Mutation: the `by` gate being dropped makes this red — a decision with
    // nobody on it is not one.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({ action: 'accept', runId: 'run-1', checkIndex: 0, by: 42 }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say who approves the proof')
  })

  it('refuses a decision that does not say which check it is about', async () => {
    // Mutation: the check-index gate being dropped makes this red.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({ action: 'accept', runId: 'run-1', by: 'the witness' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which check it wants proved')
  })

  it('refuses a decision about a run that is not there', async () => {
    // Mutation: the unknown-finding gate being dropped makes this red.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({ action: 'accept', runId: 'run-nope', checkIndex: 0, by: 'the witness' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('UNKNOWN_FINDING')
  })

  it('refuses to confirm a suspicion that has not been proved again', async () => {
    // Mutation: the NO_PROOF gate being dropped makes this red — the whole
    // point of the review (spec §5.F).
    const { handle } = aHuntUnderReview()

    const response = await handle(
      browserRequest({ action: 'accept', runId: 'run-1', checkIndex: 0, by: 'the witness' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('NO_PROOF')
  })

  it('confirms a suspicion that has been proved again', async () => {
    // Mutation: the decision not being written makes this red.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({ action: 'accept', runId: 'run-1', checkIndex: 0, by: 'the witness' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.status).toBe('verified')
  })

  it('records a rejection when the person who approved the run says so', async () => {
    // Mutation: the rejection path being dropped makes this red — saying "this
    // is not a bug" is the safe direction and has to work.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({ action: 'reject', runId: 'run-1', checkIndex: 0, by: 'the tester' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.status).toBe('rejected')
  })

  it('refuses a rejection from somebody who did not approve the run', async () => {
    // Mutation: the name comparison being dropped makes this red — a person
    // cannot speak for a run they did not approve.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({ action: 'reject', runId: 'run-1', checkIndex: 0, by: 'somebody else' }),
    )
    const body = await response.json()

    expect(response.status).toBe(422)
    expect(body.code).toBe('NOT_THE_APPROVER')
  })

  it('refuses a request that carries a field nobody asked for', async () => {
    // The rule every action schema in this project follows.
    const { handle } = aHuntUnderReview({ proved: true })

    const response = await handle(
      browserRequest({
        action: 'accept',
        runId: 'run-1',
        checkIndex: 0,
        by: 'the witness',
        verdict: 'fail',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toContain('verdict')
  })
})
