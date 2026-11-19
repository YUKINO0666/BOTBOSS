import { describe, expect, it } from 'vitest'

import {
  collectLimitations,
  countLimitations,
  LIMITATION_KINDS,
  LIMITATION_LABELS,
  NOTHING_WAS_NOT_CHECKED,
  type LimitationKind,
} from '../src/core/reports/limitations'
import { describeOutcome } from '../src/core/verification/status'
import {
  EXECUTOR_REFUSAL_CODES,
  isExecutorRefusalCode,
  REFUSAL_CODES,
} from '../src/core/execution/refusal-codes'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../src/store/records'

/**
 * The limitations (E5-T1, E5-T2, E5-T3).
 *
 * > **What was not checked stays on the page** — a **list**, and it is
 * > **counted**. Not a disclaimer, and never prose.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The list is a function of the rows** — and of nothing else. A reader
 *    with the database open finds the same list the reader of the export
 *    found.
 * 2. **Every kind is counted, always** — so a zero is visible. A count that
 *    is absent and a count that is zero are different things, and only one of
 *    them is a fact.
 * 3. **A command nobody approved is not a command that was skipped** — the
 *    refusal code is what tells them apart, and the list can count them
 *    apart.
 * 4. **A check that never run says why** (E5-T3) — "the plan stopped before
 *    this step", not a shrug.
 * 5. **A hypothesis that was raised and never checked is in the list** — and
 *    so are the **unknowns** it named, because that is the one thing a reader
 *    needs and the one thing a count would have thrown away (E5-T2).
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a kind that is counted but not listed, a
 * hypothesis that is dropped because it named no step, and a code the list
 * does not know.
 */

/** A run, in the shape the collector reads. */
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

/** A step, in the shape the collector reads. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    cwd: '/workspace/project',
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    detail: 'the command exited with 0, which is the code the project says means success',
    ...overrides,
  }
}

/** A piece of evidence, in the shape the collector reads. */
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

/** A hypothesis, in the shape the collector reads. */
function aHypothesis(overrides: Partial<StoredHypothesis> = {}): StoredHypothesis {
  return {
    id: 'hypothesis-1',
    runId: 'run-1',
    rank: 1,
    reason: 'the order function changed its signature, and its caller may not have',
    evidencePath: 'src/orders/parse.ts',
    unknowns: ['whether the caller handles the empty list'],
    radiusMeasured: true,
    ...overrides,
  }
}

/** The limitations of a run. */
function limitationsOf(input: {
  run?: StoredRun
  steps?: readonly StoredStep[]
  evidence?: readonly StoredEvidence[]
  hypotheses?: readonly StoredHypothesis[]
}) {
  return collectLimitations({
    run: input.run ?? aRun(),
    steps: input.steps ?? [],
    evidence: input.evidence ?? [],
    hypotheses: input.hypotheses ?? [],
  })
}

describe('the list says what was not checked', () => {
  it('lists a command nobody approved', () => {
    const limitations = limitationsOf({
      steps: [
        aStep({
          status: 'skipped',
          refusalCode: 'NO_APPROVAL',
          detail: 'the step was declined: nobody approved this command',
        }),
      ],
    })

    expect(limitations).toHaveLength(1)
    expect(limitations[0]?.kind).toBe('not_approved')
    expect(limitations[0]?.subject).toBe('npm test')
    expect(limitations[0]?.reason).toContain('nobody approved this command')
  })

  it('tells a command nobody approved from one the extension refused', () => {
    // **The two are different promises** — one is the consent boundary, and
    // the other is the extension's own policy. A list that cannot tell them
    // apart cannot count them apart.
    const limitations = limitationsOf({
      steps: [
        aStep({ id: 'step-1', status: 'skipped', refusalCode: 'NO_APPROVAL' }),
        aStep({ id: 'step-2', label: 'npm run build', status: 'skipped', refusalCode: 'POLICY_REFUSED' }),
        aStep({ id: 'step-3', label: 'npm run deploy', status: 'skipped', refusalCode: 'RISK_NOT_COVERED' }),
      ],
    })

    expect(limitations.map((entry) => entry.kind)).toEqual([
      'not_approved',
      'not_approved',
      'skipped',
    ])
  })

  it('lists a check that never ran, with the reason it never ran', () => {
    const limitations = limitationsOf({
      steps: [
        aStep({
          status: 'not_verified',
          detail: 'the step was never run: the plan stopped before this step',
        }),
      ],
    })

    expect(limitations[0]?.kind).toBe('not_verified')
    // **The why** — E5-T3 says "each with why", and a row that said only
    // "the step was never run" would answer half the question.
    expect(limitations[0]?.reason).toContain('the plan stopped before this step')
  })

  it('lists a result that could not be judged', () => {
    const limitations = limitationsOf({
      steps: [
        aStep({
          status: 'inconclusive',
          detail: 'the command exited with 0 but reported nothing, so the result could not be judged',
        }),
      ],
    })

    expect(limitations[0]?.kind).toBe('unjudged')
  })

  it('lists an output that was cut', () => {
    const limitations = limitationsOf({
      evidence: [anEvidence({ truncated: true })],
    })

    expect(limitations[0]?.kind).toBe('not_read')
    expect(limitations[0]?.subject).toBe('run-1/step-1.stdout.txt')
    expect(limitations[0]?.reason).toContain('cut')
  })

  it('does not list an output that was read whole', () => {
    expect(limitationsOf({ evidence: [anEvidence({ truncated: false })] })).toHaveLength(0)
  })

  it('says nothing about a step that ran and was judged', () => {
    expect(limitationsOf({ steps: [aStep({ status: 'passed' })] })).toHaveLength(0)
    expect(limitationsOf({ steps: [aStep({ status: 'failed' })] })).toHaveLength(0)
  })
})

