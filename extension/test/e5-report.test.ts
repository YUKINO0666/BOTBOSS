import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { buildRunReport } from '../src/core/reports/build-report'
import { toMarkdown, toPlain } from '../src/core/reports/export'
import { NOTHING_WAS_NOT_CHECKED } from '../src/core/reports/limitations'
import { closeExtensionDatabase, openExtensionDatabase } from '../src/store/database'
import { readRunReport } from '../src/store/report'
import { writeRunRecords, type StoredRun, type StoredStep } from '../src/store/records'
import { panelDocument } from '../src/ui/panel-document'

/**
 * The report, the export and the panel, with the limitations (E5).
 *
 * > **What was not checked stays on the page** — and the report that is read
 * > back from the database is the report that was built during the run.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The report carries the limitations and their counts** — and the
 *    counts carry **all six kinds**, so a zero is visible.
 * 2. **The export is a view of the report** — never a second builder — so
 *    the file and the screen cannot disagree.
 * 3. **The section is always there** (D-122) — and when nothing was limited
 *    it says so in a sentence looked up in code.
 * 4. **The report read back from the database is the same report** — the
 *    discovery and the hypotheses are rows now, so the two cannot disagree
 *    about what was not checked.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a section that is missing, a count that is
 * missing, and a report read back from the database that says a hypothesis
 * was never checked when the live report had said it was checked.
 */

/** A run, in the shape the report reads. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'passed',
    startedAt: 1000,
    durationMs: 500,
    summary: "the project's own commands, declared in package.json, in 2 steps",
    ...overrides,
  }
}

/** A step, in the shape the report reads. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    cwd: '/workspace/project',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    detail: 'the command exited with 0',
    ...overrides,
  }
}

describe('the report carries the limitations', () => {
  it('lists what was not checked, and counts it', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [
        aStep({
          id: 'step-1',
          status: 'skipped',
          refusalCode: 'NO_APPROVAL',
          detail: 'the step was declined: nobody approved this command',
        }),
      ],
      evidence: [],
    })

    expect(report.limitations).toHaveLength(1)
    expect(report.limitations[0]?.kind).toBe('not_approved')
    expect(report.limitationCounts.not_approved).toBe(1)
  })

  it('counts every kind, so a zero is visible', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })

    // **All six keys** — a missing count and a count of zero are different
    // things, and only one of them is a fact.
    expect(Object.keys(report.limitationCounts)).toHaveLength(6)
    expect(report.limitationCounts.not_read).toBe(0)
    expect(report.limitationCounts.untested).toBe(0)
  })

  it('has an empty list on a run that checked everything', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })

    expect(report.limitations).toEqual([])
  })
})

describe('the export is a view of the report', () => {
  it('carries the list and the counts', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [
        aStep({
          status: 'skipped',
          refusalCode: 'RISK_NOT_COVERED',
          detail: 'the step was declined: the approval does not cover what this command may do',
        }),
      ],
      evidence: [],
    })

    const plain = toPlain(report)

    expect(plain.limitations).toHaveLength(1)
    expect(plain.limitations[0]?.kind).toBe('not_approved')
    expect(plain.limitationCounts.not_approved).toBe(1)
  })

  it('never leaves the limitations out of the JSON', () => {
    // **An empty list is a fact; a missing field is not** — a tool reading
    // the export must be able to tell "nothing was limited" from "this
    // export does not say".
    const plain = toPlain(buildRunReport({ run: aRun(), steps: [], evidence: [] }))

    expect(plain.limitations).toEqual([])
    expect(plain.limitationCounts).toBeDefined()
  })

  it('prints the section in the Markdown, with its counts', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [
        aStep({
          status: 'not_verified',
          detail: 'the step was never run: the plan stopped before this step',
        }),
      ],
      evidence: [],
    })

    const markdown = toMarkdown(report)

    expect(markdown).toContain('## What was not checked')
    expect(markdown).toContain('| Not verified | 1 |')
    expect(markdown).toContain('the plan stopped before this step')
    // **And the kinds that were not hit are still counted** — a zero is
    // visible.
    expect(markdown).toContain('| Not approved | 0 |')
  })

  it('says so in the empty case, with the looked-up sentence', () => {
    const markdown = toMarkdown(buildRunReport({ run: aRun(), steps: [], evidence: [] }))

    expect(markdown).toContain('## What was not checked')
    expect(markdown).toContain(NOTHING_WAS_NOT_CHECKED)
  })
})

describe('the panel shows the section', () => {
  it('has the section in the document', () => {
    const document = panelDocument()

    // **The document's own source is read and held** — a view that is not
    // wired would show nothing, and the person would see an empty panel.
    //
    // **The call, and not the words** — the heading's phrase also appears in
    // the source's own comment, so a test that looked for the phrase alone
    // would have been green whatever the panel showed. **A guard that cannot
    // fail is not a check** (rule 9).
    expect(document).toContain("section(root, 'What was not checked')")
    expect(document).toContain('message.limitations')
  })
})

describe('the report read back from the database is the same report', () => {
  /** A temporary directory for one test. */
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-extension-e5-'))
  })

  afterEach(async () => {
    closeExtensionDatabase()
    await rm(directory, { recursive: true, force: true })
  })

  it('carries the discovery, so the two reports agree', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const run = aRun({
      discovery: { tests: ['src/orders.test.ts'], complete: false, unknown: false },
    })

    writeRunRecords(db, { run, steps: [aStep()], evidence: [] })

    const live = buildRunReport({ run, steps: [aStep()], evidence: [] })
    const read = readRunReport(db, 'run-1')

    expect(read?.discovery?.tests).toEqual(['src/orders.test.ts'])
    // **The limitation the discovery gives is in both** — the live report
    // and the one read back from the database say the same thing.
    expect(live.limitations.map((entry) => entry.kind)).toContain('not_read')
    expect(read?.limitations.map((entry) => entry.kind)).toContain('not_read')
    db.close()
  })

  it('carries the hypotheses, so a hypothesis is not forgotten', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const run = aRun()
    const hypothesis = {
      id: 'hypothesis-1',
      runId: 'run-1',
      rank: 1,
      reason: 'the order function changed its signature',
      evidencePath: 'src/orders/parse.ts',
      unknowns: ['whether the caller handles the empty list'],
      radiusMeasured: true,
    }

    writeRunRecords(db, {
      run,
      steps: [aStep()],
      evidence: [],
      hypotheses: [hypothesis],
    })

    const read = readRunReport(db, 'run-1')

    // **The hypothesis is in the report** — and, since no step shows it, it
    // is in the limitations too. A read-back report that left the
    // hypotheses out would say nothing was unchecked while the live report
    // said something was.
    expect(read?.hypotheses).toHaveLength(1)
    expect(read?.limitations.map((entry) => entry.kind)).toContain('untested')
    db.close()
  })

  it('carries the refusal code, so the kind can be told', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const run = aRun()

    writeRunRecords(db, {
      run,
      steps: [
        aStep({
          status: 'skipped',
          refusalCode: 'NO_APPROVAL',
          detail: 'the step was declined: nobody approved this command',
        }),
      ],
      evidence: [],
    })

    const read = readRunReport(db, 'run-1')

    expect(read?.limitations[0]?.kind).toBe('not_approved')
    db.close()
  })
})
