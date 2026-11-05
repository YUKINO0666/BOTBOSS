import { describe, expect, it } from 'vitest'

import type { PlannedStep } from '../src/core/planning/scripted-planner'
import { verifyStep, type ExecutionResult } from '../src/core/verification/verifier'

/**
 * The verifier (E2-T3).
 *
 * > The command **ran** → the exit code decides. The command **could not
 * > run** → the machine's failure. The step was **declined** → skipped. The
 * > step was **never reached** → not verified.
 *
 * ## The rule this file exists to keep
 *
 * **A test command that exited with the success code and printed nothing is
 * `inconclusive`, not `passed`.** It reported nothing, so nothing was
 * verified. A typecheck that printed nothing is a different case — its
 * expectation is the exit code alone — and that difference is the
 * **expectation's** business, not the verifier's.
 *
 * ## Rule 9
 *
 * Every branch is shown failing: a killed process, a silent success, a
 * failing exit code, a declined step, a step that was never reached, and an
 * artefact that was not there.
 */

/** A command step, in the shape the verifier judges. */
function commandStep(overrides: Partial<PlannedStep> = {}): PlannedStep {
  return {
    kind: 'command',
    id: 'step-1',
    command: { argv: ['npm', 'test'], cwd: '/workspace/project' },
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
    expects: { kind: 'exit_code_and_output', success: 0 },
    strength: 'rule',
    ...overrides,
  } as PlannedStep
}

/** An artefact step, in the shape the verifier judges. */
function artefactStep(overrides: Partial<PlannedStep> = {}): PlannedStep {
  return {
    kind: 'artefact',
    id: 'step-2',
    after: 'step-1',
    artefact: { kind: 'coverage', relativePath: 'coverage' },
    reason: 'the command asked for it with --coverage',
    label: 'coverage',
    expects: { kind: 'exit_code', success: 0 },
    strength: 'value',
    ...overrides,
  } as PlannedStep
}

/** A command that ran and exited with a code. */
function ran(exitCode: number, output = '5 tests passed'): ExecutionResult {
  return {
    kind: 'ran',
    exitCode,
    durationMs: 12,
    stdout: output,
    stderr: '',
    truncated: false,
  }
}

describe('a command that ran is judged on its exit code', () => {
  it('passes a command that succeeded and said something', () => {
    const verdict = verifyStep({ step: commandStep(), result: ran(0) })
    expect(verdict.status).toBe('passed')
    expect(verdict.exitCode).toBe(0)
    expect(verdict.durationMs).toBe(12)
  })

  it('fails a command that failed', () => {
    const verdict = verifyStep({ step: commandStep(), result: ran(1, '1 test failed') })
    expect(verdict.status).toBe('failed')
    expect(verdict.exitCode).toBe(1)
  })

  it('fails a command that failed even when it said nothing', () => {
    // A failure has already said what it had to say, whatever it printed.
    const verdict = verifyStep({ step: commandStep(), result: ran(1, '') })
    expect(verdict.status).toBe('failed')
  })

  it('passes a check that says nothing, because its expectation is the exit code alone', () => {
    const step = commandStep({
      expects: { kind: 'exit_code', success: 0 },
    } as Partial<PlannedStep>)
    const verdict = verifyStep({ step, result: ran(0, '') })
    expect(verdict.status).toBe('passed')
  })

  it('cannot judge a test command that succeeded and said nothing', () => {
    const verdict = verifyStep({ step: commandStep(), result: ran(0, '') })
    expect(verdict.status).toBe('inconclusive')
  })

  it('cannot judge a test command that succeeded and only printed spaces', () => {
    const verdict = verifyStep({ step: commandStep(), result: ran(0, '   \n  ') })
    expect(verdict.status).toBe('inconclusive')
  })

  it('is not fooled by output on stderr instead of stdout', () => {
    const verdict = verifyStep({
      step: commandStep(),
      result: {
        kind: 'ran',
        exitCode: 0,
        durationMs: 1,
        stdout: '',
        stderr: '5 tests passed',
        truncated: false,
      },
    })
    expect(verdict.status).toBe('passed')
  })
})

describe('a machine that broke is not the project', () => {
  it('calls a killed process an infrastructure failure, not a failure', () => {
    const verdict = verifyStep({
      step: commandStep(),
      result: {
        kind: 'ran',
        exitCode: null,
        durationMs: 100,
        stdout: '',
        stderr: '',
        truncated: false,
      },
    })
    expect(verdict.status).toBe('infrastructure_failure')
    expect(verdict.exitCode).toBeUndefined()
  })

  it('calls a machine failure an infrastructure failure', () => {
    const verdict = verifyStep({
      step: commandStep(),
      result: { kind: 'machine_failed', reason: 'the tool was missing' },
    })
    expect(verdict.status).toBe('infrastructure_failure')
    expect(verdict.detail).toContain('the tool was missing')
  })
})

describe('a step that was not run is not a result', () => {
  it('reads a declined step as skipped', () => {
    const verdict = verifyStep({
      step: commandStep(),
      result: { kind: 'declined', reason: 'nobody said yes' },
    })
    expect(verdict.status).toBe('skipped')
  })

  it('reads a step that was never reached as not verified', () => {
    const verdict = verifyStep({
      step: commandStep(),
      result: { kind: 'never_ran', reason: 'the plan stopped' },
    })
    expect(verdict.status).toBe('not_verified')
  })

  it('never reads a step that never ran as passed', () => {
    const verdict = verifyStep({
      step: commandStep(),
      result: { kind: 'never_ran', reason: 'the plan stopped' },
    })
    expect(verdict.status).not.toBe('passed')
    expect(verdict.status).not.toBe('failed')
  })
})

describe('an artefact step is judged from the evidence', () => {
  it('passes when the artefact the command asked for is there', () => {
    const verdict = verifyStep({
      step: artefactStep(),
      result: ran(0),
      artefacts: [
        {
          kind: 'coverage',
          relativePath: 'coverage',
          source: 'the coverage directory vitest and jest write',
          bytes: 10,
          digest: 'abcdef0123456789',
        },
      ],
    })
    expect(verdict.status).toBe('passed')
  })

  it('fails when the artefact is not there', () => {
    const verdict = verifyStep({
      step: artefactStep(),
      result: ran(0),
      artefacts: [],
    })
    expect(verdict.status).toBe('failed')
  })

  it('does not pass on some other artefact that happens to exist', () => {
    const verdict = verifyStep({
      step: artefactStep(),
      result: ran(0),
      artefacts: [
        {
          kind: 'html_report',
          relativePath: 'playwright-report',
          source: 'the HTML report playwright writes',
          bytes: 10,
          digest: 'abcdef0123456789',
        },
      ],
    })
    expect(verdict.status).toBe('failed')
  })

  it('is not verified when the command it belongs to never ran', () => {
    const verdict = verifyStep({
      step: artefactStep(),
      result: { kind: 'never_ran', reason: 'the plan stopped' },
    })
    expect(verdict.status).toBe('not_verified')
  })
})
