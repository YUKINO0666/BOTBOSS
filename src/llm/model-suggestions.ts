import { findMission } from '@/domain/missions/catalog'
import type { Mission } from '@/domain/missions/mission'
import type { SuggestionSource, SuggestionSourceOutcome } from '@/domain/exploration/suggestion-source'
import type { TargetPage, TargetPageRefusal } from '@/domain/targets/target-page'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

import type { LlmProvider } from '@/llm/provider'
import { modelSuggestionsToSuggestions, ModelSuggestionsWireSchema } from '@/llm/suggestion-schema'
import { buildSuggestionPrompt, type SuggestionPromptContext } from '@/llm/suggestion-prompt'

/**
 * The model source — the suggestions a model writes.
 *
 * This is the half of M3-T4 that turns an answer into suggestions. The adapter
 * (`src/llm/anthropic.ts`) knows how to ask a model a question and get a typed
 * answer back; this module knows what a question is worth asking and what a
 * refusal means.
 *
 * ## The order of the four steps
 *
 * 1. **Look up the mission.** A mission the catalogue does not have is
 *    refused — there is nothing to suggest for.
 * 2. **Read the target's pages**, through the guard. The model's only look at
 *    the target, and it is **read-only**: a GET, no cookies, no state, every
 *    hop re-checked against the same allowlist a run uses (the same rule the
 *    planner's reader follows — D-046).
 * 3. **Ask.** The brief, the target's declaration, the run's evidence and the
 *    pages go into the prompt; the model answers in the flat shape
 *    `ModelSuggestionsWireSchema` describes.
 * 4. **Judge the answer** with the project's own rules: the mapping turns it
 *    into real steps and real checks, and `parseTestPlan` has the last word. An
 *    answer that is not a set of suggestions is refused, and the reason is said
 *    in words a person can read.
 *
 * ## The one retry
 *
 * An answer that arrives and is **not usable** — a step with a field its
 * action does not have, a check about a step that could never answer it, a
 * click called `read` — is asked for **once more**, with the complaint in the
 * prompt.
 *
 * One retry, and only for that: a timeout, a rate limit or a refused key is
 * not the model's fault and asking again would only make the person wait
 * longer.
 *
 * ## No fallback, ever
 *
 * When the model path cannot produce a suggestion, this source **refuses**. It
 * does not fall back to the scripted suggestions: rule 8 says every run says
 * where its plan came from, and a plan the model did not write must never be
 * labelled `llm`. The arena's own choice — model source or scripted source —
 * is made in `src/runner/orchestrator/suggestion-factory.ts`, from the
 * environment, before anything is asked for.
 *
 * ## The suggestion is judged again on the far side
 *
 * Everything this module returns is **untrusted**: the arena judges it again
 * with the project's own rules (`judgeSuggestion`), so a scripted suggestion
 * and a model's suggestion are held to the same standard (spec §6 stage 3
 * lists the rules for *new actions*, not for one kind of proposer).
 */

/** How the target's pages are read for a suggestion. */
export type SuggestionPageReader = (context: {
  mission: Mission
  target: TargetDeclaration
  /** The pages the run walked, so the model knows what has been seen. */
  visited: readonly string[]
}) => Promise<{ pages: readonly TargetPage[]; refused: readonly TargetPageRefusal[] }>

export type ModelSuggestionsOptions = {
  /** The model to ask. */
  provider: LlmProvider
  /** How the target's pages are read. */
  readPages: SuggestionPageReader
  /** The most the answer may cost, in tokens. */
  maxTokens?: number
  /** How much thinking the model should do. */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** How many extra attempts an unusable answer gets. Default: one. */
  retries?: number
}

/** The most an answer may cost, in tokens. */
export const DEFAULT_SUGGESTION_MAX_TOKENS = 12_000

/**
 * A source whose suggestions come from a model.
 */
export function modelSuggestions(options: ModelSuggestionsOptions): SuggestionSource {
  const maxTokens = options.maxTokens ?? DEFAULT_SUGGESTION_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async suggest(request): Promise<SuggestionSourceOutcome> {
      const mission = findMission(request.missionId)
      if (mission === undefined) {
        return {
          ok: false,
          code: 'NO_SUGGESTION',
          reason: `the arena does not know a mission called "${request.missionId}"`,
        }
      }

      const read = await options.readPages({
        mission,
        target: request.target,
        visited: request.evidence.visited,
      })

      if (read.pages.length === 0) {
        // The model's eyes are closed. A suggestion written from the brief
        // alone would carry selectors nobody has ever seen, and the person
        // would be asked to approve a page full of guesses. So the source says
        // so instead.
        const why =
          read.refused.length > 0
            ? read.refused.map((refusal) => `${refusal.url}: ${refusal.reason}`).join('; ')
            : 'the target answered nothing'
        return {
          ok: false,
          code: 'TARGET_UNREACHABLE',
          reason: `the target's pages could not be read, so a suggestion would be a guess — ${why}`,
        }
      }

      const context: SuggestionPromptContext = {
        mission,
        target: request.target,
        evidence: request.evidence,
        pages: read.pages,
        refused: read.refused,
        ...(request.origin === undefined ? {} : { origin: request.origin }),
      }

      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const prompt = buildSuggestionPrompt({ ...context, complaint })

        const answer = await options.provider.complete({
          system: prompt.system,
          user: prompt.user,
          maxTokens,
          schema: ModelSuggestionsWireSchema,
          ...(options.effort === undefined ? {} : { effort: options.effort }),
        })

        if (!answer.ok) {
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

        const mapping = modelSuggestionsToSuggestions(answer.value, {
          missionId: request.missionId,
          target: request.target,
        })

        if (mapping.ok) {
          const wanted =
            request.origin === undefined
              ? mapping.suggestions
              : mapping.suggestions.filter((suggestion) => suggestion.origin === request.origin)

          if (wanted.length === 0) {
            return {
              ok: false,
              code: 'NO_SUGGESTION',
              reason: `the model answered, but not with a ${request.origin} suggestion`,
            }
          }

          return { ok: true, mode: 'llm', suggestions: wanted }
        }

        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }

        return { ok: false, code: 'INVALID_SUGGESTION', reason: mapping.reason }
      }

      // The loop always returns from inside; this is here so the function
      // cannot fall off the end if the shape of the loop ever changes.
      return {
        ok: false,
        code: 'INVALID_SUGGESTION',
        reason: 'the model did not produce a suggestion the runner can run',
      }
    },
  }
}
