import type { CollectedArtefact } from '../evidence/collector'
import { producedOutput } from '../evidence/collector'
import type { PlannedStep } from '../planning/scripted-planner'

import { describeOutcome, judgeStatus, type CheckOutcome, type Status } from './status'

/**
 * The verifier (E2-T3).
 *
 * > The **verifier** — the six statuses, with the split the arena already has:
 * > **whose failure is it?**
 *
 * ## What this module decides, and what it does not
 *
 * It decides **one thing**: what came of a step. It does not decide whether
 * the run was worth doing, whether the project is good, or what the developer
 * should do next — those are the report's business, and the report is built
 * from the rows this module's decisions become.
 *
 * **It is pure.** It takes a step and what happened, and answers with a
 * status, a sentence and the two numbers the row holds. It opens no file and
 * spawns nothing.
 *
 * ## The four answers, and the one that carries the policy
 *
 * - The command **ran** → the exit code decides, and for a test command the
 *   command must also have **reported something**.
 * - The command **could not run** → `infrastructure_failure`. **The machine's
 *   failure, not the project's.**
 * - The step was **declined** → `skipped`. Somebody looked at it and said no.
 * - The step was **never reached** → `not_verified`. Nobody looked at it, and
 *   nobody will.
 *
 * ## The rule that must never be broken
 *
 * **A check that never ran is never `passed`.** The only branch that produces
 * `passed` is a command that ran and exited with the code the project says
 * means success — and a command that ran and said nothing is `inconclusive`,
 * not `passed`, because a test runner that printed nothing has reported
 * nothing.
 */

/** What the executor produced for one command. */
export type ExecutionResult =
  | {
      /** It ran. */
      readonly kind: 'ran'
      /** The exit code; `null` when the process was killed. */
      readonly exitCode: number | null
      readonly durationMs: number
      readonly stdout: string
      readonly stderr: string
      /** Was the output cut? */
      readonly truncated: boolean
    }
  | {
      /** The machine could not do it. */
      readonly kind: 'machine_failed'
      readonly reason: string
    }
  | {
      /** Somebody declined it. */
      readonly kind: 'declined'
      readonly reason: string
    }
  | {
      /** It was never reached. */
      readonly kind: 'never_ran'
      readonly reason: string
    }

/** What came of one step. */
export type StepVerdict = {
  /** The status. */
  readonly status: Status
  /** Why the status is what it is — in words a report can quote. */
  readonly detail: string
  /** The exit code, when the command ran. */
  readonly exitCode?: number
  /** How long it took, when it ran. */
  readonly durationMs?: number
}

/**
 * Judge one step.
 *
 * ## The order is the policy
 *
 * **The outcome is judged first, and the kind of step only decides how the
 * result is read.** A step that never ran is `not_verified` — and that is
 * true of an **artefact** step exactly as it is of a command step: a check
 * that was never reached has no result, and reading it as a *failure* would
 * file a defect that nobody found. (The artefact's own question — *was the
 * thing there?* — is only asked once we know the command it belongs to
 * actually ran.)
 */
export function verifyStep(input: {
  /** The step. */
  readonly step: PlannedStep
  /** What happened. */
  readonly result: ExecutionResult
  /** The artefacts that were found — for an artefact step. */
  readonly artefacts?: readonly CollectedArtefact[]
}): StepVerdict {
  const { step, result } = input

  // **Did it run at all?** No → the step is `not_verified`, `skipped` or
  // `infrastructure_failure`, and none of those is a verdict about the
  // project.
  if (result.kind !== 'ran') {
    const outcome: CheckOutcome =
      result.kind === 'machine_failed'
        ? { kind: 'machine_failed', reason: result.reason }
        : result.kind === 'declined'
          ? { kind: 'declined', reason: result.reason }
          : { kind: 'never_ran', reason: result.reason }

    const status = judgeStatus(outcome)
    return {
      status,
      detail: describeOutcome({
        kind: step.kind,
        status,
        success: step.expects.success,
        label: step.label,
        // **The reason is the evidence** (E3-T8): why the machine failed, or
        // why the gate refused the step. A row that said only *"the step was
        // declined"* would tell a reader that something happened and not
        // what.
        ...(result.kind === 'machine_failed' || result.kind === 'declined'
          ? { reason: result.reason }
          : {}),
      }),
    }
  }

  // **An artefact step is judged from the evidence**, not from a command: the
  // command already ran, and what is being asked is whether the thing the
  // command asked for is there.
  if (step.kind === 'artefact') {
    const wanted = step.artefact.relativePath
    const found = (input.artefacts ?? []).some(
      (artefact) => artefact.relativePath === wanted,
    )
    const status: Status = found ? 'passed' : 'failed'
    return {
      status,
      detail: describeOutcome({
        kind: 'artefact',
        status,
        success: step.expects.success,
        label: wanted,
      }),
    }
  }

  // **A process that was killed never finished.** The machine stopped it —
  // the timeout, or the operating system — and a command that was killed has
  // not said anything about the project. It is the machine's failure.
  if (result.exitCode === null) {
    const status = judgeStatus({
      kind: 'machine_failed',
      reason: 'the process was killed before it finished',
    })
    return {
      status,
      detail: describeOutcome({
        kind: 'command',
        status,
        success: step.expects.success,
        label: step.label,
        reason: 'the process was killed before it finished',
      }),
      durationMs: result.durationMs,
    }
  }

  // **"Did the command say anything?" is the collector's own question**, and
  // it is asked there rather than written a second time here (D-056): one
  // rule, one place, one proof.
  const saidSomething = producedOutput(result)
  const needsOutput = step.expects.kind === 'exit_code_and_output'

  // **The rule:** a test command that exited with the success code **and said
  // nothing** could not be judged. A command that **failed** has already
  // said what it had to say, whatever it printed.
  const judged = !needsOutput || result.exitCode !== step.expects.success || saidSomething

  const status = judgeStatus({
    kind: 'ran',
    exitCode: result.exitCode,
    judged,
    reason: '',
  })

  return {
    status,
    detail: describeOutcome({
      kind: 'command',
      status,
      exitCode: result.exitCode,
      success: step.expects.success,
      label: step.label,
    }),
    exitCode: result.exitCode,
    durationMs: result.durationMs,
  }
}
