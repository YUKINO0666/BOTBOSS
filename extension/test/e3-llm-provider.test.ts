import { createServer, type Server } from 'node:http'

import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { chooseModel } from '../src/core/planning/llm-provider'

/**
 * The extension's model path (E3-T1, D-069 §7).
 *
 * > The extension's suite gains the adapter's own tests: the schema travels
 * > with the request, the failures are named, and the credential never travels
 * > back out (`redactAnswer` over the answer's whole shape) — the arena's M3
 * > guards, **proved again on the extension's side**.
 *
 * **Over a real socket.** The fake endpoint is a `node:http` server on the
 * loopback, and the provider talks to it through the SDK's own client — so
 * what crosses the wire is what the SDK would send, over a socket, and what
 * comes back is what it would parse. A test that replaced the client's
 * `fetch` would prove the adapter's own logic; this one proves the **path**,
 * which is the part the extension owns.
 *
 * **No key is spent and none is needed.** The key in this file is one this
 * test invented, and the endpoint is this machine.
 */

/** A key that must never survive a trip out. */
const SECRET = 'sk-ant-extension-test-0123456789abcdef'

/**
 * A key that wears **no** credential's shape.
 *
 * `sk-ant-…` is caught by the scrubber's *patterns*; a key from another
 * provider is not, and the only thing that can catch it is the scrubber
 * **knowing the secret it was given**. Both paths are the same promise, so
 * both are proved — and a suite where every secret wears a shape proves only
 * one of them (this is the finding the arena's own M3 audit recorded: *every
 * test secret also matched the shape rules*).
 */
const PLAIN_SECRET = 'extension-proxy-token-9f3a2c'

/** The schema the adapter is asked to answer with. */
const AnswerSchema = z.object({ answer: z.string() })

/** One request the endpoint received. */
type Received = {
  readonly url: string
  readonly body: string
  readonly headers: Readonly<Record<string, string | undefined>>
}

/** What the endpoint answers with. */
type Reply = { readonly status: number; readonly body: string }

/** A message the API would answer with. */
function messageResponse(body: {
  text?: string
  stop_reason?: string
}): string {
  return JSON.stringify({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [{ type: 'text', text: body.text ?? '{"answer":"ok"}' }],
    stop_reason: body.stop_reason ?? 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 11, output_tokens: 22 },
  })
}

/** The endpoints this file opened. */
const open: Server[] = []

