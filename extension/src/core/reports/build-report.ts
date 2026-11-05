import type {
  ResultClassification,
  VerificationStatus,
} from '@/domain/verification/result-classification'

import type { StoredEvidence, StoredRun, StoredStep } from '../../store/records'

import {
  NEXT_STEPS,
  STATUS_LABELS,
  STATUS_PHRASES,
  classificationFor,
  confidenceFor,
  expectedBehaviourFor,
  verificationStatusFor,
  type Status,
  type Strength,
} from '../verification/status'

/**
 * The report (E2-T5).
 *
 * > The **report builder** — a **function of the stored records**, no free
 * > text; the same builder serves the panel, the export and the history.
 *
 * ## The rule this module exists to keep
 *
 * **A report is built from structured records only.** No free text is written
 * here, and none is asked for anywhere: every sentence is **looked up by a
 * word the rows hold**, and every number in the report is a number the rows
 * hold.
 *
 * Why it matters: the report is the thing a developer takes away and shows
 * somebody else. If a sentence in it could have been written by something that
 * did not run the test, then the report is a piece of prose about a test, and
 * the test is beside the point. A reader who can walk from the report back to
 * the stored rows can defend it; a reader who cannot is reading a story.
 *
 * ## The classification is **recomputed, not copied**
 *
 * The stored row holds the **status**, the **kind** and the **expectation's
 * kind** — and the report turns those into the classification through the
 * same `classificationFor` the run used. So a report cannot disagree with the
 * run that produced it.
 *
 * **The strength is looked up from the step's kind**, not read from the row:
 * a command step is a **rule** (the project contradicted its own declared
 * expectation) and an artefact step is a **value** (the extension expected a
 * report in a place, and the extension may be wrong about where). **The
 * strength is a property of the kind** (D-041), and looking it up means the
 * row cannot lie about how strong its own failure was.
 *
 * ## The run's own status
 *
 * **The run's status is the strongest thing that happened to it**, in a fixed
 * order: a failure of the project first, then a result that could not be
 * judged, then the machine breaking, then a check that never ran, then a step
 * that was declined — and `passed` only when **every** step passed.
 *
 * **A run with one passing step and one that never ran is not `passed`.** It
 * is `not_verified`: something was established *and* something was not, and
 * the report says which is which in the table.
 *
 * Pure: it reads records and writes a report. It opens no file and holds no
 * state.
 */

/** One step, in the report. */
export type ReportStep = {
  /** Its place in the plan, counting from one. */
  readonly sequence: number
  /** `command` or `artefact`. */
  readonly kind: string
  /** The step as a person reads it. */
  readonly label: string
  /** What came of it. */
  readonly status: Status
  /** The status's short name. */
  readonly statusLabel: string
  /** The status in words. */
  readonly statusPhrase: string
  /** Why the plan chose it — the project's own words. */
  readonly reason: string
  /** Why the status is what it is. */
  readonly detail: string
  /** How strong a failure of it is. */
  readonly strength: Strength
  /** How it stands with a person. */
  readonly verificationStatus: VerificationStatus
  /**
   * **How this command was bound** — `script` or `argv` (E3-T8).
   *
   * **`undefined` for a step that runs nothing** — an artefact check runs no
   * command, so there was nothing to approve.
   */
  readonly binding?: string
  /** **Which** script, when there was one — `package.json#test`. */
  readonly bindingRef?: string
  /** The exit code, when the command ran. */
  readonly exitCode?: number
  /** How long it took, when it ran. */
  readonly durationMs?: number
}

/** One piece of evidence, in the report. */
export type ReportEvidence = {
  readonly id: string
  /** `stdout`, `stderr` or `artefact`. */
  readonly kind: string
  /** Where it is. */
  readonly reference: string
  /** Which tool produced it, when it was an artefact. */
  readonly source?: string
  /** How big it is, in bytes. */
  readonly bytes: number
  /** A digest of it. */
  readonly digest: string
  /** **Was it cut?** */
  readonly truncated: boolean
}

/** The finding the report is about. */
export type ReportFinding = {
  /** The step's own words. */
  readonly title: string
  /** Why the status is what it is. */
  readonly detail: string
  /** What kind of failure it is. */
  readonly classification: ResultClassification
  /** How sure the report is. */
  readonly confidence: number
  /** How strong the failure is. */
  readonly strength: Strength
  /** How it stands with a person. */
  readonly verificationStatus: VerificationStatus
  /** Which step it is about. */
  readonly stepId: string
  /** What was expected of that step. */
  readonly expectedBehavior: string
  /** What actually happened. */
  readonly actualBehavior: string
}