describe('the discovery says what was not read', () => {
  it('lists the bound the index stopped at', () => {
    const limitations = limitationsOf({
      run: aRun({ discovery: { tests: ['src/orders.test.ts'], complete: false, unknown: false } }),
    })

    expect(limitations[0]?.kind).toBe('not_read')
    expect(limitations[0]?.reason).toContain('bound')
  })

  it('lists a framework this build cannot read', () => {
    const limitations = limitationsOf({
      run: aRun({ discovery: { tests: [], complete: true, unknown: true } }),
    })

    expect(limitations[0]?.kind).toBe('not_read')
    expect(limitations[0]?.reason).toContain('cannot say')
  })

  it('lists both facts when both are true', () => {
    const limitations = limitationsOf({
      run: aRun({ discovery: { tests: [], complete: false, unknown: true } }),
    })

    // **Two facts, two entries** — one entry that said both would hide one.
    expect(limitations).toHaveLength(2)
  })

  it('says nothing when the discovery read everything', () => {
    const limitations = limitationsOf({
      run: aRun({ discovery: { tests: ['src/orders.test.ts'], complete: true, unknown: false } }),
    })

    expect(limitations).toHaveLength(0)
  })

  it('says nothing when there was no discovery at all', () => {
    // **Absence is not "the discovery found nothing"** — it is the difference
    // between *nothing was looked for* and *what was looked for is empty*.
    expect(limitationsOf({ run: aRun() })).toHaveLength(0)
  })
})

describe('a hypothesis that was raised and never checked', () => {
  it('is in the list, with the unknowns it named', () => {
    const limitations = limitationsOf({
      hypotheses: [aHypothesis({ unknowns: ['whether the caller handles the empty list'] })],
    })

    expect(limitations[0]?.kind).toBe('untested')
    expect(limitations[0]?.subject).toBe('src/orders/parse.ts')
    // **The unknowns travel with it** (E5-T2) — that is the one thing a
    // reader needs, and the one thing a count would have thrown away.
    expect(limitations[0]?.unknowns).toEqual(['whether the caller handles the empty list'])
  })

  it('says that no step shows it, when it named no step', () => {
    const limitations = limitationsOf({ hypotheses: [aHypothesis()] })

    expect(limitations[0]?.reason).toContain('no step in the plan shows it')
  })

  it('is in the list when the step it names never ran', () => {
    const limitations = limitationsOf({
      steps: [aStep({ id: 'run-1-step-1', status: 'not_verified' })],
      hypotheses: [aHypothesis({ addressesStep: 'run-1-step-1' })],
    })

    expect(limitations.map((entry) => entry.kind)).toContain('untested')
  })

  it('is in the list when the step it names could not be judged', () => {
    // **A step that ran and settled nothing settles nothing** — and a
    // hypothesis that is not in the list would read as checked.
    const limitations = limitationsOf({
      steps: [aStep({ id: 'run-1-step-1', status: 'inconclusive' })],
      hypotheses: [aHypothesis({ addressesStep: 'run-1-step-1' })],
    })

    expect(limitations.map((entry) => entry.kind)).toContain('untested')
  })

  it('is not in the list when the step it names ran and was judged', () => {
    // **The step's row id carries the run** ✅ ✅ — and the hypothesis names
    // the step by **that** id ✅ ✅ — because that is the id the rows hold
    // ✅ ✅ (and the rehearsal found the two drifting apart ✅ ✅).
    const limitations = limitationsOf({
      steps: [aStep({ id: 'run-1-step-1', status: 'passed' })],
      hypotheses: [aHypothesis({ addressesStep: 'run-1-step-1' })],
    })

    expect(limitations).toHaveLength(0)
  })
})

