import type { ProjectProfile } from '../project/detector'

import { chooseModel } from './llm-provider'
import { buildScriptedPlan, type TestPlan } from './scripted-planner'

/**
 * The planner factory (E3-T1).
 *
 * > The arena's planner is chosen **once**, from the environment — no
 * > provider → the **scripted** planner; a provider → the **model** planner.
 * > A model path that cannot produce a plan **refuses**, and never quietly
 * > produces the scripted plan and calls itself `llm`.
 *
 * This is the extension's copy of that rule, and it is the arena's rule
 * (D-046) transplanted — not re-invented. **The extension has no fallback
 * between its planners either.**
 *
 * ## What it does at E3-T1, and why the model branch refuses
 *
 * E3-T1 is the **adapter**: the door to a model, proved over a real socket.
 * The **model planner** — the prompt, the answer's shape, the mapping
 * (E3-T2) — is the next task, and it does not exist yet.
 *
 * So a configured model meets a **refusal**, and that is the honest outcome:
 *
 * - **No model configured** → the **scripted** planner, exactly as E2 built
 *   it, with the reader's own words saying why.
 * - **A model configured** → **`NO_MODEL`**. Not the scripted plan, and not
 *   a plan labelled `scripted` while a model was configured — a **refusal**,
 *   with the reason.
 *
 * **Why not fall back?** Because a plan's label must not lie (rule 8): an
 * operator who configured a model and got a scripted plan would read the
 * report and believe the model had planned it. The label is the whole
 * promise of this file, and a promise that can be broken by a missing
 * feature is not a promise.
 *
 * **E3-T2 replaces the refusal** with the model planner, and the branch
 * below is where that happens. Nothing else has to change: the choice is
 * made in one place, and one place is what makes it auditable.
 *
 * ## The credential
 *
 * **It never comes near this file.** The adapter holds it inside the
 * provider and the provider is what the factory hands on; the factory's own
 * answers are a plan and a sentence, and a plan is the project's own
 * commands.
 */
export type PlannerChoice =
  | {
      /** There is a plan. */
      readonly ok: true
      /**
       * Which planner made it.
       *
       * **Only `scripted` today.** The model planner is E3-T2, and a plan
       * that says `llm` before the model planner exists would be a label
       * that can lie.
       */
      readonly mode: 'scripted'
      /** The plan. */
      readonly plan: TestPlan
      /**
       * Why this planner, in words.
       *
       * **The reader's own words** — the environment reader's, not this
       * file's opinion — so the two cannot drift into saying different
       * things about the same environment.
       */
      readonly reason: string
    }
  | {
      /** There is no plan, and there is a reason. */
      readonly ok: false
      /**
       * The named failure.
       *
       * `NO_MODEL` is the arena's name for exactly this: a model path that
       * cannot produce a plan (D-046, D-067 §7).
       */
      readonly code: 'NO_MODEL'
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/**
 * Choose the planner, out of the environment.
 *
 * **One choice, made here and nowhere else.** A caller that wants a plan
 * asks this function; it does not read the environment itself, and it does
 * not decide which planner to use. That is what makes the rule checkable:
 * there is one place where the fallback could happen, and this is it.
 */
export function choosePlanner(input: {
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
  /**
   * The environment to read.
   *
   * **Given rather than read**, so a test can hand it a key it invented
   * without a key existing on this machine — and so the choice can be made
   * for an environment that is not this process's.
   */
  readonly env?: Record<string, string | undefined>
}): PlannerChoice {
  const model = chooseModel(input.env ?? process.env)

  if (!model.ok) {
    // **No model configured: the scripted planner.**
    //
    // The reason is the environment reader's own words, so the report and
    // the refusal say the same thing about the same environment.
    return {
      ok: true,
      mode: 'scripted',
      plan: buildScriptedPlan({
        project: input.project,
        workspaceRoot: input.workspaceRoot,
      }),
      reason: model.reason,
    }
  }

  // **A model is configured, and the model planner is not built yet.**
  //
  // The refusal says three things a person needs: that a model *is*
  // configured, that the model planner is not here yet, and how to get the
  // scripted planner if that is what they want. It does not name the key
  // and it does not name the model — the provider's name is 'anthropic',
  // and that is all the caller learns.
  return {
    ok: false,
    code: 'NO_MODEL',
    reason:
      `a model is configured (${model.provider.name}), and the model planner is not built yet, ` +
      'so the plan refuses rather than falling back to the scripted one. ' +
      'Unset ANTHROPIC_API_KEY, or set BOT_BOSS_LLM_PROVIDER=none, to use the scripted planner.',
  }
}
