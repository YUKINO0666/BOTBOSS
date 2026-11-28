import { describe, expect, it } from 'vitest'

import {
  buildCampaignState,
  CAMPAIGN_ACTION_BUDGET,
  canAfford,
  currentRaid,
  isRaid,
  poolState,
  RAID_ORDER,
  type CampaignInput,
} from '@/domain/campaign/campaign'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'

/**
 * The campaign's state (M4-T9).
 *
 * The campaign is a **chain of runs**, and everything the page shows about it
 * is computed from the rows the arena stored. So the tests here are about
 * **one thing**: that the numbers on the page are the numbers the rows
 * support, and that a shield breaks on a finding and on nothing else.
 *
 * The three guards the implementation plan names for this task:
 *
 * - **the pool is enforced** — a lead that costs more than the pool has left
 *   is refused, and the refusal says how much is left;
 * - **a raid that starts with a dirty store resets it** — that half lives in
 *   the server, and this file proves the *policy* it reads: a raid's first
 *   wave is a wave of depth 1, and the raid's waves keep their own chain;
 * - **a wave inherits the actions the wave before it had left** — a wave
 *   follows the wave before it, and the chain is a chain.
 *
 * Every guard is proved **by breaking it**: the mutation comment on each test
 * says which line of the implementation has to change for the test to go red.
 */

const CAMPAIGN: StoredCampaign = {
  id: 'campaign-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: CAMPAIGN_ACTION_BUDGET,
  actionsUsed: 0,
  actionsReserved: 0,
  status: 'active',
}

function aRun(overrides: Partial<StoredRun> & { id: string }): StoredRun {
  return {
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    actionCount: 5,
    resultSummary: 'a summary',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: 30,
    elapsedMs: 1_000,
    ...overrides,
  }
}

function aCheck(overrides: Partial<StoredCheck> & { id: string; runId: string }): StoredCheck {
  return {
    index: 1,
    kind: 'text_is',
    strength: 'value',
    verdict: 'fail',
    reason: 'the page said something else',
    evidenceCount: 1,
    ...overrides,
  }
}

function aReport(overrides: Partial<StoredBugReport> & { id: string; runId: string }): StoredBugReport {
  return {
    title: 'a title',
    description: 'a description',
    severity: 'medium',
    confidence: 0.79,
    verificationStatus: 'unverified',
    reproductionSteps: [],
    expectedBehavior: 'one thing',
    actualBehavior: 'another thing',
    evidenceIds: [],
    createdAt: 1_700_000_001_000,
    ...overrides,
  }
}

function stateOf(input: Partial<CampaignInput> = {}): ReturnType<typeof buildCampaignState> {
  return buildCampaignState({
    campaign: CAMPAIGN,
    runs: [],
    checks: [],
    reports: [],
    ...input,
  })
}

