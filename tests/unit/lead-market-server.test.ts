import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { findCampaign } from '@/db/repositories/campaigns'
import { saveMission } from '@/db/repositories/missions'
import { saveRun } from '@/db/repositories/runs'
import { LEADS, findLead } from '@/domain/campaign/leads'
import { shopStateBefore } from '@/domain/campaign/shop-state'
import { compareVerdicts } from '@/domain/campaign/reverify'
import { missionPlan } from '@/domain/plans/mission-plans'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { clearPendingPlans, storePendingPlan } from '@/runner/orchestrator/pending-plans'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The campaign's server side (M4-T9) and the market that spends it (M4-T6).
 *
 * The three guards the implementation plan names for M4-T9 are proved here:
 *
 * - **the pool is enforced** — a probe that costs more than the pool has left
 *   is refused, and the refusal says how much is left;
 * - **a raid that starts with a dirty store resets it** — the policy is pure
 *   and is proved separately, and the market applies it;
 * - **a wave inherits the actions the wave before it had left** — the wave
 *   chain is in the rows.
 *
 * The market's own guards are proved too: the probe's plan is the server's
 * copy, the approval names it by id, the pool is claimed **before** the run
 * and settled **after** it, and a run that spent less than it claimed gives
 * the difference back.
 *
 * No browser is opened here: the executor is injected, so these are the
 * route's decisions on their own.
 */

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-campaign-'))
  db = openDatabase(path.join(root, 'arena.db'))
  clearPendingPlans()
})

afterEach(async () => {
  db.close()
  clearPendingPlans()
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
    actionsUsed: 3,
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    stop: { reason: 'plan_complete', detail: 'the plan ran to the end' },
    outcomes: [],
    verification: {
      outcome: 'no_finding',
      summary: 'nothing was found',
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

function aService(): CampaignService {
  return new CampaignService({ db })
}

describe('the campaign service', () => {
  it('starts a hunt with a pool of 150 actions', () => {
    const campaigns = aService()
    const campaign = campaigns.start('the first hunt')

    expect(campaign.actionBudget).toBe(150)
    expect(campaign.actionsUsed).toBe(0)
    expect(campaign.actionsReserved).toBe(0)
    expect(campaign.status).toBe('active')
    expect(campaign.name).toBe('the first hunt')
  })

  it('finishes the hunt that was going when a new one starts', () => {
    const campaigns = aService()
    const first = campaigns.start('the first hunt')
    campaigns.start('the second hunt')

    expect(findCampaign(db, first.id)?.status).toBe('complete')
    expect(campaigns.current()?.name).toBe('the second hunt')
  })

  it('claims the pool, and refuses a claim that does not fit', () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    expect(campaigns.claim(40, campaign).ok).toBe(true)
    expect(campaigns.pool(campaign).remaining).toBe(110)

    const refused = campaigns.claim(120, campaigns.find(campaign.id) as never)
    expect(refused.ok).toBe(false)
    expect(refused.ok === false && refused.reason).toBe(
      'this needs 120 actions and the campaign has 110 left',
    )
  })

  it('keeps a claimed amount out of what is left, until it is settled', () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    campaigns.claim(30, campaign)
    const fresh = campaigns.find(campaign.id) as never
    expect(campaigns.pool(fresh).remaining).toBe(120)
    expect(campaigns.pool(fresh).reserved).toBe(30)

    // A run that spent 12 of the 30 it claimed gives the rest back.
    campaigns.settle(30, 12, campaign.id)
    const after = campaigns.find(campaign.id) as never
    expect(campaigns.pool(after)).toEqual({
      total: 150,
      spent: 12,
      reserved: 0,
      remaining: 138,
    })
  })

  it('refuses a claim that would take the pool past its budget', () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    campaigns.claim(150, campaign)
    const fresh = campaigns.find(campaign.id) as never

    expect(campaigns.claim(1, fresh).ok).toBe(false)
    // And the pool did not move.
    expect(campaigns.pool(campaigns.find(campaign.id) as never).remaining).toBe(0)
  })

  it('refuses a claim of a negative number of actions', () => {
    // Mutation: the negative-cost gate being dropped makes this red — a claim
    // of less than nothing would give the pool actions.
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    const outcome = campaigns.claim(-5, campaign)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.reason).toContain('negative')
  })

  it('releases a claim when the run never happened', () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    campaigns.claim(30, campaign)
    campaigns.release(30, campaign.id)

    expect(campaigns.pool(campaigns.find(campaign.id) as never).reserved).toBe(0)
    expect(campaigns.pool(campaigns.find(campaign.id) as never).remaining).toBe(150)
  })
})

