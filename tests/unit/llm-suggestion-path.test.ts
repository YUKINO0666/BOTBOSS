import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { SuggestionEvidence } from '@/domain/exploration/suggestion-source'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { anthropicProvider } from '@/llm/anthropic'
import { modelSuggestions } from '@/llm/model-suggestions'
import { ArenaSuggestions } from '@/runner/orchestrator/arena-suggestions'
import { clearRunRecords, recordRun } from '@/runner/orchestrator/run-records'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The model suggestion path, over a real socket.
 *
 * The same shape as `tests/unit/llm-model-path.test.ts`: the **real** SDK, the
 * **real** client and the **real** HTTP, with only the endpoint faked. The
 * fake answers with the shape the API answers with, so what the SDK parses is
 * what it would parse from the API.
 *
 * **No key, no money.** The key here is a string that looks like one, and the
 * endpoint is on this machine.
 *
 * What this file is about is the three things the model path has to get right
 * on its own:
 *
 * 1. **The prompt is the evidence, not the answer.** The model is shown the
 *    brief, the run's own words and the target's real pages — and neither the
 *    defect ids nor the Thai hint, because a proposer handed the answer would
 *    not be looking for anything (D-023 rule 3, D-046).
 * 2. **An unusable answer is asked for once more**, with the complaint in the
 *    prompt; a timeout or a rate limit is **not** retried.
 * 3. **There is no fallback.** A model path that cannot produce a suggestion
 *    refuses, and it does not produce the scripted ones and call itself `llm`
 *    (rule 8).
 */

/** A key that must never travel into a prompt. */
const SECRET = 'sk-ant-suggestion-0123456789abcdef'

/** The suggestion the fake model writes — a good one. */
const GOOD_SUGGESTION = {
  suggestions: [
    {
      origin: 'explorer',
      title: 'The shipping line must be zero over ฿2,000',
      why: 'the run compared the total with the lines above it; the shipping line itself was never asked about',
      ambiguous: false,
      steps: [
        { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'open the shop', risk: 'read' },
        {
          type: 'read_text',
          selector: 'tr:has-text("Shipping") td.num',
          why: 'read the shipping line the summary prints',
          risk: 'read',
        },
      ],
      checks: [{ kind: 'element_present', step: 1 }],
    },
  ],
}

/**
 * A suggestion the mapping must refuse: a `click` that carries a `url`.
 *
 * The field belongs to `navigate`, not to `click`.
 */
const BAD_SUGGESTION = {
  suggestions: [
    {
      origin: 'chaos',
      title: 'A control the shop does not have',
      why: 'the run never asked for a control that is not there',
      ambiguous: false,
      steps: [
        {
          type: 'click',
          selector: 'form[action="/cart/add"] button',
          url: 'http://127.0.0.1:3101/cart',
          why: 'ask the shop for the control that adds a product',
          risk: 'write',
        },
      ],
      checks: [{ kind: 'element_present', step: 0 }],
    },
  ],
}

/** A suggestion that leaves the target — refused on the far side, not here. */
const OUT_OF_SCOPE_SUGGESTION = {
  suggestions: [
    {
      origin: 'explorer',
      title: 'Look somewhere else entirely',
      why: 'the run never looked anywhere else',
      ambiguous: false,
      steps: [
        { type: 'navigate', url: 'http://example.com/', why: 'look elsewhere', risk: 'read' },
      ],
      checks: [{ kind: 'url_is', step: 0, url: 'http://example.com/' }],
    },
  ],
}

/** What the fake was asked. */
type Asked = { path: string; body: string; authorization: string | undefined }

const asked: Asked[] = []

/** The answers the fake gives, in order. The last one repeats. */
type Answer = { text: string } | { status: number }

