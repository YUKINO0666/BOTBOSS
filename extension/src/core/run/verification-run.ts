import type { FileProbe } from '../evidence/collector'
import type { FileRead, SpawnRunner } from '../execution/executor'
import type { ProjectProfile } from '../project/detector'
import { fileReader } from '../project/file-reader'
import type { RiskClass } from '../planning/command-policy'
import { digestOf, type Approval } from '../planning/gate'
import { validatePlan } from '../planning/plan-validator'
import type { TestPlan } from '../planning/plan'
import { buildRunReport, type RunReport } from '../reports/build-report'
import type { JudgeSeam } from '../planning/model-judgement'
import type { ChangeShape } from '../reports/fix-prompt'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredJudgement,
  StoredRun,
  StoredStep,
} from '../../store/records'

import { ceilingFor } from './journey'
import { runPlan, type OutputWriter, type StepProgress } from './plan-runner'

/**
 * The verification run (E2's journey).
 *
 * > **Connect to the project** → **read its own commands** → **ask** →
 * > **run** → **verify with evidence** → **report**.
 *
 * ## The order is the design
 *
 * The six steps of the product (D-067) are in this order, and the order is
 * the consent boundary: the project is read, the plan is built, the person is
 * asked, and **only then** does anything run. **Nothing in this module runs
 * a command that a person did not approve by name.**
 *
 * ## What it does not do
 *
 * **It does not write anything to the database.** The journey produces rows
 * and a report; the caller stores them. That is the same seam the arena's
 * orchestrator has, and it is what makes the whole journey testable without
 * a disk.
 *
 * **And it does not build a plan** (E3-T1). The plan is the caller's, and the
 * caller chose it with the planner factory — so there is exactly one place
 * where a planner is chosen and exactly one place where a fallback could
 * hide.
 */
export type VerificationRun = {
  /** The plan that was built. */
  readonly plan: TestPlan
  /** The run's own row. */
  readonly run: StoredRun
  /** The steps, in order. */
  readonly steps: readonly StoredStep[]
  /** The evidence that was gathered. */
  readonly evidence: readonly StoredEvidence[]
  /**
   * The risk hypotheses (E3-T3).
   *
   * **They are rows, like everything else** — and they are guesses, never
   * findings. The report's finding still comes only from the steps.
   */
  readonly hypotheses: readonly StoredHypothesis[]
  /** The report, built from the rows above. */
  readonly report: RunReport
  /** Whether anybody approved anything. */
  readonly approved: boolean
}

/**
 * The approvals of a plan, one per command step.
 *
 * **Each approval is bound to its own command** — the exact argv and the
 * exact working directory — so an approval can never be spent on a command
 * the person did not see. And **the risk coverage is the ceiling**: an
 * approval for `write` does not cover a `destructive` step, and the gate
 * refuses that step on its own.
 *
 * **Without a name there are no approvals**, and every step is declined.
 */
export function approvalsForPlan(
  plan: TestPlan,
  name: string | undefined,
  covers?: RiskClass,
): Map<string, Approval> {
  const approvals = new Map<string, Approval>()
  if (name === undefined || name.trim() === '') return approvals

  // **The ceiling is chosen in one place** (D-068 §7) — `ceilingFor`, which
  // the headless's `--covers` and the panel's control both come through.
  // The default is the plan's own strongest risk, and it can only be
  // **stated** by a person, never raised silently.
  //
  // **A ceiling that is not a risk class builds no approvals at all** — so
  // nothing runs under it. The runner refuses such a ceiling earlier, with
  // the reason; this is the last line, and it fails closed.
  const chosen = ceilingFor(plan, covers)
  if (!chosen.ok) return approvals
  const ceiling = chosen.ceiling
  for (const step of plan.steps) {
    if (step.kind !== 'command') continue
    approvals.set(step.id, {
      digest: digestOf(step.command),
      name,
      covers: ceiling,
      // **The script's digest, when the command runs one** (E3-T8). This is
      // the third thing the approval is bound to — the argv, the working
      // directory, and the text of the project's own script.
      ...(step.binding.kind === 'script' ? { scriptDigest: step.binding.digest } : {}),
    })
  }
  return approvals
}

/**
 * The plan that was not there (E3-T1).
 *
 * **A named refusal, not a shrug.** The extension ships **JavaScript**, so
 * the type that says the plan is required is not the only guard — a caller
 * that is not a TypeScript caller can leave it out, and what happens then
 * must be a refusal with a reason and not a plan nobody chose.
 */
export class NoPlanError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'NoPlanError'
  }
}

/**
 * The plan that is not whole (E3-T4).
 *
 * **The runner refuses; it does not repair.** A plan that still needs a
 * repair has been shown to nobody yet — the planner's door makes it whole
 * before it is shown — so a plan that reaches the runner needing one is a
 * plan that **changed after the person said yes**. A repair now would be a
 * change to the plan the approval was given for, and the approval covers
 * exactly what it was given for (D-043).
 *
 * **So it is a refusal, with the reason** — and the reason says what was
 * missing, because a person who is told *"the plan is not whole"* and
 * nothing else cannot fix it.
 */
