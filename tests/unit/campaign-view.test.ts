import { describe, expect, it } from 'vitest'

import {
  buildCampaignView,
  type CampaignCardView,
} from '@/domain/campaign/campaign-view'
import { buildCampaignReport, type CampaignReportInput } from '@/domain/campaign/campaign-report'
import {
  CAMPAIGN_ACTION_BUDGET,
  RAID_ORDER,
  type CampaignState,
} from '@/domain/campaign/campaign'
import { LEADS, LOOKS, findLead } from '@/domain/campaign/leads'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'

/**
 * The market, the cards and the campaign report (M4-T6's face, M4-T8's
 * boundary, M4-T11).
 *
 * Three things are proved here:
 *
 * 1. **The market is honest.** A probe's price is its own step count, its
 *    risk is its own steps' risk, and its reasons are its own steps'
 *    reasons. A market that showed a made-up price would be a market the
 *    player could not plan with.
 * 2. **The report is a function of the rows.** The same rows produce the
 *    same report, and the report says what the campaign **did not reach** —
 *    because a report that only listed what was found would read as
 *    thoroughness when the truth might be *"the hunt stopped early"*.
 * 3. **The board cannot reach the report.** The report builder takes rows,
 *    and a player's note is not a row.
 *
 * Each test says which line of the implementation has to change for it to go
 * red — the mutation that proves the guard can fail at all (rule 9).
 */

const TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

const CAMPAIGN: StoredCampaign = {
  id: 'campaign-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: CAMPAIGN_ACTION_BUDGET,
  actionsUsed: 0,
  actionsReserved: 0,
  status: 'active',
}

/** A campaign that has just begun: five shields, no waves, a full pool. */
function aState(overrides: Partial<CampaignState> = {}): CampaignState {
  return {
    id: 'campaign-1',
    name: 'the hunt',
    startedAt: 1_700_000_000_000,
    budget: { total: 150, spent: 0, reserved: 0, remaining: 150 },
    boss: { shields: 5, broken: 0 },
    shields: [],
    waves: [],
    currentRaid: 'm1-price-check',
    untouched: RAID_ORDER,
    findings: 0,
    reports: 0,
    clues: [],
    complete: false,
    ...overrides,
  }
}

