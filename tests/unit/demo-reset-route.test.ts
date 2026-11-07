import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import * as resetRoute from '../../src/app/api/demo/reset/route'
import { DEMO_ORIGIN } from '../../src/domain/targets/allowlist'
import { server, reset } from '../../demo/server.mjs'

/**
 * The reset route: the guards in front of it, and the call it makes.
 *
 * ## What this file is for
 *
 * `POST /api/demo/reset` is the one route in the arena that changes the state
 * of the system under test. It is also the only route a *person* can use to
 * change it — a browser run may never navigate to it. So its guards are worth
 * asserting one by one: each of them answers a different question, and a
 * guard that is never exercised is a guard nobody knows works.
 *
 * The three guards are:
 *
 *  - **method** — only POST exists; a GET must not be able to reset anything;
 *  - **origin** — the request must come from the arena's own page;
 *  - **host**  — the arena must be addressed as a local host.
 *
 * ## Why the store is stubbed here and exercised for real below
 *
 * The route talks to a fixed address (`DEMO_ORIGIN`), so a unit test cannot
 * point it at an ephemeral port. The fetch is therefore stubbed, and the stub
 * asserts *what the route asked the store to do* — the exact path and method —
 * rather than only what the route replied. The last block in this file then
 * proves, over real HTTP, that the endpoint the route calls really does clear
 * the store. Neither half is sufficient on its own: a stub cannot prove the
 * store clears, and the store cannot prove the route calls it.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'

/**
 * The URL Next.js puts on the request.
 *
 * Next builds it from the request path alone —
 * `new URL(req.url, 'http://localhost')` — so on a server started without a
 * configured hostname the request URL reads `http://localhost/api/demo/reset`:
 * no host, no port, and nothing the player ever typed.
 *
 * This test file used to fabricate `http://127.0.0.1:3025/...` instead, which
 * is a URL Next never produces. The route's origin check then passed here and
 * failed in the real application, where the button did nothing at all. The
 * constant below is the real shape, so the shape is what is tested.
 *
 * The arena now binds a hostname (D-025), and with one configured Next builds
 * the URL in full instead: `http://<hostname>:<port><path>`. Both shapes
 * occur, so both are tested — the route must not depend on either, because it
 * compares the `Origin` header with the `Host` header, and those are present
 * in both.
 */
const NEXT_REQUEST_URL = 'http://localhost/api/demo/reset'

/** The same route, with the arena's hostname configured (D-025). */
const NEXT_REQUEST_URL_WITH_HOST = 'http://127.0.0.1:3025/api/demo/reset'

/**
 * A request shaped the way a browser sends it.
 *
 * `origin: null` means "no Origin header at all" — which a browser always
 * sends for a same-origin POST, but which a hand-written request may omit.
 * The route must refuse that case rather than assume it is safe.
 */
function browserRequest(
  options: {
    url?: string
    origin?: string | null
    host?: string
    secFetchSite?: string
  } = {},
): Request {
  const headers = new Headers()
  if (options.origin !== null) headers.set('origin', options.origin ?? ARENA_ORIGIN)
  headers.set('host', options.host ?? '127.0.0.1:3025')
  if (options.secFetchSite) headers.set('sec-fetch-site', options.secFetchSite)

  return new Request(options.url ?? NEXT_REQUEST_URL, {
    method: 'POST',
    headers,
  })
}