describe('the campaign', () => {
  it('knows its raids', () => {
    expect(RAID_ORDER).toHaveLength(5)
    expect(new Set(RAID_ORDER).size).toBe(5)
    expect(isRaid('m1-price-check')).toBe(true)
    expect(isRaid('m1-not-a-raid')).toBe(false)
  })

  it('starts with five unbroken shields and no waves', () => {
    const state = stateOf()

    expect(state.boss).toEqual({ shields: 5, broken: 0 })
    expect(state.budget).toEqual({ total: 150, spent: 0, reserved: 0, remaining: 150 })
    expect(state.shields).toHaveLength(5)
    expect(state.shields.every((shield) => shield.status === 'standing')).toBe(true)
    expect(state.shields.every((shield) => shield.started === false)).toBe(true)
    expect(state.waves).toEqual([])
    expect(state.untouched).toEqual([...RAID_ORDER])
    expect(state.complete).toBe(false)
    expect(state.currentRaid).toBe('m1-price-check')
  })

  it('breaks a shield only on a finding that could be filed', () => {
    // A rule that failed: the target contradicts itself. That is reportable.
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      checks: [
        aCheck({ id: 'c1', runId: 'run-1', kind: 'amounts_match', strength: 'rule', verdict: 'fail' }),
      ],
      reports: [aReport({ id: 'r1', runId: 'run-1' })],
    })

    expect(state.boss.broken).toBe(1)
    expect(state.shields[0]?.status).toBe('broken')
    expect(state.shields[0]?.findings).toBe(1)
    expect(state.shields[0]?.runs).toBe(1)
    expect(state.shields[0]?.actionsUsed).toBe(5)
    expect(state.findings).toBe(1)
    expect(state.reports).toBe(1)
    // The raid is done, so the campaign is on the next one.
    expect(state.currentRaid).toBe('m1-guard-the-gate')
    expect(state.complete).toBe(false)
  })

  it('waits for a person on a value finding — the shield has not fallen (PDS §5.4)', () => {
    // A **value** that failed: the target disagrees with something the probe
    // wrote down, so the probe may be the thing that is wrong. It is a
    // suspicion, and a suspicion is **not** a broken shield.
    //
    // Mutation: **M2283** — the shield's own `status` becomes `broken` for a
    // value ⇒ this goes red.
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'c1', runId: 'run-1', kind: 'text_is', strength: 'value', verdict: 'fail' })],
      reports: [
        aReport({ id: 'r1', runId: 'run-1', verificationStatus: 'needs_review' }),
      ],
    })

    expect(state.shields[0]?.status).toBe('awaiting-proof')
    expect(state.boss.broken).toBe(0)
    // The finding is still a finding — it is the **shield** that waits.
    expect(state.shields[0]?.findings).toBe(1)
    expect(state.findings).toBe(1)
    // And the hunt is **still on that raid** — a shield that waits for a proof
    // has not fallen, so the hunt has not moved on.
    expect(state.currentRaid).toBe('m1-price-check')
    expect(state.complete).toBe(false)
  })

  it('breaks the shield when a person proves the value finding', () => {
    // The proof step: the same finding, proved again and confirmed by the
    // person who approved the proof. The report's own status is the record
    // of that.
    //
    // Mutation: **M2284** — the proved run stops breaking the shield ⇒ this
    // goes red.
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'c1', runId: 'run-1', kind: 'text_is', strength: 'value', verdict: 'fail' })],
      reports: [aReport({ id: 'r1', runId: 'run-1', verificationStatus: 'verified' })],
    })

    expect(state.shields[0]?.status).toBe('broken')
    expect(state.boss.broken).toBe(1)
    expect(state.currentRaid).toBe('m1-guard-the-gate')
  })

  it('leaves the shield standing when a person says the finding is not a bug', () => {
    // The person answered: *"this is not a bug"*. Nothing waits for anybody,
    // and the shield stands — it does not ask for a proof of a finding the
    // player has already thrown away.
    //
    // Mutation: **M2285** — a rejected finding starts waiting again ⇒ this
    // goes red.
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'c1', runId: 'run-1', kind: 'text_is', strength: 'value', verdict: 'fail' })],
      reports: [aReport({ id: 'r1', runId: 'run-1', verificationStatus: 'rejected' })],
    })

    expect(state.shields[0]?.status).toBe('standing')
    expect(state.boss.broken).toBe(0)
    expect(state.currentRaid).toBe('m1-price-check')
  })

  it('breaks no shield on a check that established nothing', () => {
    // The three verdicts that say "nothing was established": inconclusive, and
    // a fail with nothing behind it.
    const state = stateOf({
      runs: [
        aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' }),
        aRun({ id: 'run-2', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' }),
        aRun({ id: 'run-3', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' }),
      ],
      checks: [
        // An inconclusive check: the step never reached the page.
        aCheck({ id: 'c1', runId: 'run-1', verdict: 'inconclusive', evidenceCount: 0 }),
        // A failed rule with no evidence behind it: nothing was established.
        aCheck({ id: 'c2', runId: 'run-2', kind: 'amounts_match', strength: 'rule', verdict: 'fail', evidenceCount: 0 }),
        // A failed value with no evidence behind it: same.
        aCheck({ id: 'c3', runId: 'run-3', strength: 'value', verdict: 'fail', evidenceCount: 0 }),
      ],
    })

    // A shield that broke on any of those would be a shield that breaks when
    // the tester cannot reach the shop.
    expect(state.boss.broken).toBe(0)
    expect(state.shields[0]?.status).toBe('standing')
    expect(state.shields[0]?.started).toBe(true)
    expect(state.findings).toBe(0)
  })

  it('breaks no shield on a check that passed', () => {
    // A check that **passed** found nothing wrong. The verdict is what says
    // so, and a check's classification is computed from its strength and its
    // evidence — never from its verdict. So the verdict guard is the only
    // thing between a passing check and a broken shield, and without this
    // test that guard could not fail (rule 9).
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      checks: [
        aCheck({ id: 'c1', runId: 'run-1', kind: 'amounts_match', strength: 'rule', verdict: 'pass' }),
      ],
    })

    expect(state.boss.broken).toBe(0)
    expect(state.findings).toBe(0)
  })

  it('breaks no shield on a run that belongs to another campaign', () => {
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-other', missionId: 'm1-price-check' })],
      checks: [
        aCheck({ id: 'c1', runId: 'run-1', kind: 'amounts_match', strength: 'rule', verdict: 'fail' }),
      ],
    })

    expect(state.boss.broken).toBe(0)
    expect(state.waves).toEqual([])
  })

  it('ignores the checks of runs that are not in the campaign', () => {
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      checks: [
        // A check of a run that is not here: it must not count.
        aCheck({ id: 'c1', runId: 'run-outside', kind: 'amounts_match', strength: 'rule', verdict: 'fail' }),
      ],
    })

    expect(state.findings).toBe(0)
    expect(state.boss.broken).toBe(0)
  })

  it('counts the reports of its own runs only', () => {
    const state = stateOf({
      runs: [aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' })],
      reports: [
        aReport({ id: 'r1', runId: 'run-1' }),
        aReport({ id: 'r2', runId: 'run-outside' }),
      ],
    })

    expect(state.reports).toBe(1)
  })

  it('chains the waves, and a wave inherits the depth of the one before it', () => {
    const state = stateOf({
      runs: [
        aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check', startedAt: 10 }),
        aRun({
          id: 'run-2',
          campaignId: CAMPAIGN.id,
          missionId: 'm1-price-check',
          parentRunId: 'run-1',
          startedAt: 20,
        }),
        aRun({
          id: 'run-3',
          campaignId: CAMPAIGN.id,
          missionId: 'm1-price-check',
          parentRunId: 'run-2',
          startedAt: 30,
        }),
      ],
    })

    expect(state.waves.map((wave) => wave.depth)).toEqual([1, 2, 3])
    expect(state.waves[0]?.parentRunId).toBeUndefined()
    expect(state.waves[2]?.parentRunId).toBe('run-2')
    expect(state.waves.map((wave) => wave.actionsUsed)).toEqual([5, 5, 5])
  })

  it('starts a wave at depth 1 when its parent is not in the campaign', () => {
    // A wave whose parent run is not here is the first of what the arena can
    // see — not a wave at some unknown depth.
    const state = stateOf({
      runs: [
        aRun({
          id: 'run-2',
          campaignId: CAMPAIGN.id,
          missionId: 'm1-price-check',
          parentRunId: 'run-outside',
          startedAt: 20,
        }),
      ],
    })

    expect(state.waves[0]?.depth).toBe(1)
    expect(state.waves[0]?.parentRunId).toBe('run-outside')
  })

  it('orders the waves oldest first', () => {
    const state = stateOf({
      runs: [
        aRun({ id: 'run-late', campaignId: CAMPAIGN.id, startedAt: 30 }),
        aRun({ id: 'run-early', campaignId: CAMPAIGN.id, startedAt: 10 }),
        aRun({ id: 'run-middle', campaignId: CAMPAIGN.id, startedAt: 20 }),
      ],
    })

    expect(state.waves.map((wave) => wave.runId)).toEqual([
      'run-early',
      'run-middle',
      'run-late',
    ])
  })

  it('is won when every shield is broken', () => {
    const runs = RAID_ORDER.map((raidId, index) =>
      aRun({ id: `run-${index}`, campaignId: CAMPAIGN.id, missionId: raidId, startedAt: index }),
    )
    const checks = runs.map((run, index) =>
      aCheck({
        id: `c-${index}`,
        runId: run.id,
        kind: 'amounts_match',
        strength: 'rule',
        verdict: 'fail',
      }),
    )

    const state = stateOf({ runs, checks })

    expect(state.boss).toEqual({ shields: 5, broken: 5 })
    expect(state.complete).toBe(true)
    expect(state.currentRaid).toBeUndefined()
    expect(currentRaid(state)).toBeUndefined()
  })

  it('gives up a clue for a raid that found nothing, and for nothing else', () => {
    const state = stateOf({
      runs: [
        // A raid that was entered and found nothing: a clue.
        aRun({ id: 'run-1', campaignId: CAMPAIGN.id, missionId: 'm1-price-check' }),
        // A raid that found something: no clue.
        aRun({ id: 'run-2', campaignId: CAMPAIGN.id, missionId: 'm1-guard-the-gate' }),
      ],
      checks: [
        aCheck({
          id: 'c2',
          runId: 'run-2',
          kind: 'amounts_match',
          strength: 'rule',
          verdict: 'fail',
        }),
      ],
    })

    expect(state.clues.map((clue) => clue.raidId)).toEqual(['m1-price-check'])
    expect(state.clues[0]?.hint.length).toBeGreaterThan(0)
  })

  it('gives up no clue for a raid that was never entered', () => {
    const state = stateOf()

    expect(state.clues).toEqual([])
  })
})

