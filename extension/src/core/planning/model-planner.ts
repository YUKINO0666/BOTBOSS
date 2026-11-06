import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmProvider } from '@/llm/provider'

import type { DiffSummary } from '../git/diff-reader'
import type { ImpactAnalysis } from '../impact/radius'
import type { ProjectProfile } from '../project/detector'

import { judgeDeclaredCommands } from './judged-commands'
import { buildModelPlanPrompt } from './model-prompt'
import { modelPlanToPlan, ModelPlanWireSchema } from './model-plan-schema'
import { describeFindings, scanPrompt } from './prompt-secret-scan'
import type { TestPlan } from './scripted-planner'

/**
 * The model planner (E3-T2).
 *
 * > the model is shown the diff and the project's context; the answer is
 * > **flat** and **strict**
 *
 * This is the extension's copy of the arena's model planner
 * (`src/llm/model-planner.ts`) — **transplanted, not re-invented**: the same
 * order, the same one retry, the same refusal.
 *
 * ## The order of the four steps
 *
 * 1. **Read the change.** The diff and the blast radius, through a seam — so
 *    this module knows no git and no disk, and a test can hand it a change
 *    it wrote.
 * 2. **Judge the commands.** Once, by the project's own policy — and the
 *    same judgement the prompt shows the model, so the floor the model is
 *    shown is the floor the mapping enforces.
 * 3. **Ask.** The change, the radius, the project and the commands go into
 *    the prompt; the model answers in the flat shape
 *    `ModelPlanWireSchema` describes.
 * 4. **Judge the answer** with this project's own rules: `modelPlanToPlan`
 *    turns it into real steps, and a step that cannot be judged is refused
 *    with the reason in words a person can read.
 *
 * ## The one retry
 *
 * An answer that arrives and is **not usable** — a command step carrying a
 * field it does not have, a risk below the command's floor, a command the
 * project never declared — is asked for **once more**, with the complaint in
 * the prompt. A model that is told *"your step 3 named a command the project
 * did not declare"* fixes step 3.
 *
 * One retry, and only for that: a timeout, a rate limit or a refused key is
 * not the model's fault, and asking again would only make the person wait
 * longer. A refusal is also not retried — the model declined, and a declined
 * answer is an answer.
 *
 * ## The scan, immediately before the request
 *
 * **The prompt is looked for before it is sent** (D-090). The prompt is
 * built out of the project's own words — a path, a declaration's name, a
 * command's text — and a word can be a secret: a project that wrote its
 * token into a script, or a file called `secret-token.txt`.
 *
 * So the **user prompt** is scanned against the credentials the caller
 * named (the extension's own key and the project's `.env` values) **one line
 * above the request**:
 *
 * - **A credential is in it** → `SECRET_IN_PROMPT`, and **nothing is sent**.
 * - **Nothing was watched for** → `PROMPT_UNCHECKED`, and **nothing is
 *   sent** — a scan that could not be done never says "nothing was found"
 *   (D-050).
 *
 * The system prompt is this project's own fixed text and carries nothing
 * from the workspace, so there is nothing in it to find.
 *
 * ## No fallback, ever
 *
 * When the model path cannot produce a plan, this planner **refuses**. It
 * does not fall back to the scripted plan: rule 8 says every plan says where
 * it came from, and a plan the model did not write must never be labelled
 * `llm` (D-046). The choice between the two planners is made in
 * `./planner-factory.ts`, from the environment, before anything runs.
 */

/** How the change is read. Injected, so this module needs no git and no disk. */
export type ChangeReader = () => Promise<{
  readonly diff: DiffSummary
  readonly impact: ImpactAnalysis
}>

/** What the model planner was given. */
export type ModelPlannerOptions = {
  /** The model to ask. */
  readonly provider: LlmProvider
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
  /** How the change is read. */
  readonly readChange: ChangeReader
  /**
   * The credentials the prompt must not carry.
   *
   * **Required, and not optional on purpose.** A planner that could be asked
   * to send a prompt without saying what it watches for is a planner whose
   * scan can be skipped by leaving a field out — and a guard that can be
   * turned off by omission is not a guard (D-090).
   *
   * The caller collects them: the extension's own (from the environment) and
   * the project's own (from its `.env` files).
   */
  readonly secrets: readonly WatchedSecret[]
  /** The most the answer may cost, in tokens. */
  readonly maxTokens?: number
  /** How much thinking the model should do. */
  readonly effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** How many extra attempts an unusable answer gets. Default: one. */
  readonly retries?: number
}

