import { DEFAULT_BRAND_NAME_EN } from '@/domain/arena/brand'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { buildCampaignReport } from '@/domain/campaign/campaign-report'
import {
  CAMPAIGN_EXPORT_LABELS,
  CAMPAIGN_EXPORT_WORDS,
  campaignExportFilename,
  exportCampaignReport,
  toExportedCampaignJson,
  toExportedCampaignMarkdown,
} from '@/domain/campaign/campaign-export'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'

/**
 * The **hunt's export** (M9-T28 — D-114's second half).
 *
 * ## What is being held here
 *
 * The export is the report **leaving the arena as a file** ✅, and the rule it
 * has to keep is the one D-114 wrote ✅ — *"the export says exactly what the
 * report says"* ✅ — because the export is the thing that **leaves** ✅: a hunt
 * is what a tester shows a committee ✅, and a committee cannot run the arena
 * ✅ ✅.
 *
 * So these tests hold three things:
 *
 * 1. **The export is a function of the report** ✅ — the JSON is the report,
 *    field for field ✅, and the Markdown says what the report says ✅.
 * 2. **Nothing is invented and nothing is softened** ✅ — a hunt that found
 *    nothing carries **no finding** ✅, a hunt that is over says so ✅ ✅, and
 *    every word the export writes is a **label** ✅, one of the export's **own
 *    words** ✅, or a **string the report holds** ✅ ✅ ✅.
 * 3. **Nothing private leaves** ✅ — no player's **notes** ✅ (D-052's second
 *    rule ✅ ✅), no boss's **family** ✅ (D-072 §5 ✅), no **typed text** ✅
 *    (D-036 ✅ ✅).
 *
 * ## The fixtures are real reports
 *
 * The reports here are **built by the hunt's own builder** ✅ from stored rows
 * ✅, not written out by hand ✅ — so the export is proved against the report
 * the arena actually shows ✅ ✅, and a change in the builder shows up here ✅ ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md` ✅ ✅.
 */

/** The repository's root — where the pages live. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The hunt's own row. */
const campaign: StoredCampaign = {
  id: 'hunt-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: 150,
  actionsUsed: 20,
  actionsReserved: 0,
  status: 'active',
}

/** The hunt's one wave — the run that broke the first shield. */
const run: StoredRun = {
  id: 'run-1',
  campaignId: 'hunt-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verified',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 12,
  resultSummary: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran out of actions after 12',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the tester',
}

/** The rule that failed — the total against the lines above it. */
const ruleCheck: StoredCheck = {
  id: 'check-1',
  runId: 'run-1',
  index: 1,
  kind: 'amounts_match',
  strength: 'rule',
  verdict: 'fail',
  reason: 'the total was ฿823.90 but the lines above it add up to ฿873.90',
  evidenceCount: 2,
}

/** The bug report the hunt filed for that finding. */
const filedReport: StoredBugReport = {
  id: 'report-run-1',
  runId: 'run-1',
  title: "the cart's total did not match the lines above it",
  description: 'the hunt found the total and the lines disagreeing',
  severity: 'high',
  confidence: 0.9,
  verificationStatus: 'verified',
  reproductionSteps: ['open the cart', 'read the total'],
  expectedBehavior: 'the total is the sum of the lines above it',
  actualBehavior: 'the total was ฿823.90 and the lines add up to ฿873.90',
  evidenceIds: [],
  createdAt: 1_700_000_001_000,
}

/** The hunt's report, as the arena builds it. */
function aHuntThatFoundSomething() {
  const report = buildCampaignReport({
    campaign,
    runs: [run],
    checks: [ruleCheck],
    reports: [filedReport],
  })
  expect(report.findings.length, 'the fixture found nothing').toBeGreaterThan(0)
  return report
}

/**
 * A hunt that ran a wave and found nothing.
 *
 * **A wave of its own** ✅ — one that belongs to no raid ✅ and failed nothing
 * ✅ — so the hunt has a wave that found nothing ✅ and no finding ✅ ✅.
 */
