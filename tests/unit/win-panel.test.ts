import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { buildCampaignReport } from '@/domain/campaign/campaign-report'
import { buildWinPanel, WIN_PANEL_WORDS } from '@/domain/campaign/win-panel'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'

/**
 * The **win panel** (M10-T6 — GAME.md §8 ข้อ F).
 *
 * ## What is being held here
 *
 * The hunt's **win moment** ✅ — the panel that shows what the player got ✅:
 * the shields that broke ✅ ✅, the reports that were filed as **loot** ✅ ✅,
 * and the summary numbers ✅ ✅.
 *
 * And the rule GAME.md §8 ข้อ F wrote under *"ห้ามพัง"* ✅ ✅ ✅:
 *
 * - **The page must stay a real report** ✅ ✅ — the panel **adds** to the
 *   report ✅ ✅, and it does not replace it ✅ ✅ ✅.
 * - **No sentence without a source in the data** ✅ ✅ ✅ — so every word the
 *   panel shows is **looked up** ✅ ✅ ✅ in the module's own table ✅ ✅, and
 *   the page adds **none of its own** ✅ ✅ ✅ (D-089's lesson ✅ ✅).
 * - **Nothing is invented** ✅ ✅ ✅ — no shield that did not break ✅ ✅, no
 *   report that was not filed ✅ ✅, no number that was not counted ✅ ✅.
 *
 * ## The three layers
 *
 * 1. **The module** ✅ — pure ✅, and it is a *view* of the hunt's report ✅
 *    ✅, so the panel and the report cannot disagree ✅ ✅.
 * 2. **The page** ✅ — it renders the panel ✅ and adds none of its own words
 *    ✅ ✅ ✅; and the page's own **source** ✅ is held here too ✅ ✅ ✅,
 *    because a panel nobody mounts is a panel that does not exist ✅ ✅ ✅.
 * 3. **The hunt's own rules** ✅ — a hunt is won when **every** shield is
 *    broken ✅ ✅ ✅, and the panel says so honestly when it is not ✅ ✅ ✅.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The five raids, in the order the hunt walks them. */
const RAIDS = [
  'm1-price-check',
  'm1-guard-the-gate',
  'm1-invisible-inventory',
  'm1-double-charge',
  'm1-indistinguishable-buttons',
] as const

/** The hunt's own row. */
const campaign: StoredCampaign = {
  id: 'hunt-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: 150,
  actionsUsed: 60,
  actionsReserved: 0,
  status: 'active',
}

/** One wave of the hunt — a run that broke one raid's shield. */
function aRun(raidId: string, index: number): StoredRun {
  return {
    id: `run-${index}`,
    campaignId: 'hunt-1',
    missionId: raidId,
    targetUrl: 'http://127.0.0.1:3101/cart',
    status: 'verified',
    startedAt: 1_700_000_000_000 + index * 1_000,
    completedAt: 1_700_000_001_000 + index * 1_000,
    actionCount: 12,
    resultSummary: `the ${raidId} page disagreed with itself`,
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran out of actions after 12',
    maxActions: 30,
    elapsedMs: 1_000,
    confirmedBy: 'the tester',
  }
}

/** The rule that failed — a relation between the target's own numbers. */
function aCheck(raidId: string, index: number): StoredCheck {
  return {
    id: `check-${index}`,
    runId: `run-${index}`,
    index: 1,
    kind: 'amounts_match',
    strength: 'rule',
    verdict: 'fail',
    reason: `the ${raidId} total did not match the lines above it`,
    evidenceCount: 2,
  }
}

/** The bug report the hunt filed for that finding. */
function aReport(raidId: string, index: number): StoredBugReport {
  return {
    id: `report-${index}`,
    runId: `run-${index}`,
    title: `the ${raidId} total did not match the lines above it`,
    description: 'the hunt found the total and the lines disagreeing',
    severity: 'high',
    confidence: 1,
    verificationStatus: 'verified',
    reproductionSteps: ['open the page', 'read the total'],
    expectedBehavior: 'the total is the sum of the lines above it',
    actualBehavior: 'the total and the lines above it disagree',
    evidenceIds: [],
    createdAt: 1_700_000_001_000 + index * 1_000,
  }
}

