/**
 * The operator's configuration, read out of the environment.
 *
 * ## Why this file exists
 *
 * The extension needs to read the **same** environment the arena reads —
 * `BOT_BOSS_LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `BOT_BOSS_LLM_MODEL`,
 * `ANTHROPIC_BASE_URL` — and there must be **one** reader of those names.
 * Two readers drift: a rule is added to one of them and the other keeps the
 * old behaviour, and the drift is found by a user rather than by a test.
 *
 * So the reader **moved here** (Q3, D-060) and `src/llm/provider.ts`
 * re-exports it. Nothing that imports `@/llm/provider` changed: the move is a
 * move, and every call site still resolves to the same function.
 *
 * ## The rules
 *
 * - `BOT_BOSS_LLM_PROVIDER=none` switches the model path **off**, whatever
 *   else is set. An operator who wants the demo to behave exactly as it did
 *   before the model existed says so in one place.
 * - `BOT_BOSS_LLM_PROVIDER=anthropic` turns it **on**, and says that the key
 *   must be there. Naming the provider is a claim, and a claim that cannot be
 *   met is a refusal rather than a silent fallback.
 * - With no `BOT_BOSS_LLM_PROVIDER` at all, the key decides: a key means the
 *   model path, no key means the scripted path. That is D-004's dual mode —
 *   the demo's value never depends on the model being available.
 * - A name nobody wrote is **refused**, not ignored. A typo in the
 *   environment must not quietly turn the model path off, or on.
 *
 * The key is read from `ANTHROPIC_API_KEY` and the base URL from
 * `ANTHROPIC_BASE_URL` — the names the SDK itself uses, so a machine that
 * already talks to the API needs nothing new.
 *
 * Pure: it reads a plain record of strings and returns a plain answer. It
 * never touches `process.env` unless it is given nothing to read, and it never
 * prints what it read.
 */

/** The providers this project knows. */
export const LLM_PROVIDER_NAMES = ['anthropic', 'none'] as const

export type LlmProviderName = (typeof LLM_PROVIDER_NAMES)[number]

/**
 * The model used when the operator has not said otherwise.
 *
 * Opus 5.5 is the current flagship, and a plan that walks a shop is worth
 * the thinking.
 */
export const DEFAULT_LLM_MODEL = 'claude-opus-5-5'

/** What the operator configured. */
export type LlmConfig =
  | {
      ok: true
      /** Which provider. */
      name: 'anthropic'
      /** The key. It never leaves the server, and never reaches a message. */
      apiKey: string
      /** Which model. */
      model: string
      /** Where to send the request, when it is not the default. */
      baseUrl: string | undefined
    }
  | {
      ok: false
      /** Why there is no provider. */
      code: 'NO_PROVIDER'
      /** Why, in words. */
      reason: string
    }

/**
 * Read the provider's configuration out of the environment.
 *
 * It answers with a **reason**, never with an exception, and never with the
 * key it found: the caller either has a provider or it has a sentence saying
 * why it does not.
 */
export function readLlmConfig(
  env: Record<string, string | undefined> = process.env,
): LlmConfig {
  const named = env['BOT_BOSS_LLM_PROVIDER']?.trim()

  if (named === 'none') {
    return {
      ok: false,
      code: 'NO_PROVIDER',
      reason: 'the model planner is switched off (BOT_BOSS_LLM_PROVIDER=none)',
    }
  }

  if (named !== undefined && named !== '' && named !== 'anthropic') {
    return {
      ok: false,
      code: 'NO_PROVIDER',
      reason: `BOT_BOSS_LLM_PROVIDER is "${named}", and the providers this project knows are ${LLM_PROVIDER_NAMES.join(' and ')}`,
    }
  }

  const apiKey = env['ANTHROPIC_API_KEY']?.trim()

  if (apiKey === undefined || apiKey === '') {
    if (named === 'anthropic') {
      return {
        ok: false,
        code: 'NO_PROVIDER',
        reason:
          'the model planner was asked for (BOT_BOSS_LLM_PROVIDER=anthropic) but no ANTHROPIC_API_KEY is set',
      }
    }
    return {
      ok: false,
      code: 'NO_PROVIDER',
      reason: 'no API key is configured, so plans come from the scripted planner',
    }
  }

  const baseUrl = env['ANTHROPIC_BASE_URL']?.trim()
  const model = env['BOT_BOSS_LLM_MODEL']?.trim()

  return {
    ok: true,
    name: 'anthropic',
    apiKey,
    model: model === undefined || model === '' ? DEFAULT_LLM_MODEL : model,
    baseUrl: baseUrl === undefined || baseUrl === '' ? undefined : baseUrl,
  }
}
