import {
  bossCatalogue,
  levelFromDraft,
  type LevelAuthor,
  type LevelAuthorRequest,
} from '@/domain/rogue/level/author'
import { LevelDraftSchema } from '@/domain/rogue/level/draft'
import { appOf } from '@/domain/rogue/level-app'
import type { FaultFamily } from '@/domain/rogue/fault-grammar'

import { buildLevelPrompt } from '@/llm/level-prompt'
import type { LlmProvider } from '@/llm/provider'

/**
 * The model level author — the level a model writes (M9-T8).
 *
 * ## The order of the steps
 *
 * 1. **Take the catalogue** — the offered families of the app the request
 *    names. A level may only hide a boss of its own app (D-085), so the
 *    catalogue is the app's and nothing else.
 * 2. **Build the prompt** — the app, the bosses and their public briefs, and
 *    nothing private. The prompt builder **refuses** a prompt that would have
 *    carried the symptom with it, and that refusal stops here: the model is
 *    not asked a question that has the answer in it.
 * 3. **Ask.** The answer comes back in the flat shape `LevelDraftSchema`
 *    describes, and it is parsed against that schema before it is judged.
 * 4. **Judge** — `levelFromDraft` turns the draft into a level or says why it
 *    is not one, in the catalogue's own words.
 *
 * ## The one retry
 *
 * An answer that arrives and is **not usable** is asked for **once more**,
 * with the complaint in the prompt: a model that is told "you named a
 * scenario that does not exist" fixes the scenario.
 *
 * One retry, and only for that. A timeout, a rate limit or a refused key is
 * not the model's fault, and asking again would only make the person wait
 * longer.
 *
 * ## No fallback, ever
 *
 * When the model path cannot write a level, this author **refuses**. It does
 * not fall back to the grammar's own draw: rule 8 says every level says where
 * it came from, and a level the model did not write must never be labelled
 * `llm`. The arena's choice — model author or procedural author — is made
 * **once**, in `src/runner/orchestrator/level-author-factory.ts`, from the
 * environment, before anything is asked.
 */

export type ModelLevelOptions = {
  /** The model to ask. */
  provider: LlmProvider
  /** The most the answer may cost, in tokens. */
  maxTokens?: number
  /** How much thinking the model should do. */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** How many extra attempts an unusable answer gets. Default: one. */
  retries?: number
  /**
   * The catalogue the model is offered.
   *
   * It defaults to the app's own offered families, which is the only thing a
   * caller ever wants. It is a **parameter** for the same reason the level
   * mapping's catalogue is: a refusal that cannot be shown to fail is not a
   * check, and the unsafe-prompt refusal is unreachable with the real
   * catalogue — the real catalogue does not leak. So a caller (a test) may
   * hand in one that does, and watch the prompt builder refuse it.
   */
  families?: readonly FaultFamily[]
}

/** The most an answer may cost, in tokens. */
export const DEFAULT_LEVEL_MAX_TOKENS = 8_000

/**
 * An author whose levels come from a model.
 */
export function modelLevelAuthor(options: ModelLevelOptions): LevelAuthor {
  const maxTokens = options.maxTokens ?? DEFAULT_LEVEL_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async author(request: LevelAuthorRequest) {
      const families = options.families ?? bossCatalogue(request.app)
      if (families.length === 0) {
        return {
          ok: false,
          code: 'INVALID_LEVEL',
          reason: `the ${request.app} has no boss to play`,
        }
      }

      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const built = buildLevelPrompt({ app: request.app, families, complaint })
        if (!built.ok) {
          // The prompt would have carried the answer with it. That is the
          // server's mistake and not the model's, so it is not asked again.
          return { ok: false, code: 'UNSAFE_PROMPT', reason: built.reason }
        }

        const answer = await options.provider.complete({
          system: built.prompt.system,
          user: built.prompt.user,
          maxTokens,
          schema: LevelDraftSchema,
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

        const mapping = levelFromDraft(answer.value, {
          seed: request.seed,
          app: appOf(request.app),
        })

        if (mapping.ok) {
          return { ok: true, mode: 'llm', level: mapping.level }
        }

        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }

        return { ok: false, code: 'INVALID_LEVEL', reason: mapping.reason }
      }

      // The loop always returns from inside; this is here so the function
      // cannot fall off the end if the shape of the loop ever changes.
      return {
        ok: false,
        code: 'INVALID_LEVEL',
        reason: 'the model did not write a level the game can play',
      }
    },
  }
}