/** The whole report. */
export type RunReport = {
  /** The run's own id. */
  readonly runId: string
  /** The project the run was for. */
  readonly projectRoot: string
  /** How the plan was made — `scripted` in E2. */
  readonly plannerMode: string
  /** The run's own status. */
  readonly status: Status
  /** The status's short name. */
  readonly statusLabel: string
  /** The status in words. */
  readonly statusPhrase: string
  /** What the plan was, in words. */
  readonly summary: string
  /** When the run started. */
  readonly startedAt: number
  /** When it finished, when it did. */
  readonly completedAt?: number
  /** How long it took. */
  readonly durationMs: number
  /** The name on the approval, when a person gave one. */
  readonly approvedBy?: string
  /** Every step, in order. */
  readonly steps: readonly ReportStep[]
  /** Every piece of evidence. */
  readonly evidence: readonly ReportEvidence[]
  /** How many steps are in each status — **all six**, so a zero is visible. */
  readonly counts: Readonly<Record<Status, number>>
  /** The finding, when there is one. */
  readonly finding?: ReportFinding
  /** What to do next, in words. */
  readonly nextStep: string
}

/**
 * The strength of a step, looked up from its kind.
 *
 * **A command step is a rule** — the project wrote down what passing means,
 * so a failure means the project contradicts itself. **An artefact step is a
 * value** — the extension expected a report in a certain place, and the
 * extension may be wrong about where the tool writes it.
 *
 * **An unknown kind is a value**, which is the weaker of the two: a step this
 * build does not understand must not be able to claim the stronger verdict.
 */
export function strengthFor(kind: string): Strength {
  return kind === 'command' ? 'rule' : 'value'
}

/**
 * The sentences that say **how a command was bound** (E3-T8).
 *
 * **Looked up, never written** — the same rule as the status phrases. The
 * report says which commands were bound to a project's own script and which
 * were bound by the command alone, because **a reader who does not know that
 * does not know how far the approval reached**.
 */
export const BINDING_PHRASES: Record<string, string> = {
  script: "the approval was bound to the project's own script",
  argv: 'the approval was bound to the command and its working directory alone',
  none: 'the step runs nothing, so there was nothing to approve',
}

/**
 * How a step was bound, in words.
 *
 * **The reference comes from the row** — `package.json#test` — and the
 * sentence comes from the table. A binding this build does not know is
 * described as unknown rather than guessed at.
 */
export function bindingPhrase(step: {
  readonly binding?: string
  readonly bindingRef?: string
}): string {
  const kind = step.binding ?? 'none'
  const phrase = BINDING_PHRASES[kind] ?? 'the binding is one this build does not know'
  if (kind !== 'script' || step.bindingRef === undefined) return phrase
  return `${phrase} (${step.bindingRef})`
}

/**
 * The run's own status.
 *
 * **The order is the policy**, and it is a list rather than a set of
 * comparisons so that the order is written down in one place:
 *
 * 1. `failed` — the project is wrong. Nothing else is as important.
 * 2. `inconclusive` — a result that could not be judged.
 * 3. `infrastructure_failure` — the machine broke, so later steps never ran.
 * 4. `not_verified` — a check that never ran.
 * 5. `skipped` — a step that was declined on purpose.
 * 6. `passed` — **every** step passed, and only then.
 */
export function runStatusFor(steps: readonly StoredStep[]): Status {
  const order: readonly Status[] = [
    'failed',
    'inconclusive',
    'infrastructure_failure',
    'not_verified',
    'skipped',
  ]
  for (const candidate of order) {
    if (steps.some((step) => step.status === candidate)) return candidate
  }
  return 'passed'
}

/**
 * The failure the report is about.
 *
 * **The strongest failure wins** — a **rule** that failed beats a **value**
 * that failed, because a rule means the project contradicted itself (D-041).
 * Within one strength, the **first** step wins: the order the plan declared
 * them in, which is the order a reader can follow.
 *
 * **And it checks the status itself.** The caller filters the failures out
 * before it gets here, but a function called *strongest failure* that can
 * hand back a step that did not fail is a function waiting for a caller that
 * forgets. So the status is checked again here — **and the guard is proved by
 * a case that must not be affected by the caller's care.**
 */
