import {
  Anthropic,
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  PermissionDeniedError,
  RateLimitError,
} from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'

import { errorMessage, redactAnswer, redactSecrets } from '@/llm/redact'
import type { LlmFailureCode, LlmOutcome, LlmProvider, LlmRequest } from '@/llm/provider'

/**
 * The Anthropic provider.
 *
 * The official SDK, exactly as the skill for it says: **never guess SDK
 * usage**, so every name below comes from the installed package's own type
 * declarations — `client.messages.parse()` for a structured answer,
 * `zodOutputFormat()` from `@anthropic-ai/sdk/helpers/zod` to turn our Zod
 * schema into the schema the API enforces, and the SDK's own error classes to
 * tell one failure from another.
 *
 * Four things this module has to get right, and each of them is a rule the
 * project already had:
 *
 * 1. **The key never appears in anything it returns.** The provider knows the
 *    key, so it scrubs it — and anything shaped like a key — out of every
 *    message on the way out, including the ones it did not expect to be
 *    dangerous. **The answer is scrubbed too**, and that matters more than
 *    the message: an answer becomes a plan, and a plan's words go into the
 *    browser and into the evidence. See `src/llm/redact.ts`; this is M3-T1's
 *    named test.
 * 2. **The answer arrives typed.** The schema travels with the request, the
 *    API is told to answer in that shape, and the SDK parses the answer
 *    against the same schema. An answer that does not fit is a `MALFORMED`
 *    failure — never a half-parsed value handed on as if it were fine.
 * 3. **The failures are named.** A timeout, a rate limit, a refused key, a
 *    dead network and a refused prompt are five different words, and the
 *    operator needs to be able to tell them apart.
 * 4. **Nothing here decides what a plan is.** The provider answers a
 *    question; the planner decides what the answer means. That separation is
 *    why the schema in the request is the *model's* answer shape and not the
 *    project's plan shape.
 *
 * Server-only: this module holds a credential and talks to the network.
 */

/** The model used when the operator has not said otherwise. */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-5'

/**
 * How long a completion may take.
 *
 * Short enough that a person waiting on the arena does not give up, long
 * enough for a plan that reads two pages of markup and thinks about it. The
 * SDK's own timeout covers the whole request, retries included.
 */
export const DEFAULT_TIMEOUT_MS = 30_000

/**
 * How many times the SDK retries a failed request.
 *
 * The SDK's default is two, which with a 30-second timeout can hold a
 * browser's request open for a minute and a half. One is enough for the
 * failures worth retrying (a dropped connection, a 429) and keeps the
 * arena's "prepare" responsive.
 */
export const DEFAULT_MAX_RETRIES = 1

export type AnthropicProviderOptions = {
  /** The key. It is never returned, never logged and never put in a message. */
  apiKey: string
  /** Which model. */
  model?: string
  /** Where to send the request, when it is not the default. */
  baseUrl?: string
  /** How long a request may take. */
  timeoutMs?: number
  /** How many times a failed request is retried. */
  maxRetries?: number
  /**
   * A client to use instead of a new one.
   *
   * Here so a test can point the provider at a fake endpoint and see exactly
   * what it sends and how it answers — the seam is the provider, and a test
   * that cannot reach it proves nothing about it.
   */
  client?: Anthropic
}

/**
 * A model that answers in the shape the request asks for.
 */
export function anthropicProvider(options: AnthropicProviderOptions): LlmProvider {
  const model = options.model ?? DEFAULT_ANTHROPIC_MODEL

  const client =
    options.client ??
    new Anthropic({
      apiKey: options.apiKey,
      ...(options.baseUrl === undefined ? {} : { baseURL: options.baseUrl }),
      timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
    })

  // Everything that must not survive the trip out. The base URL is on the
  // list because a proxy URL may carry a token in its query string, and an
  // error message about that URL would carry it too.
  const secrets = [options.apiKey, options.baseUrl]

  return {
    name: 'anthropic',

    async complete<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
      try {
        const message = await client.messages.parse({
          model,
          max_tokens: request.maxTokens,
          system: request.system,
          messages: [{ role: 'user', content: request.user }],
          output_config: {
            format: zodOutputFormat(request.schema),
            ...(request.effort === undefined ? {} : { effort: request.effort }),
          },
        })

        if (message.stop_reason === 'refusal') {
          return {
            ok: false,
            code: 'REFUSED',
            reason: 'the model declined to answer this request',
          }
        }

        if (message.stop_reason === 'max_tokens') {
          return {
            ok: false,
            code: 'MALFORMED',
            reason: `the answer was cut off after ${request.maxTokens} tokens and does not fit the shape it was asked for`,
          }
        }

        const parsed = message.parsed_output as T | null | undefined
        if (parsed === null || parsed === undefined) {
          return {
            ok: false,
            code: 'MALFORMED',
            reason: 'the answer could not be read as the shape it was asked for',
          }
        }

        // The answer is scrubbed before it is handed on. An error message is
        // shown to a person; an answer becomes a **plan**, and a plan's words
        // go into the browser and into the evidence — so a credential the
        // model copied off a page must not travel any further than this.
        // The shape of the answer does not change, so it still fits the schema.
        return {
          ok: true,
          value: redactAnswer(parsed, secrets),
          model: message.model,
          usage: {
            inputTokens: message.usage.input_tokens,
            outputTokens: message.usage.output_tokens,
          },
        }
      } catch (error) {
        return {
          ok: false,
          code: failureCode(error),
          reason: redactSecrets(errorMessage(error), secrets),
        }
      }
    },
  }
}

/**
 * What a thrown value means.
 *
 * The SDK's own classes, in the order they narrow: the two connection
 * failures, the two about credentials, the rate limit, the abort, then the
 * API's own errors, then the base class — which is what a **failed parse**
 * throws, and which is a malformed answer rather than a broken provider.
 */
function failureCode(error: unknown): LlmFailureCode {
  if (error instanceof APIConnectionTimeoutError) return 'TIMEOUT'
  if (error instanceof APIConnectionError) return 'NETWORK'
  if (error instanceof AuthenticationError) return 'AUTH'
  if (error instanceof PermissionDeniedError) return 'AUTH'
  if (error instanceof RateLimitError) return 'RATE_LIMITED'
  if (error instanceof APIUserAbortError) return 'PROVIDER_ERROR'
  if (error instanceof APIError) return 'PROVIDER_ERROR'
  return 'MALFORMED'
}
