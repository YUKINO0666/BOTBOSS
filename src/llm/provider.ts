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

/**
 * The operator's configuration, read out of the environment.
 *
 * It **moved to `src/llm/config.ts`** (Q3, D-060) so the arena and the
 * extension read the same environment through **one** reader — two readers
 * drift, and the drift is found by a user rather than by a test.
 *
 * It is **re-exported here**, so every call site that imports
 * `@/llm/provider` still resolves to the same function. The move is a move.
 */
export {
  DEFAULT_LLM_MODEL,
  LLM_KEY_NAMES,
  LLM_MODEL_NAMES,
  LLM_PROVIDER_NAMES,
  llmKeyFrom,
  llmModelFrom,
  readLlmConfig,
} from '@/llm/config'

export type { LlmConfig, LlmProviderName } from '@/llm/config'

/**
 * The message of a failure, in words.
 *
 * Every provider that catches an error scrubs the message before it returns
 * it — see `src/llm/redact.ts`. That is the rule this seam exists to keep:
 * **a credential never travels back out of the adapter**.
 */
export { errorMessage } from '@/llm/redact'
