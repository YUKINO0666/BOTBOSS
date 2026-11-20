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
import { findLead, findLook, LOOKS } from '@/domain/campaign/leads'
import { shopStateBefore } from '@/domain/campaign/shop-state'
import { localScope } from '@/domain/people/scope'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { persistRun } from '@/runner/orchestrator/persist-run'
import { clearPendingPlans } from '@/runner/orchestrator/pending-plans'
import { clearRunRecords } from '@/runner/orchestrator/run-records'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The quick look (M10-T1, D-125).
 *
 * A look was on sale in the market with a price and **no way to buy it**:
 * the market showed five things that looked like goods, and pressing one did
 * nothing. That was the PM's own finding, written up in `docs/GAME.md` §7.8
 * and fixed here.
 *
 * **What a look is** — a two-action peek that **claims nothing**. It walks
 * the real shop, so it is approved by a person like any other plan (D-035);
 * but it has no check, so it can never break a shield and can never become a
 * finding; and it enters **no raid**, so the raid it looks at is not entered
 * and gives up no clue.
 *
 * **The rules proved here** — each one a guard that can be broken on purpose:
 *
 * - the two catalogues answer for themselves and never for each other;
 * - a look is priced, reserved from the pool, and **nothing runs** until a
 *   person approves it;
 * - the row that records a look names **the look** and not a lead;
 * - a look enters no raid, and a raid it only peeked at gives up no clue;
 * - a look never wipes the shop — a two-action peek that emptied the basket
 *   would cost more than it says.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'

/** The scope these tests hunt through (M8-T2) — the local operator's. */
const scope = localScope('local')

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-look-'))
  db = openDatabase(path.join(root, 'arena.db'))
  clearPendingPlans()
  clearRunRecords()
  // The run's row names the mission it walked, and the database holds a
  // foreign key to it — so the mission is there before the row is written.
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

/** The look the market sells for the price raid. */
const LOOK_ID = 'look-price-summary'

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
  })
}

/**
 * A market that **writes the run down**, so the row can be read back.
 *
 * **The row is the point** (D-125): a look is recorded apart from a probe, so
 * the test reads the row the arena would read.
 */
function aMarketThatWritesDown(campaigns: CampaignService): LeadMarket {
  return new LeadMarket({
    target: DEMO_TARGET,
    campaigns,
    now: () => 1_700_000_000_000,
    runId: () => 'run-1',
    execute: async (input) => aRun({ runId: input.runId, actionsUsed: input.plan.steps.length }),
    // **The real writer**, against this test's own database — so the row the
    // test reads back is the row the arena writes (D-125).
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

describe('the two catalogues', () => {
  it('answers for a look, and not for a probe', () => {
    // Mutation: the lookup answering for the other kind makes this red — a
    // market that sold a probe when the player asked for a look would be
    // selling something else than what was asked for.
    expect(findLook(LOOK_ID)?.id).toBe(LOOK_ID)
    expect(findLook('price-one-line-total')).toBeUndefined()
    expect(findLead(LOOK_ID)).toBeUndefined()
    expect(findLead('price-one-line-total')?.id).toBe('price-one-line-total')
  })

  it('sells five looks, one for each raid', () => {
    expect(LOOKS).toHaveLength(5)
  })
})

describe('the market, and the quick look', () => {
  it('shows the look, its price and what is left — and nothing runs', () => {
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const outcome = market.prepareLook(LOOK_ID, scope)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.item.kind).toBe('look')
    expect(outcome.item.id).toBe(LOOK_ID)
    expect(outcome.cost).toBe(2)
    expect(outcome.remainingAfter).toBe(148)
    // **A look claims nothing** — so it can never break a shield and can
    // never become a finding.
    expect(outcome.prepared.checks).toHaveLength(0)
  })

  it('refuses a look it does not sell', () => {
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const outcome = market.prepareLook('no-such-look', scope)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.code).toBe('UNKNOWN_LOOK')
  })

  it('refuses to sell a look when there is no hunt', () => {
    const market = aMarket(new CampaignService({ db }))

    const outcome = market.prepareLook(LOOK_ID, scope)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.code).toBe('NO_CAMPAIGN')
  })

  it('refuses a look the pool cannot pay for, and says how much is left', () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    campaigns.claim(149, scope, campaign)
    const market = aMarket(campaigns)

    const outcome = market.prepareLook(LOOK_ID, scope)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.code).toBe('POOL_EMPTY')
    expect(outcome.ok === false && outcome.reason).toBe(
      'this needs 2 actions and the campaign has 1 left',
    )
  })

  it('runs the look when a person approves it, and charges the pool two actions', async () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const prepared = market.prepareLook(LOOK_ID, scope)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await market.confirm(prepared.prepared.id, 'the player', scope)

    expect(confirmed.ok).toBe(true)
    const after = campaigns.find(campaign.id, scope) as never
    expect(campaigns.pool(scope, after)).toEqual({
      total: 150,
      spent: 2,
      reserved: 0,
      remaining: 148,
    })
  })

  it('refuses an approval that names nobody', async () => {
    // Mutation: the `by` gate being dropped makes this red — a look walks
    // the real shop, so an approval with nobody on it is not one.
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarket(campaigns)

    const prepared = market.prepareLook(LOOK_ID, scope)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await market.confirm(prepared.prepared.id, '   ', scope)

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('NO_NAME')
  })

  it('writes the row down with the look, and with no lead', async () => {
    // Mutation: the row naming a lead instead of the look makes this red — a
    // column named `lead_id` holding a look's id would be a label that lies.
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    const market = aMarketThatWritesDown(campaigns)

    const prepared = market.prepareLook(LOOK_ID, scope)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    await market.confirm(prepared.prepared.id, 'the player', scope)

    const row = findRun(db, 'run-1', scope)
    expect(row?.lookId).toBe(LOOK_ID)
    expect(row?.leadId).toBeUndefined()
  })
})

