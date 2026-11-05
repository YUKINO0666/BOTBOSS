import { describe, expect, it } from 'vitest'

import { bindingPhrase, buildRunReport } from '../src/core/reports/build-report'
import { toJson, toMarkdown } from '../src/core/reports/export'
import type { StoredEvidence, StoredRun, StoredStep } from '../src/store/records'

/**
 * The report says how each command was bound (E3-T8, D-068 §6).
 *
 * > **the report says which commands were bound how**
 *
 * A reader who does not know that `npm test` was approved **together with the
 * text of `scripts.test`** does not know how far the approval reached. So
 * the report carries it — in words, and looked up rather than written.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The binding is a function of the rows** — the report never guesses it
 *    from the command's shape.
 * 2. **A step that runs nothing has no binding** — there was nothing to
 *    approve.
 * 3. **A binding this build does not know is described as unknown**, never
 *    guessed at.
 *
 * ## Rule 9
 *
 * Each is shown: a script-bound step, an argv-bound step, a step that runs
 * nothing, and a binding from a future build.
 */

/** A run, in the shape the builder reads. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'passed',
    startedAt: 1000,
    completedAt: 1500,
    durationMs: 500,
    approvedBy: 'Ploy',
    summary: "the project's own commands, declared in package.json, in 1 step",
    ...overrides,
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

/** A piece of evidence, in the shape the builder reads. */
function anEvidence(overrides: Partial<StoredEvidence> = {}): StoredEvidence {
  return {
    id: 'evidence-1',
    runId: 'run-1',
    stepId: 'step-1',
    kind: 'stdout',
    reference: 'run-1/step-1.stdout.txt',
    bytes: 120,
    digest: 'abcdef0123456789',
    truncated: false,
    ...overrides,
  }
}

/** The report of a run, from rows. */
function aReport(steps: readonly StoredStep[]): ReturnType<typeof buildRunReport> {
  return buildRunReport({ run: aRun(), steps, evidence: [anEvidence()] })
}

describe('the report says how each command was bound', () => {
  it('says a script-bound command was bound to the project own script', () => {
    const report = aReport([
      aStep({ bindingKind: 'script', bindingRef: 'package.json#test' }),
    ])
    expect(report.steps[0]?.binding).toBe('script')
    expect(report.steps[0]?.bindingRef).toBe('package.json#test')
  })

  it('says an argv-bound command was bound to the command alone', () => {
    const report = aReport([aStep({ bindingKind: 'argv' })])
    expect(report.steps[0]?.binding).toBe('argv')
    expect(report.steps[0]?.bindingRef).toBeUndefined()
  })

  it('says nothing about a step that runs nothing', () => {
    // **An artefact check runs no command**, so there was nothing to
    // approve.
    const report = aReport([
      aStep({
        id: 'step-2',
        sequence: 2,
        kind: 'artefact',
        label: 'coverage',
        argv: undefined,
        cwd: undefined,
        risk: undefined,
        exitCode: undefined,
      }),
    ])
    expect(report.steps[0]?.binding).toBeUndefined()
    expect(bindingPhrase(report.steps[0] as never)).toContain('nothing to approve')
  })

  it('does not guess a binding from the shape of the command', () => {
    // **The row says what happened** — and a row that says nothing is not
    // read as "argv", because "argv" is a fact about what was approved.
    const report = aReport([aStep({ argv: '["npm","test"]' })])
    expect(report.steps[0]?.binding).toBeUndefined()
  })

  it('describes a binding from a future build as unknown', () => {
    expect(bindingPhrase({ binding: 'something-new' })).toContain('does not know')
  })
})

describe('the export says it too, because the export is the thing that leaves', () => {
  it('puts the binding in the Markdown table', () => {
    const report = aReport([
      aStep({ bindingKind: 'script', bindingRef: 'package.json#test' }),
    ])
    const markdown = toMarkdown(report)
    expect(markdown).toContain('Bound by')
    expect(markdown).toContain("the approval was bound to the project's own script (package.json#test)")
  })

  it('says so for an argv-bound command', () => {
    const report = aReport([aStep({ bindingKind: 'argv' })])
    expect(toMarkdown(report)).toContain(
      'the approval was bound to the command and its working directory alone',
    )
  })

  it('puts the binding in the JSON, as data', () => {
    const report = aReport([
      aStep({ bindingKind: 'script', bindingRef: 'package.json#test' }),
    ])
    const parsed = JSON.parse(toJson(report)) as { steps: { binding?: string; bindingRef?: string }[] }
    expect(parsed.steps[0]?.binding).toBe('script')
    expect(parsed.steps[0]?.bindingRef).toBe('package.json#test')
  })

  it('leaves the binding out of the JSON when there was none', () => {
    const report = aReport([aStep({ bindingKind: 'argv' })])
    const parsed = JSON.parse(toJson(report)) as {
      steps: { binding?: string; bindingRef?: string }[]
    }
    expect(parsed.steps[0]?.binding).toBe('argv')
    expect('bindingRef' in (parsed.steps[0] ?? {})).toBe(false)
  })
})
