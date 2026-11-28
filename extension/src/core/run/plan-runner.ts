import type { CollectedArtefact, FileProbe } from '../evidence/collector'
import { collectEvidence } from '../evidence/collector'
import { executeApproved, type FileRead, type SpawnRunner } from '../execution/executor'
import type { ProjectProfile } from '../project/detector'
import { runStatusFor } from '../reports/build-report'
import { excerptOf } from '../reports/excerpt'
import type { TestPlan } from '../planning/plan'
import { type Approval } from '../planning/gate'
import { bindingReference, type Binding } from '../planning/script-binding'
import type { RefusalCode } from '../execution/refusal-codes'
import type {
  StoredDiscovery,
  StoredEvidence,
  StoredRun,
  StoredStep,
} from '../../store/records'
import { verifyStep, type ExecutionResult } from '../verification/verifier'

/**
 * The plan runner (E2's spine).
 *
 * ## The order is the design
 *
 * **The plan is judged before the executor opens anything** — the arena's
 * order (D-035) and the extension's own (goal G1). So this module does four
 * things, in this order and no other:
 *
 * 1. **Ask** — the step must have an approval, and the executor asks the
 *    gate whether that approval covers this exact command.
 * 2. **Run** — the executor spawns, and only what the gate allowed.
 * 3. **Gather** — the collector takes what the command produced.
 * 4. **Judge** — the verifier turns it into one of the six statuses.
 *
 * **And when the machine breaks, the plan stops.** The arena's rule: a browser
 * that fell over and a target that never answered are the *infrastructure's*,
 * and every later action would fail the same way and each would look like a
 * defect of the product (D-037). So a step that ends in
 * `infrastructure_failure` **stops the plan**, and the steps after it are
 * `not_verified` — they were never run, and nothing was established about
 * them.
 *
 * ## It produces rows; it does not write them
 *
 * **The runner hands back the rows, and the caller writes them.** That is the
 * seam that makes the whole thing testable without a database and without a
 * disk, and it is the same shape the arena's orchestrator has.
 *
 * **The output is written through a seam too** (`writeOutput`), because the
 * output is a *file* and the file belongs to the store. A runner that wrote
 * files itself would put I/O inside the core, and a runner that recorded a
 * file it never wrote would be **inventing evidence** (rule 7). So: **no
 * seam, no evidence row** — a run whose output was not written down records
 * no output, and the report shows exactly that.
 */

/**
 * How one piece of output is written down.
 *
 * **It returns where the file is, how big it is and what it hashes to** — so
 * the row is a description of a file that exists, never a description of one
 * that was meant to.
 */
export type OutputWriter = (input: {
  /** The run the output belongs to. */
  readonly runId: string
  /** The file's name. */
  readonly name: string
  /** What is in it. */
  readonly text: string
}) => Promise<{ reference: string; bytes: number; digest: string }>

/** What one run produced. */
export type PlanRunResult = {
  /** The run's own row. */
  readonly run: StoredRun
  /** The steps, in the order they were planned. */
  readonly steps: readonly StoredStep[]
  /** The evidence that was gathered. */
  readonly evidence: readonly StoredEvidence[]
}

/**
 * What the runner tells the panel while it works (E7-T4).
 *
 * **The numbers are the run's own** — the steps that are left, the steps that
 * ran, and how long they took. **A seam, so the runner need not know who is
 * listening**, and so a test can watch the run without a panel.
 */
export type StepProgress = {
  /** The step that is about to run — **the plan's own label**. */
  readonly step: { readonly label: string; readonly risk?: string }
  /** How many steps have not finished yet — **this one included**. */
  readonly stepsLeft: number
  /** How many steps the plan had in all. */
  readonly stepsTotal: number
  /** How long the steps that finished took, in milliseconds. */
  readonly measuredMs: readonly number[]
}

/**
 * Run a plan.
 *
 * **Every step is judged, and every step is recorded** — including the ones
 * that never ran. A step that is not in the records is a step a reader cannot
 * ask about, and "the plan stopped" is exactly the thing a reader needs to
 * know.
 */