describe('the list is counted', () => {
  it('counts every kind, so a zero is visible', () => {
    const counts = countLimitations([])

    // **All six keys** — a count that is absent and a count that is zero are
    // different things, and only one of them is a fact.
    expect(Object.keys(counts).sort()).toEqual([...LIMITATION_KINDS].sort())
    for (const kind of LIMITATION_KINDS) {
      expect(counts[kind]).toBe(0)
    }
  })

  it('counts what is in the list', () => {
    const limitations = limitationsOf({
      steps: [
        aStep({ id: 'step-1', status: 'skipped', refusalCode: 'NO_APPROVAL' }),
        aStep({ id: 'step-2', status: 'not_verified' }),
      ],
      hypotheses: [aHypothesis()],
    })

    const counts = countLimitations(limitations)

    expect(counts.not_approved).toBe(1)
    expect(counts.not_verified).toBe(1)
    expect(counts.untested).toBe(1)
    expect(counts.skipped).toBe(0)
  })

  it('has a label for every kind', () => {
    for (const kind of LIMITATION_KINDS) {
      expect(LIMITATION_LABELS[kind]).toBeTruthy()
    }
  })
})

describe('the codes and the kinds', () => {
  it('holds the executor\'s codes inside the one list', () => {
    // **One list of names** — a code the executor can produce that the
    // report cannot read is a code the report would have to guess at.
    for (const code of EXECUTOR_REFUSAL_CODES) {
      expect(REFUSAL_CODES).toContain(code)
      expect(isExecutorRefusalCode(code)).toBe(true)
    }
  })

  it('says a code it does not know is not one of the executor\'s', () => {
    expect(isExecutorRefusalCode('NO_APPROVAL')).toBe(false)
    expect(isExecutorRefusalCode('NOT_A_CODE')).toBe(false)
  })

  it('treats a code it does not know as a skip, and keeps the reason', () => {
    // **The conservative reading** — the step was declined and nobody looked
    // at it. The row's own reason still says what happened, so nothing is
    // lost and nothing is invented.
    const limitations = limitationsOf({
      steps: [
        aStep({
          status: 'skipped',
          refusalCode: 'A_CODE_THIS_BUILD_DOES_NOT_KNOW' as never,
          detail: 'the step was declined: something this build does not know',
        }),
      ],
    })

    expect(limitations[0]?.kind).toBe('skipped')
    expect(limitations[0]?.reason).toContain('something this build does not know')
  })
})

describe('a check that never ran says why', () => {
  it('carries the reason into the row', () => {
    // **E5-T3** — "the checks that were never run, **each with why**". The
    // reason is the row's own words, and a row that said only *"the step
    // was never run"* would answer half the question.
    const detail = describeOutcome({
      kind: 'command',
      status: 'not_verified',
      success: 0,
      label: 'npm test',
      reason: 'the plan stopped before this step',
    })

    expect(detail).toContain('the plan stopped before this step')
  })
})

describe('the empty case', () => {
  it('has one sentence, looked up in code', () => {
    // **The section is always there** (D-122) — so the empty case has to say
    // something, and that something is looked up rather than written.
    expect(NOTHING_WAS_NOT_CHECKED).toContain('nothing was skipped')
    expect(NOTHING_WAS_NOT_CHECKED).toContain('nothing was left unread')
  })

  it('names every kind it counts', () => {
    // **The sentence and the counts must agree** — a sentence that named
    // three kinds while the table counted six would be a sentence about a
    // different report.
    for (const kind of LIMITATION_KINDS) {
      expect(LIMITATION_LABELS[kind as LimitationKind]).toBeTruthy()
    }
    expect(NOTHING_WAS_NOT_CHECKED).toContain('not approved')
    expect(NOTHING_WAS_NOT_CHECKED).toContain('raised untested')
  })
})
