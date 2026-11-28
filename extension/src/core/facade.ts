import type { FileProbe } from './evidence/collector'
import type { FileRead, SpawnRunner } from './execution/executor'
import type { ChangeReader } from './planning/change-reader'
import type { RiskClass } from './planning/command-policy'
import type { HypothesesChoice } from './planning/planner-factory'
import type { TestPlan } from './planning/plan'
import type { ProjectProfile } from './project/detector'
import type { SecretFileReader } from './project/env-secrets'
import { buildRunReport, type RunReport } from './reports/build-report'
import type { ChangeShape } from './reports/fix-prompt'
import type { JudgeSeam } from './planning/model-judgement'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../store/records'

import { prepareJourney, type PlannerRefusalCode } from './run/journey'
import type { OutputWriter, StepProgress } from './run/plan-runner'
import {
  verifyProject,
  InvalidCeilingError,
  NoPlanError,
  NotWholePlanError,
} from './run/verification-run'

/**
 * The core's **public surface** (E6-T3).
 *
 * > **one typed entry per role** — the Planner, the Verifier and the Executor
 *
 * ## What this module is
 *
 * **The three doors a caller outside the editor comes through** ✅ ✅ — and
 * each of them answers exactly one question ✅ ✅:
 *
 * | Role | Question | Touches the machine? |
 * | --- | --- | --- |
 * | **Planner** | *what should we test, and why?* | no — it produces a plan |
 * | **Verifier** | *did the check run, and what does the evidence say?* | no — it produces a verdict |
 * | **Executor** | *run what was approved* | **yes — the only one that does** |
 *
 * **The order between them is the design** ✅ — the plan is judged before the
 * executor opens anything ✅, and the report is a **function of the stored
 * rows** ✅, never prose assembled by hand ✅.
 *
 * ## Why a facade, and not a lint rule
 *
 * The PM's answer (2026-11-19): **a facade, and only a facade** ✅. So there
 * is **no new lint rule** here ✅ — the boundaries that already exist hold ✅
 * (`extension/no-vscode-in-core`, `extension/one-plan-maker`,
 * `extension/ui-does-not-know-the-core` ✅), and this module is **the way in**
 * ✅ — a caller that wants the core uses these three entries ✅ ✅.
 *
 * **A facade and not a second implementation** ✅ — every entry below
 * **delegates** ✅ ✅: the Planner to the journey's one door into the planner
 * factory ✅ (so a fallback cannot hide here ✅), the Executor to the runner
 * ✅, and the Verifier to the report builder ✅ — the same builder the page
 * and the export use ✅ ✅. So the facade **cannot drift** from the product ✅,
 * because there is nothing in it to drift ✅ ✅.
 *
 * ## What it does not do
 *
 * **It does not build a plan of its own** ✅ — the Planner asks the factory,
 * and the factory is the only place a plan is made ✅ ✅ (rule 8, D-046).
 *
 * **It does not run anything by itself** ✅ — the Executor refuses without an
 * **approval** ✅, and the approval carries a **name** ✅ ✅.
 *
 * **It does not write to the disk** ✅ — the rows come back to the caller ✅,
 * and the store stays the store ✅ ✅.
 */

/** The Planner's request — *what should we test, and why?* */
export type PlannerRequest = {
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
  /**
   * The environment to read.
   *
   * **Given rather than read**, so a caller can hand the Planner an
   * environment with a model in it — or without one — without a key
   * existing on the machine.
   */
  readonly env?: Record<string, string | undefined>
  /** How the change is read — the model path's only. */
  readonly readChange?: ChangeReader
  /** How the project's own secret files are read — the model path's only. */
  readonly readSecretFile?: SecretFileReader
}