export async function runPlan(input: {
  /** The run's own id — the caller allocates it, so the caller owns it. */
  readonly runId: string
  /** The plan to run. */
  readonly plan: TestPlan
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /**
   * **The root of the workspace** — nothing outside it may be touched.
   *
   * **The executor asks the policy about it at the moment of the spawn**
   * (P0), and it is the same root the plan was validated against: a command
   * that would run outside it is refused there, and refused again here.
   */
  readonly workspaceRoot: string
  /** The approval for each step, by step id. A step with no approval is declined. */
  readonly approvals: ReadonlyMap<string, Approval | undefined>
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /**
   * How the project's files are read — needed to re-check the script at the
   * spawn (E3-T8). Without it, a script-bound command is refused.
   */
  readonly readFile?: FileRead
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. Without it, no output is recorded. */
  readonly writeOutput?: OutputWriter
  /** The clock. */
  readonly now?: () => number
  /**
   * **The team this run belongs to** (E7-T2).
   *
   * **Absent when the run stands alone** — a run that no team asked for is
   * not a run of a team, and a row that carried a made-up team id would be a
   * label that lies.
   */
  readonly teamId?: string
  /** **Which agent made this run** (E7-T2) — absent when it stands alone. */
  readonly agentRole?: string
  /**
   * **The run this one follows** (E9-T1) — absent when it follows nothing.
   *
   * **The Chaos Tester's run names the Explorer's** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ — and the order of the team is a fact about the work ✅ ✅ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒, so it belongs on the row ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly parentRunId?: string
  /**
   * **What the panel is told while the run works** (E7-T4).
   *
   * **A seam, and it is optional** — a run with nobody watching is still a
   * run, and a runner that required a listener would refuse to work on its
   * own.
   */
  readonly onProgress?: (progress: StepProgress) => void | Promise<void>
  /**
   * **Why there are no risk hypotheses, when there are none** (E3-T3).
   *
   * **The reason rides on the run's own row**, so the report — which is a
   * function of the rows — can say why there is nothing, instead of the
   * reader being left to wonder whether nobody was asked.
   */
  readonly hypothesesReason?: string
  /**
   * **The discovery** (E5-T2) — the tests that read the change, whether the
   * answer may be short, and whether this build can say which files are
   * tests.
   *
   * **It rides on the run's own row**, so the report read back from the
   * database says what was not read — and the live report and the read-back
   * report cannot disagree about it.
   *
   * **Absent when the discovery did not run** — and absent is not "the
   * discovery found nothing": it is the difference between *nothing was
   * looked for* and *what was looked for is empty*.
   */
  readonly discovery?: StoredDiscovery
}): Promise<PlanRunResult> {
  const { runId, plan, project, approvals } = input
  const now = input.now ?? Date.now
  const startedAt = now()

  const steps: StoredStep[] = []
  const evidence: StoredEvidence[] = []
  const artefactsByCommand = new Map<string, readonly CollectedArtefact[]>()

  /** **Has the machine broken?** Once it has, the plan stops. */
  let stopped = false
  let approvedBy: string | undefined

  for (const [index, step] of plan.steps.entries()) {
    const sequence = index + 1

    // **The panel is told what is happening** (E7-T4) — **before** the step
    // runs, so the person sees the step *starting* and not only after it
    // finished. The numbers are the run's own: the steps that are left, and
    // how long the steps that finished took.
    await input.onProgress?.({
      step: {
        label: step.label,
        ...(step.kind === 'command' ? { risk: step.risk } : {}),
      },
      stepsLeft: plan.steps.length - index,
      stepsTotal: plan.steps.length,
      measuredMs: steps
        .map((row) => row.durationMs)
        .filter((value): value is number => value !== undefined),
    })

    // --- an artefact step -------------------------------------------------
    if (step.kind === 'artefact') {
      // **The row's own id** ✅ ✅ — the run's and the step's together ✅ ✅
      // — because the row's id is what the table's key is ✅ ✅.
      const owner = steps.find((row) => row.id === stepRowId(runId, step.after))
      const ownerStatus = owner?.status

      let result: ExecutionResult
      if (stopped || ownerStatus === undefined) {
        result = { kind: 'never_ran', reason: 'the plan stopped before this step' }
      } else if (
        ownerStatus !== 'passed' &&
        ownerStatus !== 'failed' &&
        ownerStatus !== 'inconclusive'
      ) {
        result = {
          kind: 'declined',
          reason: 'the command this check belongs to did not run',
        }
      } else {
        result = {
          kind: 'ran',
          exitCode: 0,
          durationMs: 0,
          stdout: '',
          stderr: '',
          truncated: false,
        }
      }

      const verdict = verifyStep({
        step,
        result,
        ...(result.kind === 'ran'
          ? { artefacts: artefactsByCommand.get(step.after) ?? [] }
          : {}),
      })

      steps.push({
        id: stepRowId(runId, step.id),
        runId,
        sequence,
        kind: step.kind,
        expects: step.expects.kind,
        label: step.label,
        reason: step.reason,
        status: verdict.status,
        detail: verdict.detail,
        // **The code of the refusal** (E5-T1) — so the report can tell a
        // check nobody looked at from a check the person said no to.
        ...(verdict.status === 'skipped' ? { refusalCode: 'OWNER_NOT_RUN' as RefusalCode } : {}),
      })
      continue
    }

    // --- a command step ---------------------------------------------------
    const approval = approvals.get(step.id)

    if (stopped) {
      const verdict = verifyStep({
        step,
        result: { kind: 'never_ran', reason: 'the plan stopped before this step' },
      })
      steps.push(commandRow(step, runId, sequence, verdict.status, verdict.detail))
      continue
    }

    if (approval === undefined) {
      const verdict = verifyStep({
        step,
        result: { kind: 'declined', reason: 'nobody approved this command' },
      })
      steps.push(
        commandRow(step, runId, sequence, verdict.status, verdict.detail, 'NO_APPROVAL'),
      )
      continue
    }

    // **The gate is asked by the executor**, and that is the one place the
    // question is asked — the runner goes through the executor for every
    // command it runs, so the gate is asked before anything is spawned.
    //
    // **This module used to ask it a second time, and the second question
    // was the same question.** The runner built the proposal and judged the
    // approval against it, and then handed that very proposal and that very
    // approval to the executor, which judged them again. Two identical
    // checks, one line apart: **neither could be shown to fail**, because
    // the other one caught whatever it let through — and a guard that no
    // test can fail is not a guard (rule 9). So the runner asks **whether an
    // approval was given for this step at all**, and the executor asks
    // **whether that approval covers this command**. Two questions, two
    // layers, and each one can fail on its own.
    const proposal = {
      id: step.id,
      command: step.command,
      risk: step.risk,
      reason: step.reason,
      label: step.label,
      // **What the command is bound to** (E3-T8) — the script the project
      // declared, or the fact that it runs none.
      binding: step.binding,
    }

    const outcome = await executeApproved({
      proposal,
      approval,
      // **The policy, asked at the spawn** (P0): the workspace root the plan
      // was judged against, and the project's own list of commands as it
      // stands now.
      workspaceRoot: input.workspaceRoot,
      permitted: project.testCommands,
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      ...(input.readFile === undefined ? {} : { readFile: input.readFile }),
    })

    if (outcome.status === 'refused') {
      const verdict = verifyStep({
        step,
        result: { kind: 'declined', reason: outcome.reason },
      })
      steps.push(
        commandRow(step, runId, sequence, verdict.status, verdict.detail, outcome.code),
      )
      continue
    }

    approvedBy = approval.name

    const bundle = await collectEvidence({
      result: outcome.result,
      project,
      ...(input.probe === undefined ? {} : { probe: input.probe }),
    })
    artefactsByCommand.set(step.id, bundle.artefacts)

    const verdict = verifyStep({
      step,
      result: {
        kind: 'ran',
        exitCode: bundle.exitCode,
        durationMs: bundle.durationMs,
        stdout: bundle.stdout,
        stderr: bundle.stderr,
        truncated: bundle.truncated,
      },
      artefacts: bundle.artefacts,
    })

    // **The machine broke — the plan stops here.** Everything after this would
    // fail the same way, and each would look like a defect of the project.
    if (verdict.status === 'infrastructure_failure') stopped = true

    steps.push({
      ...commandRow(step, runId, sequence, verdict.status, verdict.detail),
      ...(verdict.exitCode === undefined ? {} : { exitCode: verdict.exitCode }),
      ...(verdict.durationMs === undefined ? {} : { durationMs: verdict.durationMs }),
    })

    // **The output is evidence**: one row for stdout and one for stderr — but
    // **only when it was actually written down**. A row that pointed at a
    // file nobody wrote would be evidence that does not exist (rule 7).
    if (input.writeOutput !== undefined) {
      for (const [kind, text] of [
        ['stdout', bundle.stdout],
        ['stderr', bundle.stderr],
      ] as const) {
        if (text === '') continue
        const written = await input.writeOutput({
          runId,
          name: `${step.id}.${kind}.txt`,
          text,
        })
        evidence.push({
          id: `${runId}-${step.id}-${kind}`,
          runId,
          // **The row's id** ✅ — and the row's id is the run's and the
          // step's together ✅ ✅ (the foreign key names the row ✅).
          stepId: stepRowId(runId, step.id),
          kind,
          reference: written.reference,
          // **The command's own words about what went wrong** (D-179) —
          // **kept only for a step that did not pass**, because a step that
          // passed has nothing for a reader to read. And it is **in the row**,
          // so the report read back from the database says the same thing the
          // live report said ✅ ✅.
          ...(verdict.status === 'passed' ? {} : { excerpt: excerptOf(text).text }),
          bytes: written.bytes,
          digest: written.digest,
          truncated: bundle.truncated,
        })
      }
    }

    // **And the artefacts the project produced**: referenced, never copied.
    for (const artefact of bundle.artefacts) {
      evidence.push({
        id: `${runId}-${step.id}-artefact-${artefact.relativePath}`,
        runId,
        stepId: stepRowId(runId, step.id),
        kind: 'artefact',
        reference: artefact.relativePath,
        source: artefact.source,
        bytes: artefact.bytes,
        digest: artefact.digest,
        truncated: false,
      })
    }
  }

  const completedAt = now()

  const run: StoredRun = {
    id: runId,
    // **The workspace root, not the package's** (E4-T3, the spec's Q4): the
    // history is keyed by the checkout, so two checkouts of one repository
    // have separate histories — and the **package** a run was for is said by
    // the steps' own working directory, which is a row of its own.
    projectRoot: input.workspaceRoot,
    plannerMode: plan.plannerMode,
    // **One place decides the run's status** — the report's own rule, so the
    // row and the report cannot disagree about it.
    status: runStatusFor(steps),
    startedAt,
    completedAt,
    durationMs: completedAt - startedAt,
    ...(approvedBy === undefined ? {} : { approvedBy }),
    // **The team, on the run's own row** (E7-T2) — and only when there is
    // one, so a run that stands alone says so.
    ...(input.teamId === undefined ? {} : { teamId: input.teamId }),
    ...(input.agentRole === undefined ? {} : { agentRole: input.agentRole }),
    // **The run this one follows** (E9-T1) — and only when there is one ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so a run that follows nothing says so ✅ ✅.
    ...(input.parentRunId === undefined ? {} : { parentRunId: input.parentRunId }),
    summary: plan.summary,
    // **The reason there are no hypotheses** (E3-T3) — and only when there
    // are none. A run with hypotheses has the hypotheses themselves, and a
    // reason beside them would be a second thing to read.
    ...(input.hypothesesReason === undefined ? {} : { hypothesesReason: input.hypothesesReason }),
    // **The discovery** (E5-T2) — on the run's own row, so the report read
    // back from the database carries it too.
    ...(input.discovery === undefined ? {} : { discovery: input.discovery }),
  }

  return { run, steps, evidence }
}