describe('a look enters no raid', () => {
  it('leaves the raid it looked at unentered, and gives up no clue', async () => {
    // Mutation: the shield counting a look as one of its own runs makes this
    // red — a raid that was only peeked at has not been entered, and must not
    // hand over its clue for two actions.
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    const market = aMarketThatWritesDown(campaigns)

    const prepared = market.prepareLook(LOOK_ID, scope)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return
    await market.confirm(prepared.prepared.id, 'the player', scope)

    const state = campaigns.state(scope, campaign.id)
    const shield = state?.shields.find((candidate) => candidate.raidId === 'm1-price-check')
    expect(shield?.started).toBe(false)
    expect(shield?.runs).toBe(0)
    expect(state?.clues).toEqual([])
    expect(state?.untouched).toContain('m1-price-check')
  })

  it('names the look in the wave, and names no raid', async () => {
    // Mutation: the wave naming the raid instead of the look makes this red
    // — the raid was never entered, and a reader must see that at once.
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    const market = aMarketThatWritesDown(campaigns)

    const prepared = market.prepareLook(LOOK_ID, scope)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return
    await market.confirm(prepared.prepared.id, 'the player', scope)

    const wave = campaigns.state(scope, campaign.id)?.waves[0]
    expect(wave?.lookId).toBe(LOOK_ID)
    expect(wave?.raidId).toBeUndefined()
  })

  it('never wipes the shop', () => {
    // Mutation: the look wiping the shop makes this red — a two-action peek
    // that emptied the basket would cost more than it says.
    const decision = shopStateBefore({
      raidId: 'm1-price-check',
      raidHasRunBefore: false,
      isReverify: false,
      isLook: true,
    })

    expect(decision.reset).toBe(false)
  })

  it('does not wipe the shop when it runs', async () => {
    // Mutation: the market passing the look as an ordinary wave makes this
    // red — the policy is pure, but the market has to ask it the right
    // question.
    const campaigns = new CampaignService({ db })
    campaigns.start('the hunt', scope)
    let wiped = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      now: () => 1_700_000_000_000,
      runId: () => 'run-1',
      execute: async (input) => aRun({ runId: input.runId }),
      resetShop: async () => {
        wiped += 1
        return { ok: true as const }
      },
    })

    const prepared = market.prepareLook(LOOK_ID, scope)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return
    await market.confirm(prepared.prepared.id, 'the player', scope)

    expect(wiped).toBe(0)
  })
})

describe('the browser, and the quick look', () => {
  it('gives the look a button, so it can be bought at all', () => {
    // Mutation: the button being taken away makes this red — a market that
    // shows a price and nothing to buy it with is the defect this task
    // fixes.
    const source = readFileSync(
      fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url)),
      'utf-8',
    )

    expect(source).toContain('data-testid={`look-buy-${look.id}`}')
    // **And the click is the one-click peek** (M10-T8, GAME.md §8 ข้อ G) —
    // a look is peeked at in one click ✅ ✅, and a probe is bought ✅ ✅.
    // The button that is **taken away** makes this red ✅ ✅, and so does
    // the click that stops asking for the peek ✅ ✅.
    expect(source).toContain('onPeek(look.id)')
    expect(source).toContain("action: 'peek-run'")
  })
})

describe('the route, and the quick look', () => {
  it('peeks at the look, and runs nothing', async () => {
    const campaigns = new CampaignService({ db, now: () => 1_700_000_000_000 })
    const calls: unknown[] = []
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      now: () => 1_700_000_000_000,
      execute: async (input) => {
        calls.push(input)
        return aRun({ runId: input.runId })
      },
    })
    const handle = createCampaignsHandler(campaigns, market)

    await handle(browserRequest({ action: 'start', name: 'the hunt' }))
    const response = await handle(browserRequest({ action: 'peek', lookId: LOOK_ID }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.item.kind).toBe('look')
    expect(body.item.id).toBe(LOOK_ID)
    expect(body.cost).toBe(2)
    expect(body.prepared).toBeDefined()
    // **Nothing runs** — the plan comes back to be looked at first.
    expect(calls).toHaveLength(0)
  })

  it('refuses a peek request that carries a field nobody asked for', async () => {
    // Mutation: the strict body being dropped makes this red — nothing may
    // ride along with an otherwise-valid request.
    const campaigns = new CampaignService({ db, now: () => 1_700_000_000_000 })
    const market = aMarket(campaigns)
    const handle = createCampaignsHandler(campaigns, market)

    const response = await handle(
      browserRequest({ action: 'peek', lookId: LOOK_ID, leadId: 'price-one-line-total' }),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('leadId')
  })

  it('refuses a peek request that does not say which look it wants', async () => {
    const campaigns = new CampaignService({ db, now: () => 1_700_000_000_000 })
    const market = aMarket(campaigns)
    const handle = createCampaignsHandler(campaigns, market)

    const response = await handle(browserRequest({ action: 'peek' }))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.ok).toBe(false)
  })
})
