import { describe, expect, it } from 'vitest'

import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import { WORLD_COOKIE_NAME } from '@/domain/shop/world'
import { openShopWorld } from '@/runner/shop/open-world'

/**
 * Opening the shop's world (M9-T10).
 *
 * ## What is being held here
 *
 * The shop keeps its mutable state in a **world** per visitor, and the arena
 * names that world (D-079). But a name is only a name until the shop **has**
 * it: the store makes a world the first time it is asked for one by name, and
 * the only way to ask is to arrive carrying the cookie.
 *
 * So this is that arrival — and it has three guards:
 *
 * 1. **A name the shop would reject is refused before the socket.** The arena
 *    does not put a name in front of the shop that the shop will turn away.
 * 2. **The arrival carries the world's name**, and only the world's name: the
 *    world cookie and nothing else, so the shop's own session cookie is left
 *    alone.
 * 3. **A reason never carries the name.** The world's name is a **capability**
 *    — whoever holds it can read that shop's basket, its accounts and its
 *    orders — and a reason travels to a screen and to a log.
 *
 * ## Why the fetch is injected
 *
 * So the guard can be shown to fail without a network and without a port. The
 * stub answers whatever the test needs it to answer, and it is the stub that
 * sees what went out.
 */

/** A world's name: a uuid v4. */
const WORLD = '11111111-2222-4333-8444-555555555555'

/** What the stub saw. */
type Seen = { url: string; init: RequestInit | undefined }

/** A fetch that answers what the test tells it to answer. */
function aFetch(answer: { ok: boolean; status?: number }): {
  fetchImpl: typeof fetch
  seen: Seen[]
} {
  const seen: Seen[] = []
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), init })
    return new Response('ok', { status: answer.status ?? (answer.ok ? 200 : 500) })
  }) as unknown as typeof fetch
  return { fetchImpl, seen }
}

describe('opening the shop’s world', () => {
  it('refuses a name that is not a world’s name, and does not ask the shop', async () => {
    // "main" is a name a client could choose, and a name a client can choose
    // is a name a client can collide on.
    const { fetchImpl, seen } = aFetch({ ok: true })

    const outcome = await openShopWorld('main', { fetchImpl })

    expect(outcome.ok).toBe(false)
    expect(seen).toHaveLength(0)
  })

  it('arrives at the shop carrying the world’s cookie, and nothing else', async () => {
    const { fetchImpl, seen } = aFetch({ ok: true })

    const outcome = await openShopWorld(WORLD, { fetchImpl })

    expect(outcome.ok).toBe(true)
    expect(seen).toHaveLength(1)

    // The shop's own origin — the runner does not choose the address.
    expect(seen[0]?.url).toBe(DEMO_ORIGIN)

    // The world's cookie, and the world's cookie alone.
    const headers = new Headers(seen[0]?.init?.headers)
    expect(headers.get('cookie')).toBe(`${WORLD_COOKIE_NAME}=${WORLD}`)

    // A world is not a cacheable thing: the shop must stand in the world it
    // was asked for, and not in the answer it gave last time.
    expect(seen[0]?.init?.cache).toBe('no-store')
  })

  it('refuses a shop that does not answer, and says the status', async () => {
    const { fetchImpl } = aFetch({ ok: false, status: 503 })

    const outcome = await openShopWorld(WORLD, { fetchImpl })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toContain('503')
  })

  it('refuses a shop that cannot be reached, without the name in the reason', async () => {
    const failing = (async () => {
      throw new Error('the socket is closed')
    }) as unknown as typeof fetch

    const outcome = await openShopWorld(WORLD, { fetchImpl: failing })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    // **The reason carries no name.** The world's name is a capability.
    expect(outcome.reason).not.toContain(WORLD)
    expect(outcome.reason).toBe('the demo store did not answer')
  })
})