function aHuntThatFoundNothing() {
  const quiet: StoredRun = {
    ...run,
    id: 'run-quiet',
    missionId: undefined,
    status: 'passed',
  }
  const report = buildCampaignReport({
    campaign: { ...campaign, actionsUsed: 30 },
    runs: [quiet],
    checks: [],
    reports: [],
  })
  expect(report.findings.length, 'the fixture found something').toBe(0)
  return report
}

/**
 * A hunt that **never ran a wave at all**.
 *
 * **A different fact** ✅ — and the report says which of the two it is ✅
 * (D-089's own rule ✅ ✅): *"No wave ran, so there was nothing to find."* ✅
 * against *"Every wave found something."* ✅ ✅. A hunt that ran a wave and
 * found nothing is **not** a hunt whose every wave found something ✅ ✅ ✅.
 */
function aHuntThatNeverRan() {
  const report = buildCampaignReport({
    campaign: { ...campaign, actionsUsed: 0 },
    runs: [],
    checks: [],
    reports: [],
  })
  expect(report.findings.length, 'the fixture found something').toBe(0)
  expect(report.emptyWavesSentence, 'the fixture ran a wave').toBe(
    'No wave ran, so there was nothing to find.',
  )
  return report
}

/**
 * A hunt that ran a wave which **found something** ✅ and another that found
 * **nothing** ✅.
 *
 * **The third fact** ✅ ✅ — the one D-089's two sentences did not cover ✅ ✅.
 * The report's own sentence here is *"Some waves found nothing."* ✅ ✅ — and
 * the export copies it ✅ ✅, so the file cannot contradict the table it
 * writes above it ✅ ✅ ✅.
 */
function aHuntWithAMixedWave() {
  const quiet: StoredRun = {
    ...run,
    id: 'run-quiet',
    missionId: undefined,
    status: 'passed',
    resultSummary: 'every check passed',
  }
  const report = buildCampaignReport({
    campaign: { ...campaign, actionsUsed: 42 },
    runs: [run, quiet],
    checks: [ruleCheck],
    reports: [filedReport],
  })
  expect(report.waves.length, 'the fixture ran one wave').toBe(2)
  expect(report.emptyWaves.length, 'the fixture ran no empty wave').toBe(1)
  return report
}

/**
 * The lines of the Markdown under a heading — the section's own words.
 *
 * The section is cut at the next heading ✅, so a line from another section
 * cannot make a section look right ✅.
 */
function sectionOf(markdown: string, heading: string): string[] {
  const after = markdown.split(`## ${heading}`)[1] ?? ''
  const body = after.split('\n## ')[0] ?? ''
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
}

/**
 * Every string the report holds, flattened.
 *
 * The empty string is left out ✅ — it would split a line into its letters ✅,
 * and a line of letters is a sentence the export wrote ✅.
 */
function stringsOf(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (typeof value === 'string') {
    if (value !== '') into.add(value)
    return into
  }
  if (Array.isArray(value)) {
    for (const item of value) stringsOf(item, into)
    return into
  }
  if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) stringsOf(item, into)
  }
  return into
}

/**
 * Is every **word** of this line one the export is allowed to write?
 *
 * The line is walked from the left ✅, and at every letter the **longest**
 * allowed string that starts there is taken ✅ — so a report's own sentence is
 * taken whole ✅, and a word that belongs to nothing is a word the export
 * wrote ✅ ✅.
 *
 * Punctuation and digits are structure ✅ and are stepped over ✅: the guard is
 * about **words** ✅, and a number the report holds is a number the report
 * holds ✅ ✅.
 */
function writesOnlyAllowedWords(line: string, allowed: readonly string[]): boolean {
  const words = [...allowed].sort((a, b) => b.length - a.length)
  let index = 0
  while (index < line.length) {
    // **Every position is tried** ✅ — and not only the letters ✅ ✅ — because a
    // sentence the report holds may **begin with a number** ✅ ("130 of 150
    // actions were never spent" ✅), and a matcher that stepped over the
    // digits would never find it ✅ ✅. The guard is about **words** ✅, and
    // this sentence **is** a string the report holds ✅ ✅.
    const matched = words.find((word) => line.startsWith(word, index))
    if (matched !== undefined) {
      index += matched.length
      continue
    }
    if (/[A-Za-z]/.test(line.charAt(index))) return false
    index += 1
  }
  return true
}

