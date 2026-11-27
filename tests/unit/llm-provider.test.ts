import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { anthropicProvider } from '@/llm/anthropic'
import { readLlmConfig } from '@/llm/provider'

/**
 * The LLM adapter (M3-T1).
 *
 * > provider from env, structured output enforced by Zod, timeout/retry/
 * > malformed-response handling, **credentials never logged**
 *
 * and the named test: **"adapter never returns a credential in any error
 * string"**.
 *
 * The adapter is tested against a **fake endpoint** rather than against the
 * real API: the SDK's own client is built with a `fetch` that answers with a
 * canned response, so what crosses the wire is exactly what the SDK would
 * send and what comes back is exactly what it would parse. That is the seam
 * that matters — the adapter's own logic, not the API's.
 *
 * There is no key in this environment, so nothing here spends money and
 * nothing here needs one.
 */

/** The schema the adapter is asked to answer with. */
const AnswerSchema = z.object({ answer: z.string() })

/** A key that must never survive a trip out of the adapter. */
const SECRET = 'sk-ant-test-0123456789abcdef'

/** The message the API would answer with. */
function messageResponse(body: {
  text?: string
  stop_reason?: string
  status?: number
}): Response {
  return new Response(
    JSON.stringify({
      id: 'msg_test',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [{ type: 'text', text: body.text ?? '{"answer":"ok"}' }],
      stop_reason: body.stop_reason ?? 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 11, output_tokens: 22 },
    }),
    {
      status: body.status ?? 200,
      headers: { 'content-type': 'application/json' },
    },
  )
}

/**
 * A message the API would answer with that carries **no text**.
 *
 * The SDK parses the text blocks and hands on the first one it could parse.
 * A message with no text block in it therefore arrives with nothing to
 * read — and without an error, because there was nothing to fail at.
 */
function emptyMessageResponse(): Response {
  return new Response(
    JSON.stringify({
      id: 'msg_test',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [{ type: 'tool_use', id: 'toolu_1', name: 'nothing', input: {} }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 11, output_tokens: 22 },
    }),
    {
      status: 200,
      headers: { 'content-type': 'application/json' },
    },
  )
}

/** A client whose requests are answered by `answer`. */
function clientWith(answer: (url: string, init?: RequestInit) => Promise<Response>): Anthropic {
  return new Anthropic({
    apiKey: SECRET,
    maxRetries: 0,
    fetch: answer as unknown as typeof fetch,
  })
}

/** The adapter, over a client that answers with `answer`. */
function providerWith(
  answer: (url: string, init?: RequestInit) => Promise<Response>,
): ReturnType<typeof anthropicProvider> {
  return anthropicProvider({ apiKey: SECRET, client: clientWith(answer) })
}

describe('the provider, from the environment', () => {
  it('has none when there is no key', () => {
    const config = readLlmConfig({})

    expect(config.ok).toBe(false)
    if (config.ok) return
    expect(config.code).toBe('NO_PROVIDER')
    expect(config.reason).toContain('no API key')
  })

  it('is Anthropic when there is a key', () => {
    const config = readLlmConfig({ ANTHROPIC_API_KEY: 'a-key' })

    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.name).toBe('anthropic')
    expect(config.model).toBe('claude-opus-5-5')
  })

  it('takes the model from the environment', () => {
    const config = readLlmConfig({
      ANTHROPIC_API_KEY: 'a-key',
      BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
    })

    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.model).toBe('claude-sonnet-5-5')
  })

  // --- D-180: the SDK's two names ------------------------------------------
  it('finds the key under the SDK\'s other name too', () => {
    // **The Anthropic SDK takes `ANTHROPIC_API_KEY` *or*
    // `ANTHROPIC_AUTH_TOKEN`** — and a reader that only knew one would have
    // said *"no key is configured"* on a machine that has one.
    const config = readLlmConfig({ ANTHROPIC_AUTH_TOKEN: 'a-token' })

    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.apiKey).toBe('a-token')
  })

  it('takes the model under the SDK\'s other name too', () => {
    const config = readLlmConfig({
      ANTHROPIC_AUTH_TOKEN: 'a-token',
      ANTHROPIC_MODEL: 'minimax-m3',
    })

    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.model).toBe('minimax-m3')
  })

  it('prefers the project\'s own name when both are set', () => {
    // **A deployment that says which one it means is never overridden by the
    // machine\'s own.**
    const config = readLlmConfig({
      ANTHROPIC_API_KEY: 'the-projects-key',
      ANTHROPIC_AUTH_TOKEN: 'the-machines-token',
      BOT_BOSS_LLM_MODEL: 'the-projects-model',
      ANTHROPIC_MODEL: 'the-machines-model',
    })

    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.apiKey).toBe('the-projects-key')
    expect(config.model).toBe('the-projects-model')
  })

  it('can be switched off, whatever else is set', () => {
    const config = readLlmConfig({
      BOT_BOSS_LLM_PROVIDER: 'none',
      ANTHROPIC_API_KEY: 'a-key',
    })

    expect(config.ok).toBe(false)
    if (config.ok) return
    expect(config.reason).toContain('switched off')
  })

  it('refuses a provider nobody wrote', () => {
    // A typo in the environment must not quietly turn the model path off, or
    // on, without anybody noticing.
    const config = readLlmConfig({ BOT_BOSS_LLM_PROVIDER: 'openai' })

    expect(config.ok).toBe(false)
    if (config.ok) return
    expect(config.reason).toContain('openai')
  })

  it('refuses a named provider with no key', () => {
    const config = readLlmConfig({ BOT_BOSS_LLM_PROVIDER: 'anthropic' })

    expect(config.ok).toBe(false)
    if (config.ok) return
    expect(config.reason).toContain('ANTHROPIC_API_KEY')
  })
})

