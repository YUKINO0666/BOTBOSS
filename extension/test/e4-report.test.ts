import { describe, expect, it } from 'vitest'

import { buildRunReport } from '../src/core/reports/build-report'
import { toMarkdown, toPlain } from '../src/core/reports/export'
import type { StoredRun, StoredStep } from '../src/store/records'

/**
 * The report and the export, in a workspace (E4).
 *
 * ## The rules this file exists to keep
 *
 * 1. **The discovery is carried** (E4-T2) — the tests that read this change
 *    ✅ — and **its absence is absence** ✅, never "no tests" ✅.
 * 2. **A step says where it ran** (E4-T1) — because two packages of one
 *    monorepo can run the very same command ✅, and a report that named the
 *    command without its directory would not say which package's tests ran
 *    ✅.
 * 3. **The export is a view of the report** — never a second builder ✅ —
 *    so the file and the screen cannot disagree ✅.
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
    summary: "the project's own commands, declared in package.json, in 1 step",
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
    cwd: '/workspace/project/packages/api',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    detail: 'the command exited with 0',
    ...overrides,
  }
}

describe('the report carries the discovery', () => {
  it('says which tests read the change', () => {
    const report = buildRunReport({
      // **The discovery rides on the run's own row** (E5-T2) — so the report
      // read back from the database carries it too, and the live report and
      // the read-back report cannot disagree about what was not read.
      run: aRun({
        discovery: {
          tests: ['src/orders.test.ts'],
          complete: true,
          unknown: false,
        },
      }),
      steps: [aStep()],
      evidence: [],
    })

    expect(report.discovery?.tests).toEqual(['src/orders.test.ts'])
    expect(report.discovery?.phrase).toContain('orders.test.ts')
  })

  it('says nothing about tests when nobody looked', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })

    // **Not "no test reads this change"** — nobody looked ✅.
    expect(report.discovery).toBeUndefined()
  })

  it('says where each step ran', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })

    expect(report.steps[0]?.cwd).toBe('/workspace/project/packages/api')
  })
})

describe('the export is a view of the report', () => {
  it('carries the discovery', () => {
    const report = buildRunReport({
      run: aRun({
        discovery: { tests: ['src/orders.test.ts'], complete: true, unknown: false },
      }),
      steps: [aStep()],
      evidence: [],
    })

    const plain = toPlain(report)

    expect(plain.discovery?.tests).toEqual(['src/orders.test.ts'])
    expect(toMarkdown(report)).toContain('orders.test.ts')
  })

  it('carries the directory each step ran in', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })

    expect(toPlain(report).steps[0]?.cwd).toBe('/workspace/project/packages/api')
    expect(toMarkdown(report)).toContain('/workspace/project/packages/api')
  })

  it('does not invent a discovery when there was none', () => {
    const report = buildRunReport({ run: aRun(), steps: [aStep()], evidence: [] })

    expect(toPlain(report).discovery).toBeUndefined()
    expect(toMarkdown(report)).not.toContain('no test reads this change')
  })
})