afterEach(async () => {
  while (open.length > 0) {
    const server = open.pop()
    if (server === undefined) continue
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

/**
 * A fake endpoint on the loopback.
 *
 * It answers **every** path, because the SDK appends `/v1/messages` to the
 * base URL and the extension has no business knowing that.
 */
async function fakeEndpoint(
  reply: (received: Received) => Reply,
): Promise<{ readonly baseUrl: string; readonly received: Received[] }> {
  const received: Received[] = []

  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
    })
    request.on('end', () => {
      const entry: Received = {
        url: request.url ?? '',
        body,
        headers: request.headers as Record<string, string | undefined>,
      }
      received.push(entry)
      const answer = reply(entry)
      response.writeHead(answer.status, { 'content-type': 'application/json' })
      response.end(answer.body)
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  open.push(server)

  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return { baseUrl: `http://127.0.0.1:${port}`, received }
}

/** The environment a test hands to the chooser. */
function environment(baseUrl: string): Record<string, string> {
  return {
    ANTHROPIC_API_KEY: SECRET,
    ANTHROPIC_BASE_URL: baseUrl,
    BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
  }
}

describe('choosing the model, out of the environment', () => {
  it('has none when there is no key', () => {
    const choice = chooseModel({})

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('NO_PROVIDER')
    expect(choice.reason).toContain('no API key')
  })

  it('can be switched off, whatever else is set', () => {
    const choice = chooseModel({
      BOT_BOSS_LLM_PROVIDER: 'none',
      ANTHROPIC_API_KEY: SECRET,
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.reason).toContain('switched off')
  })

  it('refuses a provider nobody wrote', () => {
    // A typo must not quietly turn the model path off, or on, without
    // anybody noticing.
    const choice = chooseModel({ BOT_BOSS_LLM_PROVIDER: 'openai' })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.reason).toContain('openai')
  })

  it('refuses a named provider with no key', () => {
    const choice = chooseModel({ BOT_BOSS_LLM_PROVIDER: 'anthropic' })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.reason).toContain('ANTHROPIC_API_KEY')
  })

  it('never falls back to the scripted plan when there is no model', () => {
    // The whole point of the refusal: a caller that wanted the scripted plan
    // has to ask for it. A label that can lie is worse than no label.
    const choice = chooseModel({})

    expect('provider' in choice).toBe(false)
    expect('plan' in choice).toBe(false)
  })
})

describe('the credential never travels back out', () => {
  it('is not on the thing the chooser hands back', () => {
    const choice = chooseModel({ ANTHROPIC_API_KEY: SECRET })

    expect(choice.ok).toBe(true)
    // The provider is a function and an object; what is serialisable of it
    // is its name — and that is all a caller can read.
    expect(JSON.stringify(choice)).not.toContain(SECRET)
  })

  it('is not in the reason a refusal gives', () => {
    // The environment is the one place a credential can hide in plain sight:
    // a key typed into the provider's name by mistake would be quoted back
    // verbatim.
    const choice = chooseModel({ BOT_BOSS_LLM_PROVIDER: SECRET })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.reason).not.toContain(SECRET)
    expect(choice.reason).toContain('[redacted]')
  })

  it('is not in the message a failure gives', async () => {
    const endpoint = await fakeEndpoint(() => ({
      status: 400,
      body: JSON.stringify({ error: { message: `the key ${SECRET} was rejected` } }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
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

  it('is not in the message a failure gives, even when it wears no shape', async () => {
    // **The shape rules cannot catch this one.** A key that looks like a key
    // is caught by its shape; a key from another provider is not, and only the
    // scrubber's *knowledge* of the secret it was given can catch it.
    const endpoint = await fakeEndpoint(() => ({
      status: 400,
      body: JSON.stringify({ error: { message: `the key ${PLAIN_SECRET} was rejected` } }),
    }))

    const choice = chooseModel({
      ANTHROPIC_API_KEY: PLAIN_SECRET,
      ANTHROPIC_BASE_URL: endpoint.baseUrl,
      BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
    })
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).not.toContain(PLAIN_SECRET)
    expect(outcome.reason).toContain('[redacted]')
  })

  it('is not in the answer a model gives back', async () => {
    // The answer becomes a plan, and a plan's words go into the browser and
    // into the evidence — so a credential the model copied off a page must
    // not travel any further than this.
    const endpoint = await fakeEndpoint(() => ({
      status: 200,
      body: messageResponse({ text: JSON.stringify({ answer: `the key is ${SECRET}` }) }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.value.answer).not.toContain(SECRET)
    expect(outcome.value.answer).toContain('[redacted]')
  })
})

describe('the schema travels with the request', () => {
  it('is on the wire, in the shape the API is told to answer with', async () => {
    const endpoint = await fakeEndpoint(() => ({ status: 200, body: messageResponse({}) }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(endpoint.received).toHaveLength(1)
    const sent = JSON.parse(endpoint.received[0]?.body ?? '{}') as {
      model?: string
      output_config?: { format?: { type?: string; schema?: { properties?: unknown } } }
    }
    expect(sent.output_config?.format?.type).toBe('json_schema')
    expect(sent.output_config?.format?.schema?.properties).toMatchObject({
      answer: { type: 'string' },
    })
  })

  it('scrubs a key that came from the SDK\'s other name', () => {
    // **The reason goes to a person** (D-180) — so a key that came from
    // `ANTHROPIC_AUTH_TOKEN` must be scrubbed as thoroughly as one that came
    // from the project's own name ✅ ✅ — and the way it leaks is **a key
    // typed into the provider's name by mistake** ✅ ✅ ⇒ ⇒ ⇒ which the
    // reason would otherwise quote back verbatim ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the
    // scrubber is given **the key the reader found** ✅ ✅ ⇒ ⇒ ⇒ ⇒ so the
    // name it was found under does not matter ✅ ✅.
    // **A secret that wears no shape** — the arena learned this the hard way
    // (D-047): a test secret that wears the `sk-ant-…` shape is caught by
    // the shape rules, so the test cannot tell whether the *known secret*
    // rule worked ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the rule it is testing is the one that
    // knows **the secret it was given** ✅ ✅.
    const secret = 'the-other-name-of-the-key-42'
    const choice = chooseModel({
      BOT_BOSS_LLM_PROVIDER: secret,
      ANTHROPIC_AUTH_TOKEN: secret,
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.reason).not.toContain(secret)
    expect(choice.reason).toContain('[redacted]')
  })

  it('takes the model from the environment', async () => {
    const endpoint = await fakeEndpoint(() => ({ status: 200, body: messageResponse({}) }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    const sent = JSON.parse(endpoint.received[0]?.body ?? '{}') as { model?: string }
    expect(sent.model).toBe('claude-sonnet-5-5')
  })

  it('is enforced on the way back — an answer that does not fit is malformed', async () => {
    const endpoint = await fakeEndpoint(() => ({
      status: 200,
      body: messageResponse({ text: '{"answer": 42}' }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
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

describe('the failures are named', () => {
  it('names a refused key', async () => {
    const endpoint = await fakeEndpoint(() => ({
      status: 401,
      body: JSON.stringify({ error: { type: 'authentication_error' } }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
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
    const endpoint = await fakeEndpoint(() => ({
      status: 429,
      body: JSON.stringify({ error: { type: 'rate_limit_error' } }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('RATE_LIMITED')
  })

  it('names a refusal', async () => {
    const endpoint = await fakeEndpoint(() => ({
      status: 200,
      body: messageResponse({ stop_reason: 'refusal' }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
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
    const endpoint = await fakeEndpoint(() => ({
      status: 200,
      body: messageResponse({ stop_reason: 'max_tokens' }),
    }))

    const choice = chooseModel(environment(endpoint.baseUrl))
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('MALFORMED')
  })

  it('names a network that is not there', async () => {
    // Nothing is listening on this port: the connection is refused, and that
    // is the network's failure, not the model's.
    const choice = chooseModel({
      ANTHROPIC_API_KEY: SECRET,
      ANTHROPIC_BASE_URL: 'http://127.0.0.1:1',
    })
    expect(choice.ok).toBe(true)
    if (!choice.ok) return

    const outcome = await choice.provider.complete({
      system: 's',
      user: 'u',
      maxTokens: 1000,
      schema: AnswerSchema,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NETWORK')
  })
})
