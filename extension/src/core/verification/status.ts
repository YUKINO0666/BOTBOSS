import { z } from 'zod'

import {
  RULE_CONFIDENCE,
  VALUE_CONFIDENCE,
  verificationStatusFor as arenaVerificationStatusFor,
  type ResultClassification,
  type VerificationStatus,
} from '@/domain/verification/result-classification'

/**
 * The six statuses (E2-T3, `EXTENSION_SPEC.md` §7.1).
 *
 * > **Passed** · **Failed** · **Inconclusive** · **Skipped** ·
 * > **Infrastructure Failure** · **Not Verified**
 *
 * **The distinction that carries the policy is the arena's** (D-037, D-041):
 * **whose failure is it?**
 *
 * - A check that fails because the **project** is wrong is `failed`.
 * - A check that cannot run because the **machine** is broken is
 *   `infrastructure_failure`.
 * - A check that **never ran** is `not_verified` — **never** `passed`, **never**
 *   `failed`.
 *
 * The three-way split is the whole of the promise: a broken toolchain must not
 * be reported as a pile of bugs, and a check nobody ran must not be reported
 * as a check that passed.
 *
 * ## Why this module is pure, and why it is written as one machine
 *
 * It is **pure** — it reads an outcome and answers with a word. It opens no
 * file, spawns nothing, and holds no state.
 *
 * It is written as **one machine with six branches** rather than as six
 * separate predicates, because the *order* of the branches is the policy: a
 * check that never ran is `not_verified` whatever else is true of it, and a
 * machine that failed is `infrastructure_failure` whatever the exit code
 * would have been. Six predicates scattered across the codebase would each be
 * right on their own and wrong together — and the six together are what a
 * reader of the report is relying on.
 *
 * ## The rule that must never be broken
 *
 * **`not_verified` is never `passed`.** A check that never ran has no result,
 * and a report that showed it as passed would be the one thing the extension
 * must never do: claim a verification that did not happen. E2's exit
 * criterion is this sentence, and the mutation proof breaks the machine **one
 * transition at a time** to prove it (rule 9, D-047's method).
 */

/**
 * The six statuses, in the order the spec lists them.
 *
 * **The order is the order of how much was established**: `passed` and `failed`
 * are verdicts, `inconclusive` is a verdict that could not be reached, and
 * `skipped`, `infrastructure_failure` and `not_verified` are the three ways of
 * establishing **nothing at all**.
 */
export const STATUSES = [
  'passed',
  'failed',
  'inconclusive',
  'skipped',
  'infrastructure_failure',
  'not_verified',
] as const

/** The six statuses. */
export const StatusSchema = z.enum(STATUSES)

/** The six statuses. */
export type Status = z.infer<typeof StatusSchema>

/**
 * How strong a failure is.
 *
 * **The arena's own distinction** (D-041): a **rule** is a relation between
 * the target's *own* facts, so a failure of one means the target contradicts
 * itself; a **value** compares what was read with something that was written
 * down, so the writer may be the one that is wrong.
 *
 * In the extension the rule is the project's own declared test command: the
 * project wrote down what passing means, and a non-zero exit is the project
 * contradicting itself. A **value** is a check against something the *plan*
 * expected — "the coverage report the plan expected was not produced" — and
 * the plan may be wrong about that.
 *
 * **The strength is a property of the kind, not of the plan**, exactly as it
 * is in the arena: a plan cannot promote its own guess into a confirmed bug.
 */
export type Strength = 'rule' | 'value'

/**
 * What happened to one check.
 *
 * **The four shapes are the four things that can happen**, and the shape says
 * *who* the outcome belongs to before any number is looked at:
 *
 * - `never_ran` — nothing was attempted. There is no result.
 * - `declined` — somebody (or the plan) said no, on purpose. There is no
 *   result, but there is a **reason**.
 * - `machine_failed` — the machine could not do it. The tool was missing, the
 *   timeout hit, the process was killed. **Not the project's fault.**
 * - `ran` — it ran, and the result is a number: the exit code, and whether
 *   the result could be **judged**.
 */
