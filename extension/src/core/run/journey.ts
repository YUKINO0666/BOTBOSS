import type { RiskClass } from '../planning/command-policy'
import type { ChangeReader } from '../planning/change-reader'
import { choosePlanner, type HypothesesChoice } from '../planning/planner-factory'
import { strongestRiskIn, type TestPlan } from '../planning/plan'
import type { SecretFileReader } from '../project/env-secrets'
import type { ProjectProfile } from '../project/detector'

/**
 * The journey (E3-T7) — the one place a journey chooses its planner, and the
 * one place a ceiling is chosen.
 *
 * ## What this is for
 *
 * **The no-fallback rule** (D-046) says a model path that cannot produce a
 * plan **refuses**, and never quietly produces the scripted plan and calls
 * itself `llm`. That rule is only worth something if there is **one place**
 * where a journey picks its plan — because a second place that picks a plan
 * is a second place the fallback could hide in.
 *
 * So:
 *
 * - **the plan is chosen in one place** — the planner factory, and the lint
 *   rule `extension/one-plan-maker` says that no other module in the core
 *   may even import a plan-maker;
 * - **this module is the one door into it** — the headless journey and the
 *   editor's panel both come through here, so both get the same refusals,
 *   the same words and the same guarantees;
 * - **the ceiling is chosen in one place** — `ceilingFor` below, with the
 *   headless's `--covers` and the panel's control as the **two doors into
 *   it** (D-068 §7).
 *
 * ## What it does not do
 *
 * **It does not build a plan.** There is no plan-maker here, and there
 * cannot be one: the lint rule says so, and the rule is proved.
 *
 * **It does not judge the plan.** The validator does that, once, before the
 * plan is shown and again before it runs (E3-T4) — and this module does not
 * add a second copy of that judgement. Two layers asking the same question
 * are one layer, and the one that is left is the one that has to be proved.
 *
 * **It does not run anything.** The running is the executor's job, and the
 * executor asks the gate again before it spawns.
 */

/** The risk classes a ceiling may be. */
export const CEILINGS: readonly RiskClass[] = ['read', 'write', 'destructive']

/**
 * The named failures a planner can refuse with.
 *
 * **One list, in one place** ✅ — so the facade (E6-T3) can hand the code
 * on **without renaming it** ✅ ✅, and a code that meant two things would be
 * a code nobody could act on ✅ ✅.
 */
export type PlannerRefusalCode =
  | 'NO_MODEL'
  | 'INVALID_PLAN'
  | 'CHANGE_UNREADABLE'
  | 'SECRET_IN_PROMPT'
  | 'PROMPT_UNCHECKED'

/** What a journey prepared, or why it could not. */
export type JourneyPreparation =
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
       * The named failure.
       *
       * - `NO_MODEL` — the model could not be asked, or could not answer.
       * - `INVALID_PLAN` — the model answered, and the answer is not a plan.
       * - `CHANGE_UNREADABLE` — the change could not be read.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      readonly code: PlannerRefusalCode
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/**
 * Prepare a journey — read the project, choose the planner, and hand back
 * the plan a person is about to be shown.
 *
 * **A refusal is a normal outcome, and it stops everything.** There is no
 * second attempt here, and there is no other plan to fall back to: the
 * factory chose, and a factory that refused has said everything there is to
 * say.
 *
 * **The refusal keeps its own words.** The code and the reason come from the
 * factory untouched — a journey that rewrote them would be a second
 * vocabulary for the same failure, and two vocabularies drift.
 */
export async function prepareJourney(input: {
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
  /**
   * The environment to read.
   *
   * **Given rather than read**, so a test can hand the journey an environment
   * with a model in it — or without one — without a key existing on this
   * machine.
   */
  readonly env?: Record<string, string | undefined>
  /** How the change is read — the model path's only. */
  readonly readChange?: ChangeReader
  /** How the project's own secret files are read — the model path's only. */
  readonly readSecretFile?: SecretFileReader
}): Promise<JourneyPreparation> {
  const choice = await choosePlanner({
    project: input.project,
    workspaceRoot: input.workspaceRoot,
    ...(input.env === undefined ? {} : { env: input.env }),
    ...(input.readChange === undefined ? {} : { readChange: input.readChange }),
    ...(input.readSecretFile === undefined ? {} : { readSecretFile: input.readSecretFile }),
  })

  if (!choice.ok) {
    // **The refusal passes through with its own words.** No code is renamed
    // and no reason is rewritten: the factory said it, and a second copy of
    // the sentence would be a second answer to the same question.
    return { ok: false, code: choice.code, reason: choice.reason }
  }

  return {
    ok: true,
    mode: choice.mode,
    plan: choice.plan,
    reason: choice.reason,
    repaired: choice.repaired,
    hypotheses: choice.hypotheses,
  }
}

/**
 * The ceiling a person approves the plan under (D-068 §7).
 *
 * ## The rule
 *
 * - **Nobody states one** → the **plan's own strongest risk**. That is what
 *   E2 does today, so the default does not move.
 * - **A person states one** → **that** one. The plan's steps above it are
 *   refused by the gate, each with its reason — so a person who approves
 *   `read` does not get a `write` step run under it.
 *
 * **The default can never be raised silently.** A ceiling that is *raised*
 * without anybody saying so is the plan's strongest risk becoming a
 * stronger one that nobody approved, and an approval that covers more than
 * the person saw is not an approval.
 *
 * **One place decides**, and the two doors into it are the headless's
 * `--covers` and the panel's control. Both *show* the default first
 * (`ceilingFor(plan, undefined)`), so a person is always answering about a
 * ceiling they can see.
 *
 * **A ceiling that is not a risk class is refused** — a ceiling nobody can
 * read is not a ceiling, and the extension ships JavaScript, so the type is
 * a hint and the check is here.
 */
export function ceilingFor(
  plan: TestPlan,
  stated: RiskClass | undefined,
): { ok: true; ceiling: RiskClass; stated: boolean } | { ok: false; reason: string } {
  if (stated === undefined) {
    return { ok: true, ceiling: strongestRiskIn(plan), stated: false }
  }

  if (!CEILINGS.includes(stated)) {
    return {
      ok: false,
      reason: `"${String(stated)}" is not a risk class, and a ceiling nobody can read is not a ceiling`,
    }
  }

  return { ok: true, ceiling: stated, stated: true }
}