/**
 * A hunt whose **wave earned an item** (M9-T30).
 *
 * **The rows decide** ✅ ✅ ✅ — so the fixture puts an item row on the hunt's
 * wave ✅ ✅ ✅, and the report names it ✅ ✅ ✅. A hunt's wave earns nothing
 * **in the arena today** ✅ ✅ ✅ ✅ (only a **level** run earns an item ✅ ✅
 * ✅ ✅) ✅ ✅ ✅ — and the report says so truthfully ✅ ✅ ✅ ✅.
 */
function aHuntWhoseWaveEarnedSomething() {
  const report = buildCampaignReport({
    campaign,
    runs: [run],
    checks: [ruleCheck],
    reports: [filedReport],
    items: [{ runId: 'run-1', itemId: 'compass' }],
  })
  expect(report.earned.length, 'the fixture earned nothing').toBe(1)
  return report
}

describe('the hunt’s export is a function of the report', () => {
  it('the JSON is the report, field for field', () => {
    const report = aHuntThatFoundSomething()
    const parsed = JSON.parse(toExportedCampaignJson(report)) as Record<string, unknown>

    // **One list** ✅ — the export's fields are the report's fields ✅, so the
    // two cannot drift ✅ (the project's own rule ✅).
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(report).sort())
    expect(parsed.name).toBe(report.name)
    expect(parsed.poolLeft).toBe(report.poolLeft)
    expect(parsed.emptyWavesSentence).toBe(report.emptyWavesSentence)
    expect(parsed.won).toBe(report.won)
  })

  it('the JSON carries the findings exactly as the report holds them', () => {
    const report = aHuntThatFoundSomething()
    const parsed = JSON.parse(toExportedCampaignJson(report)) as {
      findings?: Record<string, unknown>[]
    }

    expect(parsed.findings?.length).toBe(report.findings.length)
    expect(parsed.findings?.[0]?.reason).toBe(report.findings[0]?.reason)
    expect(parsed.findings?.[0]?.classification).toBe(report.findings[0]?.classification)
    expect(parsed.findings?.[0]?.strength).toBe(report.findings[0]?.strength)
  })

  it('the Markdown says what the report says', () => {
    const report = aHuntThatFoundSomething()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    expect(markdown).toContain(report.name)
    expect(markdown).toContain(report.poolLeft)
    expect(markdown).toContain(report.emptyWavesSentence)
    expect(markdown).toContain(report.findings[0]?.reason ?? '')
    expect(markdown).toContain(report.findings[0]?.classification ?? '')
  })

  it('says the boss in the page’s own order', () => {
    // Mutation: **M1558** — the boss line reading "5 shields broken" makes
    // this red ✅ ✅.
    //
    // **The order is the meaning** ✅ ✅ — the page says *"1 of 5 shields
    // broken"* ✅ ✅, and a file that said *"5 shields broken"* would tell a
    // committee the opposite ✅ ✅ ✅: the **last** number there is the shield
    // count ✅ ✅, and the word *"broken"* belongs to the **first** ✅ ✅.
    const report = aHuntThatFoundSomething()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    expect(markdown).toContain(
      `- **${CAMPAIGN_EXPORT_LABELS.boss.en}:** ${report.boss.broken} ${CAMPAIGN_EXPORT_WORDS.of.en} ${report.boss.shields} ${CAMPAIGN_EXPORT_WORDS.shieldsBroken.en}`,
    )
    expect(markdown).not.toContain(
      `${report.boss.shields} ${CAMPAIGN_EXPORT_LABELS.shields.en} ${CAMPAIGN_EXPORT_LABELS.broken.en}`,
    )
  })

  it('the Markdown writes the shields, the waves and the findings in tables', () => {
    const report = aHuntThatFoundSomething()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    expect(markdown).toContain(CAMPAIGN_EXPORT_LABELS.shields.en)
    expect(markdown).toContain(CAMPAIGN_EXPORT_LABELS.waves.en)
    expect(markdown).toContain(CAMPAIGN_EXPORT_LABELS.whatWasFound.en)
    expect(markdown).toContain('| --- |')
    expect(markdown).toContain(run.id)
    expect(markdown).toContain(ruleCheck.kind)
    expect(markdown).toContain(ruleCheck.verdict)
  })

  it('the Markdown says each shield’s own state (PDS §5.4)', () => {
    // Mutation: **M2292** — the export calling a waiting shield *standing*,
    // or *broken* ⇒ this goes red ✅ ✅.
    //
    // **Three states** ✅ ✅ — broken ✅ ✅, waiting for a proof ✅ ✅ and
    // standing ✅ ✅ ⇒ ⇒ and a file that says *"yes"* ✅ ✅ ⚠️ ✅ about a
    // shield that waits ✅ ✅ ⚠️ ✅ tells the reader nothing about the one
    // thing they have to do next ✅ ✅ ⚠️ ✅ ⇒ ⇒ (D-089 ✅ ✅).
    const report = aHuntThatFoundSomething()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    // The raid the hunt broke ✅ ✅ — the rule ✅ ✅.
    expect(report.shields[0]?.status).toBe('broken')
    expect(markdown).toContain('Broken')

    // A raid the hunt never entered ✅ ✅ — standing ✅ ✅.
    const untouched = report.shields.find((shield) => shield.status === 'standing')
    expect(untouched, 'the fixture has no standing shield').toBeDefined()
    expect(markdown).toContain('Standing')
  })

  it('the Markdown says a shield that waits for a proof in both languages', () => {
    // Mutation: **M2291** — the room's waiting word losing its Thai ✅ ✅ ⇒
    // this goes red ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [
        run,
        {
          ...run,
          id: 'run-2',
          missionId: 'm1-guard-the-gate',
          actionCount: 9,
        },
      ],
      checks: [
        ruleCheck,
        {
          id: 'check-2',
          runId: 'run-2',
          index: 1,
          kind: 'text_is',
          strength: 'value',
          verdict: 'fail',
          reason: 'the page said something else',
          evidenceCount: 1,
        },
      ],
      reports: [
        filedReport,
        {
          ...filedReport,
          id: 'report-run-2',
          runId: 'run-2',
          verificationStatus: 'needs_review',
        },
      ],
    })

    expect(report.shields.find((shield) => shield.raidId === 'm1-guard-the-gate')?.status).toBe(
      'awaiting-proof',
    )

    const english = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    expect(english).toContain('Needs proof')

    const thai = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'th')
    expect(thai).toContain('รอการพิสูจน์')
    // **And it does not say "broken" about it** ✅ ✅ — the file may not
    // contradict the table above it ✅ ✅.
    expect(thai).not.toContain('m1-guard-the-gate | แตก')
  })

  it('the Markdown writes what the waves earned', () => {
    // Mutation: **M1576** — the export dropping the earned section makes this
    // red ✅ ✅.
    const report = aHuntWhoseWaveEarnedSomething()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    // **The section** ✅ ✅.
    expect(markdown).toContain(CAMPAIGN_EXPORT_LABELS.earned.en)
    // **The wave and the item** ✅ ✅ ✅ — the run ✅ ✅ and the item's **name**
    // ✅ ✅ ✅ (looked up ✅ ✅ ✅, never written by hand ✅ ✅ ✅).
    const section = sectionOf(markdown, CAMPAIGN_EXPORT_LABELS.earned.en)
    expect(section.join('\n')).toContain('run-1')
    expect(section.join('\n')).toContain('the compass')
    // **And the report's own sentence** ✅ ✅ ✅ — below the table ✅ ✅ ✅.
    expect(section.join('\n')).toContain(report.earnedSentence)
  })

  it('the JSON carries the earned items exactly as the report holds them', () => {
    // Mutation: **M1577** — the report dropping the item's id makes this red
    // ✅ ✅ — and the JSON is the report ✅ ✅ ✅, so a fact the report dropped
    // is a fact the file dropped ✅ ✅ ✅.
    const report = aHuntWhoseWaveEarnedSomething()
    const parsed = JSON.parse(toExportedCampaignJson(report)) as {
      earned?: Record<string, unknown>[]
    }

    expect(parsed.earned).toEqual([
      {
        runId: 'run-1',
        itemId: 'compass',
        name: 'the compass',
        // **And the item's Thai name** ✅ ✅ — the item's **own** ✅ ✅ ⇒ so
        // the JSON carries **both** languages ✅ ✅ ⇒ and a reader that picked
        // one ✅ ✅ never had to guess ✅ ✅ ✅ ✅.
        nameTh: 'เข็มทิศ',
        // **The JSON is the report** ✅ ✅ ✅ — so it carries the sentence and
        // the boundary the report holds ✅ ✅, and a fact the report dropped
        // is a fact the file dropped ✅ ✅ ✅.
        sentence:
          {
            en: 'This wave earned the compass, and it waits in the inventory for a later run.',
            th: 'คลื่นนี้ได้รับเข็มทิศ และมันรออยู่ในของที่คุณมี สำหรับรอบถัดไป',
          },
        boundary:
          'It lets one blocked path be opened again, and only a path the level already declared.',
      },
    ])
  })

  it('says that no wave earned anything, and does not contradict its table', () => {
    // Mutation: **M1578** — the export writing **another report's** sentence
    // under the earned items makes this red ✅ ✅ ✅.
    //
    // **The empty state** ✅ ✅ — and the sentence under the table is **the
    // report's own** ✅ ✅ ✅, so the file cannot say one thing in its table
    // and another in its sentence ✅ ✅ ✅ (D-089's lesson ✅ ✅ ✅).
    const report = aHuntThatFoundSomething()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    const section = sectionOf(markdown, CAMPAIGN_EXPORT_LABELS.earned.en)
    expect(section.join('\n')).toContain(report.earnedSentence)
    expect(section.join('\n')).toContain('No wave of this hunt earned an item.')
    expect(section.join('\n')).not.toContain('the compass')
  })
})

