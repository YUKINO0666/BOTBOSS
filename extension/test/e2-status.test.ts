import { describe, expect, it } from 'vitest'

import {
  NEXT_STEPS,
  STATUS_LABELS,
  STATUS_PHRASES,
  StatusSchema,
  STATUSES,
  classificationFor,
  confidenceFor,
  describeOutcome,
  establishesSomething,
  expectedBehaviourFor,
  findingFor,
  isFailure,
  judgeStatus,
  verificationStatusFor,
} from '../src/core/verification/status'

/**
 * The six statuses (E2-T3).
 *
 * > **Passed** · **Failed** · **Inconclusive** · **Skipped** ·
 * > **Infrastructure Failure** · **Not Verified**
 *
 * ## The rule this file exists to keep
 *
 * **A check that never ran is never `passed`.** That is E2's exit criterion,
 * and it is the sentence the arena learned the hard way: a run whose
 * assertions *passed* was once returned as a confirmed failure, and a run
 * that found nothing carried no classification at all (the arena's M5
 * landmine).
 *
 * ## Rule 9
 *
 * **Every branch of the machine is shown here failing.** A status that no
 * test could make wrong is a status that could be wrong in the field. So
 * each of the six is produced by a case of its own, and the one that must
 * never be produced — `passed` for a check that never ran — is shown to be
 * unreachable.
 */

describe('there are six statuses, and no seventh', () => {
  it('holds exactly the six the spec names', () => {
    expect([...STATUSES]).toEqual([
      'passed',
      'failed',
      'inconclusive',
      'skipped',
      'infrastructure_failure',
      'not_verified',
    ])
  })

  it('refuses a status it does not know', () => {
    expect(StatusSchema.safeParse('unverified').success).toBe(false)
    expect(StatusSchema.safeParse('passed').success).toBe(true)
  })

  it('has a short name and a phrase for each of them', () => {
    for (const status of STATUSES) {
      expect(STATUS_LABELS[status]).not.toBe('')
      expect(STATUS_PHRASES[status]).not.toBe('')
      expect(NEXT_STEPS[status]).not.toBe('')
    }
  })
})

describe('a check that never ran is never passed', () => {
  it('reads a check that was never reached as Not Verified', () => {
    expect(judgeStatus({ kind: 'never_ran', reason: 'the plan stopped' })).toBe(
      'not_verified',
    )
  })

  it('reads a check that was declined on purpose as Skipped', () => {
    expect(judgeStatus({ kind: 'declined', reason: 'nobody said yes' })).toBe('skipped')
  })

  it('reads a machine that fell over as an Infrastructure Failure', () => {
    expect(judgeStatus({ kind: 'machine_failed', reason: 'the tool was missing' })).toBe(
      'infrastructure_failure',
    )
  })

  it('reads a result that could not be judged as Inconclusive', () => {
    expect(
      judgeStatus({ kind: 'ran', exitCode: 0, judged: false, reason: '' }),
    ).toBe('inconclusive')
  })

  it('reads a command that succeeded as Passed', () => {
    expect(judgeStatus({ kind: 'ran', exitCode: 0, judged: true, reason: '' })).toBe(
      'passed',
    )
  })

  it('reads a command that failed as Failed', () => {
    expect(judgeStatus({ kind: 'ran', exitCode: 1, judged: true, reason: '' })).toBe(
      'failed',
    )
  })

  it('establishes nothing at all about the project for the three empty statuses', () => {
    expect(establishesSomething('not_verified')).toBe(false)
    expect(establishesSomething('skipped')).toBe(false)
    expect(establishesSomething('infrastructure_failure')).toBe(false)
    expect(establishesSomething('passed')).toBe(true)
    expect(establishesSomething('failed')).toBe(true)
    expect(establishesSomething('inconclusive')).toBe(true)
  })

  it('calls only a failure a failure', () => {
    expect(isFailure('failed')).toBe(true)
    expect(isFailure('inconclusive')).toBe(false)
    expect(isFailure('infrastructure_failure')).toBe(false)
    expect(isFailure('not_verified')).toBe(false)
    expect(isFailure('skipped')).toBe(false)
    expect(isFailure('passed')).toBe(false)
  })
})

