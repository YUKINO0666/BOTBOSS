import type { LevelAuthor } from '@/domain/rogue/level/author'
import { proceduralLevelAuthor } from '@/domain/rogue/level/procedural'

import { anthropicProvider } from '@/llm/anthropic'
import { modelLevelAuthor } from '@/llm/model-level'
import { readLlmConfig } from '@/llm/provider'

/**
 * Which author the arena writes its levels with.
 *
 * The same decision the planner makes (D-004's dual mode, D-046's rule 8),
 * made **once** and in **one** place:
 *
 * - **No provider configured** → the **procedural** author. The arena plays
 *   with no key, no network and no account; the game's value never depends
 *   on the model being available, and the same seed always draws the same
 *   level (D-072 §3).
 * - **A provider configured** → the **model** author. The level comes from a
 *   model, and the level says so (rule 8).
 *
 * ## There is no fallback between them
 *
 * When the model path cannot write a level — the key is refused, the model
 * times out, the answer is not a level — the model author **refuses** and the
 * arena says why. It does not quietly draw a level instead.
 *
 * That is the whole of rule 8 in one decision: a level that says `llm` must
 * have had a model write it, and a level that says `procedural` must not. A
 * silent fallback would make the label a choice rather than a fact, and a
 * label that can be anything is worth nothing. An operator who wants the
 * procedural path says so in the environment — `BOT_BOSS_LLM_PROVIDER=none` —
 * and gets it, loudly.
 *
 * Server-only: it reads the environment and holds a key.
 */
export function createLevelAuthor(
  env: Record<string, string | undefined> = process.env,
): LevelAuthor {
  const config = readLlmConfig(env)

  if (!config.ok) {
    return proceduralLevelAuthor()
  }

  return modelLevelAuthor({
    provider: anthropicProvider({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl,
    }),
  })
}