/**
 * A hunt that broke the first **count** raids.
 *
 * **Every report is filed** unless `fileReports` says otherwise ✅ — and a
 * hunt that found something but filed nothing is a **real state** ✅ ✅, so
 * the panel can be asked what it says about it ✅ ✅ ✅.
 */
function aHuntThatBroke(count: number, options: { fileReports?: boolean } = {}) {
  const raids = RAIDS.slice(0, count)
  const runs = raids.map((raidId, index) => aRun(raidId, index))
  const checks = raids.map((raidId, index) => aCheck(raidId, index))
  const reports =
    options.fileReports === false ? [] : raids.map((raidId, index) => aReport(raidId, index))

  return buildCampaignReport({ campaign, runs, checks, reports })
}

/** A hunt that broke every shield — a won hunt. */
function aWonHunt() {
  const report = aHuntThatBroke(RAIDS.length)
  expect(report.won, 'the fixture did not win').toBe(true)
  expect(
    report.shields.filter((shield) => shield.status === 'broken').length,
    'the fixture broke no shield',
  ).toBe(RAIDS.length)
  return report
}

/** A hunt that broke three of the five shields — not won. */
function aHuntThatDidNotWin() {
  const report = aHuntThatBroke(3)
  expect(report.won, 'the fixture won').toBe(false)
  return report
}

describe('the win panel — a hunt that broke every shield', () => {
  it('names every shield that broke, and the raid it came from', () => {
    const panel = buildWinPanel(aWonHunt())

    expect(panel.won).toBe(true)
    expect(panel.shields.length).toBe(RAIDS.length)
    expect(panel.shields.map((shield) => shield.raidId)).toEqual([...RAIDS])

    // **The raid's own name** — the catalogue's, in both languages ✅ — and
    // not the id the rows hold ✅ ✅.
    for (const shield of panel.shields) {
      expect(shield.titleEn.length).toBeGreaterThan(0)
      expect(shield.titleTh.length).toBeGreaterThan(0)
      expect(shield.titleEn).not.toBe(shield.raidId)
    }
  })

  it('carries the finding that broke the shield — the target’s own words', () => {
    const panel = buildWinPanel(aWonHunt())

    for (const shield of panel.shields) {
      expect(shield.finding, 'the shield names no finding').toBeDefined()
      expect(shield.finding).toContain('did not match the lines above it')
    }
  })

  it('shows every filed report as loot, with what the report holds', () => {
    const panel = buildWinPanel(aWonHunt())

    expect(panel.loot.length).toBe(RAIDS.length)
    expect(panel.loot.map((row) => row.reportId)).toEqual([
      'report-0',
      'report-1',
      'report-2',
      'report-3',
      'report-4',
    ])

    const first = panel.loot[0]!
    expect(first.runId).toBe('run-0')
    expect(first.title).toContain('did not match the lines above it')
    expect(first.severity).toBe('high')
    expect(first.confidence).toBe(1)
  })

  it('counts the actions used, the actions left, the findings and the reports', () => {
    const report = aWonHunt()
    const panel = buildWinPanel(report)

    const numbers = new Map(panel.numbers.map((number) => [number.id, number.value]))
    expect(numbers.get('actionsUsed')).toBe(report.budget.spent)
    expect(numbers.get('actionsLeft')).toBe(report.budget.remaining)
    expect(numbers.get('findings')).toBe(report.findings.length)
    expect(numbers.get('reports')).toBe(report.reports.length)

    // **And the numbers are the report's own** ✅ ✅ — not a count of the
    // panel's own lists ✅ ✅ ✅, so the panel cannot disagree with the
    // report it is a view of ✅ ✅ ✅.
    expect(numbers.get('findings')).toBe(report.findings.length)
    expect(numbers.get('reports')).toBe(report.reports.length)
  })
})