let answers: Answer[] = []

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

    const answer = answers.length > 1 ? (answers.shift() as Answer) : (answers[0] ?? { text: '{}' })

    if ('status' in answer) {
      response.writeHead(answer.status, { 'content-type': 'application/json' })
      response.end(
        JSON.stringify({
          type: 'error',
          error: { type: 'rate_limit_error', message: 'the model is busy' },
        }),
      )
      return
    }

    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(
      JSON.stringify({
        id: 'msg_fake',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: answer.text }],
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
  answers = [{ text: JSON.stringify(GOOD_SUGGESTION) }]
  // The run records live in the process, and a record that outlives its test
  // is a record a later test could ask about by accident.
  clearRunRecords()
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

/** What the run saw. */
const evidence: SuggestionEvidence = {
  missionId: 'm1-price-check',
  checks: [
    {
      kind: 'amounts_match',
      says: 'the total equals the sum of the lines above it',
      verdict: 'fail',
      reason: 'the total printed 823.90 and the lines above it add up to 873.90',
    },
  ],
  stop: { reason: 'plan_complete', detail: 'the plan finished' },
  actionsUsed: 11,
  maxActions: 30,
  visited: ['http://127.0.0.1:3101/'],
}

/** A source whose model is the fake endpoint. */
function source() {
  return modelSuggestions({
    provider: anthropicProvider({ apiKey: SECRET, baseUrl, maxRetries: 0 }),
    readPages,
  })
}

/** What the fake was sent, as the prompt the model saw. */
function promptOf(index: number): string {
  const body = asked[index]?.body ?? ''
  return JSON.stringify(JSON.parse(body))
}

describe('the model suggestion path, over a real socket', () => {
  it('produces a suggestion, and says where it came from', async () => {
    const outcome = await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.suggestions).toHaveLength(1)
    expect(outcome.suggestions[0]?.title).toBe('The shipping line must be zero over ฿2,000')
    expect(outcome.suggestions[0]?.steps).toHaveLength(2)
    expect(outcome.suggestions[0]?.checks).toHaveLength(1)
  })

  it('really asked the endpoint, and put the key in a header rather than in the prompt', async () => {
    await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(asked).toHaveLength(1)
    expect(asked[0]?.path).toBe('/v1/messages')
    expect(asked[0]?.authorization).toBe(`Bearer ${SECRET}`)
    expect(asked[0]?.body).not.toContain(SECRET)
    expect(promptOf(0)).not.toContain(SECRET)
  })

  it('shows the model the brief, the run’s evidence and the pages', async () => {
    await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    const prompt = promptOf(0)

    // The brief.
    expect(prompt).toContain('Add two products to the cart')
    // The run's own words — what it checked and what came of it.
    expect(prompt).toContain('the total equals the sum of the lines above it')
    expect(prompt).toContain('the total printed 823.90')
    // The page.
    expect(prompt).toContain('823.90')
    // And the bound: what the run has left.
    expect(prompt).toContain('a suggestion may use at most 19 actions')
  })

  it('shows the model neither the defect ids nor the Thai hint', async () => {
    await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    const prompt = promptOf(0)

    expect(prompt).not.toContain('cart-total-omits-shipping')
    expect(prompt).not.toContain('ลองเลือกสินค้าที่ทำให้ยอดรวมต่ำกว่า')
  })

  it('asks once more when the answer cannot be used, and says what was wrong', async () => {
    answers = [{ text: JSON.stringify(BAD_SUGGESTION) }, { text: JSON.stringify(GOOD_SUGGESTION) }]

    const outcome = await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(outcome.ok).toBe(true)
    expect(asked).toHaveLength(2)
    expect(promptOf(1)).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(promptOf(1)).toContain('which that action does not have')
  })

  it('refuses a second answer that cannot be used, and says why', async () => {
    answers = [{ text: JSON.stringify(BAD_SUGGESTION) }]

    const outcome = await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_SUGGESTION')
    expect(outcome.reason).toContain('which that action does not have')
  })

  it('does not retry a rate limit', async () => {
    answers = [{ status: 429 }]

    const outcome = await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(asked).toHaveLength(1)
  })

  it('refuses when the pages could not be read, rather than guessing', async () => {
    const unreachable = modelSuggestions({
      provider: anthropicProvider({ apiKey: SECRET, baseUrl, maxRetries: 0 }),
      readPages: async () => ({
        pages: [],
        refused: [{ url: 'http://127.0.0.1:3101/', reason: 'the host could not be resolved' }],
      }),
    })

    const outcome = await unreachable.suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('TARGET_UNREACHABLE')
    // It never asked the model: a suggestion written from the brief alone
    // would carry selectors nobody has ever seen.
    expect(asked).toHaveLength(0)
  })

  it('refuses a mission it does not know, and does not ask the model', async () => {
    const outcome = await source().suggest({
      missionId: 'm1-not-a-mission',
      target: DEMO_TARGET,
      evidence: { ...evidence, missionId: 'm1-not-a-mission' },
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_SUGGESTION')
    expect(asked).toHaveLength(0)
  })

  it('falls back on nothing: a model that cannot answer produces no suggestion at all', async () => {
    answers = [{ status: 500 }]

    const outcome = await source().suggest({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      evidence,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    // The scripted suggestions exist for this very mission, and the model path
    // does not reach for them: rule 8 says a label that can lie is worse than
    // no label.
    expect(outcome.code).toBe('NO_MODEL')
  })
})

describe('the arena judges the model’s suggestion again', () => {
  /** A run, as the orchestrator would have returned it. */
  function fakeRun(): OrchestratedRun {
    return {
      runId: 'run-1',
      missionId: 'm1-price-check',
      targetUrl: 'http://127.0.0.1:3101',
      startedAt: 1_700_000_000_000,
      plannerMode: 'llm',
      budget: DEFAULT_RUN_BUDGET,
      status: 'verifying',
      stop: { reason: 'plan_complete', detail: 'the plan finished' },
      outcomes: [],
      actionsUsed: 11,
      elapsedMs: 42,
      evidence: {
        plan: { saved: true, path: 'storage/runs/x/plan.json' },
        verification: { saved: true, path: 'storage/runs/x/verification.json' },
        logged: 11,
        refused: 0,
        items: [],
      },
      cleanup: { failures: [] },
    }
  }

  it('refuses a suggestion that leaves the target, and says why', async () => {
    answers = [{ text: JSON.stringify(OUT_OF_SCOPE_SUGGESTION) }]

    const arena = new ArenaSuggestions({ target: DEMO_TARGET, source: source() })
    recordRun(fakeRun(), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.suggestions).toHaveLength(0)
    expect(outcome.refused[0]?.code).toBe('OUT_OF_SCOPE')
    expect(outcome.refused[0]?.reason).toContain('example.com')
  })

  it('shows a suggestion the model wrote as one a person may approve', async () => {
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, source: source() })
    recordRun(fakeRun(), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.suggestions).toHaveLength(1)
    expect(outcome.suggestions[0]?.confirmation).toBe('standard')
    expect(outcome.suggestions[0]?.readOnly).toBe(true)
    expect(outcome.suggestions[0]?.steps).toHaveLength(2)
  })
})