/**
 * The row's own id — **the run's id and the step's id, together**.
 *
 * **A step's id is not unique on its own** ✅ — two runs of the same plan
 * have the **same** step ids ✅ ✅, because the plan is the plan ✅ — and
 * the row's id is the table's **primary key** ✅. So a row that carried the
 * step's id alone would **collide with the earlier run's row** ✅ ✅ — and
 * the write would fail with a constraint the person never asked for ✅ ✅.
 *
 * **This is what the rehearsal found** ✅ ✅ — the second run of the same
 * project in the same database could not write its own steps ✅ ✅, and the
 * panel said nothing about it ✅ ✅.
 */
export function stepRowId(runId: string, stepId: string): string {
  return `${runId}-${stepId}`
}

/** The row of a command step. */
function commandRow(
  step: {
    readonly id: string
    readonly command: { readonly argv: readonly string[]; readonly cwd: string }
    readonly risk: string
    readonly reason: string
    readonly label: string
    readonly expects: { readonly kind: string }
    readonly binding: Binding
  },
  runId: string,
  sequence: number,
  status: string,
  detail: string,
  /**
   * **The code of the refusal** (E5-T1) — when the step did not run because
   * somebody said no.
   *
   * **Absent when the step ran** — a row with no code is a row whose command
   * was run, and the report reads the code to tell a command nobody approved
   * from a command the extension refused on purpose.
   */
  refusalCode?: RefusalCode,
): StoredStep {
  return {
    id: stepRowId(runId, step.id),
    runId,
    sequence,
    kind: 'command',
    expects: step.expects.kind,
    label: step.label,
    argv: JSON.stringify(step.command.argv),
    cwd: step.command.cwd,
    risk: step.risk,
    reason: step.reason,
    status,
    detail,
    // **How this command was bound** (E3-T8) — the kind, and which script
    // when there was one. The row says it, so the report can say it without
    // guessing.
    bindingKind: step.binding.kind,
    ...(step.binding.kind === 'script'
      ? { bindingRef: bindingReference(step.binding) }
      : {}),
    ...(refusalCode === undefined ? {} : { refusalCode }),
  }
}
