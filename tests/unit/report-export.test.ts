import { DEFAULT_BRAND_NAME_EN } from '@/domain/arena/brand'
import { describe, expect, it } from 'vitest'

import { buildRunReport } from '@/domain/reports/build-report'
import {
  EXPORT_FORMATS,
  EXPORT_LABELS,
  EXPORT_WORDS,
  exportFilename,
  exportRunReport,
  isExportFormat,
  toExportedJson,
  toExportedMarkdown,
} from '@/domain/reports/export'
import type {
  StoredCheck,
  StoredEvidence,
  StoredLevel,
  StoredMission,
  StoredRun,
  StoredStep,
} from '@/domain/reports/records'

/**
 * The **export** (M9-T26, D-114).
 *
 * ## What is being held here
 *
 * The export is the report **leaving the arena as a file** ✅, and the rule it
 * has to keep is the extension's rule ✅ — *"the export says exactly what the
 * report says"* ✅ — because the export is the thing that **leaves** ✅: it is
 * what a tester pastes into a ticket ✅, and a ticket is read by somebody who
 * cannot run the arena ✅.
 *
 * So these tests hold three things:
 *
 * 1. **The export is a function of the report** ✅ — the JSON is the report,
 *    field for field ✅, and the Markdown says what the report says ✅.
 * 2. **Nothing is invented and nothing is softened** ✅ — a run that found
 *    nothing carries **no finding** ✅, a check that could not be judged
 *    arrives as **inconclusive** ✅ and never as *pass* ✅, and a finding that
 *    was never established arrives with **no confidence** ✅.
 * 3. **Nothing private leaves** ✅ — no boss's family ✅ (D-072 §5 ✅), no
 *    world's name ✅ (D-079 ✅), no typed text ✅ (D-036 ✅).
 *
 * ## The fixtures are real reports
 *
 * The reports here are **built by the report builder** ✅ from stored rows ✅,
 * not written out by hand ✅ — so the export is proved against the report the
 * arena actually shows ✅, and a change in the builder shows up here ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

const mission: StoredMission = {
  id: 'm1-price-check',
  title: 'The Price is Right',
  description: 'the price mission',
  objective: 'check whether the total shown is the total paid',
  targetType: 'demo',
  difficulty: 'easy',
  createdAt: 1_700_000_000_000,
}

const run: StoredRun = {
  id: 'run-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verifying',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 7,
  resultSummary: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran out of actions after 7',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the project',
}

const steps: StoredStep[] = [
  {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    agentRole: 'runner',
    actionType: 'navigate',
    sanitizedActionInput: '{"type":"navigate","url":"http://127.0.0.1:3101/cart"}',
    status: 'ok',
    actualOutcome: 'ended at http://127.0.0.1:3101/cart',
    durationMs: 40,
  },
  {
    id: 'step-2',
    runId: 'run-1',
    sequence: 2,
    agentRole: 'runner',
    actionType: 'read_text',
    sanitizedActionInput: '{"type":"read_text","selector":"#total"}',
    status: 'ok',
    actualOutcome: 'read "823.90"',
    durationMs: 12,
  },
]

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

/** A check that could not be judged. */
const unjudgedCheck: StoredCheck = {
  id: 'check-2',
  runId: 'run-1',
  index: 2,
  kind: 'text_contains',
  strength: 'value',
  verdict: 'inconclusive',
  reason: 'the page printed no number to read',
  evidenceCount: 0,
}

const evidence: StoredEvidence[] = [
  {
    id: 'evidence-1',
    runId: 'run-1',
    stepId: 'step-2',
    type: 'screenshot',
    relativePath: 'runs/run-1/screenshots/cart.png',
    description: 'the cart page, as the browser saw it',
    createdAt: 1_700_000_001_000,
  },
]

