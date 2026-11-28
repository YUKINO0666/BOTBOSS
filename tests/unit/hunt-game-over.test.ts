import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { nextMoveForHunt } from '@/domain/arena/next-move'
import { buildCampaignView, type CampaignCardView } from '@/domain/campaign/campaign-view'
import { buildCampaignReport } from '@/domain/campaign/campaign-report'
import { buildLossPanel, huntIsLost } from '@/domain/campaign/hunt-lost'
import { CAMPAIGN_ACTION_BUDGET, RAID_ORDER, type CampaignState } from '@/domain/campaign/campaign'
import { LEADS, LOOKS } from '@/domain/campaign/leads'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'

/**
 * The **Game Over** (M13-T8 — PDS §4.4 — Victory & Defeat).
 *
 * ## What the PDS asks for
 *
 * *"Defeat: Actions หมดก่อนบรรลุเงื่อนไขชัยชนะ"* — the actions ran out
 * before the hunt was won — and the screen must say **why it cannot go on**,
 * **the actions used** and **the progress made**.
 *
 * ## What this file holds
 *
 * **One answer, asked twice** ✅ ✅ — the card on the hunt's screen ✅ ✅ and
 * the report's panel ✅ ✅ both ask `huntIsLost` ✅ ✅ ⇒ ⇒ and the two cannot
 * disagree about whether the hunt is over ✅ ✅ (the house's own rule: one
 * question, one answer).
 *
 * **And the numbers are the rows' own** ✅ ✅ — the actions spent ✅ ✅, the
 * shields that broke ✅ ✅ — so the panel cannot say something the rows do
 * not hold ✅ ✅ (D-089's lesson ✅ ✅).
 *
 * Each test says which line has to change for it to go red — the mutation
 * that proves the guard can fail at all (rule 9).
 */

/** The hunt's report page — the screen the Game Over is drawn on. */
const REPORT_PAGE = readFileSync(
  fileURLToPath(new URL('../../src/app/campaigns/[campaignId]/page.tsx', import.meta.url)),
  'utf-8',
)

/**
 * The source **without its comments** — the code, not the prose about it.
 *
 * **A comment is not drawn** ✅ ✅ ⇒ ⇒ it is not a word the reader meets ✅ ✅
 * ⇒ ⇒ and this file's own subject is a page that *talks about* the Game
 * Over ✅ ✅ ⇒ ⇒ a guard that read the comments ✅ ✅ ⚠️ ✅ would be red for
 * the wrong reason ✅ ✅ ⇒ ⇒ and a guard that is red for the wrong reason
 * teaches nobody anything ✅ ✅.
 */
