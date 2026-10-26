import { z } from 'zod'

/**
 * The provider seam — what "a model" means to this project.
 *
 * The spec (§8) asks for *"a server-side LLM adapter with a configurable
 * provider"*, and M3-T1 spells out what the adapter has to do:
 *
 * > provider from env, structured output enforced by Zod, timeout/retry/
 * > malformed-response handling, credentials never logged.
 *
 * So the seam is a **type**, not a class, and it is deliberately narrow: an
 * adapter is asked to complete a structured request and answers with either
 * the parsed value or a reason. It does not know what a plan is, it does not
 * know what a browser is, and it never sees a credential except the one it
 * was configured with — which it must not repeat.
 *
 * **The schema travels with the request.** The adapter is handed the Zod
 * schema it must answer with, and the answer is parsed against that schema
 * before it is returned. That is what "structured output enforced by Zod"
 * means here: the value that comes back is *typed*, not "some JSON we hope
 * is right". A provider that cannot enforce the schema says so
 * (`MALFORMED`) rather than returning something that only looks like the
 * answer.
 *
 * **Failures are named.** A timeout, a refused key, a rate limit, a network
 * that is down and an answer that does not fit the schema are five different
 * things, and the arena says different words for each of them. A provider
 * that reported them all as "error" would make the operator's job guessing.
 *
 * Server-only by folder. Nothing here reaches the browser: the values that
 * come out of this module are plans, and a plan is shown to a person and
 * approved before anything runs.
 */

/** Why a completion did not happen. */
export type LlmFailureCode =
  /** No provider is configured — there is no key, or the provider is switched off. */
  | 'NO_PROVIDER'
  /** The provider took too long. */
  | 'TIMEOUT'
  /** The provider said: slow down. */
  | 'RATE_LIMITED'
  /** The key was refused, or is not allowed to do this. */
  | 'AUTH'
  /** The provider could not be reached. */
  | 'NETWORK'
  /** The provider answered, and the answer was a refusal or a failure of its own. */
  | 'PROVIDER_ERROR'
  /** The answer did not fit the schema. */
  | 'MALFORMED'
  /** The model declined to answer. */
  | 'REFUSED'

/** What an adapter is asked for. */
export type LlmRequest<T> = {
  /** The instructions. */
  system: string
  /** The question, with everything it needs in it. */
  user: string
  /** The most the answer may cost, in tokens. */
  maxTokens: number
  /** The shape the answer must have. */
  schema: z.ZodType<T>
  /**
   * How much thinking the model should do.
   *
   * `undefined` leaves it to the provider's default. It is here because the
   * cost of a plan is not the same as the cost of a summary, and the operator
   * should be able to say so.
   */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
}

/** What a completion cost. */
export type LlmUsage = {
  /** Tokens in. */
  inputTokens: number
  /** Tokens out. */
  outputTokens: number
}

/** What an adapter answered. */
export type LlmOutcome<T> =
  | {
      ok: true
      /** The answer, already validated against the schema that was asked for. */
      value: T
      /** Which model answered. */
      model: string
      /** What it cost. */
      usage: LlmUsage
    }
  | {
      ok: false
      /** Why. */
      code: LlmFailureCode
      /** Why, in words a person can be shown. Never carries a credential. */
      reason: string
    }

/**
 * A model, as this project uses one.
 *
 * The method is generic because the schema is: an adapter that returns
 * `unknown` would put the burden of "is this the right shape?" on every
 * caller, and the whole point of the seam is that the answer arrives typed.
 */
export type LlmProvider = {
  /** The provider's name, for the record. */
  readonly name: string
  /** Ask for a completion. */
  complete<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>>
}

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
 * **The provider comes from the environment**, and so does everything it
 * needs. The rules:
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

/**
 * The message of a failure, in words.
 *
 * Every provider that catches an error scrubs the message before it returns
 * it — see `src/llm/redact.ts`. That is the rule this seam exists to keep:
 * **a credential never travels back out of the adapter**.
 */
export { errorMessage } from '@/llm/redact'
