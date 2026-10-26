import { scriptedSuggestions } from '@/domain/exploration/scripted-suggestions'
import type { SuggestionSource } from '@/domain/exploration/suggestion-source'

import { anthropicProvider } from '@/llm/anthropic'
import { modelSuggestions } from '@/llm/model-suggestions'
import { readLlmConfig } from '@/llm/provider'
import { fetchTargetPages, suggestionPages } from '@/runner/target/target-pages'

/**
 * Which source the arena's suggestions come from.
 *
 * The same decision the planner makes (D-004), and for the same reasons:
 *
 * - **No provider configured** → the **scripted** source. The arena works with
 *   no key, no network and no account; the demo's value never depends on the
 *   model being available.
 * - **A provider configured** → the **model** source. The suggestion comes
 *   from a model, and the run that carries it out says so (rule 8).
 *
 * ## There is no fallback between them
 *
 * When the model path cannot produce a suggestion — the key is refused, the
 * model times out, the answer is not a suggestion — the model source
 * **refuses** and the arena says why. It does not quietly produce the scripted
 * suggestions instead.
 *
 * That is the whole of rule 8 in one decision: a follow-up run that says `llm`
 * must have had a model write its plan, and one that says `scripted` must not.
 * A silent fallback would make the label a choice rather than a fact, and a
 * label that can be anything is worth nothing.
 *
 * ## One decision, two seams
 *
 * The planner's source and the suggestion's source are chosen by the same
 * environment — so an operator sets `BOT_BOSS_LLM_PROVIDER=none` once and the
 * whole arena is the scripted path, and sets a key once and the whole arena
 * is the model path. They are still **two** seams: a run's plan and a run's
 * suggestion are different things, and the source that writes them is
 * chosen by the same rule, not by the same object.
 *
 * Server-only: it reads the environment and holds a key.
 */
export function createSuggestionSource(
  env: Record<string, string | undefined> = process.env,
): SuggestionSource {
  const config = readLlmConfig(env)

  if (!config.ok) {
    return scriptedSuggestions()
  }

  return modelSuggestions({
    provider: anthropicProvider({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl,
    }),
    readPages: async ({ mission, target, visited }) => {
      const paths = suggestionPages(target, mission.targetPath, visited)
      return fetchTargetPages(target, paths)
    },
  })
}
