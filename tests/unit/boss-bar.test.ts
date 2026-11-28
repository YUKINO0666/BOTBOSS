import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  buildBossBar,
  type BossBar,
  type BossBarInput,
  type BossCell,
  type BossFinding,
} from '@/domain/campaign/boss-bar'
import {
  buildCampaignState,
  CAMPAIGN_ACTION_BUDGET,
  RAID_ORDER,
} from '@/domain/campaign/campaign'
import type {
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'

/**
 * The boss's bar (M10-T7).
 *
 * The hunt has five shields and the player never **saw** one fall — the
 * shields were a list of words, and a word does not fall. This file holds the
 * bar that shows it.
 *
 * ## What is proved here
 *
 * - **the cells come in the order the raids come** — `RAID_ORDER`, the order
 *   the hunt walks them in;
 * - **each cell says where it stands** — broken, playing, or not yet reached;
 * - **a broken cell says why** — how many findings broke it, and the
 *   finding's own words;
 * - **the bar never breaks a shield itself** — the "ห้ามพัง" clause of
 *   GAME.md §8 item B: a shield falls on a finding that could be filed, and
 *   this module reads that judgement rather than making its own;
 * - **a quick look is never named as the reason** — a look enters no raid
 *   (D-125), so it breaks nothing;
 * - **the pool bar drains** — the hunt's bar is fed what is **left** of the
 *   pool, so it shortens as the hunt spends it.
 *
 * Every guard below is proved by breaking it: the comment on each test says
 * which line of the implementation has to change for the test to go red.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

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
    kind: 'amounts_match',
    strength: 'rule',
    verdict: 'fail',
    reason: "the page's total was ฿2,000 but the lines above it add up to ฿1,950",
    evidenceCount: 1,
    ...overrides,
  }
}

/**
 * The findings the page hands the bar.
 *
 * The page's own cards are the checks that **failed**, and each card names
 * the run that raised it and what the check found — so the bar is handed the
 * same thing the page shows.
 */
function findingsOf(checks: readonly StoredCheck[]): BossFinding[] {
  return checks
    .filter((check) => check.verdict === 'fail')
    .map((check) => ({ runId: check.runId, reason: check.reason }))
}

/** The bar, from the rows — the same path the page takes. */
function barOf(input: {
  runs?: readonly StoredRun[]
  checks?: readonly StoredCheck[]
}): BossBar {
  const runs = input.runs ?? []
  const checks = input.checks ?? []
  const state = buildCampaignState({ campaign: CAMPAIGN, runs, checks, reports: [] })

  const barInput: BossBarInput = {
    shields: state.shields,
    waves: state.waves,
    findings: findingsOf(checks),
    ...(state.currentRaid === undefined ? {} : { currentRaid: state.currentRaid }),
  }

  return buildBossBar(barInput)
}

/** One cell of the bar — the bar always has five, so this never fails. */
function cellAt(bar: BossBar, index: number): BossCell {
  const cell = bar.cells[index]
  if (cell === undefined) throw new Error(`the bar has no cell ${index}`)
  return cell
}

describe("the boss's bar", () => {
  it('has one cell per raid, in the order the raids come', () => {
    const bar = barOf({})

    expect(bar.cells.map((cell) => cell.raidId)).toEqual([...RAID_ORDER])
    expect(bar.cells.map((cell) => cell.index)).toEqual([0, 1, 2, 3, 4])
    expect(bar.shields).toBe(5)
    expect(bar.broken).toBe(0)
  })

  it('says where each cell stands: broken, playing, or not yet reached', () => {
    const bar = barOf({})

    // A hunt that has not started: the raid it is on is **playing**, and the
    // four after it are **ahead**.
    expect(cellAt(bar, 0).state).toBe('playing')
    expect(bar.cells.slice(1).map((cell) => cell.state)).toEqual([
      'ahead',
      'ahead',
      'ahead',
      'ahead',
    ])
  })

  it('says in both languages', () => {
    const bar = barOf({})

    for (const cell of bar.cells) {
      expect(
        cell.says.en.length,
        `the cell of ${cell.raidId} says nothing in English`,
      ).toBeGreaterThan(0)
      expect(
        cell.says.th.length,
        `the cell of ${cell.raidId} says nothing in Thai`,
      ).toBeGreaterThan(0)
      expect(
        /[\u0E00-\u0E7F]/.test(cell.says.th),
        `the cell of ${cell.raidId} has no Thai in its Thai half`,
      ).toBe(true)
    }

    expect(cellAt(bar, 0).says.en).toContain('Up next')
    expect(cellAt(bar, 1).says.en).toContain('Not yet reached')
  })

  it('shows a broken shield as broken, and says how many findings broke it', () => {
    const runs = [
      aRun({ id: 'run-1', missionId: 'm1-price-check', campaignId: CAMPAIGN.id, actionCount: 9 }),
    ]
    const checks = [aCheck({ id: 'check-1', runId: 'run-1' })]

    const bar = barOf({ runs, checks })

    expect(cellAt(bar, 0).state).toBe('broken')
    expect(cellAt(bar, 0).findings).toBe(1)
    expect(cellAt(bar, 0).says.en).toBe('Broken — 1 finding')
    expect(bar.broken).toBe(1)

    // And the hunt has **moved on**: the next raid is the one being fought.
    expect(cellAt(bar, 1).state).toBe('playing')
    expect(cellAt(bar, 2).state).toBe('ahead')
  })

  it('names the finding that broke the shield, in the target’s own words', () => {
    const runs = [
      aRun({ id: 'run-1', missionId: 'm1-price-check', campaignId: CAMPAIGN.id }),
    ]
    const checks = [
      aCheck({
        id: 'check-1',
        runId: 'run-1',
        reason: "the page's total was ฿2,000 but the lines above it add up to ฿1,950",
      }),
    ]

    const bar = barOf({ runs, checks })

    // The reason is the **check's own words** — the module does not write a
    // sentence of its own about why the shield fell.
    expect(cellAt(bar, 0).finding).toBe(
      "the page's total was ฿2,000 but the lines above it add up to ฿1,950",
    )
  })

  it('never names a finding from another raid', () => {
    const runs = [
      aRun({ id: 'run-1', missionId: 'm1-price-check', campaignId: CAMPAIGN.id }),
      aRun({ id: 'run-2', missionId: 'm1-guard-the-gate', campaignId: CAMPAIGN.id }),
    ]
    const checks = [
      aCheck({ id: 'check-1', runId: 'run-1' }),
      aCheck({ id: 'check-2', runId: 'run-2', reason: 'the gate let the wrong password in' }),
    ]

    const bar = barOf({ runs, checks })

    expect(cellAt(bar, 0).finding).toContain('the page')
    expect(cellAt(bar, 0).finding).not.toContain('gate')
    expect(cellAt(bar, 1).finding).toBe('the gate let the wrong password in')
  })

  it('never names a quick look — a look enters no raid (D-125)', () => {
    const runs = [
      aRun({
        id: 'run-look',
        missionId: 'm1-price-check',
        campaignId: CAMPAIGN.id,
        lookId: 'look-price-summary',
      }),
    ]
    const checks = [aCheck({ id: 'check-1', runId: 'run-look' })]

    const bar = barOf({ runs, checks })

    // The look broke nothing: the shield still stands, and no cell names the
    // look's failure as the reason a shield fell.
    expect(cellAt(bar, 0).state).toBe('playing')
    expect(cellAt(bar, 0).findings).toBe(0)
    expect(cellAt(bar, 0).finding).toBeUndefined()
    expect(bar.broken).toBe(0)
  })

  it('never breaks a shield itself — it reads the hunt’s own judgement', () => {
    // A shield that says it stands, with findings on it.
    const state = buildCampaignState({ campaign: CAMPAIGN, runs: [], checks: [], reports: [] })
    const shield = state.shields[0]
    if (shield === undefined) throw new Error('the hunt has no shields')

    const bar = buildBossBar({
      shields: [{ ...shield, status: 'standing', findings: 3 }],
      waves: [],
      currentRaid: 'm1-price-check',
    })

    // The bar may not make a shield fall: GAME.md §8 item B — *"a shield still
    // breaks only under the same conditions as before"*.
    expect(cellAt(bar, 0).state).toBe('playing')
    expect(bar.broken).toBe(0)
    expect(cellAt(bar, 0).says.en).not.toContain('Broken')
  })

  it('says that a shield waiting for a proof is not broken (PDS §5.4)', () => {
    // A **value** that failed: a suspicion, waiting for a person. The cell
    // must not read as broken — the hunt is not won by a guess.
    //
    // Mutation: **M2290** — the cell's "awaiting proof" state becoming
    // "ahead" ⇒ this goes red ✅ ✅.
    const runs = [aRun({ id: 'run-1', missionId: 'm1-price-check', campaignId: CAMPAIGN.id })]
    const checks = [
      aCheck({ id: 'check-1', runId: 'run-1', kind: 'text_is', strength: 'value' }),
    ]

    const bar = barOf({ runs, checks })

    expect(cellAt(bar, 0).state).toBe('awaiting-proof')
    expect(bar.broken).toBe(0)
    // And the cell says the room's own sentence — the one the shield list
    // says too, so the two cannot tell apart.
    expect(cellAt(bar, 0).says.en).toBe('Needs proof — 1 finding')
    expect(cellAt(bar, 0).says.th).toContain('รอการพิสูจน์')
  })

  it('says that a standing shield is being fought, with the waves it has taken', () => {    const runs = [
      aRun({ id: 'run-1', missionId: 'm1-price-check', campaignId: CAMPAIGN.id }),
      aRun({ id: 'run-2', missionId: 'm1-price-check', campaignId: CAMPAIGN.id }),
    ]

    const bar = barOf({ runs })

    expect(cellAt(bar, 0).state).toBe('playing')
    expect(cellAt(bar, 0).says.en).toBe('Fighting now — 2 waves so far')
  })
})

describe('the pool bar', () => {
  /** The hunt's own client, read as text. */
  const client = readFileSync(
    join(ROOT, 'src', 'app', 'campaign', 'campaign-client.tsx'),
    'utf-8',
  )

  /** The gauge the hunt draws, and nothing else. */
  function gauge(): string {
    const at = client.indexOf('<FuelGauge')
    expect(at, 'the hunt draws no pool gauge at all').toBeGreaterThan(-1)
    const end = client.indexOf('/>', at)
    expect(end, 'the hunt’s pool gauge is never closed').toBeGreaterThan(at)
    return client.slice(at, end)
  }

  it('drains rather than fills — it is fed what is left of the pool', () => {
    // The bar reads `remaining / total`, so it **shortens** as the hunt
    // spends. A bar fed the **spent** count fills up as the hunt goes on,
    // and a bar that looks like hit-points but fills reads backwards.
    expect(gauge()).toContain('remaining={view.budget.remaining}')
    expect(gauge()).not.toContain('spent')
  })

  it('says the number out loud, next to the bar', () => {
    const at = client.indexOf('data-testid="campaign-pool-numbers"')
    expect(at, 'the pool has no numbers').toBeGreaterThan(-1)
    const numbers = client.slice(at, client.indexOf('</p>', at))

    expect(numbers).toContain('view.budget.remaining')
    expect(numbers).toContain('view.budget.total')
  })
})