describe('the adapter', () => {
  it('answers with the value the schema describes', async () => {
    const provider = providerWith(async () => messageResponse({ text: '{"answer":"42"}' }))

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.value).toEqual({ answer: '42' })
    expect(outcome.model).toBe('claude-opus-5-5')
    expect(outcome.usage).toEqual({ inputTokens: 11, outputTokens: 22 })
  })

  it('enforces the schema — an answer that does not fit is malformed', async () => {
    const provider = providerWith(async () => messageResponse({ text: '{"answer": 42}' }))

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('MALFORMED')
  })

  it('names a refused key', async () => {
    const provider = providerWith(
      async () => new Response('{"error":{"type":"authentication_error"}}', { status: 401 }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('AUTH')
  })

  it('names a rate limit', async () => {
    const provider = providerWith(
      async () => new Response('{"error":{"type":"rate_limit_error"}}', { status: 429 }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('RATE_LIMITED')
  })

  it('names a timeout', async () => {
    const provider = providerWith(async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    })

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('TIMEOUT')
  })

  it('names a network that is not there', async () => {
    const provider = providerWith(async () => {
      throw new TypeError('fetch failed')
    })

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NETWORK')
  })

  it('names a refusal', async () => {
    const provider = providerWith(async () => messageResponse({ stop_reason: 'refusal' }))

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('REFUSED')
  })

  it('names an answer that was cut off', async () => {
    const provider = providerWith(async () => messageResponse({ stop_reason: 'max_tokens' }))

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('MALFORMED')
  })

  it('names an answer that carries nothing to read', async () => {
    // The API answered, and the answer had no text in it. There is nothing
    // to parse and nothing to hand on — and no error either, because there
    // was nothing to fail at. Handing on `null` as if it were the answer
    // would put an empty plan in front of a person.
    const provider = providerWith(async () => emptyMessageResponse())

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('MALFORMED')
  })
})

describe('the adapter never returns a credential in any error string', () => {
  it('scrubs the key it was given out of an error message', async () => {
    // The API's own errors carry the response body in their message, and a
    // proxy in front of the API is quite capable of echoing the request.
    // That is where a key would leak, so that is where the scrub has to be.
    const provider = providerWith(
      async () =>
        new Response(`{"error":{"message":"the key ${SECRET} was rejected"}}`, { status: 400 }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).not.toContain(SECRET)
    expect(outcome.reason).toContain('[redacted]')
  })

  it('scrubs a credential it has never seen, by its shape', async () => {
    const provider = providerWith(
      async () =>
        new Response('{"error":{"message":"upstream said: x-api-key: sk-ant-someone-elses-key-0000"}}', {
          status: 400,
        }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).not.toContain('sk-ant-someone-elses-key-0000')
    expect(outcome.reason).toContain('[redacted]')
  })

  it('scrubs a bearer token', async () => {
    const provider = providerWith(
      async () =>
        new Response('{"error":{"message":"the proxy said: Authorization: Bearer abcdef0123456789"}}', {
          status: 400,
        }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).not.toContain('abcdef0123456789')
  })

  it('scrubs a key that does not look like a key', async () => {
    // The shape rules cannot help here: this key is a word, not a key. What
    // catches it is that the adapter knows the secret it was given — and a
    // key that looks like nothing is still a key.
    const plainKey = 'proxy-token-987654'
    const provider = anthropicProvider({
      apiKey: plainKey,
      client: clientWith(
        async () =>
          new Response(`{"error":{"message":"the key ${plainKey} was rejected"}}`, {
            status: 400,
          }),
      ),
    })

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).not.toContain(plainKey)
    expect(outcome.reason).toContain('[redacted]')
  })

  it('scrubs a token out of the base URL it was given', async () => {
    // A proxy in front of the API may quote the token it was given without
    // the URL around it, and the message the provider returns is shown to a
    // person — so the token must not be in it. Only the base URL's own
    // query string knows what that token is.
    const baseUrl = 'http://127.0.0.1:1/v1?token=proxy-token-987654'
    const provider = anthropicProvider({
      apiKey: SECRET,
      baseUrl,
      client: clientWith(
        async () =>
          new Response('{"error":{"message":"upstream refused proxy-token-987654"}}', {
            status: 400,
          }),
      ),
    })

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).not.toContain('proxy-token-987654')
    expect(outcome.reason).toContain('[redacted]')
  })

  it('never puts the key into a successful answer either', async () => {
    // The model never sees the key, so an answer usually cannot carry it —
    // but the answer becomes a **plan**, and a plan's words go into the
    // browser and into the evidence. So the answer is scrubbed rather than
    // assumed: here the endpoint answers with the key inside it, and the
    // answer that comes back does not have it.
    const provider = providerWith(async () =>
      messageResponse({ text: JSON.stringify({ answer: `a plan with ${SECRET} in it` }) }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(JSON.stringify(outcome.value)).not.toContain(SECRET)
    expect(outcome.value.answer).toContain('[redacted]')
  })

  it('scrubs a credential out of an answer it has never seen, by its shape', async () => {
    // The key the adapter knows is one secret; a proxy's token or another
    // provider's key is another. The shapes catch those.
    const provider = providerWith(async () =>
      messageResponse({
        text: JSON.stringify({ answer: 'the page said x-api-key: sk-ant-someone-elses-key-0000' }),
      }),
    )

    const outcome = await provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(JSON.stringify(outcome.value)).not.toContain('sk-ant-someone-elses-key-0000')
  })
})