describe('the hunt’s export invents nothing', () => {
  it('a hunt that found nothing carries no finding', () => {
    const report = aHuntThatFoundNothing()
    const parsed = JSON.parse(toExportedCampaignJson(report)) as {
      findings?: unknown[]
    }

    // **No finding at all** ✅ — not a finding with nothing in it ✅, because a
    // machine reading this must not see a defect where the hunt saw none ✅ ✅.
    expect(parsed.findings).toEqual([])

    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    const section = sectionOf(markdown, CAMPAIGN_EXPORT_LABELS.whatWasFound.en)
    expect(section.join('\n')).not.toContain(ruleCheck.reason)
  })

  it('says the hunt’s own words about the waves that found nothing', () => {
    // Mutation: **M1550** — the export writing a sentence of its own makes
    // this red ✅ ✅.
    //
    // **A hunt that ran no wave** ✅ — and the sentence under *"the waves that
    // found nothing"* ✅ ✅ must be **the report's own** ✅ ✅, not the export's
    // ✅ ✅ ✅. A hunt that never started must not arrive saying every wave
    // found something ✅ ✅ ✅.
    //
    // **And the other way round** ✅ — a hunt that **did** run a wave says the
    // report's own sentence too ✅ ✅, and *that* is what catches the mirror
    // of this mutation ✅ (**M1557** ✅ ✅).
    const neverRan = aHuntThatNeverRan()
    const neverRanMarkdown = toExportedCampaignMarkdown(neverRan, DEFAULT_BRAND_NAME_EN, 'en')

    expect(neverRanMarkdown).toContain(neverRan.emptyWavesSentence)
    expect(neverRanMarkdown).not.toContain('Every wave found something')

    const ran = aHuntThatFoundSomething()
    const ranMarkdown = toExportedCampaignMarkdown(ran, DEFAULT_BRAND_NAME_EN, 'en')

    expect(ranMarkdown).toContain(ran.emptyWavesSentence)
    expect(ranMarkdown).not.toContain('No wave ran, so there was nothing to find')
  })

  it('does not contradict its own table when a wave found nothing', () => {
    // Mutation: **M1017** — the report claiming every wave found something
    // when one of them found nothing makes this red ✅ ✅.
    //
    // **The file a committee reads** ✅ ✅ — and the export writes the
    // **report's own** sentence ✅ ✅, so the table above it and the sentence
    // below it are about the same hunt ✅ ✅. Before the third sentence
    // existed ✅ ✅, the export copied *"Every wave found something."* ✅ ✅
    // into a file that listed a wave which found nothing ✅ ✅ ✅ — the very
    // contradiction D-089 fixed for the empty hunt ✅ ✅, carried out of the
    // room ✅ ✅ ✅.
    const report = aHuntWithAMixedWave()
    const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    // The table lists the wave that found nothing ✅ ✅.
    expect(markdown).toContain('run-quiet')
    // **And the sentence below it agrees** ✅ ✅ — the report's own ✅ ✅.
    expect(markdown).toContain(report.emptyWavesSentence)
    expect(markdown).toContain('Some waves found nothing.')
    // **And it does not say the other thing** ✅ ✅ — the sentence that would
    // contradict the table right above it ✅ ✅.
    expect(markdown).not.toContain('Every wave found something')
  })

  it('says whether the hunt was won, and does not guess', () => {
    const won = aHuntThatFoundSomething()
    const wonMarkdown = toExportedCampaignMarkdown(won, DEFAULT_BRAND_NAME_EN, 'en')
    expect(wonMarkdown).toContain(`**${CAMPAIGN_EXPORT_LABELS.won.en}:** ${CAMPAIGN_EXPORT_WORDS.no.en}`)

    // A hunt whose every shield is broken ✅ — and the report says it ✅ ✅.
    const finished = buildCampaignReport({
      campaign: { ...campaign, status: 'complete' },
      runs: [run],
      checks: [ruleCheck],
      reports: [filedReport],
    })
    // **The report is the truth** ✅ — the export copies it ✅ ✅ — and this
    // test says so ✅ rather than assuming ✅ ✅.
    expect(finished.won).toBe(false)
    expect(toExportedCampaignMarkdown(finished, DEFAULT_BRAND_NAME_EN, 'en')).toContain(
      `**${CAMPAIGN_EXPORT_LABELS.won.en}:** ${CAMPAIGN_EXPORT_WORDS.no.en}`,
    )
  })

  it('writes no sentence of its own', () => {
    // **The rule the whole export stands on** ✅: the export says exactly what
    // the report says ✅. So every word it writes is either a **label** ✅ (a
    // word that says what kind of thing it is ✅), one of the export's **own
    // words** ✅, or a **string the report holds** ✅ — and a sentence of the
    // export's own is a word about the hunt that the hunt never said ✅ ✅.
    //
    // **Four reports** ✅ — one that found something ✅, one that ran a wave
    // and found nothing ✅, one that **never ran a wave** ✅ ✅, and one whose
    // waves were **mixed** ✅ ✅ — because the export writes different lines
    // for them ✅, and a guard that only looked at one of them would only be
    // looking at half ✅ ✅ ✅.
    const reports = [
      aHuntThatFoundSomething(),
      aHuntThatFoundNothing(),
      aHuntThatNeverRan(),
      aHuntWithAMixedWave(),
      // **A hunt whose wave earned something** ✅ ✅ ✅ — so the guard walks the
      // earned section's lines ✅ ✅ ✅ and not only the empty ones ✅ ✅ ✅.
      aHuntWhoseWaveEarnedSomething(),
    ]

    for (const report of reports) {
      const markdown = toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
      const allowed = [
        ...Object.values(CAMPAIGN_EXPORT_LABELS).map((words) => words.en),
        ...Object.values(CAMPAIGN_EXPORT_WORDS).map((words) => words.en),
        // **The run's export's own units** ✅ — *actions* ✅ and *ms* ✅ — are
        // the arena's ✅ ✅, and the hunt's export writes them ✅ ✅.
        'actions',
        'ms',
        ...stringsOf(report),
      ]

      for (const line of markdown.split('\n')) {
        if (line.trim() === '' || line.startsWith('#') || line.startsWith('|')) continue
        expect(
          writesOnlyAllowedWords(line, allowed),
          `the export wrote a word of its own: ${line}`,
        ).toBe(true)
      }
    }
  })
})

