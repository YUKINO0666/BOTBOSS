import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmProvider } from '@/llm/provider'

import type { DiffSummary } from '../git/diff-reader'
import type { ImpactAnalysis } from '../impact/radius'
import type { ProjectProfile } from '../project/detector'

import { buildModelHypothesisPrompt } from './model-hypothesis-prompt'
import {
  modelHypothesesToHypotheses,
  ModelHypothesesWireSchema,
  type RiskHypothesis,
} from './model-hypothesis-schema'
import { describeFindings, scanPrompt } from './prompt-secret-scan'
import type { TestPlan } from './scripted-planner'

/**
 * The risk hypotheses' own ask (E3-T3).
 *
 * > the model **explains** the blast radius; it never **invents** it
 *
 * ## A second ask, and why it is a second ask
 *
 * The PM's answer (D-092): the hypotheses are **their own question to the
 * model**, with **their own schema, their own refusal and their own retry** —
 * the plan's ask is left exactly as E3-T2 built it.
 *
 * The two questions are different, and a model that is asked both at once
 * answers both badly:
 *
 * - the plan's question is *"what will be run"* — an answer of **commands**,
 *   judged by the project's own policy;
 * - the hypotheses' question is *"what could break"* — an answer of
 *   **reasons, evidence references and unknowns**, judged against the diff.
 *
 * **And the order is fixed: the plan first.** A hypothesis may name the step
 * that would show it (`addresses`), so the plan has to exist before the
 * hypotheses are asked — and a hypothesis that points at a step nobody will
 * run points at nothing, so the mapping refuses it.
 *
 * ## The three things this module keeps
 *
 * 1. **The prompt is scanned before it is sent** (D-090) — the same scan, the
 *    same place: one line above the request, so what is checked is exactly
 *    what goes out. A credential in it means **nothing is sent**.
 * 2. **One retry, and only for an answer that arrived and was unusable.** A
 *    timeout, a rate limit or a refused key is not the model's fault.
 * 3. **No fallback, ever** (rule 8). When this path cannot produce
 *    hypotheses it **refuses**; it never produces the scripted plan's
 *    hypotheses wearing an `llm` label.
 */

/** How the change is read. Injected, so this module needs no git and no disk. */
export type HypothesisChangeReader = () => Promise<{
  readonly diff: DiffSummary
  readonly impact: ImpactAnalysis
}>

/** What the hypothesis planner was given. */
export type ModelHypothesisPlannerOptions = {
  /** The model to ask. */
  readonly provider: LlmProvider
  /** The project the change belongs to. */
  readonly project: ProjectProfile
  /** How the change is read — the same seam the plan's ask uses. */
  readonly readChange: HypothesisChangeReader
  /** The plan that will run — a hypothesis may point at one of its steps. */
  readonly plan: TestPlan
  /**
   * The credentials the prompt must not carry.
   *
   * **Required, and not optional on purpose** — the same reason the plan's
   * ask requires it (D-090): a guard that can be turned off by leaving a
   * field out is not a guard.
   */
  readonly secrets: readonly WatchedSecret[]
  /** The most the answer may cost, in tokens. */
  readonly maxTokens?: number
  /** How much thinking the model should do. */
  readonly effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** How many extra attempts an unusable answer gets. Default: one. */
  readonly retries?: number
}

/** What the hypothesis planner decided. */
export type ModelHypothesisOutcome =
  | {
      ok: true
      /** Which path made them. */
      mode: 'llm'
      /** The hypotheses, ranked, and whole. */
      hypotheses: readonly RiskHypothesis[]
    }
  | {
      ok: false
      /**
       * The named failure.
       *
       * - `NO_MODEL` — the model could not be asked, or could not answer.
       * - `INVALID_HYPOTHESES` — the model answered, and the answer is not a
       *   set of hypotheses.
       * - `CHANGE_UNREADABLE` — the change could not be read, so a
       *   hypothesis would be a guess about a change nobody saw.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      code:
        | 'NO_MODEL'
        | 'INVALID_HYPOTHESES'
        | 'CHANGE_UNREADABLE'
        | 'SECRET_IN_PROMPT'
        | 'PROMPT_UNCHECKED'
      /** Why, in words a person can be shown. Never carries a credential. */
      reason: string
    }

/** The most an answer may cost, in tokens. */
export const DEFAULT_HYPOTHESIS_MAX_TOKENS = 4_000

/**
 * The path that asks a model what could break.
 */
export function modelHypothesisPlanner(options: ModelHypothesisPlannerOptions): {
  readonly mode: 'llm'
  hypotheses(): Promise<ModelHypothesisOutcome>
} {
  const maxTokens = options.maxTokens ?? DEFAULT_HYPOTHESIS_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async hypotheses(): Promise<ModelHypothesisOutcome> {
      // 1. **The change.** Read through the seam — the same seam the plan's
      //    ask reads, and the factory hands it the same reading, so git is
      //    read **once**.
      let change: { readonly diff: DiffSummary; readonly impact: ImpactAnalysis }
      try {
        change = await options.readChange()
      } catch (error) {
        return {
          ok: false,
          code: 'CHANGE_UNREADABLE',
          reason: `the change could not be read, so a hypothesis would be a guess about a change nobody saw — ${message(error)}`,
        }
      }

      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const prompt = buildModelHypothesisPrompt({
          diff: change.diff,
          impact: change.impact,
          project: options.project,
          plan: options.plan,
          ...(complaint === undefined ? {} : { complaint }),
        })

        // 2. **The scan, immediately before the prompt leaves** (D-090).
        //
        //    **Nothing watched for means the prompt cannot be checked**, and a
        //    prompt that cannot be checked does not go — a scan that could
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
          schema: ModelHypothesesWireSchema,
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

        // 3. **The answer is judged by this project's own rules** — a
        //    hypothesis that points at a file that did not change is refused,
        //    and so is one that hides what the radius could not say.
        const mapping = modelHypothesesToHypotheses(answer.value, {
          diff: change.diff,
          impact: change.impact,
          plan: options.plan,
        })

        if (mapping.ok) {
          return { ok: true, mode: 'llm', hypotheses: mapping.hypotheses }
        }

        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }

        return { ok: false, code: 'INVALID_HYPOTHESES', reason: mapping.reason }
      }

      // The loop always returns from inside; this is here so the function
      // cannot fall off the end if the shape of the loop ever changes.
      return {
        ok: false,
        code: 'INVALID_HYPOTHESES',
        reason: 'the model did not produce a set of risk hypotheses',
      }
    },
  }
}

/** The message of a thrown value, in words. */
function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
