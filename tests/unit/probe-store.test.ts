import { beforeEach, describe, expect, it } from 'vitest'

import { isWorldName } from '@/domain/shop/world'
import { probeStore } from '@/runner/shop/probe-store'
import { clearWorlds, findProbeWorld } from '@/runner/orchestrator/shop-worlds'

/**
 * The arena's liveness probe (the Web World's question: *is the shop up?*).
 *
 * The probe lives in `src/runner/shop/probe-store.ts` and this file holds the
 * three things it must get right. Two of them are the reason the probe is
 * **not** a bare `fetch` in the page:
 *
 * 1. **It carries the world's cookie.** The store gives every visitor a world
 *    of its own, and a request without the world's cookie gets a **new** one
 *    (D-079). A probe with no cookie therefore mints a throwaway world on
 *    every page render, and the store drops the least recently used world when
 *    its bound is reached — which can be a real visitor's basket, silently
 *    gone. So the probe names **one** world and stands in it.
 * 2. **It asks the shop's real page.** A health endpoint would answer "the
 *    process is alive"; a broken front page would still answer 200. The
 *    Web World has to be able to say "the shop is up and broken", so the probe
 *    asks the page the browser will actually load.
 * 3. **It never throws.** A shop that does not answer is a **reason**, and the
 *    region draws it.
 *
 * The fetch is injected, exactly as `src/runner/shop/arm-scenario.ts` does it,
 * so the test needs no network and no port.
 */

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

/** The cookie a call carried, read out of the request's headers. */
function cookieOf(call: Call): string {
  const headers = call.init?.headers as Record<string, string> | undefined
  return headers?.['cookie'] ?? ''
}

describe('the liveness probe', () => {
  beforeEach(() => {
    // The world's registry lives on `globalThis`, so a test that leaves a
    // world behind would hand the next test somebody else's shop.
    clearWorlds()
  })

  it('asks the shop’s own front page — the page the browser will load', async () => {
    const { calls, fetchImpl } = recorder(new Response('<html></html>', { status: 200 }))

    const answer = await probeStore({ fetchImpl })

    expect(answer).toEqual({ up: true, status: 200 })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('http://127.0.0.1:3101')
  })

  it('carries the world’s cookie, and the name is a name a world may be called', async () => {
    const { calls, fetchImpl } = recorder(new Response('<html></html>', { status: 200 }))

    await probeStore({ fetchImpl })

    const cookie = cookieOf(calls[0]!)
    expect(cookie).toMatch(/^world=[0-9a-f-]+$/i)
    // The store accepts a **uuid v4** and nothing else: a name it refuses is
    // replaced, and the probe would be minting a world after all.
    const name = cookie.slice('world='.length)
    expect(isWorldName(name)).toBe(true)
  })

  it('stands in one world, not a new one on every render', async () => {
    const { calls, fetchImpl } = recorder(new Response('<html></html>', { status: 200 }))

    await probeStore({ fetchImpl })
    await probeStore({ fetchImpl })

    expect(calls).toHaveLength(2)
    // The same world both times: one world for the arena's process, not one
    // throwaway world per page render.
    expect(cookieOf(calls[0]!)).toBe(cookieOf(calls[1]!))
  })

  it('names the world once and keeps it', () => {
    const first = findProbeWorld(1_000)
    const second = findProbeWorld(2_000)

    expect(second).toBe(first)
    expect(isWorldName(first)).toBe(true)
  })

  it('reports a shop that is up and broken as broken', async () => {
    // The reason the probe asks the real page and not a health endpoint: a
    // broken front page is still a shop that must not be shown as a shop.
    const { fetchImpl } = recorder(new Response('boom', { status: 500 }))

    const answer = await probeStore({ fetchImpl })

    expect(answer).toEqual({ up: false, reason: 'bad-status', status: 500 })
  })

  it('turns a shop that does not answer into a reason, and never throws', async () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })
    const { fetchImpl } = recorder(async () => {
      throw refused
    })

    const answer = await probeStore({ fetchImpl })

    expect(answer).toEqual({ up: false, reason: 'refused' })
  })

  it('stands in the world it is told to stand in', async () => {
    const { calls, fetchImpl } = recorder(new Response('<html></html>', { status: 200 }))
    const worldId = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'

    await probeStore({ fetchImpl, worldId })

    expect(cookieOf(calls[0]!)).toBe(`world=${worldId}`)
  })
})