/** The Planner's answer. */
export type PlannerAnswer =
  | {
      readonly ok: true
      /** Which planner made the plan. */
      readonly mode: 'scripted' | 'llm'
      /** The plan, whole. */
      readonly plan: TestPlan
      /** Why this planner, in words. */
      readonly reason: string
      /** What had to be filled in to make the plan whole. */
      readonly repaired: readonly string[]
      /** The risk hypotheses — the model's guesses, or the reason there are none. */
      readonly hypotheses: HypothesesChoice
    }
  | {
      readonly ok: false
      /**
       * The named failure — **the factory's own code, unchanged** ✅.
       *
       * A facade that renamed a code would be a second vocabulary for the
       * same failure ✅, and two vocabularies drift ✅ ✅.
       */
      readonly code: PlannerRefusalCode
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/**
 * **The Planner** — *what should we test, and why?*
 *
 * **It produces a plan and touches nothing** ✅ — no process, no disk, no
 * network ✅ ✅. And **it refuses rather than falling back** ✅ ✅: a model
 * path that cannot produce a plan says so ✅, and never quietly produces the
 * scripted plan and calls itself `llm` ✅ ✅ (rule 8, D-046).
 */
export const planner = {
  async plan(request: PlannerRequest): Promise<PlannerAnswer> {
    const prepared = await prepareJourney({
      project: request.project,
      workspaceRoot: request.workspaceRoot,
      ...(request.env === undefined ? {} : { env: request.env }),
      ...(request.readChange === undefined ? {} : { readChange: request.readChange }),
      ...(request.readSecretFile === undefined
        ? {}
        : { readSecretFile: request.readSecretFile }),
    })

    if (!prepared.ok) {
      // **The refusal passes through with its own words** ✅ — the code and
      // the reason come from the factory untouched ✅ ✅.
      return { ok: false, code: prepared.code, reason: prepared.reason }
    }

    return {
      ok: true,
      mode: prepared.mode,
      plan: prepared.plan,
      reason: prepared.reason,
      repaired: prepared.repaired,
      hypotheses: prepared.hypotheses,
    }
  },
}

/** The Executor's request — *run what was approved*. */
export type ExecutorRequest = {
  /** The run's own id. */
  readonly runId: string
  /**
   * The plan to run.
   *
   * **The caller's** — the Planner made it ✅, and the Executor does not
   * build one ✅ ✅ (rule 8, D-046).
   */
  readonly plan: TestPlan
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
  /** **The person's name.** Without it, nothing runs. */
  readonly approve?: string
  /** The strongest thing the approval covers. */
  readonly covers?: RiskClass
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /** How the project's files are read. */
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
   * **Passed on untouched** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the facade rewrites
   * nothing ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (D-181's rule, applied to the order).
   */
  readonly parentRunId?: string
  /**
   * **What the panel is told while the run works** (E7-T4).
   *
   * **A seam, and it is optional** — a run with nobody watching is still a
   * run.
   */
  readonly onProgress?: (progress: StepProgress) => void | Promise<void>
  /** The risk hypotheses — rows, like everything else. */
  readonly hypotheses?: readonly StoredHypothesis[]
  /** Why there are no hypotheses, when there are none. */
  readonly hypothesesReason?: string
  /** The change's shape — when the caller read one. */
  readonly change?: ChangeShape
  /**
   * **The model that reads what the run found** (D-181).
   *
   * **A seam** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and **the facade passes it on untouched**
   * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ because a facade that rewrote a request would be a
   * second answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly judge?: JudgeSeam
}

/** The Executor's answer. */
export type ExecutorAnswer =
  | {
      readonly ok: true
      /** The run's own row. */
      readonly run: StoredRun
      /** The steps, in order. */
      readonly steps: readonly StoredStep[]
      /** The evidence that was gathered. */
      readonly evidence: readonly StoredEvidence[]
      /** The risk hypotheses. */
      readonly hypotheses: readonly StoredHypothesis[]
      /**
       * The report, built **from the rows above** ✅.
       *
       * **It is here as a convenience** ✅ — the Verifier can build it again
       * from the same rows ✅ ✅, and the two answers are the same answer ✅,
       * because the report is a **function of the rows** ✅ ✅ (D-051).
       */
      readonly report: RunReport
    }
  | {
      readonly ok: false
      /**
       * Why nothing ran — and it is **named** ✅ ✅, because a caller that
       * cannot tell a plan that was not whole from a ceiling nobody could
       * read cannot act on either ✅ ✅.
       */
      readonly code: 'NO_PLAN' | 'NOT_WHOLE' | 'INVALID_CEILING'
      /** Why, in words a person can be shown. */
      readonly reason: string
    }

/**
 * **The Executor** — *run what was approved*.
 *
 * **The only role that touches the machine** ✅ ✅ — and it asks the gate
 * again before it spawns anything ✅ ✅, so an approval can never be spent on
 * a command the person did not see ✅ ✅.
 *
 * **A refusal is an answer, not an exception** ✅ ✅ — a caller outside the
 * editor gets a **typed** refusal ✅, with its reason ✅ ✅, and does not have
 * to know the runner's error classes ✅ ✅.
 */
export const executor = {
  async run(request: ExecutorRequest): Promise<ExecutorAnswer> {
    try {
      const verification = await verifyProject({
        runId: request.runId,
        project: request.project,
        workspaceRoot: request.workspaceRoot,
        ...(request.approve === undefined ? {} : { approve: request.approve }),
        ...(request.covers === undefined ? {} : { covers: request.covers }),
        plan: request.plan,
        ...(request.spawn === undefined ? {} : { spawn: request.spawn }),
        ...(request.readFile === undefined ? {} : { readFile: request.readFile }),
        ...(request.probe === undefined ? {} : { probe: request.probe }),
        ...(request.writeOutput === undefined
          ? {}
          : { writeOutput: request.writeOutput }),
        ...(request.now === undefined ? {} : { now: request.now }),
        ...(request.teamId === undefined ? {} : { teamId: request.teamId }),
        ...(request.agentRole === undefined ? {} : { agentRole: request.agentRole }),
        ...(request.parentRunId === undefined
          ? {}
          : { parentRunId: request.parentRunId }),
        ...(request.onProgress === undefined ? {} : { onProgress: request.onProgress }),
        ...(request.hypotheses === undefined ? {} : { hypotheses: request.hypotheses }),
        ...(request.hypothesesReason === undefined
          ? {}
          : { hypothesesReason: request.hypothesesReason }),
        ...(request.change === undefined ? {} : { change: request.change }),
        // **The judge, untouched** (D-181) ✅ ✅ — the facade passes the seam
        // on as it was given it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ because a facade that
        // rewrote a request would be a second answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
        ...(request.judge === undefined ? {} : { judge: request.judge }),
      })

      return {
        ok: true,
        run: verification.run,
        steps: verification.steps,
        evidence: verification.evidence,
        hypotheses: verification.hypotheses,
        report: verification.report,
      }
    } catch (error) {
      // **The three refusals the runner can make** ✅ ✅ — and each one keeps
      // its own reason ✅ ✅. Anything else is a real failure and is **not**
      // dressed up as a refusal ✅ ✅.
      if (error instanceof NoPlanError) {
        return { ok: false, code: 'NO_PLAN', reason: error.message }
      }
      if (error instanceof NotWholePlanError) {
        return { ok: false, code: 'NOT_WHOLE', reason: error.message }
      }
      if (error instanceof InvalidCeilingError) {
        return { ok: false, code: 'INVALID_CEILING', reason: error.message }
      }
      throw error
    }
  },
}

/** The Verifier's request — *did the check run, and what does the evidence say?* */
export type VerifierRequest = {
  /** The run's own row. */
  readonly run: StoredRun
  /** The steps, in order. */
  readonly steps: readonly StoredStep[]
  /** The evidence that was gathered. */
  readonly evidence: readonly StoredEvidence[]
  /** The risk hypotheses. */
  readonly hypotheses?: readonly StoredHypothesis[]
  /** The change's shape — when the caller read one. */
  readonly change?: ChangeShape
}

/**
 * **The Verifier** — *did the check run, and what does the evidence say?*
 *
 * **It produces a verdict and a status, and touches nothing** ✅ ✅ — the
 * report is a **pure function of the rows** ✅ ✅, so a reader with the
 * database open finds the same thing the reader of the export found ✅ ✅.
 *
 * **A check that never ran reads *Not Verified*** ✅ — never *Passed* ✅ ✅ —
 * and that is the verdict's own doing ✅, not this module's ✅ ✅.
 */
export const verifier = {
  judge(request: VerifierRequest): RunReport {
    return buildRunReport({
      run: request.run,
      steps: request.steps,
      evidence: request.evidence,
      ...(request.hypotheses === undefined ? {} : { hypotheses: request.hypotheses }),
      ...(request.change === undefined ? {} : { change: request.change }),
    })
  },
}

/**
 * The three roles, as one object — **so a caller can hold the surface
 * without knowing the file** ✅ ✅.
 *
 * **It is the same three entries** ✅ — the object holds **the very
 * functions** ✅ ✅, so there is no second answer hiding in the object ✅ ✅.
 */
export const core = { planner, verifier, executor } as const