export function strongestFailure(
  failed: readonly StoredStep[],
): StoredStep | undefined {
  const actual = failed.filter((step) => step.status === 'failed')
  const rule = actual.find((step) => strengthFor(step.kind) === 'rule')
  if (rule !== undefined) return rule
  return actual[0]
}

/**
 * Build the report.
 *
 * **The rows come in, the report comes out, and nothing else is consulted.**
 */
export function buildRunReport(input: {
  /** The run's own row. */
  readonly run: StoredRun
  /** The run's steps, in order. */
  readonly steps: readonly StoredStep[]
  /** The run's evidence. */
  readonly evidence: readonly StoredEvidence[]
}): RunReport {
  const { run, steps, evidence } = input

  const status = runStatusFor(steps)
  const failed = steps.filter((step) => step.status === 'failed')
  const strongest = strongestFailure(failed)

  return {
    runId: run.id,
    projectRoot: run.projectRoot,
    plannerMode: run.plannerMode,
    status,
    statusLabel: STATUS_LABELS[status],
    statusPhrase: STATUS_PHRASES[status],
    summary: run.summary,
    startedAt: run.startedAt,
    ...(run.completedAt === undefined ? {} : { completedAt: run.completedAt }),
    durationMs: run.durationMs,
    ...(run.approvedBy === undefined ? {} : { approvedBy: run.approvedBy }),
    steps: steps.map(describeStoredStep),
    evidence: evidence.map(describeStoredEvidence),
    counts: countStatuses(steps),
    ...(strongest === undefined ? {} : { finding: buildFinding(strongest) }),
    nextStep: NEXT_STEPS[status],
  }
}

/**
 * How many steps are in each status.
 *
 * **All six keys are always there**, so a reader sees `Failed: 0` rather than
 * a missing entry — a count that is absent and a count that is zero are
 * different things, and only one of them is a fact.
 */
export function countStatuses(steps: readonly StoredStep[]): Record<Status, number> {
  const counts: Record<Status, number> = {
    passed: 0,
    failed: 0,
    inconclusive: 0,
    skipped: 0,
    infrastructure_failure: 0,
    not_verified: 0,
  }
  for (const step of steps) {
    if (counts[step.status as Status] === undefined) continue
    counts[step.status as Status] += 1
  }
  return counts
}

/** One step, in the report. */
function describeStoredStep(step: StoredStep): ReportStep {
  const status = step.status as Status
  const strength = strengthFor(step.kind)
  return {
    sequence: step.sequence,
    kind: step.kind,
    label: step.label,
    status,
    statusLabel: STATUS_LABELS[status] ?? step.status,
    statusPhrase: STATUS_PHRASES[status] ?? 'a status this build does not know',
    reason: step.reason,
    detail: step.detail,
    strength,
    verificationStatus: verificationStatusFor(status, strength),
    ...(step.bindingKind === undefined ? {} : { binding: step.bindingKind }),
    ...(step.bindingRef === undefined ? {} : { bindingRef: step.bindingRef }),
    ...(step.exitCode === undefined ? {} : { exitCode: step.exitCode }),
    ...(step.durationMs === undefined ? {} : { durationMs: step.durationMs }),
  }
}

/** One piece of evidence, in the report. */
function describeStoredEvidence(evidence: StoredEvidence): ReportEvidence {
  return {
    id: evidence.id,
    kind: evidence.kind,
    reference: evidence.reference,
    ...(evidence.source === undefined ? {} : { source: evidence.source }),
    bytes: evidence.bytes,
    digest: evidence.digest,
    truncated: evidence.truncated,
  }
}

/**
 * The finding, from the step that failed.
 *
 * **Every field comes from the row or from a table in the code.** The
 * **title** is the step's own label — the project's own words, in the
 * project's own naming — and the **detail** is the run's own sentence about
 * what came of it.
 *
 * **The confidence follows the strength**, exactly as it did during the run,
 * and a failure that was never established carries **no** finding at all.
 */
function buildFinding(step: StoredStep): ReportFinding {
  const status = step.status as Status
  const strength = strengthFor(step.kind)
  const classification = classificationFor(status, strength) ?? 'inconclusive'

  return {
    title: step.label,
    detail: step.detail,
    classification,
    confidence: confidenceFor(strength),
    strength,
    verificationStatus: verificationStatusFor(status, strength),
    stepId: step.id,
    expectedBehavior: expectedBehaviourFor(step.kind, step.expects),
    actualBehavior: step.detail,
  }
}
