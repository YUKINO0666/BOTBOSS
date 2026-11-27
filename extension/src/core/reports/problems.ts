import type { Status } from '../verification/status'
import { STATUSES, STATUS_LABELS } from '../verification/status'

import type { StoredEvidence, StoredStep } from '../../store/records'

/**
 * The problems — **what went wrong, in the reader's words** (D-179).
 *
 * > A report that says *"a command failed"* and stops there asks the reader to
 * > go and find out why. **This module is the answer to that question.**
 *
 * ## What a problem is
 *
 * **A step that did not pass, and whose not passing is something to act on.**
 * Three statuses qualify: `failed`, `inconclusive` and `infrastructure_failure`.
 *
 * **A `skipped` step is not a problem** — it was declined on purpose, and it
 * belongs in *"What was not checked"*. **A `not_verified` step is not a
 * problem either** — it never ran because an earlier step stopped the plan,
 * and the reason it carries says exactly that.
 *
 * ## The words are looked up, never written
 *
 * **Every sentence here is a lookup by the status** — the same rule the arena
 * follows when it writes a report (the report is a function of the stored
 * rows, and a sentence nobody looked up is a sentence nobody can check).
 * The step's own `detail` and the command's own output are the only other
 * words that appear, and they are the **project's** words.
 */

/** One thing that went wrong. */
export type ReportProblem = {
  /** The step as a person reads it — the project's own words. */
  readonly label: string
  /** What came of it. */
  readonly status: Status
  /** The status's short name. */
  readonly statusLabel: string
  /**
   * **What happened — one sentence.**
   *
   * The looked-up sentence and then **the step's own `detail`**, which is the
   * row's own words.
   */
  readonly what: string
  /**
   * **What to do about it — one sentence.**
   *
   * **Looked up by the status**, and it is the same sentence every time that
   * status happens, so a reader learns it once.
   */
  readonly whatToDo: string
  /**
   * **The command's own words about it.**
   *
   * **One entry per stream** — the output the command printed, cut to a limit
   * that says so (`excerpt.ts`). **Empty when the command printed nothing.**
   */
  readonly excerpts: readonly {
    /** `stdout` or `stderr`. */
    readonly kind: string
    /** Where the whole output is. */
    readonly reference: string
    /** The lines themselves. */
    readonly text: string
  }[]
}

/**
 * **What happened**, by the status.
 *
 * **A `passed` step is never a problem**, so its sentence is empty.
 */
const WHAT_BY_STATUS: Record<Status, string> = {
  passed: '',
  failed: 'the command ran and it did not succeed',
  inconclusive: 'the command ran and what it printed could not be judged',
  infrastructure_failure:
    'the command could not finish — the machine stopped it, so nothing was established about your project',
  skipped: '',
  not_verified: '',
}

/**
 * **What to do**, by the status.
 *
 * **The same sentence every time that status happens** — a reader who has
 * seen one learns the rest.
 */
const WHAT_TO_DO_BY_STATUS: Record<Status, string> = {
  passed: '',
  failed:
    'read what the command printed, fix the cause, and run it again — or hand the fix prompt to your agent',
  inconclusive:
    'read what the command printed and decide whether the project is wrong or the check was not sharp enough',
  infrastructure_failure: 'run it again — the machine stopped it, not your project',
  skipped: '',
  not_verified: '',
}

/** The statuses that are a problem to act on. */
const IS_A_PROBLEM: readonly Status[] = ['failed', 'inconclusive', 'infrastructure_failure']

/**
 * The headline — **one line, before anything else**.
 *
 * **Looked up by the run's own status**, with the numbers the rows hold.
 */
const HEADLINE_BY_STATUS: Record<Status, (problems: number, steps: number) => string> = {
  passed: (_problems, steps) => `every step passed (${steps} of ${steps})`,
  failed: (problems, steps) => `${problems} of ${steps} steps did not pass — what went wrong is below`,
  inconclusive: (problems, steps) =>
    `${problems} of ${steps} steps could not be judged — what went wrong is below`,
  infrastructure_failure: (problems, steps) =>
    `${problems} of ${steps} steps could not run because the machine stopped them — what went wrong is below`,
  skipped: (problems, steps) => `${problems} of ${steps} steps were deliberately not run`,
  not_verified: (problems, steps) => `${problems} of ${steps} steps never ran`,
}

/**
 * Is this status a problem to act on?
 *
 * **The statuses that qualify are listed once**, so the list of problems and
 * the count of them cannot disagree.
 */
export function isAProblem(status: Status): boolean {
  return IS_A_PROBLEM.includes(status)
}

/**
 * The status of a step, **when this build knows it**.
 *
 * **A status this build does not know is not a problem** — it is skipped,
 * exactly as the counts skip it: this build cannot say what such a step
 * means, and a sentence it cannot look up is a sentence it must not write.
 * The step itself is still in the report's own list of steps, where it says
 * so in words.
 */
function statusOf(value: string): Status | undefined {
  return (STATUSES as readonly string[]).includes(value) ? (value as Status) : undefined
}

/**
 * The problems of a run — **the steps that did not pass, in the order they ran**.
 */
export function buildProblems(
  steps: readonly StoredStep[],
  evidence: readonly StoredEvidence[],
): ReportProblem[] {
  const problems: ReportProblem[] = []

  for (const step of steps) {
    const status = statusOf(step.status)
    if (status === undefined) continue
    if (!isAProblem(status)) continue

    const own = evidence.filter((item) => item.stepId === step.id)

    problems.push({
      label: step.label,
      status,
      statusLabel: STATUS_LABELS[status],
      // **The looked-up sentence and then the row's own words** — the detail
      // is what the step's own row says, so it is the project's answer to
      // "what happened".
      what: `${WHAT_BY_STATUS[status]} — ${step.detail}`,
      whatToDo: WHAT_TO_DO_BY_STATUS[status],
      excerpts: own
        .filter((item) => (item.excerpt ?? '') !== '')
        .map((item) => ({
          kind: item.kind,
          reference: item.reference,
          text: item.excerpt ?? '',
        })),
    })
  }

  return problems
}

/**
 * The headline of a run — **one line, before the counts and the steps**.
 */
export function headlineFor(
  status: Status,
  steps: readonly StoredStep[],
  problems: readonly ReportProblem[],
): string {
  return HEADLINE_BY_STATUS[status](problems.length, steps.length)
}