describe('the pool', () => {
  it('counts what is spent, what is claimed and what is left', () => {
    const pool = poolState(150, 40, 10)

    expect(pool).toEqual({ total: 150, spent: 40, reserved: 10, remaining: 100 })
  })

  it('never goes below zero', () => {
    expect(poolState(150, 160, 10).remaining).toBe(0)
  })

  it('keeps what a running run has claimed out of what is left', () => {
    // A run that was approved has claimed its actions but not spent them yet.
    // The pool has to say so, or two approvals would each see the whole
    // remainder.
    const pool = poolState(150, 20, 15)

    expect(pool.remaining).toBe(115)
  })

  it('keeps a claimed run out of the campaign’s own pool', () => {
    // The same rule, read from the campaign's row rather than from the pool
    // helper — the page shows this number, and a page that ignored the
    // reservation would offer actions that are already spoken for.
    const state = stateOf({ campaign: { ...CAMPAIGN, actionsUsed: 20, actionsReserved: 15 } })

    expect(state.budget).toEqual({ total: 150, spent: 20, reserved: 15, remaining: 115 })
  })

  it('never lets the campaign’s own pool go below zero', () => {
    // Mutation: the `Math.max(0, …)` clamp being dropped from the state's own
    // budget makes this red — a pool that has been over-spent would show the
    // player a **negative** number of actions left, and a player who reads
    // that as "there are actions to spend" would be told a lie by the page.
    //
    // The `poolState` helper has the same clamp and its own test; this one is
    // the state's own copy of the number, read from the campaign's row.
    const state = stateOf({ campaign: { ...CAMPAIGN, actionsUsed: 160, actionsReserved: 10 } })

    expect(state.budget.remaining).toBe(0)
  })

  it('pays for a lead that fits', () => {
    const pool = poolState(150, 100, 10)

    expect(canAfford(pool, 40)).toEqual({ ok: true })
  })

  it('refuses a lead that does not fit, and says how much is left', () => {
    const pool = poolState(150, 100, 10)

    const refused = canAfford(pool, 41)

    expect(refused.ok).toBe(false)
    expect(refused.ok === false && refused.reason).toBe(
      'this needs 41 actions and the campaign has 40 left',
    )
  })

  it('refuses a lead that costs exactly what is left plus one', () => {
    const pool = poolState(150, 100, 0)

    expect(canAfford(pool, 51).ok).toBe(false)
    expect(canAfford(pool, 50).ok).toBe(true)
  })

  it('is the whole hunt: 150 actions', () => {
    expect(CAMPAIGN_ACTION_BUDGET).toBe(150)
  })
})