describe('the win panel — a hunt that is not won', () => {
  it('is not a win, and says so in its own words', () => {
    const panel = buildWinPanel(aHuntThatDidNotWin())

    expect(panel.won).toBe(false)
    expect(panel.headline.en).toBe(WIN_PANEL_WORDS.notWon.en)
    expect(panel.headline.en).not.toBe(WIN_PANEL_WORDS.won.en)
    expect(panel.headline.th).toBe(WIN_PANEL_WORDS.notWon.th)
  })

  it('holds no shield that did not break', () => {
    const panel = buildWinPanel(aHuntThatDidNotWin())

    expect(panel.shields.length).toBe(3)
    expect(panel.shields.map((shield) => shield.raidId)).toEqual([
      'm1-price-check',
      'm1-guard-the-gate',
      'm1-invisible-inventory',
    ])

    // **The two raids that were never broken are in no list of the panel** ✅
    // ✅ ✅ — and a shield the hunt never broke must never be shown as one it
    // did ✅ ✅ ✅.
    expect(panel.shields.map((shield) => shield.raidId)).not.toContain('m1-double-charge')
    expect(panel.shields.map((shield) => shield.raidId)).not.toContain(
      'm1-indistinguishable-buttons',
    )
  })

  it('holds no shield that is waiting for a proof (PDS §5.4)', () => {
    // Mutation: **M2293** — the panel taking a shield that waits for a proof
    // ⇒ this goes red ✅ ✅.
    //
    // A **value** that failed is a suspicion: the panel may not show it as a
    // shield the hunt broke ✅ ✅ — it has not fallen ✅ ✅.
    const suspicion: StoredRun = {
      ...aRun('m1-double-charge', 3),
      id: 'run-suspicion',
    }
    const report = buildCampaignReport({
      campaign,
      runs: [...RAIDS.slice(0, 3).map((raidId, index) => aRun(raidId, index)), suspicion],
      checks: [
        ...RAIDS.slice(0, 3).map((raidId, index) => aCheck(raidId, index)),
        {
          id: 'check-suspicion',
          runId: 'run-suspicion',
          index: 1,
          kind: 'text_is',
          strength: 'value',
          verdict: 'fail',
          reason: 'the page said something else',
          evidenceCount: 1,
        },
      ],
      reports: [
        ...RAIDS.slice(0, 3).map((raidId, index) => aReport(raidId, index)),
        {
          ...aReport('m1-double-charge', 3),
          id: 'report-suspicion',
          runId: 'run-suspicion',
          verificationStatus: 'needs_review',
        },
      ],
    })

    expect(
      report.shields.find((shield) => shield.raidId === 'm1-double-charge')?.status,
      'the fixture did not leave the shield waiting',
    ).toBe('awaiting-proof')

    const panel = buildWinPanel(report)
    expect(panel.shields.map((shield) => shield.raidId)).not.toContain('m1-double-charge')
  })
})

describe('the win panel — nothing is invented', () => {
  it('holds no report that was not filed', () => {
    // **A hunt that found something and filed nothing** ✅ ✅ — a real state ✅
    // ✅ ✅ — so the panel can be asked what it says about it ✅ ✅ ✅.
    const report = aHuntThatBroke(RAIDS.length, { fileReports: false })
    expect(report.findings.length, 'the fixture found nothing').toBeGreaterThan(0)
    expect(report.reports.length, 'the fixture filed a report').toBe(0)

    const panel = buildWinPanel(report)

    expect(panel.loot.length).toBe(0)
    const numbers = new Map(panel.numbers.map((number) => [number.id, number.value]))
    expect(numbers.get('reports')).toBe(0)
    // **And the findings are still counted** ✅ ✅ — the panel does not hide a
    // finding because no report was filed for it ✅ ✅ ✅.
    expect(numbers.get('findings')).toBe(report.findings.length)
  })

  it('counts nothing that the report does not hold', () => {
    const panel = buildWinPanel(aHuntThatBroke(2))

    expect(panel.shields.length).toBe(2)
    expect(panel.loot.length).toBe(2)
    expect(panel.numbers.length).toBe(4)
  })
})