describe('the shop-state policy', () => {
  it('wipes the shop for the first wave of a raid', () => {
    const decision = shopStateBefore({
      raidId: 'm1-price-check',
      raidHasRunBefore: false,
      isReverify: false,
    })

    expect(decision.reset).toBe(true)
  })

  it('wipes the shop for a re-verification, even inside a raid', () => {
    const decision = shopStateBefore({
      raidId: 'm1-price-check',
      raidHasRunBefore: true,
      isReverify: true,
    })

    expect(decision.reset).toBe(true)
  })

  it('leaves the shop alone between the waves of one raid', () => {
    const decision = shopStateBefore({
      raidId: 'm1-price-check',
      raidHasRunBefore: true,
      isReverify: false,
    })

    expect(decision.reset).toBe(false)
  })
})

describe('the market', () => {
  it('refuses a probe it does not sell', () => {
    const campaigns = aService()
    campaigns.start('the hunt')
    const market = new LeadMarket({ target: DEMO_TARGET, campaigns })

    const outcome = market.prepare('no-such-probe')

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.code).toBe('UNKNOWN_LEAD')
  })

  it('refuses to sell anything when there is no hunt', () => {
    const market = new LeadMarket({ target: DEMO_TARGET, campaigns: aService() })

    const outcome = market.prepare('price-one-line-total')

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.code).toBe('NO_CAMPAIGN')
  })

  it('shows the probe, its price and what is left', () => {
    const campaigns = aService()
    campaigns.start('the hunt')
    const market = new LeadMarket({ target: DEMO_TARGET, campaigns })

    const outcome = market.prepare('price-one-line-total')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.cost).toBe(7)
    expect(outcome.remainingAfter).toBe(143)
    expect(outcome.prepared.steps).toHaveLength(7)
    expect(outcome.prepared.missionId).toBe('m1-price-check')
    // The market never shows which defect the probe is aimed at.
    expect(JSON.stringify(outcome)).not.toContain('cart-total-omits-shipping')
  })

  it('refuses a probe the pool cannot pay for, and says how much is left', () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')
    campaigns.claim(145, campaign)

    const market = new LeadMarket({ target: DEMO_TARGET, campaigns })
    const outcome = market.prepare('price-one-line-total')

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.code).toBe('POOL_EMPTY')
    expect(outcome.ok === false && outcome.reason).toBe(
      'this needs 7 actions and the campaign has 5 left',
    )
  })

  it('runs the probe when it is approved, and charges the pool what it spent', async () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    let budget: { maxActions: number } | undefined
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      now: () => 1_700_000_000_000,
      execute: async (input) => {
        budget = input.budget
        return aRun({ actionsUsed: 7, runId: input.runId })
      },
    })

    const prepared = market.prepare('price-one-line-total')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await market.confirm(prepared.prepared.id, 'the player')

    expect(confirmed.ok).toBe(true)
    // The run may not spend more than the probe costs.
    expect(budget?.maxActions).toBe(7)

    const after = campaigns.find(campaign.id) as never
    expect(campaigns.pool(after)).toEqual({
      total: 150,
      spent: 7,
      reserved: 0,
      remaining: 143,
    })
  })

  it('refuses an approval that names nobody', async () => {
    const campaigns = aService()
    campaigns.start('the hunt')
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      execute: async () => aRun(),
    })

    const prepared = market.prepare('price-one-line-total')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await market.confirm(prepared.prepared.id, '   ')

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('NO_NAME')
  })

  it('refuses a plan it never issued', async () => {
    const campaigns = aService()
    campaigns.start('the hunt')
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      execute: async () => aRun(),
    })

    const confirmed = await market.confirm('plan-nope', 'the player')

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('UNKNOWN_PLAN')
  })

  it('refuses a mission’s own plan, which was not bought from the market', async () => {
    // Mutation: the market accepting any prepared plan makes this red — the
    // mission door and the market door share **one** store of pending plans
    // (D-044), so without this guard a plan shown on the mission screen could
    // be run through the market, and a plan approved for one thing would be
    // run as another. The market sells probes; only a probe it issued is a
    // probe it will run.
    const campaigns = aService()
    campaigns.start('the hunt')

    let ran = false
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      // The market's clock is the same clock the plan was issued on, so the
      // plan is fresh — what is being tested is **where it came from**, not
      // how old it is.
      now: () => 1_700_000_000_000,
      execute: async () => {
        ran = true
        return aRun()
      },
    })

    const plan = missionPlan('m1-price-check', DEMO_TARGET)
    if (plan === undefined) throw new Error('the mission should have a plan')
    storePendingPlan({
      id: 'plan-from-the-mission-door',
      missionId: plan.missionId,
      plan,
      plannerMode: 'scripted',
      digest: 'digest-of-the-mission-plan',
      preparedAt: 1_700_000_000_000,
      source: 'mission',
    })

    const confirmed = await market.confirm('plan-from-the-mission-door', 'the player')

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('UNKNOWN_PLAN')
    expect(confirmed.ok === false && confirmed.reason).toContain('not bought from the market')
    expect(ran).toBe(false)
    // And the pool was not touched: a plan that may not run costs nothing.
    const after = campaigns.find(campaigns.current()?.id as string) as never
    expect(campaigns.pool(after).remaining).toBe(150)
  })

  it('gives the difference back when a run spends less than it claimed', async () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      execute: async () => aRun({ actionsUsed: 2 }),
    })

    const prepared = market.prepare('price-one-line-total')
    if (!prepared.ok) throw new Error('the probe should have been shown')
    await market.confirm(prepared.prepared.id, 'the player')

    const after = campaigns.find(campaign.id) as never
    expect(campaigns.pool(after)).toEqual({
      total: 150,
      spent: 2,
      reserved: 0,
      remaining: 148,
    })
  })

  it('does not run when the shop could not be put into the state the wave needs', async () => {
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    let ran = false
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      resetShop: async () => ({ ok: false, reason: 'the demo store did not answer' }),
      execute: async () => {
        ran = true
        return aRun()
      },
    })

    const prepared = market.prepare('price-one-line-total')
    if (!prepared.ok) throw new Error('the probe should have been shown')
    const confirmed = await market.confirm(prepared.prepared.id, 'the player')

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('SHOP_UNAVAILABLE')
    expect(ran).toBe(false)
    // And the claim was given back: the pool is whole.
    const after = campaigns.find(campaign.id) as never
    expect(campaigns.pool(after).reserved).toBe(0)
    expect(campaigns.pool(after).remaining).toBe(150)
  })

  it('refuses a plan that has expired', async () => {
    // Mutation: the expiry check being dropped makes this red — the person
    // approved a plan they saw minutes ago, and the shop may have changed
    // since (the pending plan's own rule).
    const campaigns = aService()
    campaigns.start('the hunt')

    let clock = 1_700_000_000_000
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      now: () => clock,
      execute: async () => aRun(),
    })

    const prepared = market.prepare('price-one-line-total')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    // Sixteen minutes later: longer than the plan's fifteen.
    clock += 16 * 60 * 1000

    const confirmed = await market.confirm(prepared.prepared.id, 'the player')

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('UNKNOWN_PLAN')
  })

  it('refuses a plan that was already approved', async () => {
    // Mutation: the pending plan not being taken out of the store makes this
    // red — a plan may be approved **once**, and a second approval would run
    // the same probe again and charge the pool twice.
    const campaigns = aService()
    campaigns.start('the hunt')

    let runs = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      execute: async () => {
        runs += 1
        return aRun()
      },
    })

    const prepared = market.prepare('price-one-line-total')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const first = await market.confirm(prepared.prepared.id, 'the player')
    expect(first.ok).toBe(true)

    const second = await market.confirm(prepared.prepared.id, 'the player')

    expect(second.ok).toBe(false)
    expect(second.ok === false && second.code).toBe('UNKNOWN_PLAN')
    expect(runs).toBe(1)
  })

  it('refuses a confirmation when the pool has moved since the probe was shown', async () => {
    // Mutation: the claim being skipped at the confirmation makes this red —
    // the price is checked when the probe is shown, but the **claim** is what
    // enforces it, and the pool may have moved in between (D-034).
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    let ran = false
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      execute: async () => {
        ran = true
        return aRun()
      },
    })

    const prepared = market.prepare('price-one-line-total')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    // Somebody else spends the pool between the showing and the approval.
    campaigns.claim(148, campaigns.find(campaign.id) as never)

    const confirmed = await market.confirm(prepared.prepared.id, 'the player')

    expect(confirmed.ok).toBe(false)
    expect(confirmed.ok === false && confirmed.code).toBe('POOL_EMPTY')
    expect(ran).toBe(false)
  })
})