export type CheckOutcome =
  | { readonly kind: 'never_ran'; readonly reason: string }
  | { readonly kind: 'declined'; readonly reason: string }
  | { readonly kind: 'machine_failed'; readonly reason: string }
  | {
      readonly kind: 'ran'
      /** The process's exit code; `null` when it was killed. */
      readonly exitCode: number | null
      /** Could the result be judged at all? */
      readonly judged: boolean
      readonly reason: string
    }

/**
 * Judge one check.
 *
 * **The order is the order of the questions**, and each answer stops the
 * machine:
 *
 * 1. **Did it run at all?** No → `not_verified`.
 * 2. **Was it declined on purpose?** Yes → `skipped`. (This is asked *after*
 *    the first question on purpose: a check that was never reached was never
 *    declined — nobody chose to skip it, the plan simply did not get there.)
 * 3. **Did the machine fail?** Yes → `infrastructure_failure`.
 * 4. **Could the result be judged?** No → `inconclusive`.
 * 5. **Did it succeed?** Yes → `passed`. No → `failed`.
 *
 * **And the answer to question 1 can never be `passed`.** There is no branch
 * that turns "it never ran" into a verdict, and that is the point.
 */
export function judgeStatus(outcome: CheckOutcome): Status {
  switch (outcome.kind) {
    case 'never_ran':
      return 'not_verified'
    case 'declined':
      return 'skipped'
    case 'machine_failed':
      return 'infrastructure_failure'
    case 'ran':
      if (!outcome.judged) return 'inconclusive'
      return outcome.exitCode === 0 ? 'passed' : 'failed'
  }
}

/**
 * Did this status establish something about the project?
 *
 * `passed` and `failed` are verdicts. `inconclusive` is a verdict that could
 * not be reached. The other three establish **nothing** — and a report that
 * counted them as findings would be filing a bug nobody found.
 */
export function establishesSomething(status: Status): boolean {
  return status === 'passed' || status === 'failed' || status === 'inconclusive'
}

/**
 * Is this status a **failure of the project**?
 *
 * **Only `failed`.** Everything else says the run established nothing about
 * the project: the machine broke, nobody ran it, nobody judged it, or it was
 * declined on purpose.
 *
 * This is the extension's answer to the arena's `isReportableFailure`, and it
 * is the same line: a report about an inconclusive result or a broken
 * toolchain is a report about nothing.
 */
export function isFailure(status: Status): boolean {
  return status === 'failed'
}

/**
 * The arena's classification for a status.
 *
 * **The two vocabularies are kept in step here**, and nowhere else, so a
 * reader who knows the arena reads the extension's report without a
 * dictionary. The mapping is the one in `EXTENSION_SPEC.md` §7.2.
 *
 * - `passed` → there is no failure to classify, so there is **no
 *   classification at all** — the arena's `NoFailureToClassifyError` says the
 *   same thing, and this module says it with `undefined`.
 * - `failed` → `confirmed_failure` when the check was a **rule** (the project
 *   contradicted itself) and `suspected_defect` when it was a **value** (the
 *   plan and the project disagree, and the plan may be wrong).
 * - `inconclusive` → `inconclusive`.
 * - `infrastructure_failure` → `infrastructure_failure`.
 * - `skipped` → `blocked` (nobody looked at it).
 * - `not_verified` → **nothing**: no classification, because no failure was
 *   established. Its `verification status` is `unverified` — which is where
 *   the difference between *declined* and *never attempted* is carried.
 */
export function classificationFor(
  status: Status,
  strength: Strength,
): ResultClassification | undefined {
  switch (status) {
    case 'passed':
      return undefined
    case 'failed':
      return strength === 'rule' ? 'confirmed_failure' : 'suspected_defect'
    case 'inconclusive':
      return 'inconclusive'
    case 'infrastructure_failure':
      return 'infrastructure_failure'
    case 'skipped':
      return 'blocked'
    case 'not_verified':
      return undefined
  }
}