describe('the win panel — every word is looked up', () => {
  it('takes its headline from the table, not from an assembled sentence', () => {
    const won = buildWinPanel(aWonHunt())
    const lost = buildWinPanel(aHuntThatDidNotWin())

    expect(won.headline.en).toBe(WIN_PANEL_WORDS.won.en)
    expect(won.headline.th).toBe(WIN_PANEL_WORDS.won.th)
    expect(lost.headline.en).toBe(WIN_PANEL_WORDS.notWon.en)
    expect(lost.headline.th).toBe(WIN_PANEL_WORDS.notWon.th)
  })

  it('speaks both languages — every word it shows has a Thai side', () => {
    const panel = buildWinPanel(aWonHunt())

    const thai = /[฀-๿]/
    expect(thai.test(panel.heading.th)).toBe(true)
    expect(thai.test(panel.headline.th)).toBe(true)
    expect(thai.test(panel.shieldsHeading.th)).toBe(true)
    expect(thai.test(panel.lootHeading.th)).toBe(true)
    expect(thai.test(panel.numbersHeading.th)).toBe(true)
    expect(thai.test(panel.confidenceLabel.th)).toBe(true)

    for (const shield of panel.shields) {
      expect(thai.test(shield.says.th)).toBe(true)
      expect(thai.test(shield.titleTh)).toBe(true)
    }
    for (const number of panel.numbers) {
      expect(thai.test(number.label.th)).toBe(true)
      expect(number.label.en.length).toBeGreaterThan(0)
    }
  })

  it('says how many findings broke a shield — the count the rows hold', () => {
    const panel = buildWinPanel(aWonHunt())

    for (const shield of panel.shields) {
      expect(shield.findings).toBe(1)
      expect(shield.says.en).toBe(WIN_PANEL_WORDS.shieldOne.en)
      expect(shield.says.th).toBe(WIN_PANEL_WORDS.shieldOne.th)
    }
  })

  it('shows a severity it knows in words, and one it does not by its own name', () => {
    const panel = buildWinPanel(aWonHunt())

    expect(panel.loot[0]!.severitySays.en).toBe(WIN_PANEL_WORDS.severity.high.en)
    expect(panel.loot[0]!.severitySays.th).toBe(WIN_PANEL_WORDS.severity.high.th)

    // **A severity this build does not know** ✅ ✅ — a row from a newer run ✅
    // ✅ — is shown **by its own name** ✅ ✅ ✅, never by a guessed word ✅ ✅.
    const unknown = buildWinPanel({
      ...aWonHunt(),
      reports: [
        {
          reportId: 'report-x',
          runId: 'run-0',
          title: 'a title',
          severity: 'catastrophic',
          confidence: 0.5,
        },
      ],
    })
    expect(unknown.loot[0]!.severitySays.en).toBe('catastrophic')
    expect(unknown.loot[0]!.severitySays.th).toBe('catastrophic')
  })
})

describe('the hunt’s report page shows the win panel', () => {
  it('mounts it, and shows it only when the hunt is won', () => {
    // The page's own **source** ✅ — the first layer ✅ ✅: the e2e walks the
    // journey ✅, but a journey that cannot be started is a journey nobody
    // walked ✅ ✅ ✅.
    const source = readFileSync(
      join(ROOT, 'src', 'app', 'campaigns', '[campaignId]', 'page.tsx'),
      'utf-8',
    )

    expect(source).toContain('buildWinPanel')
    expect(source).toContain('data-testid="win-panel"')
    expect(source).toContain('data-testid="win-panel-shield"')
    expect(source).toContain('data-testid="win-panel-report"')
    expect(source).toContain('data-testid="win-panel-numbers"')
    // **And it is shown only when the hunt is won** ✅ ✅ ✅ — a victory
    // screen the rows do not support is a sentence with no source ✅ ✅ ✅.
    expect(source).toContain('panel.won ?')
  })

  it('adds none of its own words to the panel', () => {
    const source = readFileSync(
      join(ROOT, 'src', 'app', 'campaigns', '[campaignId]', 'page.tsx'),
      'utf-8',
    )

    // **The page writes no sentence of the panel's** ✅ ✅ ✅ — the module owns
    // every word ✅ ✅, and a page's own copy would be a sentence no test
    // could fail ✅ ✅ ✅.
    expect(source).not.toContain('Every shield is broken')
    expect(source).not.toContain('The hunt is won')
    expect(source).not.toContain('The hunt is not won')
    expect(source).not.toContain('The shields that broke')
  })
})