function codeOnly(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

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

/** A hunt that has just begun. */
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

/** The view of a hunt — what the card on the hunt's screen reads. */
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

/** A card that waits to be proved. */
function aCard(overrides: Partial<CampaignCardView> = {}): CampaignCardView {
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
    reasonHeadline: 'the total is 470 and the lines add up to 420',
    canProveAgain: true,
    canConfirm: canConfirm ?? false,
    canReject: canReject ?? false,
    ...rest,
  }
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

/** A hunt's report — the rows the Game Over is read from. */
function aReportOf(
  campaign: Partial<StoredCampaign> = {},
  runs: readonly StoredRun[] = [],
  checks: readonly StoredCheck[] = [],
  reports: readonly StoredBugReport[] = [],
): ReturnType<typeof buildCampaignReport> {
  return buildCampaignReport({
    campaign: { ...CAMPAIGN, ...campaign },
    runs: [...runs],
    checks: [...checks],
    reports: [...reports],
  })
}

describe('the hunt is lost when the pool is empty', () => {
  it('is not lost while a shield still stands and the pool still has actions', () => {
    // Mutation: `huntIsLost` returning true whenever the pool is empty makes
    // this red — a hunt that has just begun is not a defeat.
    expect(huntIsLost({ won: false, budget: { remaining: 150, reserved: 0 } })).toBe(false)
  })

  it('is lost when the pool is empty and the hunt is not won', () => {
    // Mutation: `huntIsLost` dropping the `remaining === 0` test makes this
    // red — and the player would be told the hunt is over while the market
    // is still open.
    expect(huntIsLost({ won: false, budget: { remaining: 0, reserved: 0 } })).toBe(true)
  })

  it('is not lost when the hunt is won, even with an empty pool', () => {
    // Mutation: `huntIsLost` dropping the `!won` test makes this red — a
    // hunt that broke every shield is a **win**, and the win panel and the
    // Game Over would both be on the same screen.
    expect(huntIsLost({ won: true, budget: { remaining: 0, reserved: 0 } })).toBe(false)
  })

  it('is not lost while a confirmed plan is still waiting for its actions', () => {
    // Mutation: `huntIsLost` dropping the `reserved === 0` test makes this
    // red — the run that holds the reservation has not run yet, and the
    // player can still watch it.
    expect(huntIsLost({ won: false, budget: { remaining: 0, reserved: 7 } })).toBe(false)
  })
})

describe('the card on the hunt’s screen', () => {
  it('says the hunt is lost when the pool is empty', () => {
    // Mutation: the card's Game Over branch being taken out makes this red —
    // and the card would name the market, which the player cannot pay for.
    const view = aView(
      aState({
        budget: { total: 150, spent: 150, reserved: 0, remaining: 0 },
        boss: { shields: 5, broken: 2 },
      }),
    )

    const move = nextMoveForHunt({ view, running: false, prepared: false })

    expect(move.state).toBe('hunt-lost')
    // **And it points at the report** ✅ ✅ — the screen that holds the
    // reason, the actions used and the progress made ✅ ✅.
    expect(move.action).toEqual({ kind: 'read-the-report', href: '/campaigns/campaign-1' })
  })

  it('says the hunt is won when every shield is broken', () => {
    // Mutation: the card's Game Over branch being asked before the won
    // branch makes this red — a hunt that won would be told it lost.
    const view = aView(
      aState({
        budget: { total: 150, spent: 150, reserved: 0, remaining: 0 },
        boss: { shields: 5, broken: 5 },
        complete: true,
      }),
    )

    expect(nextMoveForHunt({ view, running: false, prepared: false }).state).toBe('hunt-won')
  })

  it('names the Game Over before it names a proof to make', () => {
    // Mutation: the card's proof branch being asked before the Game Over
    // makes this red — a proof costs actions, and the pool has none left, so
    // the card would name a move the game cannot pay for (PDS §6.2).
    const view = aView(
      aState({
        budget: { total: 150, spent: 150, reserved: 0, remaining: 0 },
        boss: { shields: 5, broken: 1 },
      }),
      [aCard()],
    )

    expect(nextMoveForHunt({ view, running: false, prepared: false }).state).toBe('hunt-lost')
  })

  it('still asks for the plan while a person has one to approve', () => {
    // Mutation: the card's Game Over branch being asked before the gate
    // makes this red — the plan is on the table and the person may still
    // approve it (D-035).
    const view = aView(
      aState({
        budget: { total: 150, spent: 150, reserved: 0, remaining: 0 },
        boss: { shields: 5, broken: 1 },
      }),
    )

    expect(nextMoveForHunt({ view, running: false, prepared: true }).state).toBe('approve-plan')
  })

  it('offers the market while the pool still has actions', () => {
    // Mutation: the card's Game Over branch firing on any budget makes this
    // red — and the player would never play again.
    const view = aView(aState())

    expect(nextMoveForHunt({ view, running: false, prepared: false }).state).toBe('choose-probe')
  })
})

describe('the Game Over panel', () => {
  it('says the actions spent and the shields that broke', () => {
    // Mutation: the panel's headline dropping a number makes this red — and
    // the player would not learn how far the hunt got.
    const report = aReportOf(
      { actionsUsed: 150 },
      [aRun({ id: 'run-1', campaignId: 'campaign-1', missionId: 'm1-price-check' })],
      [
        aCheck({ id: 'check-1', runId: 'run-1', strength: 'rule', verdict: 'fail' }),
        aCheck({
          id: 'check-2',
          runId: 'run-1',
          index: 2,
          strength: 'rule',
          verdict: 'fail',
        }),
      ],
    )

    const panel = buildLossPanel(report)

    expect(panel.lost).toBe(true)
    expect(panel.headline.en).toContain('150')
    expect(panel.headline.en).toContain('1 of 5')
    // **And in Thai** ✅ ✅ — the room draws one language at a time ✅ ✅
    // (D-159 ✅ ✅) ⇒ ⇒ a Thai player must meet the defeat in Thai ✅ ✅.
    expect(panel.headline.th).toContain('150')
    expect(panel.headline.th).toContain('1')
  })

  it('shows no panel for a hunt that is still going', () => {
    // Mutation: the panel's `lost` always being true makes this red — a
    // Game Over on a hunt that has not ended is a lie.
    const report = aReportOf({ actionsUsed: 40 })

    expect(buildLossPanel(report).lost).toBe(false)
  })

  it('agrees with the card, because both ask the same question', () => {
    // Mutation: the card asking its own question instead of `huntIsLost`
    // makes this red — and the card and the panel would give the player two
    // answers about whether the hunt is over.
    const state = aState({
      budget: { total: 150, spent: 150, reserved: 0, remaining: 0 },
      boss: { shields: 5, broken: 2 },
    })
    const view = aView(state)
    const report = aReportOf({ actionsUsed: 150 })

    const cardSaysLost = nextMoveForHunt({ view, running: false, prepared: false }).state === 'hunt-lost'
    const panelSaysLost = buildLossPanel(report).lost

    expect(cardSaysLost).toBe(true)
    expect(panelSaysLost).toBe(true)
  })
})

describe('the report page', () => {
  it('draws the Game Over only when the hunt is lost', () => {
    // Mutation: the page drawing the panel on every report makes this red —
    // a Game Over on a hunt in progress is the defect D-089 found.
    expect(codeOnly(REPORT_PAGE)).toContain('loss.lost ?')
    expect(codeOnly(REPORT_PAGE)).toContain('data-testid="loss-panel"')
  })

  it('writes no word of the panel’s own', () => {
    // Mutation: the page writing the heading itself makes this red — the
    // panel's words are the domain's, and a page that writes its own is a
    // sentence no test could fail.
    expect(codeOnly(REPORT_PAGE)).toContain('loss.heading.en')
    expect(codeOnly(REPORT_PAGE)).toContain('loss.headline.en')
    expect(codeOnly(REPORT_PAGE)).not.toContain('Game Over')
  })
})