/**
 * The arena's verification status for one of the extension's statuses.
 *
 * **Reused from the arena** where the arena has an answer, and filled in
 * where the arena merges two things the extension keeps apart.
 *
 * - `passed` → `verified`: the check ran and satisfied the expectation.
 * - `failed` → the arena's own answer: a **rule** is `verified` (the project
 *   contradicted itself and the evidence is its own), a **value** is
 *   `needs_review` (the plan may be the thing that is wrong, so a person is
 *   asked).
 * - `inconclusive` → `unverified`.
 * - `infrastructure_failure` → `unverified`.
 * - `skipped` → `blocked`: somebody looked at it and declined it.
 * - `not_verified` → `unverified`: **nobody looked at it, and nobody will.**
 */
export function verificationStatusFor(
  status: Status,
  strength: Strength,
): VerificationStatus {
  switch (status) {
    case 'passed':
      return 'verified'
    case 'failed': {
      const classification = classificationFor(status, strength)
      return classification === undefined
        ? 'unverified'
        : arenaVerificationStatusFor(classification)
    }
    case 'inconclusive':
    case 'infrastructure_failure':
    case 'not_verified':
      return 'unverified'
    case 'skipped':
      return 'blocked'
  }
}

/**
 * The confidence a failure of this strength carries.
 *
 * **The arena's numbers, reused rather than re-invented** (D-041): a rule is
 * complete, a value sits deliberately under the bar for a confirmed bug —
 * because the plan that wrote the expectation down may be the thing that is
 * wrong, and a finding that strong needs a person.
 */
export function confidenceFor(strength: Strength): number {
  return strength === 'rule' ? RULE_CONFIDENCE : VALUE_CONFIDENCE
}

/**
 * What each status says, in words.
 *
 * **The table is looked up, never written.** A report's sentence is chosen by
 * a word the records hold — that is the arena's rule (M5), and it is why a
 * report cannot contain prose that nothing ran.
 *
 * The sentences are the extension's own: a reader of the extension's report
 * is a developer, and *"the command did not run because the machine broke"*
 * says more to them than *"infrastructure failure"* does.
 */
export const STATUS_PHRASES: Record<Status, string> = {
  passed: 'the check ran and the result was what the expected outcome says it should be',
  failed: 'the check ran and the result was not what the expected outcome says it should be',
  inconclusive: 'the check ran and the result could not be judged',
  skipped: 'the check was deliberately not run',
  infrastructure_failure: 'the check could not run because the machine failed, not because the project is wrong',
  not_verified: 'the check was never run, and nothing was established about the project',
}

/**
 * The short name of each status, as the report's tables print it.
 *
 * **A word per status**, so the table is generated rather than typed — a
 * table with a typo in it is a table that lies.
 */
export const STATUS_LABELS: Record<Status, string> = {
  passed: 'Passed',
  failed: 'Failed',
  inconclusive: 'Inconclusive',
  skipped: 'Skipped',
  infrastructure_failure: 'Infrastructure Failure',
  not_verified: 'Not Verified',
}

/**
 * What a status means for the report's **finding**.
 *
 * `undefined` means **no finding**: there is nothing to file. A report that
 * filed an inconclusive result or a broken toolchain as a finding would be
 * the extension's version of the arena's landmine (M5: a run whose assertions
 * passed was returned as a confirmed failure).
 */
export function findingFor(
  status: Status,
  strength: Strength,
): { classification: ResultClassification; confidence: number } | undefined {
  if (!isFailure(status)) return undefined
  const classification = classificationFor(status, strength)
  if (classification === undefined) return undefined
  return { classification, confidence: confidenceFor(strength) }
}