/** The view of a campaign that has just begun. */
function aView(
  state: CampaignState = aState(),
  cards: readonly CampaignCardView[] = [],
): ReturnType<typeof buildCampaignView> {
  return buildCampaignView({
    state,
    cards,
    leads: LEADS,
    looks: LOOKS,
    raids: RAID_ORDER,
    target: TARGET,
  })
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

function aCard(overrides: Partial<CampaignCardView> = {}): CampaignCardView {
  // The two review flags are pulled out by hand, because a spread of an
  // optional property makes the compiler believe they may be missing — and a
  // card without them is not a card the arena can show.
  const { canConfirm, canReject, ...rest } = overrides

  return {
    runId: 'run-1',
    raidId: 'm1-price-check',
    leadId: 'price-one-line-total',
    checkIndex: 0,
    kind: 'amounts_match',
    strength: 'rule',
    says: 'the total equals the lines above it',
    reason: 'the total is 470 and the lines add up to 420',
    // **The headline** ✅ ✅ — the same words, cut where the technical detail
    // begins ✅ ✅ ⇒ a card with no detail has no cut ✅ ✅ ⇒ the headline is
    // the reason itself ✅ ✅.
    reasonHeadline: 'the total is 470 and the lines add up to 420',
    canProveAgain: true,
    canConfirm: canConfirm ?? false,
    canReject: canReject ?? false,
    ...rest,
  }
}

describe('the market', () => {
  it('prices a probe by its own step count', () => {
    // Mutation: `describeMarketLead` counting something other than
    // `plan.steps.length` makes this red.
    const lead = findLead('price-one-line-total')
    expect(lead).toBeDefined()

    const priced = aView().market.find((entry) => entry.id === 'price-one-line-total')

    expect(priced?.cost).toBe(lead?.build(TARGET).steps.length)
  })

  it('shows a probe its real risk, and says why it costs what it costs', () => {
    // Mutation: `reasons` dropping the plan's own `why` texts makes this red.
    const priced = aView().market.find((entry) => entry.id === 'price-one-line-total')

    expect(priced).toBeDefined()
    // The probe puts a coffee in the basket: that changes the shop.
    expect(priced?.readOnly).toBe(false)
    expect(priced?.risk.write).toBeGreaterThan(0)
    expect(priced?.reasons.length).toBeGreaterThan(0)
  })

  it('says a look that only reads is read-only', () => {
    // Mutation: `readOnly` always false makes this red.
    const look = aView().looks.find((entry) => entry.id === 'look-price-summary')

    expect(look).toBeDefined()
    expect(look?.readOnly).toBe(true)
  })

  it('prices a quick look by its own step count', () => {
    // Mutation: the looks' `cost` counting something other than
    // `plan.steps.length` makes this red — the price is what the look will
    // cost, and a price the hunt does not charge is a lie to the player.
    const look = LOOKS.find((entry) => entry.id === 'look-price-summary')
    expect(look).toBeDefined()

    const priced = aView().looks.find((entry) => entry.id === 'look-price-summary')

    expect(priced?.cost).toBe(look?.build(TARGET).steps.length)
  })

  it('sells only the current raid’s probes', () => {
    // Mutation: the market not being filtered by the current raid makes this red.
    const view = aView(aState({ currentRaid: 'm1-guard-the-gate' }))

    expect(view.market.length).toBeGreaterThan(0)
    expect(view.market.every((entry) => entry.missionId === 'm1-guard-the-gate')).toBe(true)
  })

  it('shows only the current raid’s quick looks', () => {
    // Mutation: the looks not being filtered by the current raid makes this
    // red — a look is a look **at this raid**, and one from another raid
    // would be a probe the hunt has not reached.
    const view = aView(aState({ currentRaid: 'm1-guard-the-gate' }))

    expect(view.looks.length).toBeGreaterThan(0)
    expect(view.looks.every((entry) => entry.missionId === 'm1-guard-the-gate')).toBe(true)
  })

  it('never shows which defect a probe is aimed at', () => {
    // Mutation: `describeMarketLead` copying `aimsAt` into the view makes
    // this red — and it is the answer key (D-023 rule 3).
    const shown = JSON.stringify(aView())

    for (const lead of LEADS) {
      expect(shown).not.toContain(lead.aimsAt)
    }
  })

  it('sells nothing when every shield is broken', () => {
    // Mutation: the market being built even when the hunt is over makes this red.
    const view = aView(
      aState({
        currentRaid: undefined,
        boss: { shields: 5, broken: 5 },
        untouched: [],
        complete: true,
      }),
    )

    expect(view.market).toHaveLength(0)
    expect(view.looks).toHaveLength(0)
  })
})

describe('the cards', () => {
  it('carries the cards through, with the flag that says what may be proved again', () => {
    // Mutation: `cards` being dropped from the view makes this red.
    const card = aCard()
    const view = aView(aState(), [card])

    expect(view.cards).toHaveLength(1)
    expect(view.cards[0]?.canProveAgain).toBe(true)
    expect(view.cards[0]?.says).toBe('the total equals the lines above it')
  })
})

describe('the campaign report', () => {
  it('is a function of the rows: the same rows, the same report', () => {
    // Mutation: the builder reading anything but the rows makes this red.
    const input: CampaignReportInput = {
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', evidenceCount: 1 })],
      reports: [aReport({ id: 'report-1', runId: 'run-1' })],
    }

    expect(buildCampaignReport(input)).toEqual(buildCampaignReport(input))
  })

  it('counts only the checks that failed', () => {
    // Mutation: the `verdict === 'fail'` filter being dropped makes this red —
    // a check that passed found nothing wrong, and a report that counted it
    // would tell the reader the hunt found something it did not find.
    //
    // The classification is recomputed from the stored row (`classifyStoredCheck`
    // reads the strength and the evidence count, never the verdict), so a
    // passing rule would otherwise come out as a **confirmed failure** — the
    // report would file a bug the target never had.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [
        aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' }),
        aCheck({ id: 'check-2', runId: 'run-1', index: 2, strength: 'rule', verdict: 'pass' }),
      ],
      reports: [],
    })

    expect(report.findings).toHaveLength(1)
    expect(report.findings[0]?.runId).toBe('run-1')
  })

  it('counts a reportable failure as a finding and an inconclusive one as nothing', () => {
    // Mutation: `isReportableFailure` being dropped from the findings filter
    // makes this red.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [
        aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' }),
        aCheck({
          id: 'check-2',
          runId: 'run-1',
          index: 2,
          strength: 'value',
          verdict: 'fail',
          evidenceCount: 0,
        }),
      ],
      reports: [],
    })

    // The rule broke a shield; the value with no evidence established nothing.
    expect(report.findings).toHaveLength(1)
    expect(report.findings[0]?.classification).toBe('confirmed_failure')
  })

  it('recomputes the classification rather than copying one', () => {
    // Mutation: the classification being copied from a column instead of
    // recomputed makes this red — the stored row has no such column.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'value', verdict: 'fail' })],
      reports: [],
    })

    // A failed value is a suspected defect: the plan may be the thing that is wrong.
    expect(report.findings[0]?.classification).toBe('suspected_defect')
  })

  it('says what the campaign did not reach', () => {
    // Mutation: the "unreached" list being dropped makes this red.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [],
      reports: [],
    })

    const unreached = report.unreached.map((raid) => raid.raidId)
    expect(unreached).toContain('m1-price-check')
    expect(unreached).toContain('m1-guard-the-gate')
    // The raid was entered and found nothing.
    expect(report.unreached.find((raid) => raid.raidId === 'm1-price-check')?.reason).toBe(
      'the raid was entered and found nothing',
    )
    // The other raid was never entered.
    expect(report.unreached.find((raid) => raid.raidId === 'm1-guard-the-gate')?.reason).toBe(
      'the hunt never entered this raid',
    )
  })

  it('lists the waves that found nothing', () => {
    // Mutation: the "empty waves" list being dropped makes this red.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [],
      reports: [],
    })

    expect(report.emptyWaves.map((wave) => wave.runId)).toEqual(['run-1'])
  })

  it('says why a raid is unreached when it waits for a proof (PDS §5.4)', () => {
    // Mutation: **M2289** — the "awaiting proof" reason being swapped for
    // the "still standing" one ⇒ this goes red ✅ ✅ — two different things,
    // and the file may not say one about the other (D-089) ✅ ✅.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'value', verdict: 'fail' })],
      reports: [aReport({ id: 'report-1', runId: 'run-1', verificationStatus: 'needs_review' })],
    })

    // The shield has not fallen — it waits for a person.
    expect(report.shields[0]?.status).toBe('awaiting-proof')
    expect(report.unreached.map((raid) => raid.raidId)).toContain('m1-price-check')
    expect(report.unreached.find((raid) => raid.raidId === 'm1-price-check')?.reason).toBe(
      'the raid found something and is waiting for a person to prove it',
    )
    // **And it says it in the reader's other language too** — a reason that
    // carried only the English would show a Thai reader a sentence they
    // cannot read.
    expect(report.unreached.find((raid) => raid.raidId === 'm1-price-check')?.reasonTh).toContain(
      'พิสูจน์',
    )
  })

  it('lists no wave that found something', () => {    // Mutation: the "empty waves" filter being dropped makes this red — a
    // wave that broke a shield is not a wave that found nothing, and saying
    // otherwise would tell the reader the hunt proved nothing.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' })],
      reports: [],
    })

    expect(report.findings).toHaveLength(1)
    expect(report.emptyWaves).toHaveLength(0)
  })

  it('does not list a raid whose shield fell as one the hunt did not reach', () => {
    // Mutation: the "unreached" filter being dropped makes this red — a raid
    // that broke a shield was reached, and the reader must not be told the
    // hunt never got to it.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' })],
      reports: [],
    })

    expect(report.unreached.map((raid) => raid.raidId)).not.toContain('m1-price-check')
    expect(report.unreached.map((raid) => raid.raidId)).toContain('m1-guard-the-gate')
  })

  it('ignores the runs of another campaign', () => {
    // Mutation: the runs not being filtered by campaign makes this red.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-2', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1' })],
      reports: [aReport({ id: 'report-1', runId: 'run-1' })],
    })

    expect(report.findings).toHaveLength(0)
    expect(report.waves).toHaveLength(0)
    expect(report.reports).toHaveLength(0)
  })

  it('says how much of the pool was never spent', () => {
    // Mutation: the pool's remainder being computed from the runs rather than
    // from the ledger makes this red.
    const report = buildCampaignReport({
      campaign: { ...CAMPAIGN, actionsUsed: 30 },
      runs: [],
      checks: [],
      reports: [],
    })

    expect(report.poolLeft).toBe('120 of 150 actions were never spent')
  })

  it('says the pool was spent when it was', () => {
    const report = buildCampaignReport({
      campaign: { ...CAMPAIGN, actionsUsed: 150 },
      runs: [],
      checks: [],
      reports: [],
    })

    expect(report.poolLeft).toBe('the whole pool was spent')
  })

  it('has no way to read a player’s note', () => {
    // Mutation: the report growing a field that holds a note makes this red.
    // The board lives in the browser (D-052), so a note is not a row and the
    // builder has never heard of one.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [],
      checks: [],
      reports: [],
    })

    expect(Object.keys(report).some((key) => /note|board/i.test(key))).toBe(false)
    expect(JSON.stringify(report)).not.toContain('bot-boss-arena:board')
  })
})

