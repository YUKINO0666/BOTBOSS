import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmProvider } from '@/llm/provider'

import type { AllowedCommand } from '../planning/judged-commands'
import type { PermittedCommand, RiskClass } from '../planning/command-policy'
import { describeFindings, scanPrompt } from '../planning/prompt-secret-scan'
import type { ProjectProfile } from '../project/detector'

import { judgeSuggestion } from './judgement'
import { buildModelSuggestionPrompt } from './model-suggestion-prompt'
import {
  SuggestionsWireSchema,
  type RefusedSuggestion,
  type Suggestion,
} from './suggestion'

/**
 * The Explorer's model source (E8-T3).
 *
 * > the **model** proposes; a model that cannot answer **refuses**
 *
 * ## The four things this module keeps
 *
 * 1. **The prompt is scanned before it is sent** (D-090) — the same scan, the
 *    same place: one line above the request, so what is checked is exactly
 *    what goes out. A credential in it means **nothing is sent**.
 * 2. **One retry, and only for an answer that arrived and was unusable.** A
 *    timeout, a rate limit or a refused key is not the model's fault.
 * 3. **No fallback, ever** (rule 8). When this path cannot produce
 *    suggestions it **refuses**; it never produces the scripted source's
 *    suggestions wearing an `llm` label.
 * 4. **An answer with nothing in it is an answer** — the Explorer may
 *    honestly say there is nothing else to try, and that is **not** a claim
 *    that nothing is wrong (which is the risk hypothesis's rule, and a
 *    different thing).
 */

/** What the model source was given. */
export type ModelSuggestionOptions = {
  /** The model to ask. */
  readonly provider: LlmProvider
  /** The project the change belongs to. */
  readonly project: ProjectProfile
  /** The commands the model may choose from — the policy's own verdict. */
  readonly commands: readonly AllowedCommand[]
  /** The commands the project itself declared. */
  readonly permitted: readonly PermittedCommand[]
  /** The root of the workspace. */
  readonly workspaceRoot: string
  /** The run the suggestions are for. */
  readonly runId: string
  /** The strongest thing the person's approval covers. */
  readonly ceiling: RiskClass
  /** The commands the run already ran — their argv, exactly. */
  readonly ranArgvs: readonly (readonly string[])[]
  /** The commands the run already ran, as a person reads them. */
  readonly ranLabels: readonly string[]
  /** The files that changed. */
  readonly changedFiles: readonly string[]
  /** What a command may cost at most. */
  readonly costMs: number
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

/** What the model source decided. */
export type SuggestionOutcome =
  | {
      ok: true
      /** Which path made them. */
      readonly mode: 'llm'
      /** The suggestions, in the model's own order. */
      readonly suggestions: readonly Suggestion[]
      /** The ones that were refused, each with the reason it gave. */
      readonly refused: readonly RefusedSuggestion[]
    }
  | {
      ok: false
      /**
       * The named failure.
       *
       * - `NO_MODEL` — the model could not be asked, or could not answer.
       * - `INVALID_SUGGESTIONS` — the model answered, and the answer is not a
       *   set of suggestions.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      code: 'NO_MODEL' | 'INVALID_SUGGESTIONS' | 'SECRET_IN_PROMPT' | 'PROMPT_UNCHECKED'
      /** Why, in words a person can be shown. Never carries a credential. */
      reason: string
    }

/** The most an answer may cost, in tokens. */
export const DEFAULT_SUGGESTION_MAX_TOKENS = 4_000

/**
 * The path that asks a model what else could be tried.
 */
export function modelSuggestions(options: ModelSuggestionOptions): {
  readonly mode: 'llm'
  suggestions(): Promise<SuggestionOutcome>
} {
  const maxTokens = options.maxTokens ?? DEFAULT_SUGGESTION_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async suggestions(): Promise<SuggestionOutcome> {
      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const prompt = buildModelSuggestionPrompt({
          project: options.project,
          commands: options.commands,
          changedFiles: options.changedFiles,
          ranLabels: options.ranLabels,
          ...(complaint === undefined ? {} : { complaint }),
        })

        // 1. **The scan, immediately before the prompt leaves** (D-090).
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
          schema: SuggestionsWireSchema,
          ...(options.effort === undefined ? {} : { effort: options.effort }),
        })

        if (!answer.ok) {
          // **Only a malformed answer is asked for again.**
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

        // 2. **The answer is judged by this project's own rules.**
        const wire = SuggestionsWireSchema.safeParse(answer.value)
        if (!wire.success) {
          const complaintText = `the answer is not a set of suggestions: ${wire.error.issues
            .map((issue) => `${issue.path.join('.') || '(the answer itself)'} ${issue.message}`)
            .join('; ')}`
          if (attempt < retries) {
            complaint = complaintText
            continue
          }
          return { ok: false, code: 'INVALID_SUGGESTIONS', reason: complaintText }
        }

        const suggestions: Suggestion[] = []
        const refused: RefusedSuggestion[] = []
        let refusal: string | undefined

        for (const candidate of wire.data.suggestions) {
          const verdict = judgeSuggestion({
            candidate: {
              commandId: candidate.commandId,
              reason: candidate.reason,
              files: candidate.files,
              ...(candidate.risk === undefined ? {} : { risk: candidate.risk }),
            },
            runId: options.runId,
            permitted: options.permitted,
            workspaceRoot: options.workspaceRoot,
            ceiling: options.ceiling,
            ranArgvs: options.ranArgvs,
            changedFiles: options.changedFiles,
            costMs: options.costMs,
            source: 'llm',
          })

          if (verdict.ok) {
            suggestions.push(verdict.suggestion)
            continue
          }

          refused.push({
            id: `suggestion:${options.runId}:${candidate.commandId}`,
            runId: options.runId,
            commandId: candidate.commandId,
            code: verdict.code,
            reason: verdict.reason,
          })
          refusal = refusal ?? `a suggestion was refused: ${verdict.reason}`
        }

        if (refusal !== undefined && attempt < retries) {
          complaint = refusal
          continue
        }

        // **An answer with nothing in it is an answer** — the Explorer may
        // honestly say there is nothing else to try.
        return { ok: true, mode: 'llm', suggestions, refused }
      }

      return {
        ok: false,
        code: 'INVALID_SUGGESTIONS',
        reason: 'the model did not produce a set of suggestions',
      }
    },
  }
}
