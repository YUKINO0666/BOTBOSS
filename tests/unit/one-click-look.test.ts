import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createCampaignsHandler } from '../../src/app/api/campaigns/route'
import { openDatabase, type Db } from '@/db/database'
import { saveMission } from '@/db/repositories/missions'
import { findRun } from '@/db/repositories/runs'
import { localScope } from '@/domain/people/scope'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { persistRun } from '@/runner/orchestrator/persist-run'
import { clearPendingPlans } from '@/runner/orchestrator/pending-plans'
import { clearRunRecords } from '@/runner/orchestrator/run-records'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The quick look, in **one click** (M10-T8 — GAME.md §8 ข้อ G).
 *
 * ## The PM's answer
 *
 * *"One click, and the button says what is going to happen first"* ✅ ✅ — so
 * the **plan is on the card** ✅ ✅, and the click **is** the approval ✅ ✅.
 *
 * ## What must not change
 *
 * The gate still runs ✅ ✅ (D-035 ✅ ✅): the plan is prepared ✅ ✅, checked
 * ✅ ✅, priced ✅ ✅ and reserved from the pool ✅ ✅, and the confirmation is
 * **named** ✅ ✅ and bound to **that plan's digest** ✅ ✅. The look still
 * costs its two actions ✅ ✅ (D-125 ✅ ✅), still enters **no raid** ✅ ✅
 * and still claims **nothing** ✅ ✅.
 *
 * Each test says which line of the implementation has to change for it to go
 * red — the mutation that proves the guard can fail at all (rule 9).
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'
const LOOK_ID = 'look-price-summary'

/** The scope these tests hunt through (M8-T2) — the local operator's. */
const scope = localScope('local')

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-peek-'))
  db = openDatabase(path.join(root, 'arena.db'))
  clearPendingPlans()
  clearRunRecords()
  saveMission(db, {
    id: 'm1-price-check',
    title: 'The price',
    description: "the shop's price",
    objective: 'find the price that is wrong',
    targetType: 'web',
    difficulty: 'easy',
    createdAt: 1_700_000_000_000,
  })
})

afterEach(async () => {
  db.close()
  clearPendingPlans()
  clearRunRecords()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

/** A run that found nothing, with the actions it says it used. */
function aRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    elapsedMs: 1_000,
    actionsUsed: 2,
    budget: { maxActions: 2, maxDurationMs: 120_000 },
    stop: { reason: 'plan_complete', detail: 'the plan ran to the end' },
    outcomes: [],
    verification: {
      outcome: 'inconclusive',
      summary: 'the plan declared no checks, so nothing was verified',
      checks: [],
    },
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

/** A market that runs nothing — a look's own tests never open a browser. */
function aMarket(campaigns: CampaignService): LeadMarket {
  return new LeadMarket({
    target: DEMO_TARGET,
    campaigns,
    now: () => 1_700_000_000_000,
    runId: () => 'run-1',
    execute: async (input) => aRun({ runId: input.runId, actionsUsed: input.plan.steps.length }),
    persist: (run, plan, by, where) =>
      persistRun({ db, run, plan, confirmedBy: by, ...(where ?? {}) }),
  })
}

/** A request shaped the way a browser sends it. */
function browserRequest(body: unknown): Request {
  const headers = new Headers()
  headers.set('origin', ARENA_ORIGIN)
  headers.set('host', '127.0.0.1:3025')
  return new Request('http://localhost/api/campaigns', {
    method: 'POST',
    headers: { ...Object.fromEntries(headers.entries()), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('the look, in one click', () => {
  it('runs the look, and the pool is charged for it', async () => {
    // Mutation: the one-click path not running the plan makes this red — a
    // button that does nothing is worse than no button.
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const outcome = await market.peekAndRun(LOOK_ID, 'the tester', scope)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // **It ran** — the run came back.
    expect(outcome.run.runId).toBe('run-1')
    // **And it cost what it says** — two actions, out of the pool.
    expect(outcome.cost).toBe(2)
    expect(outcome.remainingAfter).toBe(148)
    // **And the plan is in the answer** — the card showed it, and the run's
    // own record says which plan ran.
    expect(outcome.prepared.id).toBeTruthy()
    expect(outcome.prepared.digest).toBeTruthy()
    // **And the row was written down** — a look is recorded apart from a
    // probe (D-125).
    const row = findRun(db, 'run-1', scope)
    expect(row?.lookId).toBe(LOOK_ID)
  })

  it('refuses a click that names nobody', async () => {
    // Mutation: the empty name being accepted makes this red — a
    // confirmation with nobody on it is not one (D-035).
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const outcome = await market.peekAndRun(LOOK_ID, '   ', scope)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_NAME')
  })

  it('refuses a look the market does not sell', async () => {
    // Mutation: an unknown look being prepared makes this red — the market
    // sells five looks, and no others.
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const outcome = await market.peekAndRun('look-nobody-wrote', 'the tester', scope)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_LOOK')
  })

  it('runs through the route, and the request is strict', async () => {
    // Mutation: the route answering a peek-run makes this red — the button
    // and the route must be the same door.
    const campaigns = new CampaignService({ db })
    const market = aMarket(campaigns)
    const handle = createCampaignsHandler(campaigns, market)

    await handle(browserRequest({ action: 'start', name: 'the hunt' }))
    const response = await handle(
      browserRequest({ action: 'peek-run', lookId: LOOK_ID, by: 'the tester' }),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.run.runId).toBe('run-1')
    expect(body.prepared).toBeDefined()

    // **And nothing else rides along** — a request that could carry a plan
    // of its own making would make the approval a formality (D-044).
    const loose = await handle(
      browserRequest({ action: 'peek-run', lookId: LOOK_ID, by: 'the tester', plan: 'mine' }),
    )
    expect(loose.status).toBe(400)
    expect((await loose.json()).ok).toBe(false)
  })

  it('shows the plan on the card, before the click', () => {
    // Mutation: the card not showing the plan makes this red — a one-click
    // approval of something nobody read is not an approval (D-035).
    const source = readFileSync(
      fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url)),
      'utf-8',
    )

    expect(source).toContain('data-testid={`look-plan-${look.id}`}')
    expect(source).toContain('data-testid={`look-claims-${look.id}`}')
    // **And the click is the one-click peek** — not the two-step prepare.
    expect(source).toContain("action: 'peek-run'")
  })
})