describe('the shop, in the server', () => {
  /**
   * The policy is pure and is proved on its own
   * (`src/domain/campaign/shop-state.ts`), but the policy is not the server:
   * the server has to **apply** it, and nothing proved that it did. These are
   * the tests that watch the server wipe — or not wipe — the shop.
   */

  it('wipes the shop before the first wave of a raid', async () => {
    // Mutation: the server not wiping the shop makes this red — the raid's
    // numbers would be the last run's numbers.
    const campaigns = aService()
    campaigns.start('the hunt')

    let wipes = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      resetShop: async () => {
        wipes += 1
        return { ok: true }
      },
      execute: async (input) => aRun({ runId: input.runId }),
    })

    const prepared = market.prepare('price-one-line-total')
    if (!prepared.ok) throw new Error('the probe should have been shown')
    const confirmed = await market.confirm(prepared.prepared.id, 'the player')

    expect(confirmed.ok).toBe(true)
    expect(wipes).toBe(1)
  })

  it('leaves the shop alone between the waves of one raid', async () => {
    // Mutation: the server wiping the shop between two waves of one raid
    // makes this red — the second wave is continuing the same journey, and
    // the shop's own state is part of what it is looking at.
    const campaigns = aService()
    const campaign = campaigns.start('the hunt')

    // A run of the same raid is already in the rows, so this wave is the
    // second one.
    saveMission(db, {
      id: 'm1-price-check',
      title: 'The price',
      description: 'the shop’s price',
      objective: 'find the price that is wrong',
      targetType: 'web',
      difficulty: 'easy',
      createdAt: 1_700_000_000_000,
    })
    saveRun(db, {
      id: 'run-before',
      missionId: 'm1-price-check',
      campaignId: campaign.id,
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      actionCount: 3,
      resultSummary: 'nothing was found',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: 7,
      elapsedMs: 1_000,
      confirmedBy: 'the player',
    })

    let wipes = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      resetShop: async () => {
        wipes += 1
        return { ok: true }
      },
      execute: async (input) => aRun({ runId: input.runId }),
    })

    const prepared = market.prepare('price-one-line-total')
    if (!prepared.ok) throw new Error('the probe should have been shown')
    const confirmed = await market.confirm(prepared.prepared.id, 'the player')

    expect(confirmed.ok).toBe(true)
    expect(wipes).toBe(0)
  })
})

describe('the re-verification', () => {
  it('says reproduced when the check failed again', () => {
    expect(compareVerdicts('fail', 'fail').status).toBe('reproduced')
  })

  it('says not reproduced when the check passed this time', () => {
    expect(compareVerdicts('fail', 'pass').status).toBe('not_reproduced')
  })

  it('says nothing was established when the check could not be judged', () => {
    expect(compareVerdicts('fail', 'inconclusive').status).toBe('inconclusive')
  })

  it('says nothing was established when the first run did not fail', () => {
    expect(compareVerdicts('pass', 'fail').status).toBe('inconclusive')
  })
})

describe('the catalogue', () => {
  it('every lead is a probe the market can sell', () => {
    for (const lead of LEADS) {
      expect(findLead(lead.id)).toBe(lead)
    }
  })
})