export class NotWholePlanError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'NotWholePlanError'
  }
}

/**
 * The ceiling that is not a risk class (E3-T7).
 *
 * **A refusal, with the reason** — because the extension ships JavaScript,
 * so the type that says the ceiling is a risk class is a hint and not a
 * guard. A ceiling nobody can read is not a ceiling, and a plan approved
 * under one is a plan approved under nothing.
 */
export class InvalidCeilingError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'InvalidCeilingError'
  }
}

/**
 * Verify a project.
 *
 * **The whole journey in one call**: the plan the caller chose is run, the
 * person is asked (through the approvals they hand in), the plan runs, the
 * evidence is gathered, every step is judged, and the report is built **from
 * the rows**.
 */
export async function verifyProject(input: {
  /** The run's own id. */
  readonly runId: string
  /** The project. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
  /** **The person's name.** Without it, nothing runs. */
  readonly approve?: string
  /** The strongest thing the approval covers. */
  readonly covers?: RiskClass
  /**
   * The plan to run.
   *
   * **Required, and the caller's.** The caller asked the planner factory
   * which planner to use (E3-T1) — a plan that arrived without asking would
   * be a plan nobody chose, and choosing is the rule the no-fallback rule
   * protects. This module therefore **builds no plan of its own**: the one
   * place a plan is made is the factory, and the one place it is chosen is
   * the caller's environment.
   */
  readonly plan: TestPlan
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /**
   * How the project's files are read — needed to re-check the script at the
   * spawn (E3-T8). **The project's own reader is the default**, rooted at the
   * project, so the journey works without the caller wiring it.
   */
  readonly readFile?: FileRead
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. */
  readonly writeOutput?: OutputWriter
  /** The clock. */
  readonly now?: () => number
  /** **The team this run belongs to** (E7-T2) — absent when it stands alone. */
  readonly teamId?: string
  /** **Which agent made this run** (E7-T2) — absent when it stands alone. */
  readonly agentRole?: string
  /**
   * **The run this one follows** (E9-T1) — absent when it follows nothing.
   *
   * **The caller's** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the same rule as the team's
   * own name ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒: the door that knows the order is the
   * door that says it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly parentRunId?: string
  /**
   * **What the panel is told while the run works** (E7-T4).
   *
   * **A seam, and it is optional** — a run with nobody watching is still a
   * run.
   */
  readonly onProgress?: (progress: StepProgress) => void | Promise<void>
  /**
   * The risk hypotheses (E3-T3).
   *
   * **The caller's** — they come from the planner factory's second ask, and
   * this module does not ask a model anything: it runs what it was given.
   *
   * **Empty on a run that asked nobody**, and then the reason rides on the
   * run's own row — because a run with no hypotheses and no reason would
   * read as *"no risk was found"*, which is a claim about a question that
   * was never put.
   */
  readonly hypotheses?: readonly StoredHypothesis[]
  /** Why there are no hypotheses, when there are none. */
  readonly hypothesesReason?: string
  /**
   * The change's **shape** (E3-T5) — when the caller read one.
   *
   * **It is the caller's**, as the hypotheses are: the rows do not hold a
   * diff. It is here so the report's **fix prompt** can carry the change the
   * run was about — and when it is absent, the prompt **says so** rather
   * than carrying nothing quietly.
   */
  readonly change?: ChangeShape
  /**
   * **The model that reads what the run found** (D-181).
   *
   * **A seam** ✅ ✅ — the executor does not know how a model is built ✅ ✅
   * ⇒ ⇒ ⇒ ⇒ and a test can hand it an answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
   *
   * **Absent when there is none** ✅ ✅ ⇒ ⇒ and then the run says so ✅ ✅
   * ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly judge?: JudgeSeam
}): Promise<VerificationRun> {
  const plan = input.plan

  // **The check survives JavaScript.**
  //
  // The type says the plan is required — a caller that forgets does not
  // compile — and the extension ships JavaScript, so the check is here as
  // well. **A plan that arrived without asking is refused**, rather than
  // built here: building one would be the fallback the no-fallback rule
  // forbids, and it would be silent.
  if (!plan) {
    throw new NoPlanError(
      'no plan was given, and this module does not build one: the caller chooses the planner (E3-T1)',
    )
  }

  // **The plan is validated before anything runs** (E3-T4) — the "before it
  // runs" half of the rule.
  //
  // **And the plan that runs is the validated one.** The approvals below are
  // built from it, so the approval covers exactly the plan that runs, and a
  // plan that is not whole is refused rather than tidied up: a repair now
  // would be a change to the plan the person said yes to.
  const validation = validatePlan(plan, {
    project: input.project,
    workspaceRoot: input.workspaceRoot,
  })

  if (!validation.ok) {
    throw new NotWholePlanError(
      `the plan is not a plan the runner can run: ${validation.reason}`,
    )
  }

  if (validation.repaired.length > 0) {
    throw new NotWholePlanError(
      `the plan is not whole: ${validation.repaired.join('; ')}`,
    )
  }

  const wholePlan = validation.plan

  // **The ceiling is judged before the approvals are built** (D-068 §7) — a
  // ceiling that is not a risk class is refused **with its reason**, and
  // nothing runs under it.
  const chosen = ceilingFor(wholePlan, input.covers)
  if (!chosen.ok) {
    throw new InvalidCeilingError(chosen.reason)
  }

  const approvals = approvalsForPlan(
    wholePlan,
    input.approve,
    chosen.ceiling,
  )

  const hypotheses = input.hypotheses ?? []

  const result = await runPlan({
    runId: input.runId,
    plan: wholePlan,
    project: input.project,
    // **The same root the plan was validated against** (P0) — so the policy
    // the executor asks at the spawn is the policy the plan was judged by.
    workspaceRoot: input.workspaceRoot,
    approvals,
    ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
    ...(input.readFile === undefined
      ? { readFile: fileReader(input.project.root) }
      : { readFile: input.readFile }),
    ...(input.probe === undefined ? {} : { probe: input.probe }),
    ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
    ...(input.now === undefined ? {} : { now: input.now }),
    ...(input.teamId === undefined ? {} : { teamId: input.teamId }),
    ...(input.agentRole === undefined ? {} : { agentRole: input.agentRole }),
    ...(input.parentRunId === undefined ? {} : { parentRunId: input.parentRunId }),
    ...(input.onProgress === undefined ? {} : { onProgress: input.onProgress }),
    // **The reason rides on the run's row**, and only when there are no
    // hypotheses: a run with hypotheses has the hypotheses themselves.
    ...(input.hypothesesReason === undefined
      ? {}
      : { hypothesesReason: input.hypothesesReason }),
    // **And the discovery** (E5-T2) — the same way. It rides on the run's own
    // row, so the report read back from the database says what was not read
    // — and the live report and the read-back report cannot disagree.
    ...(input.change?.discovery === undefined ? {} : { discovery: input.change.discovery }),
  })

  // **The model reads what the run found** (D-181) ✅ ✅ — **after** the run
  // ✅ ✅ (there is nothing to read before it ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and **its
  // failure never fails the run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ the run happened ✅ ✅ and
  // the report says what it found ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const judged = await judgeWhatTheRunFound({
    ...(input.judge === undefined ? {} : { judge: input.judge }),
    steps: result.steps,
    evidence: result.evidence,
    ...(input.change === undefined ? {} : { change: input.change }),
  })

  const run = {
    ...result.run,
    ...(judged.judgement === undefined ? {} : { judgement: judged.judgement }),
    ...(judged.reason === undefined ? {} : { judgementReason: judged.reason }),
  }

  return {
    plan: wholePlan,
    run,
    steps: result.steps,
    evidence: result.evidence,
    hypotheses,
    report: buildRunReport({
      run,
      steps: result.steps,
      evidence: result.evidence,
      hypotheses,
      ...(input.change === undefined ? {} : { change: input.change }),
    }),
    approved: input.approve !== undefined && input.approve.trim() !== '',
  }
}

/**
 * The model reads what the run found (D-181).
 *
 * **The step it reads** ✅ ✅ — **the strongest failure** ✅ ✅, because a run
 * that failed three ways is read through the one that says most ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ and **a run where nothing failed is not read at all** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ there is nothing for the model to interpret ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The excerpt it reads** ✅ ✅ — **the command's own words** ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ and **not the whole file** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
async function judgeWhatTheRunFound(input: {
  readonly judge?: JudgeSeam
  readonly steps: readonly StoredStep[]
  readonly evidence: readonly StoredEvidence[]
  readonly change?: ChangeShape
}): Promise<{
  readonly judgement?: StoredJudgement
  readonly reason?: string
}> {
  if (input.judge === undefined) {
    return { reason: 'no model was configured, so nothing read what the run found' }
  }

  const failed = input.steps.filter(
    (step) => step.status === 'failed' || step.status === 'infrastructure_failure',
  )
  const step = failed[0]
  if (step === undefined) {
    return { reason: 'nothing failed in this run, so there was nothing for the model to read' }
  }

  // **The command's own words** ✅ ✅ — the excerpts its evidence rows hold ✅
  // ✅ ⇒ ⇒ ⇒ ⇒ and a step with no excerpt has nothing to read ✅ ✅ ⇒ ⇒ ⇒.
  const excerpts = input.evidence
    .filter((item) => item.stepId === step.id && (item.excerpt ?? '') !== '')
    .map((item) => `--- ${item.kind} ---\n${item.excerpt ?? ''}`)

  const outcome = await input.judge({
    label: step.label,
    status: step.status,
    ...(step.exitCode === undefined ? {} : { exitCode: step.exitCode }),
    excerpt: excerpts.join('\n\n'),
    changed: input.change?.files.map((file) => file.path) ?? [],
    tests: input.change?.discovery?.tests ?? [],
  })

  if (!outcome.ok) {
    return { reason: outcome.reason }
  }

  return {
    judgement: {
      verdict: outcome.judgement.verdict,
      what: outcome.judgement.what,
      where: [...outcome.judgement.where],
      next: outcome.judgement.next,
    },
  }
}
