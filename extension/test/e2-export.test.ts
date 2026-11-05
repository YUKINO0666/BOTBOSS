import { describe, expect, it } from 'vitest'

import { buildRunReport } from '../src/core/reports/build-report'
import { EXPORT_FORMATS, toJson, toMarkdown, toPlain } from '../src/core/reports/export'
import type { StoredRun, StoredStep } from '../src/store/records'

/**
 * The export (E2-T6).
 *
 * > Markdown and JSON, carrying the same statuses. **An export must not
 * > launder an unverified check into an apparent fact.**
 *
 * ## The rule this file exists to keep
 *
 * **The export says exactly what the report says.** The danger of an export
 * is that it is the thing that *leaves* — it is what a developer pastes into
 * a ticket, and a ticket is read by somebody who cannot run the extension.
 * So a check that was never verified must not arrive as a check that passed.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a step that never ran exported as a failure, a
 * missing count key, and a label whose pipe would break the table.
 */

/** A run, in the shape the builder reads. */
function aRun(): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'passed',
    startedAt: 1000,
    completedAt: 1500,
    durationMs: 500,
    approvedBy: 'Ploy',
    summary: "the project's own commands, declared in package.json, in 2 steps",
  }
}

/** A step, in the shape the builder reads. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    argv: '["npm","test"]',
    cwd: '/workspace/project',
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    exitCode: 0,
    durationMs: 400,
    detail: 'the command exited with 0, which is the code the project says means success',
    ...overrides,
  }
}

describe('the export carries the same statuses the report holds', () => {
  it('has two formats', () => {
    expect([...EXPORT_FORMATS]).toEqual(['markdown', 'json'])
  })

  it('exports the same counts the report holds', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'passed' }), aStep({ id: 'step-2', sequence: 2, status: 'not_verified' })],
      evidence: [],
    })
    const exported = toPlain(report)
    expect(exported.counts).toEqual(report.counts)
    expect(exported.status).toBe(report.status)
    expect(exported.steps.map((step) => step.status)).toEqual(
      report.steps.map((step) => step.status),
    )
  })

  it('exports every one of the six counts, so a zero is visible', () => {
    const report = buildRunReport({ run: aRun(), steps: [], evidence: [] })
    const exported = toPlain(report)
    expect(Object.keys(exported.counts).sort()).toEqual(
      [
        'failed',
        'inconclusive',
        'infrastructure_failure',
        'not_verified',
        'passed',
        'skipped',
      ].sort(),
    )
  })
})

describe('the JSON is the report, as data', () => {
  it('parses', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })
    const parsed = JSON.parse(toJson(report)) as Record<string, unknown>
    expect(parsed.runId).toBe('run-1')
    expect(parsed.plannerMode).toBe('scripted')
  })

  it('says a check that never ran is not verified, in the machine own words', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'not_verified' })],
      evidence: [],
    })
    const parsed = JSON.parse(toJson(report)) as { steps: { status: string }[] }
    expect(parsed.steps[0]?.status).toBe('not_verified')
  })

  it('carries no finding at all when nothing failed', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })
    const parsed = JSON.parse(toJson(report)) as { finding?: unknown }
    expect(parsed.finding).toBeUndefined()
  })
})

describe('the Markdown is the report, for a person', () => {
  it('writes a check that never ran as Not Verified', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'not_verified' })],
      evidence: [],
    })
    const markdown = toMarkdown(report)
    expect(markdown).toContain('Not Verified')
    expect(markdown).not.toContain('| **Passed** |')
  })

  it('writes the counts of all six statuses', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })
    const markdown = toMarkdown(report)
    for (const label of [
      'Passed',
      'Failed',
      'Inconclusive',
      'Skipped',
      'Infrastructure Failure',
      'Not Verified',
    ]) {
      expect(markdown).toContain(`| ${label} |`)
    }
  })

  it('says the plan was made by the scripted planner', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })
    expect(toMarkdown(report)).toContain('`scripted`')
  })

  it('says nothing was established when there is no finding', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })
    expect(toMarkdown(report)).toContain('Nothing was established about the project.')
  })

  it('does not let a pipe in a label break the table', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ label: 'npm run a | b' })],
      evidence: [],
    })
    const rows = toMarkdown(report).split('\n')
    const row = rows.find((line) => line.includes('npm run a'))
    const header = rows.find((line) => line.includes('Why it was chosen'))
    expect(row).toBeDefined()
    expect(header).toBeDefined()

    // The pipe is escaped, so it does not end the cell.
    expect(row).toContain('\\|')

    // **And the row has the same cells as the header** — which is the thing
    // that makes the table a table. The escaped pipe is counted as one
    // character, not as a separator.
    const cells = (line: string) => line.replace(/\\\|/g, 'P').split('|').length
    expect(cells(row ?? '')).toBe(cells(header ?? ''))
  })

  it('does not let a newline in a label break the table', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ label: 'npm test\nsecond line' })],
      evidence: [],
    })
    const rows = toMarkdown(report).split('\n')
    const index = rows.findIndex((line) => line.includes('npm test'))
    expect(index).toBeGreaterThan(-1)
    expect(rows[index]).toContain('npm test second line')
  })
})
