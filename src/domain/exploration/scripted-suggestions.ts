import { missionSuggestions } from '@/domain/exploration/mission-suggestions'
import type {
  SuggestionSource,
  SuggestionSourceOutcome,
} from '@/domain/exploration/suggestion-source'

/**
 * The scripted suggestions — the ones the project ships.
 *
 * This is the **scripted** half of the suggestion seam, and it is the exact
 * counterpart of the scripted planner (D-004): a fixed answer, written down in
 * the source, that works with no key, no network and no account.
 *
 * ## What it does with the evidence
 *
 * Nothing — and that is said out loud rather than hidden. The scripted
 * suggestions are the project's **catalogue for a mission**: the same fixed
 * list every time, the way the scripted plan is. The **model** source
 * (`src/llm/model-suggestions.ts`) is the one that reads what the run found
 * and writes something new in response.
 *
 * The evidence still matters, and it matters where it is shown: the arena puts
 * the run's own words beside the suggestions, so the person approving one can
 * see what it follows from.
 *
 * ## No fallback, ever
 *
 * A source answers with suggestions or with a reason. When the project ships
 * none for a mission, this source **says so** — it does not ask a model, and
 * the model source does not fall back to this one (rule 8).
 *
 * Pure: no I/O, no framework.
 */
export function scriptedSuggestions(): SuggestionSource {
  return {
    mode: 'scripted',

    async suggest(request): Promise<SuggestionSourceOutcome> {
      const shipped = missionSuggestions(request.missionId, request.target)

      if (shipped.length === 0) {
        return {
          ok: false,
          code: 'NO_SUGGESTION',
          reason: `the project ships no suggestion for the mission "${request.missionId}"`,
        }
      }

      const wanted =
        request.origin === undefined
          ? shipped
          : shipped.filter((suggestion) => suggestion.suggestion.origin === request.origin)

      if (wanted.length === 0) {
        return {
          ok: false,
          code: 'NO_SUGGESTION',
          reason: `the project ships no ${request.origin} suggestion for the mission "${request.missionId}"`,
        }
      }

      return {
        ok: true,
        mode: 'scripted',
        suggestions: wanted.map((suggestion) => suggestion.suggestion),
      }
    },
  }
}