/** A fetch stub that records what the route asked for. */
function stubStore(response: Response | Error): ReturnType<typeof vi.fn> {
  const mock = vi.fn(async () => {
    if (response instanceof Error) throw response
    return response
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('POST /api/demo/reset — who may reset the store', () => {
  it('resets the store for a request from the arena page', async () => {
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(browserRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ ok: true })
    expect(store).toHaveBeenCalledTimes(1)
  })

  it('works although Next.js reports the request URL as http://localhost', async () => {
    // The shape a real request has. Next builds the URL from the path alone, so
    // it reads `http://localhost/api/demo/reset` — no host, no port — while the
    // browser's `Origin` names the arena the player is actually on.
    //
    // A route that compares `Origin` against `request.url` refuses every real
    // request here, and a unit test would never have noticed: it used to
    // fabricate an absolute URL that Next never produces.
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const request = browserRequest()
    expect(request.url).toBe(NEXT_REQUEST_URL)
    expect(request.headers.get('origin')).toBe(ARENA_ORIGIN)

    const response = await resetRoute.POST(request)

    expect(response.status).toBe(200)
    expect(store).toHaveBeenCalledTimes(1)
  })

  it('works when Next.js reports the request URL in full', async () => {
    // The other shape, and the one the arena now produces: with a hostname
    // configured (D-025) Next builds `http://<hostname>:<port><path>`, so the
    // request URL carries the authority the browser connected to.
    //
    // The route must not care which of the two shapes it is handed. It
    // compares the `Origin` header with the `Host` header — both are there in
    // both shapes — and a route that started depending on `request.url` again
    // would break the moment the bind address changed.
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const request = browserRequest({ url: NEXT_REQUEST_URL_WITH_HOST })
    expect(request.url).toBe(NEXT_REQUEST_URL_WITH_HOST)

    const response = await resetRoute.POST(request)

    expect(response.status).toBe(200)
    expect(store).toHaveBeenCalledTimes(1)
  })

  it('asks the store to reset, and asks in the only way the store answers', async () => {
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    await resetRoute.POST(browserRequest())

    const [url, init] = store.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${DEMO_ORIGIN}/__test__/reset`)
    expect(init.method).toBe('POST')
  })

  it('asks the store with the header the store requires', async () => {
    // The store answers a reset only to the arena, so the route has to say so.
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    await resetRoute.POST(browserRequest())

    const [, init] = store.mock.calls[0] as [string, RequestInit]
    expect(new Headers(init.headers).get('x-demo-reset')).toBe('1')
  })

  it('accepts a request addressed to the machine by name', async () => {
    // "localhost" is this machine just as much as 127.0.0.1 is, and a
    // developer opening the arena by name should not be refused.
    stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(
      browserRequest({ origin: 'http://localhost:3025', host: 'localhost:3025' }),
    )

    expect(response.status).toBe(200)
  })

  it('refuses a request with no Origin header', async () => {
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(browserRequest({ origin: null }))
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
    // The store must not have been touched at all.
    expect(store).not.toHaveBeenCalled()
  })

  it('refuses a request that came from another site', async () => {
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(
      browserRequest({ origin: 'http://somewhere-else.example' }),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
    expect(store).not.toHaveBeenCalled()
  })

  it('refuses a request from the same host on a different port', async () => {
    // A different port is a different origin. The comparison is on the whole
    // authority — host *and* port — not on the host name alone.
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(
      browserRequest({ origin: 'http://127.0.0.1:9999' }),
    )

    expect(response.status).toBe(403)
    expect(store).not.toHaveBeenCalled()
  })

  it('refuses a request whose origin merely looks like this one', async () => {
    // `127.0.0.1.evil.example:3025` ends with the real authority, and a
    // prefix check would wave it through. The comparison is on the whole
    // authority as an exact string.
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(
      browserRequest({ origin: 'http://127.0.0.1.evil.example:3025' }),
    )

    expect(response.status).toBe(403)
    expect(store).not.toHaveBeenCalled()
  })

  it('refuses a cross-site request even when its Origin looks right', async () => {
    // Belt and braces: the browser tells us the request was cross-site, and a
    // request that crossed sites is not one this page made.
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(
      browserRequest({ secFetchSite: 'cross-site' }),
    )

    expect(response.status).toBe(403)
    expect(store).not.toHaveBeenCalled()
  })

  it('refuses a request addressed to somewhere that is not this machine', async () => {
    const store = stubStore(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const response = await resetRoute.POST(
      browserRequest({
        url: 'http://10.0.0.5:3025/api/demo/reset',
        origin: 'http://10.0.0.5:3025',
        host: '10.0.0.5:3025',
      }),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
    expect(store).not.toHaveBeenCalled()
  })

  it('exports no GET, so a link or a prefetch cannot reset anything', () => {
    const exported = resetRoute as unknown as Record<string, unknown>
    expect(exported.GET).toBeUndefined()
    expect(exported.PUT).toBeUndefined()
    expect(exported.DELETE).toBeUndefined()
    expect(typeof exported.POST).toBe('function')
  })
})

describe('POST /api/demo/reset — what happens when the store does not answer', () => {
  it('reports a store that is down as a store that is down', async () => {
    stubStore(new Error('connect ECONNREFUSED'))

    const response = await resetRoute.POST(browserRequest())
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body.ok).toBe(false)
    expect(body.reason).toBe('the demo store did not answer')
  })

  it('reports the store\'s own error status rather than hiding it', async () => {
    stubStore(new Response('boom', { status: 500 }))

    const response = await resetRoute.POST(browserRequest())
    const body = await response.json()

    expect(response.status).toBe(502)
    expect(body.reason).toBe('the demo store answered 500')
  })

  it('never claims a reset that did not happen', async () => {
    stubStore(new Error('connect ECONNREFUSED'))

    const body = await (await resetRoute.POST(browserRequest())).json()

    expect(body.ok).not.toBe(true)
  })
})

describe('the store endpoint the route calls', () => {
  /** @type {string} */
  let base = ''

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (address === null || typeof address === 'string') throw new Error('server did not bind')
    base = `http://127.0.0.1:${address.port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
  })

  beforeEach(() => reset())

  /** The header the store requires before it will reset anything. */
  const ARENA_HEADER = { 'x-demo-reset': '1' }

  /**
   * A client that keeps its cookies, so every call is made in the same world.
   *
   * The store gives each visitor a world and names it with a cookie (D-079).
   * A bare `fetch` with no jar is a *new* visitor every time, so the item it
   * put in the basket would sit in a world the next call never stands in — and
   * the test would be measuring the world's existence rather than the reset.
   */
  function createClient() {
    const jar = new Map<string, string>()
    return {
      async fetch(path: string, init: RequestInit = {}): Promise<Response> {
        const headers = new Headers(init.headers)
        if (jar.size > 0) {
          headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '))
        }
        const response = await fetch(`${base}${path}`, { ...init, headers, redirect: 'manual' })
        for (const cookie of response.headers.getSetCookie()) {
          const [pair] = cookie.split(';')
          const eq = pair?.indexOf('=') ?? -1
          if (eq > 0) jar.set(pair!.slice(0, eq), pair!.slice(eq + 1))
        }
        return response
      },
    }
  }

  const ADD_TO_CART = {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ productId: 'doi-tang-kolo', weightGrams: '250' }).toString(),
    redirect: 'manual',
  } as const

  it('really clears the cart, over real HTTP', async () => {
    reset()
    const client = createClient()

    await client.fetch('/cart/add', ADD_TO_CART)
    expect(await (await client.fetch('/cart')).text()).toContain('Doi Tang Kolo')

    const resetResponse = await client.fetch('/__test__/reset', {
      method: 'POST',
      headers: ARENA_HEADER,
    })
    expect(resetResponse.status).toBe(200)
    expect(await resetResponse.json()).toEqual({ ok: true })

    const cart = await (await client.fetch('/cart')).text()
    expect(cart).toContain('Your cart is empty')
    expect(cart).not.toContain('Doi Tang Kolo')
  })

  it('refuses a reset that did not come from the arena', async () => {
    // The store is reachable from the player's browser, so any page they visit
    // could post to it. A custom header cannot be set by a cross-origin form
    // post and needs a preflight a cross-origin fetch cannot get, so this is
    // what keeps a stray website from emptying the player's shop.
    const client = createClient()
    await client.fetch('/cart/add', ADD_TO_CART)

    const response = await client.fetch('/__test__/reset', { method: 'POST' })

    expect(response.status).toBe(403)
    expect(await (await client.fetch('/cart')).text()).toContain('Doi Tang Kolo')
  })

  it('refuses to reset on anything but POST', async () => {
    const client = createClient()
    await client.fetch('/cart/add', ADD_TO_CART)

    const response = await client.fetch('/__test__/reset', {
      method: 'GET',
      headers: ARENA_HEADER,
      redirect: 'manual',
    })

    // The store answers 404 for an unknown route+method pair — and, more to the
    // point, it must not have reset anything on the way.
    expect(response.status).not.toBe(200)
    expect(await (await client.fetch('/cart')).text()).toContain('Doi Tang Kolo')
  })
})