/** What the model planner decided. */
export type ModelPlanOutcome =
  | {
      ok: true
      /** Which planner made it. */
      mode: 'llm'
      /** The plan, whole. */
      plan: TestPlan
      /** What had to be filled in to make the plan whole. */
      repaired: readonly string[]
    }
  | {
      ok: false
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
       *   was sent**: there was nothing to watch for, or the project's own
       *   secret files could not be read.
       */
      code:
        | 'NO_MODEL'
        | 'INVALID_PLAN'
        | 'CHANGE_UNREADABLE'
        | 'SECRET_IN_PROMPT'
        | 'PROMPT_UNCHECKED'
      /** Why, in words a person can be shown. Never carries a credential. */
      reason: string
    }

/** The most an answer may cost, in tokens. */
export const DEFAULT_MAX_TOKENS = 4_000

/**
 * A planner whose plans come from a model.
 */
export function modelPlanner(options: ModelPlannerOptions): {
  readonly mode: 'llm'
  plan(): Promise<ModelPlanOutcome>
} {
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async plan(): Promise<ModelPlanOutcome> {
      // 1. **The change.** Read through the seam, so this module has no idea
      //    how it was read and can be tested without a repository.
      let change: { readonly diff: DiffSummary; readonly impact: ImpactAnalysis }
      try {
        change = await options.readChange()
      } catch (error) {
        return {
          ok: false,
          code: 'CHANGE_UNREADABLE',
          reason: `the change could not be read, so a plan would be a guess — ${message(error)}`,
        }
      }

      // 2. **The commands.** Judged once, by the project's own policy — and
      //    the same judgement the prompt shows and the mapping enforces.
      const judged = judgeDeclaredCommands({
        permitted: options.project.testCommands,
        workspaceRoot: options.workspaceRoot,
      })

      if (judged.allowed.length === 0) {
        return {
          ok: false,
          code: 'NO_MODEL',
          reason:
            'the project declared nothing the extension may run, so there is nothing for a model to choose from',
        }
      }

      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const prompt = buildModelPlanPrompt({
          diff: change.diff,
          impact: change.impact,
          project: options.project,
          commands: judged.allowed,
          ...(complaint === undefined ? {} : { complaint }),
        })

        // 3. **The scan, immediately before the prompt leaves** (D-090).
        //
        //    It is here — one line above the request — and not earlier, so
        //    that what is checked is **exactly** what is sent. A prompt
        //    checked before it was built would be a check of a different
        //    text.
        //
        //    **Nothing watched for means the prompt cannot be checked**, and
        //    a prompt that cannot be checked does not go. A scan that could
        //    not be done must never tell a reader "nothing was found"
        //    (D-050).
        const scan = scanPrompt(prompt.user, options.secrets)

        if (scan.watched === 0) {
          return {
            ok: false,
            code: 'PROMPT_UNCHECKED',
            reason:
              'the prompt could not be checked for credentials, so nothing was sent — there was nothing to watch for',
          }
        }

        if (scan.findings.length > 0) {
          // **The reason names the secret and the line, never the value.**
          // A report about a leak that quotes the leak is a second copy of
          // it.
          return {
            ok: false,
            code: 'SECRET_IN_PROMPT',
            reason: `the prompt would have carried a credential, so nothing was sent — ${describeFindings(scan.findings)}`,
          }
        }

        const answer = await options.provider.complete({
          system: prompt.system,
          user: prompt.user,
          maxTokens,
          schema: ModelPlanWireSchema,
          ...(options.effort === undefined ? {} : { effort: options.effort }),
        })

        if (!answer.ok) {
          // **Only a malformed answer is asked for again.** A timeout, a
          // rate limit or a refused key is not the model's fault.
          if (answer.code === 'MALFORMED' && attempt < retries) {
            complaint = `the answer could not be read: ${answer.reason}`
            continue
          }
          return {
            ok: false,
            code: 'NO_MODEL',
            reason: `the model could not be asked: ${answer.reason}`,
          }
        }

        const mapping = modelPlanToPlan(answer.value, {
          project: options.project,
          judged,
        })

        if (mapping.ok) {
          return {
            ok: true,
            mode: 'llm',
            plan: mapping.plan,
            repaired: mapping.repaired,
          }
        }

        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }

        return { ok: false, code: 'INVALID_PLAN', reason: mapping.reason }
      }

      // The loop always returns from inside; this is here so the function
      // cannot fall off the end if the shape of the loop ever changes.
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: 'the model did not produce a plan the runner can run',
      }
    },
  }
}

/** The message of a thrown value, in words. */
function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
