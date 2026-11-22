import { describe, expect, it } from 'vitest'

import { modelPlanner } from '@/llm/model-planner'
import type { LlmProvider, LlmRequest } from '@/llm/provider'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The model planner (M3-T1).
 *
 * The planner is the half of the model path that knows what a question is
 * worth asking and what a refusal means. What is checked here:
 *
 * - the model is shown the **brief and the target's real pages**, and
 *   nothing else — in particular **not** the mission's defect ids, because a
 *   planner that was handed the defect would not be looking for anything;
 * - an answer that is not a plan is **asked for once more**, with the
 *   complaint in the prompt, and refused if the second answer is no better;
 * - a provider that cannot be reached is **not** retried, and the planner
 *   refuses rather than falling back to the scripted plan (rule 8).
 */

/** A page, as the reader would hand it over. */
const page = {
  url: 'http://127.0.0.1:3101/',
  status: 200,
  body: '<html><body><table><tr class="total"><td class="num">฿1,250.00</td></tr></table></body></html>',
  truncated: false,
}

/** A good answer. */
const goodAnswer = {
  steps: [
    { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start at the shop' },
    { type: 'read_text', selector: 'tr.total td.num', why: 'to read the total' },
  ],
  checks: [{ kind: 'text_contains', step: 1, text: '฿' }],
}

/** A provider that answers with a list of answers, in order. */
function providerAnswering(answers: readonly unknown[]): {
  provider: LlmProvider
  requests: LlmRequest<unknown>[]
} {
  const requests: LlmRequest<unknown>[] = []
  let call = 0

  const provider: LlmProvider = {
    name: 'fake',
    async complete<T>(request: LlmRequest<T>) {
      requests.push(request as LlmRequest<unknown>)
      const answer = answers[Math.min(call, answers.length - 1)]
      call += 1
      return {
        ok: true,
        value: answer as T,
        model: 'fake-model',
        usage: { inputTokens: 1, outputTokens: 1 },
      }
    },
  }

  return { provider, requests }
}

/** A provider that never answers. */
const failingProvider: LlmProvider = {
  name: 'failing',
  async complete() {
    return { ok: false as const, code: 'NETWORK' as const, reason: 'the provider is not there' }
  },
}

/** A reader with one page to show. */
const onePage = async () => ({ pages: [page], refused: [] })

describe('the model planner', () => {
  it('produces a plan, and says where it came from', async () => {
    const { provider } = providerAnswering([goodAnswer])
    const planner = modelPlanner({ provider, readPages: onePage })

    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.plan.steps).toHaveLength(2)
    expect(outcome.plan.checks).toHaveLength(1)
  })

  it('shows the model the brief and the pages', async () => {
    const { provider, requests } = providerAnswering([goodAnswer])
    const planner = modelPlanner({ provider, readPages: onePage })

    await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    const request = requests[0]
    expect(request?.user).toContain('The Price is Right')
    // The page's own markup is in the prompt, so the model can write
    // selectors that exist rather than guessing at them.
    expect(request?.user).toContain('class="total"')
    // The rules are in the system prompt; the facts are in the user prompt.
    expect(request?.system).toContain('THE ACTIONS')
    expect(request?.system).toContain('read_text')
  })

  it('does not show the model which defect the mission hides', async () => {
    const { provider, requests } = providerAnswering([goodAnswer])
    const planner = modelPlanner({ provider, readPages: onePage })

    await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    const request = requests[0]
    expect(request?.user).not.toContain('cart-total-omits-shipping')
    expect(request?.user).not.toContain('vat-includes-shipping')
    // The hint is the player's, for after a failed attempt.
    expect(request?.user).not.toContain('ทดลอง')
  })

  it('writes a plan for the objective a person wrote (M11-T1)', async () => {
    const { provider, requests } = providerAnswering([goodAnswer])
    const planner = modelPlanner({
      provider,
      readPages: onePage,
      fingerprint: (value) => `digest-${value.length}`,
    })

    const outcome = await planner.plan({
      kind: 'objective',
      brief: {
        objective: 'the discount code is not applied to my basket',
        expectations: ['the discount shows on the basket'],
      },
      target: DEMO_TARGET,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')

    // **The person's own words are in the prompt** ✅ ✅ — and the plan says
    // what it is for ✅ ✅.
    const request = requests[0]
    expect(request?.user).toContain('the discount code is not applied to my basket')
    expect(request?.user).toContain('the discount shows on the basket')
    expect(outcome.plan.missionId.startsWith('objective:')).toBe(true)
  })

  it('shows the model no defect and no hint for an objective either', async () => {
    const { provider, requests } = providerAnswering([goodAnswer])
    const planner = modelPlanner({ provider, readPages: onePage })

    await planner.plan({
      kind: 'objective',
      brief: { objective: 'anything at all', expectations: [] },
      target: DEMO_TARGET,
    })

    const request = requests[0]
    expect(request?.user).not.toContain('cart-total-omits-shipping')
    expect(request?.user).not.toContain('ทดลอง')
  })

  it('asks once more when the answer is not a plan, and says what was wrong', async () => {
    const { provider, requests } = providerAnswering([
      { steps: [{ type: 'click', selector: 'button', url: 'http://127.0.0.1:3101/', why: 'x' }], checks: [] },
      goodAnswer,
    ])
    const planner = modelPlanner({ provider, readPages: onePage })

    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(true)
    expect(requests).toHaveLength(2)
    expect(requests[1]?.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(requests[1]?.user).toContain('url')
  })

  it('refuses when the second answer is no better', async () => {
    const { provider, requests } = providerAnswering([
      { steps: [{ type: 'click', selector: 'button', url: 'http://127.0.0.1:3101/', why: 'x' }], checks: [] },
    ])
    const planner = modelPlanner({ provider, readPages: onePage })

    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_PLAN')
    expect(requests).toHaveLength(2)
  })

  it('does not retry a provider that cannot be reached', async () => {
    let calls = 0
    const provider: LlmProvider = {
      name: 'failing',
      async complete() {
        calls += 1
        return { ok: false as const, code: 'NETWORK' as const, reason: 'the provider is not there' }
      },
    }
    const planner = modelPlanner({ provider, readPages: onePage })

    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(calls).toBe(1)
  })

  it('refuses a mission the catalogue does not have', async () => {
    const { provider, requests } = providerAnswering([goodAnswer])
    const planner = modelPlanner({ provider, readPages: onePage })

    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-not-a-mission', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(requests).toHaveLength(0)
  })

  it('refuses to write a plan when the target cannot be read', async () => {
    const { provider, requests } = providerAnswering([goodAnswer])
    const planner = modelPlanner({
      provider,
      readPages: async () => ({
        pages: [],
        refused: [{ url: 'http://127.0.0.1:3101/', reason: 'the host could not be resolved' }],
      }),
    })

    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('TARGET_UNREACHABLE')
    expect(outcome.reason).toContain('could not be resolved')
    expect(requests).toHaveLength(0)
  })

  it('never falls back to the scripted plan', async () => {
    const planner = modelPlanner({ provider: failingProvider, readPages: onePage })
    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
  })
})