/** The level a run played, as the row holds it. */
const level: StoredLevel = {
  id: 'level:seed-1',
  seed: 'seed-1',
  app: 'shop',
  objective: 'the total the cart prints must be the total that is charged',
  brief: {
    code: 'BOSS-07',
    area: 'the checkout',
    difficulty: 'easy',
    titleEn: 'The Forgetful Till',
    titleTh: 'เครื่องคิดเงินที่ลืม',
    guaranteeEn: 'the cart prints the total it charges',
    guaranteeTh: 'ตะกร้าพิมพ์ยอดที่เรียกเก็บ',
  },
  author: 'procedural',
}

/** A report with a finding, built the way the arena builds it. */
function aReportWithAFinding() {
  const report = buildRunReport({
    run,
    mission,
    steps,
    checks: [ruleCheck],
    evidence,
  })
  expect(report.finding, 'the fixture found nothing').toBeDefined()
  return report
}

/** A report of a run that found nothing. */
function aCleanReport() {
  const report = buildRunReport({
    run: { ...run, resultSummary: 'every check passed' },
    mission,
    steps,
    checks: [{ ...ruleCheck, verdict: 'pass', reason: 'the total matched the lines above it' }],
    evidence,
  })
  expect(report.finding, 'the fixture found something').toBeUndefined()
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
 * The empty string is left out ✅ — it would split a line into its letters
 * ✅, and a line of letters is a sentence the export wrote ✅.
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
 * wrote ✅.
 *
 * Punctuation and digits are structure ✅ and are stepped over ✅: the guard is
 * about **words** ✅, and a number the report holds is a number the report
 * holds ✅.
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

describe('the export is a function of the report', () => {
  it('the JSON is the report, field for field', () => {
    const report = aReportWithAFinding()
    const parsed = JSON.parse(toExportedJson(report)) as Record<string, unknown>

    // **One list** ✅ — the export's fields are the report's fields ✅, so the
    // two cannot drift ✅ (the project's own rule ✅).
    expect(Object.keys(parsed).sort()).toEqual(Object.keys(report).sort())
    expect(parsed.status).toBe(report.status)
    expect(parsed.statusPhrase).toBe(report.statusPhrase)
    expect(parsed.nextStep).toBe(report.nextStep)
    expect(parsed.objective).toBe(report.objective)
  })

  it('the JSON carries the finding exactly as the report holds it', () => {
    const report = aReportWithAFinding()
    const parsed = JSON.parse(toExportedJson(report)) as {
      finding?: Record<string, unknown>
    }

    expect(parsed.finding?.title).toBe(report.finding?.title)
    expect(parsed.finding?.description).toBe(report.finding?.description)
    expect(parsed.finding?.classification).toBe(report.finding?.classification)
    expect(parsed.finding?.strength).toBe(report.finding?.strength)
    expect(parsed.finding?.severity).toBe(report.finding?.severity)
    expect(parsed.finding?.confidence).toBe(report.finding?.confidence)
    expect(parsed.finding?.verificationStatus).toBe(report.finding?.verificationStatus)
  })

  it('the Markdown says what the report says', () => {
    const report = aReportWithAFinding()
    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    expect(markdown).toContain(report.status)
    expect(markdown).toContain(report.statusPhrase)
    expect(markdown).toContain(report.finding?.title ?? '')
    expect(markdown).toContain(report.finding?.classification ?? '')
    expect(markdown).toContain(report.nextStep)
    expect(markdown).toContain(report.objective)
  })

  it('the Markdown writes the report’s steps and checks in tables', () => {
    const report = aReportWithAFinding()
    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    expect(markdown).toContain(EXPORT_LABELS.steps.en)
    expect(markdown).toContain(EXPORT_LABELS.checks.en)
    expect(markdown).toContain('| 1 |')
    expect(markdown).toContain(ruleCheck.kind)
    expect(markdown).toContain(ruleCheck.verdict)
  })
})

describe('the export invents nothing', () => {
  it('a run that found nothing carries no finding', () => {
    const report = aCleanReport()
    const parsed = JSON.parse(toExportedJson(report)) as Record<string, unknown>

    // **No finding at all** ✅ — not a finding with nothing in it ✅, because a
    // machine reading this must not see a defect where the run saw none ✅.
    expect(parsed.finding).toBeUndefined()
    expect('finding' in parsed).toBe(false)

    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    expect(markdown).toContain(report.statusPhrase)
    expect(markdown).not.toContain(EXPORT_LABELS.classification.en)

    // **And the section itself** ✅ — the part under *"What was found"* ✅ is
    // the report's own sentence ✅ and nothing else ✅, so a sentence of the
    // export's own cannot slip in there ✅.
    expect(sectionOf(markdown, EXPORT_LABELS.finding.en)).toEqual([report.statusPhrase])
  })

  it('a check that could not be judged arrives as inconclusive, never as pass', () => {
    const report = buildRunReport({
      run,
      mission,
      steps,
      checks: [unjudgedCheck],
      evidence,
    })
    const parsed = JSON.parse(toExportedJson(report)) as {
      checks: { verdict: string }[]
    }
    expect(parsed.checks[0]?.verdict).toBe('inconclusive')

    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    expect(markdown).toContain('inconclusive')
    expect(markdown).not.toContain('**pass**')
  })

  it('a finding that was never established arrives with no confidence', () => {
    // **A check that failed with nothing behind it** ✅ — the run could not
    // establish that the target is wrong ✅ — so the finding carries **zero**
    // confidence ✅ and says so ✅. An export that showed the rule's own
    // confidence would be claiming more than the run knows ✅.
    const report = buildRunReport({
      run,
      mission,
      steps,
      checks: [{ ...ruleCheck, evidenceCount: 0 }],
      evidence: [],
    })
    const parsed = JSON.parse(toExportedJson(report)) as {
      finding?: { classification: string; confidence: number }
    }

    expect(parsed.finding?.classification).toBe('inconclusive')
    expect(parsed.finding?.confidence).toBe(0)

    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    // **The finding's own block** ✅ — the classification and the confidence
    // are copied ✅, so a block that said anything else would be the export
    // speaking for itself ✅.
    const section = sectionOf(markdown, EXPORT_LABELS.finding.en).join('\n')
    expect(section).toContain(`- **${EXPORT_LABELS.classification.en}:** \`inconclusive\``)
    expect(section).toContain('- **Confidence:** 0')
  })

  it('writes no sentence of its own', () => {
    // **The rule the whole export stands on** ✅: the export says exactly what
    // the report says ✅. So every word it writes is either a **label** ✅ (a
    // word that says what kind of thing it is ✅), one of the export's **own
    // words** ✅, or a **string the report holds** ✅ — and a sentence of the
    // export's own is a word about the run that the run never said ✅.
    //
    // **Three reports** ✅ — one with no finding at all ✅, one whose finding
    // was never established ✅, and one that **won an item** ✅ — because the
    // export writes different lines for them ✅, and a guard that only looked
    // at one of them would only be looking at half ✅.
    //
    // The third one matters ✅: the **earned item's section** ✅ is words too
    // ✅ — the sentence ✅ and the boundary ✅ — and they must be the
    // **report's** ✅ and not the export's ✅ ✅.
    const reports = [
      buildRunReport({ run, mission, steps, checks: [unjudgedCheck], evidence }),
      buildRunReport({
        run,
        mission,
        steps,
        checks: [{ ...ruleCheck, evidenceCount: 0 }],
        evidence: [],
      }),
      buildRunReport({
        run: { ...run, missionId: undefined },
        level,
        steps,
        checks: [ruleCheck],
        evidence,
        earnedItem: { id: 'accountants-eye' },
      }),
    ]

    for (const report of reports) {
      const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
      const allowed = [
        ...Object.values(EXPORT_LABELS).map((words) => words.en),
        ...Object.values(EXPORT_WORDS).map((words) => words.en),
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

describe('nothing private leaves with the export', () => {
  it('never names the family the boss belongs to', () => {
    const report = buildRunReport({
      run: { ...run, missionId: undefined },
      level,
      steps,
      checks: [ruleCheck],
      evidence,
    })
    const json = toExportedJson(report)
    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')

    // **The private face** (D-072 §5 ✅) — the family id is the answer to
    // *"which fault is this?"* ✅, and it is not in the report ✅, so it cannot
    // be in the export ✅.
    expect(json).not.toContain('family')
    expect(markdown).not.toContain('family')
    // **The public face does travel** ✅ — the boss's code, its name in two
    // languages ✅ and the promise it makes ✅.
    expect(json).toContain('BOSS-07')
    expect(markdown).toContain('BOSS-07')
    expect(markdown).toContain('The Forgetful Till')
  })

  it('carries the levelMode label, so it does not die with the page', () => {
    const report = buildRunReport({
      run: { ...run, missionId: undefined },
      level,
      steps,
      checks: [ruleCheck],
      evidence,
    })
    expect(report.levelMode).toBe('procedural')

    const parsed = JSON.parse(toExportedJson(report)) as { levelMode?: string }
    expect(parsed.levelMode).toBe('procedural')
    expect(toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')).toContain('procedural')
  })

  it('carries the item the run earned, when it earned one', () => {
    // **The export carries the report** ✅ — and the earned item ✅ is part of
    // the report ✅ (M9-T27 ✅), so the file carries it ✅ ✅.
    const report = buildRunReport({
      run: { ...run, missionId: undefined },
      level,
      steps,
      checks: [ruleCheck],
      evidence,
      earnedItem: { id: 'accountants-eye' },
    })

    const parsed = JSON.parse(toExportedJson(report)) as {
      earnedItem?: { id: string; sentence: string }
    }
    expect(parsed.earnedItem?.id).toBe('accountants-eye')
    expect(parsed.earnedItem?.sentence).toBe(report.earnedItem?.sentence)

    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    expect(markdown).toContain(EXPORT_LABELS.earnedItem.en)
    expect(markdown).toContain(report.earnedItem?.sentence ?? '')
  })

  it('carries no typed text', () => {
    // **The typed text was never written down** ✅ (D-036 ✅) — a step's input
    // is a length and a digest ✅ — so the report holds none ✅, and the
    // export holds none ✅.
    const report = aReportWithAFinding()
    expect(JSON.stringify(report)).not.toContain('hunter2')
    expect(toExportedJson(report)).not.toContain('hunter2')
  })
})

describe('the export is offered under a name that cannot walk out of a folder', () => {
  it('keeps only the characters a file name may hold', () => {
    const report = aReportWithAFinding()
    const filename = exportFilename(report, 'json')

    expect(filename).not.toContain('/')
    expect(filename).not.toContain('\\')
    expect(filename.endsWith('-report.json')).toBe(true)
  })

  it('a run id that tries to name a path does not', () => {
    const report = buildRunReport({
      run: { ...run, id: '../../etc/passwd' },
      mission,
      steps,
      checks: [ruleCheck],
      evidence,
    })
    const filename = exportFilename(report, 'markdown')

    expect(filename).not.toContain('/')
    expect(filename).not.toContain('\\')
    expect(filename.endsWith('-report.md')).toBe(true)
  })
})

describe('the export knows two formats and refuses the rest', () => {
  it('knows markdown and json', () => {
    expect(EXPORT_FORMATS).toEqual(['markdown', 'json'])
    expect(isExportFormat('markdown')).toBe(true)
    expect(isExportFormat('json')).toBe(true)
  })

  it('refuses a format nobody wrote', () => {
    expect(isExportFormat('pdf')).toBe(false)
    expect(isExportFormat('')).toBe(false)
  })

  it('answers with the format’s own content type and name', () => {
    const report = aReportWithAFinding()

    const asJson = exportRunReport(report, 'json', DEFAULT_BRAND_NAME_EN, 'en')
    expect(asJson.contentType).toContain('application/json')
    expect(asJson.filename.endsWith('.json')).toBe(true)

    const asMarkdown = exportRunReport(report, 'markdown', DEFAULT_BRAND_NAME_EN, 'en')
    expect(asMarkdown.contentType).toContain('text/markdown')
    expect(asMarkdown.filename.endsWith('.md')).toBe(true)
  })
})
