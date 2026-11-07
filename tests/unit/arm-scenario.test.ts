import { describe, expect, it } from 'vitest'

import { DEFAULT_SCENARIO_RULES, type ShopScenario } from '@/domain/rogue/scenario'
import { armDemoScenario } from '@/runner/shop/arm-scenario'

/**
 * The arena's way through the shop's door (M9-T3).
 *
 * The door itself is proved by the store's own suite
 * (`tests/unit/demo-scenario.test.ts`) — it answers only to the arena, it
 * refuses a scenario it cannot check, and it arms a shop. This file is the
 * **other** half: the arena's adapter, and the four things it must not do.
 *
 * 1. **Never send a scenario the arena cannot vouch for.** The arena checks
 *    the scenario itself before the socket, so a broken scenario never
 *    reaches the shop — and the shop never has to be the one that catches it.
 * 2. **Never go anywhere but the shop's own door**, and never without the
 *    header the door asks for. A request that left the header off would be a
 *    request the shop refuses — and a request that went elsewhere would be a
 *    request the arena cannot account for.
 * 3. **Never throw.** A shop that will not arm is a **reason**, and the run
 *    that was about to start is refused with it.
 * 4. **Never carry the world's name in a reason.** The name is a capability,
 *    and a reason travels to a screen and to a log.
 *
 * The fetch is injected, exactly as `src/runner/target/target-pages.ts` does
 * it, so the test needs no network and no port.
 */

/** A scenario the arena accepts. */
const SCENARIO: ShopScenario = {
  products: [
    {
      id: 'level-blend',
      name: 'Level Blend',
      nameTh: 'เบลนด์ด่านนี้',
      category: 'blend',
      origin: 'Chiang Mai, Thailand',
      originTh: 'เชียงใหม่ ประเทศไทย',
      notes: 'Cocoa, hazelnut.',
      notesTh: 'โกโก้ วอลนัต',
      roastDate: '2026-03-10',
      prices: { 250: 420 },
      stock: 4,
    },
  ],
  rules: DEFAULT_SCENARIO_RULES,
  armedFaults: ['cart-total-omits-shipping'],
}

/** What a fetch was asked to do. */
type Call = { url: string; init: RequestInit | undefined }

/** A fetch that records the call and answers with the given response. */
function recorder(response: Response | (() => Promise<Response>)) {
  const calls: Call[] = []
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    return typeof response === 'function' ? await response() : response
  }) as typeof fetch
  return { calls, fetchImpl }
}

describe('arming the shop', () => {
  it('goes to the shop’s own door, with the header the door asks for', async () => {
    const { calls, fetchImpl } = recorder(new Response('{"ok":true}', { status: 200 }))

    const answer = await armDemoScenario(SCENARIO, { fetchImpl })

    expect(answer.ok).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('http://127.0.0.1:3101/__test__/scenario')
    expect(calls[0]!.init?.method).toBe('POST')

    const headers = calls[0]!.init?.headers as Record<string, string>
    // The door answers only to this header (D-024): a cross-origin form post
    // cannot set it, and a cross-origin fetch cannot send it without a
    // preflight the store never answers.
    expect(headers['X-Demo-Reset']).toBe('1')
    expect(headers['content-type']).toContain('application/json')
  })

  it('carries the scenario, and the world when it is told one', async () => {
    const { calls, fetchImpl } = recorder(new Response('{"ok":true}', { status: 200 }))

    await armDemoScenario(SCENARIO, { fetchImpl })
    const body = JSON.parse(String(calls[0]!.init?.body)) as {
      scenario: ShopScenario
      worldId?: string
    }
    expect(body.scenario.armedFaults).toEqual(['cart-total-omits-shipping'])
    expect(body.worldId).toBeUndefined()

    await armDemoScenario(SCENARIO, { worldId: 'world-123', fetchImpl })
    const second = JSON.parse(String(calls[1]!.init?.body)) as { worldId?: string }
    expect(second.worldId).toBe('world-123')
  })

  it('never sends a scenario the arena cannot vouch for', async () => {
    const { calls, fetchImpl } = recorder(new Response('{"ok":true}', { status: 200 }))

    // A price that is not a whole number of baht.
    const broken = structuredClone(SCENARIO) as ShopScenario
    broken.products[0]!.prices['250'] = 42.5

    const answer = await armDemoScenario(broken, { fetchImpl })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.reason).toContain('250')
    // **The socket was never touched.** The arena's own check comes first, so
    // a scenario it refuses never reaches the shop at all.
    expect(calls).toHaveLength(0)
  })

  it('turns a refusal into a reason, and never throws', async () => {
    const { fetchImpl } = recorder(
      new Response('{"ok":false,"reason":"that is not a fault this shop knows"}', { status: 400 }),
    )

    const answer = await armDemoScenario(SCENARIO, { fetchImpl })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.reason).toBe('that is not a fault this shop knows')
  })

  it('turns a shop that does not answer into a reason, and never throws', async () => {
    const { fetchImpl } = recorder(async () => {
      throw new Error('the socket is closed')
    })

    const answer = await armDemoScenario(SCENARIO, { fetchImpl })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.reason).toBe('the demo store did not answer')
    // The failure never carries the store's own words — a connection error
    // can quote the request, and the request can carry a world's name.
    expect(answer.reason).not.toContain('socket is closed')
  })

  it('never carries the world’s name in a reason', async () => {
    // A shop that echoed the name back would put a capability on a screen and
    // in a log. The arena does not have to trust the shop not to.
    const { fetchImpl } = recorder(
      new Response('{"ok":false,"reason":"world-123 is not a world I know"}', { status: 404 }),
    )

    const answer = await armDemoScenario(SCENARIO, { worldId: 'world-123', fetchImpl })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.reason).not.toContain('world-123')
    expect(answer.reason).toContain('404')
  })
})
