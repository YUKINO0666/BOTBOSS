import { describe, expect, it } from 'vitest'

import {
  RULE_CONFIDENCE,
  VALUE_CONFIDENCE,
} from '@/domain/verification/result-classification'

import {
  buildRunReport,
  countStatuses,
  runStatusFor,
  strengthFor,
  strongestFailure,
} from '../src/core/reports/build-report'
import type { StoredEvidence, StoredRun, StoredStep } from '../src/store/records'

/**
 * The report builder (E2-T5).
 *
 * > a **function of the stored records**, no free text; the same builder
 * > serves the panel, the export and the history
 *
 * ## The rules this file exists to keep
 *
 * 1. **The report is a function of the rows.** The same rows produce the same
 *    report, every time — and the rows are the only thing consulted.
 * 2. **The classification is recomputed, not copied** — a report cannot
 *    disagree with the run that produced it.
 * 3. **The strength is looked up from the step's kind**, so a row cannot lie
 *    about how strong its own failure was (D-041).
 * 4. **A run that found nothing has no finding.** Only a failure is a
 *    finding — the arena's M5 landmine, where an `inconclusive` result was
 *    filed as a confirmed bug.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a run whose strongest failure is a value, a
 * row that claims a strength it was never given, and a run with no failure
 * that still produces a finding.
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
    summary: "the project's own commands, declared in package.json, in 2 steps",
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

describe('the report is a function of the rows', () => {
  it('gives the same report for the same rows', () => {
    const first = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [anEvidence()],
    })
    const second = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [anEvidence()],
    })
    expect(second).toEqual(first)
  })

  it('carries the run own words through', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [],
    })
    expect(report.runId).toBe('run-1')
    expect(report.projectRoot).toBe('/workspace/project')
    expect(report.plannerMode).toBe('scripted')
    expect(report.approvedBy).toBe('Ploy')
    expect(report.summary).toContain('package.json')
  })

  it('carries every step, in order', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [
        aStep({ id: 'step-1', sequence: 1 }),
        aStep({ id: 'step-2', sequence: 2, label: 'npm run typecheck' }),
      ],
      evidence: [],
    })
    expect(report.steps.map((step) => step.sequence)).toEqual([1, 2])
    expect(report.steps.map((step) => step.label)).toEqual([
      'npm test',
      'npm run typecheck',
    ])
  })
})

describe('the run status is the strongest thing that happened to it', () => {
  it('is failed when a step failed', () => {
    expect(runStatusFor([aStep({ status: 'failed' })])).toBe('failed')
  })

  it('is inconclusive when a result could not be judged', () => {
    expect(runStatusFor([aStep({ status: 'inconclusive' })])).toBe('inconclusive')
  })

  it('is an infrastructure failure when the machine broke', () => {
    expect(runStatusFor([aStep({ status: 'infrastructure_failure' })])).toBe(
      'infrastructure_failure',
    )
  })

  it('is not verified when a check never ran', () => {
    expect(runStatusFor([aStep({ status: 'not_verified' })])).toBe('not_verified')
  })

  it('is skipped when a step was declined', () => {
    expect(runStatusFor([aStep({ status: 'skipped' })])).toBe('skipped')
  })

  it('is passed only when every step passed', () => {
    expect(runStatusFor([aStep({ status: 'passed' }), aStep({ status: 'passed' })])).toBe(
      'passed',
    )
  })

  it('is not passed when one step passed and another never ran', () => {
    expect(runStatusFor([aStep({ status: 'passed' }), aStep({ status: 'not_verified' })])).toBe(
      'not_verified',
    )
  })

  it('prefers a failure over everything else', () => {
    expect(
      runStatusFor([
        aStep({ status: 'not_verified' }),
        aStep({ status: 'failed' }),
        aStep({ status: 'inconclusive' }),
      ]),
    ).toBe('failed')
  })

  it('prefers an inconclusive over a machine that broke', () => {
    expect(
      runStatusFor([
        aStep({ status: 'infrastructure_failure' }),
        aStep({ status: 'inconclusive' }),
      ]),
    ).toBe('inconclusive')
  })
})

describe('the counts hold all six, so a zero is visible', () => {
  it('counts every status', () => {
    const counts = countStatuses([
      aStep({ status: 'passed' }),
      aStep({ status: 'failed' }),
      aStep({ status: 'not_verified' }),
    ])
    expect(counts).toEqual({
      passed: 1,
      failed: 1,
      inconclusive: 0,
      skipped: 0,
      infrastructure_failure: 0,
      not_verified: 1,
    })
  })

  it('counts nothing at all for an empty run', () => {
    const counts = countStatuses([])
    expect(Object.keys(counts).sort()).toEqual(
      [
        'failed',
        'inconclusive',
        'infrastructure_failure',
        'not_verified',
        'passed',
        'skipped',
      ].sort(),
    )
    expect(counts.passed).toBe(0)
  })
})

describe('the strength is looked up from the kind, so a row cannot lie', () => {
  it('calls a command step a rule', () => {
    expect(strengthFor('command')).toBe('rule')
  })

  it('calls an artefact step a value', () => {
    expect(strengthFor('artefact')).toBe('value')
  })

  it('calls a kind it does not know a value — the weaker of the two', () => {
    expect(strengthFor('something-new')).toBe('value')
  })

  it('does not read the strength from the row', () => {
    // The row holds a `kind`, and nothing else. There is no field in which a
    // row could claim to be stronger than its kind allows.
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ kind: 'artefact', status: 'failed' })],
      evidence: [],
    })
    expect(report.steps[0]?.strength).toBe('value')
    expect(report.finding?.classification).toBe('suspected_defect')
  })
})

describe('a finding is a failure, and only a failure', () => {
  it('has no finding when every step passed', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'passed' })],
      evidence: [],
    })
    expect(report.finding).toBeUndefined()
  })

  it('has no finding when a check never ran', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'not_verified' })],
      evidence: [],
    })
    expect(report.finding).toBeUndefined()
  })

  it('has no finding when the machine broke', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'infrastructure_failure' })],
      evidence: [],
    })
    expect(report.finding).toBeUndefined()
  })

  it('files a failed rule as a confirmed failure', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'failed', kind: 'command' })],
      evidence: [],
    })
    expect(report.finding?.classification).toBe('confirmed_failure')
    expect(report.finding?.strength).toBe('rule')
    // **The confidence follows the strength** (D-041): a rule is the project's
    // own contradiction, so it carries the arena's rule confidence and
    // nothing else does.
    expect(report.finding?.confidence).toBe(RULE_CONFIDENCE)
  })

  it('files a failed value as a suspected defect', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'failed', kind: 'artefact' })],
      evidence: [],
    })
    expect(report.finding?.classification).toBe('suspected_defect')
    // **A value sits under the bar for a confirmed bug**, because the plan
    // that wrote the expectation down may be the thing that is wrong. A
    // report that gave a value the rule's confidence would be promoting a
    // guess into a confirmed bug — the landmine D-041 is about.
    expect(report.finding?.confidence).toBe(VALUE_CONFIDENCE)
    expect(report.finding?.confidence).toBeLessThan(RULE_CONFIDENCE)
  })

  it('says what was expected and what actually happened', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'failed' })],
      evidence: [],
    })
    expect(report.finding?.expectedBehavior).toContain('exits with the code')
    expect(report.finding?.actualBehavior).toBe(
      'the command exited with 0, which is the code the project says means success',
    )
  })

  it('names the step it is about', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'failed', id: 'step-9', label: 'npm test' })],
      evidence: [],
    })
    expect(report.finding?.stepId).toBe('step-9')
    expect(report.finding?.title).toBe('npm test')
  })
})

describe('the strongest failure wins', () => {
  it('prefers a rule over a value, whichever came first', () => {
    const failed = [
      aStep({ id: 'step-1', kind: 'artefact', status: 'failed' }),
      aStep({ id: 'step-2', kind: 'command', status: 'failed' }),
    ]
    expect(strongestFailure(failed)?.id).toBe('step-2')
  })

  it('takes the first of them when they are the same strength', () => {
    const failed = [
      aStep({ id: 'step-1', kind: 'command', status: 'failed' }),
      aStep({ id: 'step-2', kind: 'command', status: 'failed' }),
    ]
    expect(strongestFailure(failed)?.id).toBe('step-1')
  })

  it('has no strongest failure when nothing failed', () => {
    expect(strongestFailure([aStep({ status: 'passed' })])).toBeUndefined()
  })
})

describe('the next step is looked up from the status', () => {
  it('asks the reader to look at the failing step', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'failed' })],
      evidence: [],
    })
    expect(report.nextStep).toBe(
      'read the failing step below, and the evidence it produced, before changing anything',
    )
  })

  it('says the machine failed when the machine failed', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ status: 'infrastructure_failure' })],
      evidence: [],
    })
    expect(report.nextStep).toContain('the machine failed')
  })
})

describe('the evidence is carried as it was stored', () => {
  it('carries the path, the size, the digest and the cut', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [anEvidence({ truncated: true })],
    })
    expect(report.evidence[0]?.reference).toBe('run-1/step-1.stdout.txt')
    expect(report.evidence[0]?.bytes).toBe(120)
    expect(report.evidence[0]?.digest).toBe('abcdef0123456789')
    expect(report.evidence[0]?.truncated).toBe(true)
  })

  it('says which tool produced an artefact', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [
        anEvidence({
          kind: 'artefact',
          reference: 'coverage',
          source: 'the coverage directory vitest and jest write',
        }),
      ],
    })
    expect(report.evidence[0]?.source).toContain('coverage directory')
  })
})
