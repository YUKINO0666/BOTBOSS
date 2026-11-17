import { readEnvSecrets, type SecretFileReader } from '../project/env-secrets'
import type { ProjectProfile } from '../project/detector'

import { chooseModel, watchedSecretsFromEnvironment } from './llm-provider'
import { modelHypothesisPlanner } from './model-hypothesis-planner'
import type { RiskHypothesis } from './model-hypothesis-schema'
import type { ChangeReader } from './change-reader'
import { modelPlanner } from './model-planner'
import { planForApproval } from './plan-for-approval'
import type { TestPlan } from './plan'
import { buildScriptedPlan } from './scripted-planner'

/**
 * The planner factory (E3-T1, E3-T2, E3-T3).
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
 * ## What it does at E3-T3, and what it did before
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
 * ## The second ask (E3-T3)
 *
 * **The risk hypotheses are their own question to the model** — the PM's
 * answer (D-092). So this factory makes **two** asks on the model path, in
 * this order:
 *
 * 1. **the plan** — what will be run;
 * 2. **the hypotheses** — what could break, and what the model does not
 *    know.
 *
 * **The plan comes first**, because a hypothesis may name the step that would
 * show it — and a hypothesis that points at a step nobody will run points at
 * nothing.
 *
 * **The change is read once.** Both asks need the diff and the radius, and
 * git is not free: the reading is memoised here, so the second ask does not
 * run git a second time and cannot see a **different** change than the first
 * ask saw. Two readings of a moving working tree would give two answers to
 * one question.
 *
 * ## A failed hypothesis ask does not fail the run
 *
 * **The plan is the thing that runs**, and the hypotheses are a guess about
 * it. So when the second ask refuses, the plan still runs and the report
 * says **why there are no hypotheses** — it does not say "no risk was
 * found", and it does not fall back to a hypothesis the model did not
 * write (rule 8).
 *
 * ## The credential
 *
 * **It never comes near this file.** The adapter holds it inside the
 * provider and the provider is what the factory hands on; the factory's own
 * answers are a plan and a sentence, and a plan is the project's own
 * commands.
 */
/** What the hypotheses came to be. */
export type HypothesesChoice =
  | {
      /** There are hypotheses. */
      readonly ok: true
      /** Which path made them. */
      readonly mode: 'llm'
      /** The hypotheses, ranked, most dangerous first. */
      readonly hypotheses: readonly RiskHypothesis[]
    }
  | {
      /** There are none, and there is a reason. */
      readonly ok: false
      /**
       * The named failure.
       *
       * - `NO_MODEL` — there is no model to ask, so nobody wrote any.
       * - `INVALID_HYPOTHESES` — the model answered, and the answer was not
       *   a set of hypotheses.
       * - `CHANGE_UNREADABLE` — the change could not be read.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      readonly code:
        | 'NO_MODEL'
        | 'INVALID_HYPOTHESES'
        | 'CHANGE_UNREADABLE'
        | 'SECRET_IN_PROMPT'
        | 'PROMPT_UNCHECKED'
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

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
      /**
       * The risk hypotheses (E3-T3).
       *
       * **They never travel with the plan's failure.** A plan that could not
       * be made has no hypotheses to speak of, so the refusal carries none.
       */
      readonly hypotheses: HypothesesChoice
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
    //
    // **And the plan is validated before it is shown** (E3-T4): a plan that
    // is not whole is made whole here — the omissions are filled in
    // **upwards** and said — and a plan that cannot be made whole is
    // refused.
    const prepared = planForApproval({
      plan: buildScriptedPlan({
        project: input.project,
        workspaceRoot: input.workspaceRoot,
      }),
      mode: 'scripted',
      project: input.project,
      workspaceRoot: input.workspaceRoot,
      repaired: [],
    })

    if (!prepared.ok) {
      return { ok: false, code: 'INVALID_PLAN', reason: prepared.reason }
    }

    return {
      ok: true,
      mode: 'scripted',
      plan: prepared.plan,
      reason: model.reason,
      repaired: prepared.repaired,
      // **No hypotheses, and why** — and the why is the same reader's words
      // plus the one fact that matters: a hypothesis is the *model's* own
      // words, so a run with no model has nobody to ask.
      hypotheses: {
        ok: false,
        code: 'NO_MODEL',
        reason: `${model.reason} — and the risk hypotheses are the model's own words, so there is nobody to ask`,
      },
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

  // **One reading of the change, for both asks** — the plan's and the
  // hypotheses'. A working tree can move between two reads, and two answers
  // to one question would be two answers about two changes.
  const readChange = readChangeOnce(input.readChange)

  const planner = modelPlanner({
    provider: model.provider,
    project: input.project,
    workspaceRoot: input.workspaceRoot,
    readChange,
    secrets: [...watched, ...envSecrets.secrets],
  })

  const outcome = await planner.plan()

  if (!outcome.ok) {
    return { ok: false, code: outcome.code, reason: outcome.reason }
  }

  // **The plan is validated before it is shown** (E3-T4) — the same
  // validation the scripted path gets, and the same one the runner will
  // give later. A plan that is not whole is made whole here; a plan that
  // cannot be made whole is refused, and the reason says why.
  const prepared = planForApproval({
    plan: outcome.plan,
    mode: 'llm',
    project: input.project,
    workspaceRoot: input.workspaceRoot,
    repaired: outcome.repaired,
  })

  if (!prepared.ok) {
    return { ok: false, code: 'INVALID_PLAN', reason: prepared.reason }
  }

  // **The second ask (E3-T3).**
  //
  // **The plan first, the hypotheses second** — a hypothesis may name the
  // step that would show it, so the plan has to exist before the hypotheses
  // are asked. And the same reading of the change, so the two answers are
  // about one change.
  //
  // **A refusal here does not refuse the plan.** The hypotheses are a guess
  // about what could break; the plan is the thing that runs. So the plan
  // runs, and the report says why there are no hypotheses — it does not say
  // "no risk was found", and it does not invent one.
  const hypothesisOutcome = await modelHypothesisPlanner({
    provider: model.provider,
    project: input.project,
    readChange,
    plan: outcome.plan,
    secrets: [...watched, ...envSecrets.secrets],
  }).hypotheses()

  const hypotheses: HypothesesChoice = hypothesisOutcome.ok
    ? { ok: true, mode: 'llm', hypotheses: hypothesisOutcome.hypotheses }
    : { ok: false, code: hypothesisOutcome.code, reason: hypothesisOutcome.reason }

  return {
    ok: true,
    mode: 'llm',
    plan: prepared.plan,
    reason: `a model is configured (${model.provider.name}), and it wrote this plan`,
    repaired: prepared.repaired,
    hypotheses,
  }
}

/**
 * Read the change **once**.
 *
 * The plan's ask and the hypotheses' ask both need the diff and the radius,
 * and a working tree can move between two reads — so two answers to one
 * question would be two answers about two changes. The reading is therefore
 * **memoised**: the second ask gets the first ask's reading.
 *
 * **A failed reading is memoised too**, and that is on purpose: a change that
 * could not be read once will not read the second time either, and asking
 * again would only make the person wait longer for the same answer.
 */
function readChangeOnce(read: ChangeReader): ChangeReader {
  let reading: ReturnType<ChangeReader> | undefined

  return () => {
    if (reading === undefined) reading = read()
    return reading
  }
}