/**
 * The sentence that says what came of a step.
 *
 * **Looked up, never written.** The phrase is chosen by the **status** — a
 * word the records hold — and the numbers in it come from the row. There is
 * no free text here: the report's sentences are assembled out of a table and
 * the run's own numbers, which is what makes a report a function of the
 * rows rather than a story about them.
 *
 * **The one exception is the machine's own words.** An infrastructure failure
 * says *why* the command could not run, and that reason is the executor's —
 * the arena's own rule, that a reason quotes the machine's words and the
 * machine's words are the evidence.
 *
 * **And the same is true of a refusal** (E3-T8). A step the gate refused is
 * refused **for a reason** — *"the project's script changed after it was
 * approved"* — and that reason is the gate's own words. A row that said only
 * *"the step was declined"* would tell a reader that something happened and
 * not what, and a report is only as good as the rows it is built from.
 */
export function describeOutcome(input: {
  /** What kind of step it was. */
  readonly kind: 'command' | 'artefact'
  /** What came of it. */
  readonly status: Status
  /** The exit code, for a command step that ran. */
  readonly exitCode?: number
  /** The code that means success. */
  readonly success: number
  /** The step as a person reads it. */
  readonly label: string
  /** Why the machine failed, or why the step was refused. */
  readonly reason?: string
}): string {
  const { kind, status, exitCode, success, label, reason } = input

  if (status === 'skipped') {
    return reason === undefined
      ? 'the step was declined, so nobody looked at it'
      : `the step was declined: ${reason}`
  }
  if (status === 'not_verified') {
    // **And the reason, when there is one** (E5-T3): a check that was never
    // run has to say **why** it was never run — *"the plan stopped before
    // this step"* — because "the checks that were never run, each with why"
    // is the whole of E5-T3, and a row that said only *"the step was never
    // run"* would answer half the question.
    return reason === undefined
      ? 'the step was never run, so nothing was established about the project'
      : `the step was never run: ${reason}`
  }
  if (status === 'infrastructure_failure') {
    return `the command could not run: ${reason ?? 'the machine did not say why'}`
  }

  if (kind === 'artefact') {
    return status === 'passed'
      ? `the artefact "${label}" was there, and the command asked for it`
      : `the artefact "${label}" was not there, and the command asked for it`
  }

  if (status === 'inconclusive') {
    return `the command exited with ${exitCode ?? 'an unknown code'} but reported nothing, so the result could not be judged`
  }
  if (status === 'passed') {
    return `the command exited with ${exitCode ?? 'an unknown code'}, which is the code the project says means success`
  }
  return `the command exited with ${exitCode ?? 'an unknown code'}, and the project says ${success} means success`
}

/**
 * What each step's **expectation** was, in words.
 *
 * **The kind decides the sentence**, not the step — so the report says what
 * was expected without ever quoting the expectation itself, which may name a
 * secret (D-036).
 */
export const EXPECTED_BEHAVIOUR: Record<string, string> = {
  'command:exit_code': 'the command exits with the code the project says means success',
  'command:exit_code_and_output':
    'the command exits with the code the project says means success, and reports what it did',
  'artefact:exit_code': 'the artefact the command asked for is where the tool writes it',
}

/**
 * The sentence for one step's expectation.
 *
 * **An expectation the code does not know** is described as unknown rather
 * than guessed at — a report that said "the command exits with 0" about an
 * expectation it had never seen would be inventing an expectation.
 */
export function expectedBehaviourFor(kind: string, expects: string): string {
  return (
    EXPECTED_BEHAVIOUR[`${kind}:${expects}`] ??
    'what was expected of this step, in a way this build does not know'
  )
}

/**
 * What the report says next, for each status.
 *
 * **Looked up by the status**, so the sentence cannot disagree with the
 * result it follows.
 */
export const NEXT_STEPS: Record<Status, string> = {
  passed: 'the checks that ran passed, and the ones that did not run are listed below',
  failed: 'read the failing step below, and the evidence it produced, before changing anything',
  inconclusive: 'the result could not be judged, so run the check again with more output',
  skipped: 'the step was declined, so nothing was established about it',
  infrastructure_failure: 'the machine failed, so nothing was established about the project',
  not_verified: 'the check was never run, so nothing was established about the project',
}
