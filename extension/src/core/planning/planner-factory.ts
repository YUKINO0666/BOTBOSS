import { readEnvSecrets, type SecretFileReader } from '../project/env-secrets'
import type { ProjectProfile } from '../project/detector'

import { chooseModel, watchedSecretsFromEnvironment } from './llm-provider'
import { modelPlanner, type ChangeReader } from './model-planner'
import { buildScriptedPlan, type TestPlan } from './scripted-planner'

/**
 * The planner factory (E3-T1, E3-T2).
 *
 * > the arena's planner is chosen **once**, from the environment — no
 * > provider → the **scripted** planner; a provider → the **model** planner.
 * > A model path that cannot produce a plan **refuses**, and never quietly
 * > produces the scripted plan and calls itself `llm`.
 *
 * This is the extension's copy of that rule, and it is the arena's rule
 * (D-046) transplanted — not re-invented. **The extension has no fallback
 * between its planners either.**
 *
 * ## What it does at E3-T2, and what it did at E3-T1
 *
 * E3-T1 was the **adapter**: the door to a model, proved over a real socket.
 * **E3-T2 is the model planner** — the prompt, the answer's shape and the
 * mapping — and the model branch below now asks a model.
 *
 * - **No model configured** → the **scripted** planner, exactly as E2 built
 *   it, with the reader's own words saying why.
 * - **A model configured** → the **model planner**. It asks, and it judges
 *   the answer by this project's own rules.
 * - **The model path cannot produce a plan** → a **refusal**, with the
 *   reason. Never the scripted plan in its place.
 *
 * **Why not fall back?** Because a plan's label must not lie (rule 8): an
 * operator who configured a model and got a scripted plan would read the
 * report and believe the model had planned it. The label is the whole
 * promise of this file, and a promise that can be broken by a missing
 * feature is not a promise.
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
       * **`scripted` or `llm` — and never a label the plan does not have.**
       * The mode is on the plan itself (`plan.plannerMode`), and this one
       * says the same thing, so a caller that reads only one of them cannot
       * be told a different story.
       */
      readonly mode: 'scripted' | 'llm'
      /** The plan. */
      readonly plan: TestPlan
      /**
       * Why this planner, in words.
       *
       * **The reader's own words** for the scripted path — the environment
       * reader's, not this file's opinion — so the two cannot drift into
       * saying different things about the same environment.
       */
      readonly reason: string
      /**
       * What had to be filled in to make the plan whole.
       *
       * **Empty for the scripted plan** — nothing was missing — and a
       * sentence for each repair the model's answer needed, so a repair a
       * person cannot see is not a repair that happened.
       */
      readonly repaired: readonly string[]
    }
  | {
      /** There is no plan, and there is a reason. */
      readonly ok: false
      /**
       * The named failure.
       *
       * - `NO_MODEL` — the model could not be asked, or could not answer.
       * - `INVALID_PLAN` — the model answered, and the answer is not a plan.
       * - `CHANGE_UNREADABLE` — the change could not be read, so a plan
       *   would be a guess.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      readonly code:
        | 'NO_MODEL'
        | 'INVALID_PLAN'
        | 'CHANGE_UNREADABLE'
        | 'SECRET_IN_PROMPT'
        | 'PROMPT_UNCHECKED'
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
 *
 * **It asks a model, so it is a promise and not a call.** The scripted path
 * is answered at once; the model path is a question to a provider, and the
 * answer may be a refusal.
 */
export async function choosePlanner(input: {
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
  /**
   * How the change is read — **the model path's only**.
   *
   * **Given, not read here.** The scripted path never needs the change, and
   * a factory that read it anyway would do work the operator's choice did
   * not ask for. The seam is the same one the arena's model planner takes
   * for the target's pages (`src/llm/model-planner.ts`).
   */
  readonly readChange?: ChangeReader
  /**
   * How the project's own secret files are read.
   *
   * **The model path's only**, and the scripted path never needs it — a
   * scripted plan is written here and sent nowhere.
   *
   * **Given, not read here**, for the same reason the change is: the reader
   * goes to the disk, and a factory that read the disk would make the choice
   * impossible to test without a workspace.
   */
  readonly readSecretFile?: SecretFileReader
}): Promise<PlannerChoice> {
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
      repaired: [],
    }
  }

  // **A model is configured: the model planner.**
  //
  // **No change is read here** — the seam does it, and only the model path
  // calls it. A caller that cannot read the change says so, and the plan
  // refuses rather than being written from the project's declarations alone.
  if (input.readChange === undefined) {
    return {
      ok: false,
      code: 'CHANGE_UNREADABLE',
      reason:
        'the change could not be read, so a plan would be a guess — there is no way to read it',
    }
  }

  // **What the prompt must not carry** (D-090).
  //
  // Two sources, and both are collected **here** so that there is one place
  // that decides what is watched for:
  //
  // - **the extension's own** — the model's API key and the base URL it is
  //   sent to, with the tokens inside that URL (a proxy's token can travel
  //   without the URL, and the arena's scrubber learned that the hard way);
  // - **the project's own** — the values in its `.env` files.
  //
  // **A project's secret file that cannot be read stops the prompt.** The
  // extension cannot say what the project holds, so it cannot say the prompt
  // is free of it — and a scan that could not be done must never tell a
  // reader "nothing was found" (D-050).
  const watched = watchedSecretsFromEnvironment(input.env ?? process.env)

  if (input.readSecretFile === undefined) {
    return {
      ok: false,
      code: 'PROMPT_UNCHECKED',
      reason:
        "the prompt could not be checked for credentials, so nothing was sent — there is no way to read the project's own secret files",
    }
  }

  const envSecrets = await readEnvSecrets(input.workspaceRoot, input.readSecretFile)

  if (!envSecrets.ok) {
    return {
      ok: false,
      code: 'PROMPT_UNCHECKED',
      reason: `the prompt could not be checked for credentials, so nothing was sent — ${envSecrets.reason}`,
    }
  }

  const planner = modelPlanner({
    provider: model.provider,
    project: input.project,
    workspaceRoot: input.workspaceRoot,
    readChange: input.readChange,
    secrets: [...watched, ...envSecrets.secrets],
  })

  const outcome = await planner.plan()

  if (!outcome.ok) {
    return { ok: false, code: outcome.code, reason: outcome.reason }
  }

  return {
    ok: true,
    mode: 'llm',
    plan: outcome.plan,
    reason: `a model is configured (${model.provider.name}), and it wrote this plan`,
    repaired: outcome.repaired,
  }
}
