import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { anthropicProvider } from '@/llm/anthropic'
import { modelPlanner } from '@/llm/model-planner'
import { ArenaSuggestions } from '@/runner/orchestrator/arena-suggestions'
import { ArenaRuns } from '@/runner/orchestrator/arena-runs'
import { DEMO_TARGET } from '@/runner/target/target-url'

import { createRunsHandler } from '../../src/app/api/runs/route'

/**
 * The model path, end to end, over a real socket.
 *
 * Every other test in this folder proves one seam: the adapter, the mapping,
 * the prompt, the scrubber. This one proves that the seams are **joined** —
 * that a request leaves the arena, crosses a socket, comes back as an answer,
 * and becomes a plan a person can approve.
 *
 * So the provider here is the **real** one — the real SDK, the real client, the
 * real HTTP — and the only thing faked is the endpoint it talks to. The fake
 * answers with the shape the API answers with (a message with one text block),
 * so what the SDK parses is what it would parse from the API.
 *
 * **No key, no money.** The key here is a string that looks like one, and the
 * endpoint is on this machine. Nothing in this file reaches the internet.
 *
 * The one thing this file cannot prove is that the **real API** answers the
 * way the fake does. That is written down as a limitation in the progress log,
 * and it is the reason the fake answers with the API's own message shape
 * rather than with something convenient.
 */

/** A key that must never travel into a prompt. */
const SECRET = 'sk-ant-integration-0123456789abcdef'

/** The plan the fake model writes — a good one, for the price mission. */
const GOOD_PLAN = {
  steps: [
    {
      type: 'navigate',
      url: 'http://127.0.0.1:3101/',
      why: 'open the shop',
      risk: 'read',
    },
    {
      type: 'read_text',
      selector: 'tr:has-text("Subtotal") td.num',
      why: 'read the subtotal the summary prints',
      risk: 'read',
    },
    {
      type: 'read_text',
      selector: 'tr.total td.num',
      why: 'read the total the summary prints',
      risk: 'read',
    },
  ],
  checks: [
    { kind: 'amounts_match', terms: [{ step: 1, sign: 1 }], total: 2, tolerance: 0.01 },
  ],
}

/**
 * A plan the mapping must refuse: a `click` that carries a `url`.
 *
 * The field belongs to `navigate`, not to `click`, and a step that mixes two
 * actions is not a step anybody can be shown and approve.
 */
const BAD_PLAN = {
  steps: [
    {
      type: 'click',
      selector: 'form[action="/cart/add"] button',
      url: 'http://127.0.0.1:3101/cart',
      why: 'put one product in the basket',
      risk: 'write',
    },
  ],
  checks: [],
}

/** What the fake was asked, and what it answered. */
type Asked = { path: string; body: string; authorization: string | undefined }

const asked: Asked[] = []

/** The answers the fake gives, in order. The last one repeats. */
let answers: string[] = []

/** The fake API. It answers `/v1/messages` the way the API does. */
const server = createServer((request: IncomingMessage, response: ServerResponse) => {
  const chunks: Buffer[] = []
  request.on('data', (chunk: Buffer) => chunks.push(chunk))
  request.on('end', () => {
    asked.push({
      path: request.url ?? '',
      body: Buffer.concat(chunks).toString('utf8'),
      authorization: request.headers.authorization,
    })

    const answer = answers.length > 1 ? (answers.shift() as string) : (answers[0] ?? '{}')

    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(
      JSON.stringify({
        id: 'msg_fake',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: answer }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1200, output_tokens: 340 },
      }),
    )
  })
})

let baseUrl = ''

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address() as AddressInfo
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  )
})

beforeEach(() => {
  asked.length = 0
  answers = [JSON.stringify(GOOD_PLAN)]
})

/** The one page the model is shown. The real read is tested in its own file. */
const pages = [
  {
    url: 'http://127.0.0.1:3101/',
    status: 200,
    body: '<html><body><h1>The shop</h1><table><tr class="total"><td>Total</td><td class="num">823.90</td></tr></table></body></html>',
    truncated: false,
  },
]

/** The pages, as the seam delivers them. */
const readPages = async () => ({ pages, refused: [] })

/** A planner whose model is the fake endpoint. */
function planner() {
  return modelPlanner({
    provider: anthropicProvider({ apiKey: SECRET, baseUrl, maxRetries: 0 }),
    readPages,
  })
}

/** What the fake was sent, as the prompt the model saw. */
function promptOf(index: number): string {
  const body = asked[index]?.body ?? ''
  return JSON.stringify(JSON.parse(body))
}

describe('the model path, over a real socket', () => {
  it('produces a plan, and says where the plan came from', async () => {
    const outcome = await planner().plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.plan.steps).toHaveLength(3)
    expect(outcome.plan.steps[0]?.action).toEqual({
      type: 'navigate',
      url: 'http://127.0.0.1:3101/',
    })
    expect(outcome.plan.checks).toHaveLength(1)
  })

  it('really asked the endpoint, and put the key in a header rather than in the prompt', async () => {
    await planner().plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(asked).toHaveLength(1)
    expect(asked[0]?.path).toBe('/v1/messages')

    // The SDK sends the key as a bearer token in a header. What matters is
    // that it is a **header**: a key in the body would be a key in the
    // model's context, and the model would put it in the plan it writes.
    expect(asked[0]?.authorization).toBe(`Bearer ${SECRET}`)
    expect(asked[0]?.body).not.toContain(SECRET)
  })

  it('shows the model the brief and the page, and not the answer', async () => {
    await planner().plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    const prompt = promptOf(0)

    // The brief, and the page it is about.
    expect(prompt).toContain('Add two products to the cart')
    expect(prompt).toContain('The shop')
    expect(prompt).toContain('823.90')

    // And not the answer: the defect's id and the Thai hint would make the
    // plan a lookup rather than a search.
    expect(prompt).not.toContain('cart-total-omits-shipping')
    expect(prompt).not.toContain('ลองเลือกสินค้าที่ทำให้ยอดรวมต่ำกว่า')
  })

  it('never puts the key into the prompt', async () => {
    await planner().plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(promptOf(0)).not.toContain(SECRET)
  })

  it('asks once more when the answer cannot be used, and says what was wrong', async () => {
    answers = [JSON.stringify(BAD_PLAN), JSON.stringify(GOOD_PLAN)]

    const outcome = await planner().plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(true)
    expect(asked).toHaveLength(2)
    expect(promptOf(1)).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(promptOf(1)).toContain('which that action does not have')
  })

  it('refuses a second answer that cannot be used, and says why', async () => {
    answers = [JSON.stringify(BAD_PLAN)]

    const outcome = await planner().plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_PLAN')
    expect(outcome.reason).toContain('which that action does not have')
  })

  it('shows the arena a plan that says it came from a model', async () => {
    const runs = new ArenaRuns({ target: DEMO_TARGET, planner: planner() })
    const suggestions = new ArenaSuggestions({ target: DEMO_TARGET })
    const handler = createRunsHandler(runs, suggestions)

    const response = await handler(
      new Request('http://localhost/api/runs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'http://127.0.0.1:3026',
          host: '127.0.0.1:3026',
        },
        body: JSON.stringify({ action: 'prepare', missionId: 'm1-price-check' }),
      }),
    )

    const body = (await response.json()) as {
      ok: boolean
      prepared?: { plannerMode: string; steps: unknown[] }
    }

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.prepared?.plannerMode).toBe('llm')
    expect(body.prepared?.steps).toHaveLength(3)
  })
})