describe('the note under the waves that found nothing', () => {
  it('does not claim every wave found something when no wave ran', () => {
    // Mutation: the note being one sentence for both cases makes this red.
    //
    // **This defect was found by hand**, in the room's own rehearsal
    // (`tools/room-rehearsal.mjs`): a hunt that had never run a wave was
    // photographed saying *both* "The hunt never ran a wave" *and* "Every
    // wave found something" — on one screen, in the same report. The first
    // is true and the second is not; a reader would be told the hunt was
    // thorough when the truth was that it never started.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [],
      checks: [],
      reports: [],
    })

    expect(report.waves).toHaveLength(0)
    expect(report.emptyWaves).toHaveLength(0)
    expect(report.emptyWavesSentence).toBe('No wave ran, so there was nothing to find.')
  })

  it('says every wave found something when waves ran and all of them found something', () => {
    // The other half of the same judgement: a hunt that ran a wave and found
    // something in it has not run nothing, and the note must say so.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' })],
      reports: [],
    })

    expect(report.waves).toHaveLength(1)
    expect(report.emptyWaves).toHaveLength(0)
    expect(report.emptyWavesSentence).toBe('Every wave found something.')
  })

  it('does not contradict the waves section', () => {
    // The whole defect in one assertion: the two sentences the page shows
    // beside each other must not both be about the same hunt.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [],
      checks: [],
      reports: [],
    })

    // The waves section says "The hunt never ran a wave." — so the note must
    // not say every wave found something.
    expect(report.emptyWavesSentence).not.toBe('Every wave found something.')
  })

  it('says some waves found nothing when one of them found nothing', () => {
    // Mutation: **M1017** — the note claiming every wave found something
    // when one of them found nothing makes this red ✅ ✅.
    //
    // **The third fact** ✅ ✅ — the one D-089's two sentences did not cover
    // ✅ ✅: a hunt that ran a wave ✅ and another that found nothing ✅. The
    // note there must say **"some waves found nothing"** ✅ ✅ — the sentence
    // that said *"every wave found something"* would **contradict the list
    // right above it** ✅ ✅ ✅, which is D-089's own defect one state
    // further on ✅ ✅.
    const report = buildCampaignReport({
      campaign: CAMPAIGN,
      runs: [
        aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' }),
        aRun({ id: 'run-2', campaignId: 'campaign-1', missionId: 'm1-price-check' }),
      ],
      checks: [aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' })],
      reports: [],
    })

    expect(report.waves).toHaveLength(2)
    expect(report.emptyWaves).toHaveLength(1)
    expect(report.emptyWavesSentence).toBe('Some waves found nothing.')
    // **And it does not say the other thing** ✅ ✅ — the sentence that would
    // contradict the list ✅ ✅.
    expect(report.emptyWavesSentence).not.toBe('Every wave found something.')
  })
})