describe('the classification follows the strength, and the strength is the kind', () => {
  it('has no classification at all for a check that passed', () => {
    expect(classificationFor('passed', 'rule')).toBeUndefined()
  })

  it('has no classification at all for a check that was never verified', () => {
    expect(classificationFor('not_verified', 'rule')).toBeUndefined()
    expect(findingFor('not_verified', 'rule')).toBeUndefined()
  })

  it('calls a failed rule a confirmed failure — the project contradicted itself', () => {
    expect(classificationFor('failed', 'rule')).toBe('confirmed_failure')
    expect(findingFor('failed', 'rule')).toEqual({
      classification: 'confirmed_failure',
      confidence: confidenceFor('rule'),
    })
  })

  it('calls a failed value a suspected defect — the plan may be the thing that is wrong', () => {
    expect(classificationFor('failed', 'value')).toBe('suspected_defect')
  })

  it('keeps the arena: inconclusive, infrastructure failure and blocked', () => {
    expect(classificationFor('inconclusive', 'rule')).toBe('inconclusive')
    expect(classificationFor('infrastructure_failure', 'rule')).toBe('infrastructure_failure')
    expect(classificationFor('skipped', 'rule')).toBe('blocked')
  })

  it('gives a rule the arena confidence and a value less', () => {
    expect(confidenceFor('rule')).toBeGreaterThan(confidenceFor('value'))
    expect(confidenceFor('rule')).toBeGreaterThan(0)
    expect(confidenceFor('value')).toBeGreaterThan(0)
  })
})

describe('the verification status says where a check stands with a person', () => {
  it('says a passed check is verified', () => {
    expect(verificationStatusFor('passed', 'rule')).toBe('verified')
  })

  it('says a failed rule is verified and a failed value needs a person', () => {
    expect(verificationStatusFor('failed', 'rule')).toBe('verified')
    expect(verificationStatusFor('failed', 'value')).toBe('needs_review')
  })

  it('says a check that never ran is unverified, and a declined one is blocked', () => {
    expect(verificationStatusFor('not_verified', 'rule')).toBe('unverified')
    expect(verificationStatusFor('skipped', 'rule')).toBe('blocked')
    expect(verificationStatusFor('inconclusive', 'rule')).toBe('unverified')
    expect(verificationStatusFor('infrastructure_failure', 'rule')).toBe('unverified')
  })
})

describe('the sentence about a step is looked up, never written', () => {
  it('says the step was never run', () => {
    expect(
      describeOutcome({
        kind: 'command',
        status: 'not_verified',
        success: 0,
        label: 'npm test',
      }),
    ).toContain('never run')
  })

  it('says the step was declined', () => {
    expect(
      describeOutcome({
        kind: 'command',
        status: 'skipped',
        success: 0,
        label: 'npm test',
      }),
    ).toContain('declined')
  })

  it("quotes the machine's own words when the machine failed", () => {
    const sentence = describeOutcome({
      kind: 'command',
      status: 'infrastructure_failure',
      success: 0,
      label: 'npm test',
      reason: 'the tool was missing',
    })
    expect(sentence).toContain('the tool was missing')
  })

  it('says the result could not be judged when it could not', () => {
    expect(
      describeOutcome({
        kind: 'command',
        status: 'inconclusive',
        exitCode: 0,
        success: 0,
        label: 'npm test',
      }),
    ).toContain('could not be judged')
  })

  it('says the exit code that meant success', () => {
    expect(
      describeOutcome({
        kind: 'command',
        status: 'passed',
        exitCode: 0,
        success: 0,
        label: 'npm test',
      }),
    ).toContain('0')
  })

  it('says what was expected of a command step', () => {
    expect(expectedBehaviourFor('command', 'exit_code')).toContain('exits with the code')
    expect(expectedBehaviourFor('command', 'exit_code_and_output')).toContain('reports')
    expect(expectedBehaviourFor('artefact', 'exit_code')).toContain('artefact')
  })

  it('does not guess at an expectation it has never seen', () => {
    expect(expectedBehaviourFor('command', 'exit_code_and_a_something_else')).toContain(
      'does not know',
    )
  })
})