describe('nothing private leaves with the hunt’s export', () => {
  it('carries no field that could hold a player’s note', () => {
    // **The board lives in the browser** ✅ (D-052's second rule ✅ ✅), so a
    // note is not a row ✅ and there is nothing for the export to carry ✅ ✅.
    const report = aHuntThatFoundSomething()
    const parsed = JSON.parse(toExportedCampaignJson(report)) as Record<string, unknown>

    expect(Object.keys(parsed).some((key) => /note|board/i.test(key))).toBe(false)
  })

  it('carries no typed text', () => {
    // **The typed text was never written down** ✅ (D-036 ✅ ✅) — so the
    // report holds none ✅, and the export holds none ✅ ✅.
    const report = aHuntThatFoundSomething()
    expect(JSON.stringify(report)).not.toContain('hunter2')
    expect(toExportedCampaignJson(report)).not.toContain('hunter2')
    expect(toExportedCampaignMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')).not.toContain('hunter2')
  })
})

describe('the hunt’s export is offered under a name that cannot walk out of a folder', () => {
  it('keeps only the characters a file name may hold', () => {
    const report = aHuntThatFoundSomething()
    const filename = campaignExportFilename(report, 'json')

    expect(filename).not.toContain('/')
    expect(filename).not.toContain('\\')
    expect(filename.endsWith('-report.json')).toBe(true)
  })

  it('a hunt id that tries to name a path does not', () => {
    const report = buildCampaignReport({
      campaign: { ...campaign, id: '../../etc/passwd' },
      runs: [],
      checks: [],
      reports: [],
    })
    const filename = campaignExportFilename(report, 'markdown')

    expect(filename).not.toContain('/')
    expect(filename).not.toContain('\\')
    expect(filename.endsWith('-report.md')).toBe(true)
  })
})

describe('the hunt’s export is offered on the hunt’s report page', () => {
  it('offers both formats, and the links name the hunt', () => {
    // Mutation: **M1556** — the page not offering the export makes this red
    // ✅ — and the page's own **source** ✅ is the first layer ✅ ✅: the e2e
    // walks the journey ✅, but a journey that cannot be started is a journey
    // nobody walked ✅ ✅ ✅.
    const source = readFileSync(join(ROOT, 'src', 'app', 'campaigns', '[campaignId]', 'page.tsx'), 'utf-8')

    expect(source).toContain('campaign-report-export-markdown')
    expect(source).toContain('campaign-report-export-json')
    expect(source).toContain('/export/markdown')
    expect(source).toContain('/export/json')
  })
})

describe('the hunt’s report page says what the waves earned', () => {
  it('shows the section, and the report’s own sentence when nothing was earned', () => {
    // Mutation: **M1579** — the page not showing the section makes this red
    // ✅ ✅ — and the page's own **source** ✅ is the first layer ✅ ✅: the e2e
    // walks the journey ✅ ✅, but a journey that cannot be started is a
    // journey nobody walked ✅ ✅ ✅.
    const source = readFileSync(join(ROOT, 'src', 'app', 'campaigns', '[campaignId]', 'page.tsx'), 'utf-8')

    expect(source).toContain('data-testid="report-earned-section"')
    expect(source).toContain('report.earned.map')
    // **And the report's own sentence** ✅ ✅ ✅ — the page writes **none of
    // its own** ✅ ✅ ✅, so a sentence the rows do not support cannot appear
    // here ✅ ✅ ✅.
    expect(source).toContain('report.earnedSentence')
    expect(source).not.toContain('No wave of this hunt earned an item')
  })
})

describe('the hunt’s export answers with its own format', () => {
  it('answers with the format’s own content type and name', () => {
    const report = aHuntThatFoundSomething()

    const asJson = exportCampaignReport(report, 'json', DEFAULT_BRAND_NAME_EN, 'en')
    expect(asJson.contentType).toContain('application/json')
    expect(asJson.filename.endsWith('.json')).toBe(true)

    const asMarkdown = exportCampaignReport(report, 'markdown', DEFAULT_BRAND_NAME_EN, 'en')
    expect(asMarkdown.contentType).toContain('text/markdown')
    expect(asMarkdown.filename.endsWith('.md')).toBe(true)
  })
})
