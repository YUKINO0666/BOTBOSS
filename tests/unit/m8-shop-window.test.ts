import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createShopHandler } from '@/app/shop/[[...path]]/route'
import { type Db } from '@/db/database'
import { readDeployment, type Deployment } from '@/runner/http/deployment'
import { resetRateLimits } from '@/runner/http/rate-limit'
import { SESSION_COOKIE } from '@/runner/http/session'
import { rewriteShopHtml, rewriteShopLocation, rewriteShopSetCookie } from '@/domain/shop/shop-links'
import {
  BACK_DOOR_REASON,
  judgeStorePath,
  shopPathFromSegments,
} from '@/domain/shop/store-paths'
import {
  clearWorlds,
  findPersonWorld,
  rememberPersonWorld,
} from '@/runner/orchestrator/shop-worlds'
import { proxyShopRequest } from '@/runner/shop/shop-proxy'

/**
 * The shop's window: the arena serving the demo store from its own origin
 * (D-071 §4, M8-T4).
 *
 * The store stays on loopback and the arena proxies it, so the only thing
 * facing the internet is the arena. A proxy that forwards *whatever it is
 * asked for* is not a shop window — it is an open door to the store, and the
 * store has a back door of its own.
 *
 * So this file is about the four things the window has to get right:
 *
 * 1. **The path is a closed list.** The store's test namespace is not
 *    published, a path the store does not serve is *not found*, and a
 *    traversal out of the window is refused rather than cleaned up.
 * 2. **The client's headers are not forwarded.** `X-Demo-Reset` is the store's
 *    reset key; a visitor who could carry it through the window would clear
 *    every shop in the room.
 * 3. **The world's name is the server's.** The client cannot choose which shop
 *    it walks into, and the name never comes back out.
 * 4. **The shop's door is limited.** The sign-up and sign-in pages are
 *    published — one mission is *about* them — so the window counts the
 *    attempts on them.
 */

const WORLD = '11111111-2222-4333-8444-555555555555'
const OTHER_WORLD = '99999999-8888-4777-8666-555555555555'
const STORE = 'http://127.0.0.1:3101'

/** A request as the browser would make it to the window. */
function aRequest(
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Request {
  return new Request(`http://127.0.0.1:3066${path}`, {
    method: options.method ?? 'GET',
    headers: options.headers,
    ...(options.body === undefined ? {} : { body: options.body }),
  })
}

/**
 * A fetch that records what went out and answers with what it is given.
 *
 * The answer is **cloned** for every call: a body can only be read once, and a
 * test that asks the window for two pages must not read the first one's body
 * twice.
 */
function aFetch(answer: Response | (() => Response)): {
  impl: (input: string | URL, init?: RequestInit) => Promise<Response>
  calls: { url: string; init: RequestInit | undefined }[]
} {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  return {
    calls,
    impl: async (input, init) => {
      calls.push({ url: String(input), init })
      return typeof answer === 'function' ? answer() : answer.clone()
    },
  }
}

/** The shop's own answer: a page, a redirect, a cookie — whatever is given. */
function shopResponse(options: {
  body?: string
  status?: number
  headers?: Record<string, string>
}): Response {
  return new Response(options.body ?? '<html><body>the shop</body></html>', {
    status: options.status ?? 200,
    headers: { 'content-type': 'text/html; charset=utf-8', ...(options.headers ?? {}) },
  })
}

/** The headers the proxy actually sent upstream. */
function sentHeaders(call: { init: RequestInit | undefined }): Headers {
  return new Headers(call.init?.headers)
}

beforeEach(() => {
  resetRateLimits()
  clearWorlds()
})

afterEach(() => {
  resetRateLimits()
  clearWorlds()
})

describe('the paths the window publishes', () => {
  it('publishes the shop\'s own pages, with the method the shop answers them with', () => {
    expect(judgeStorePath('GET', '/')).toMatchObject({ ok: true, path: '/' })
    expect(judgeStorePath('GET', '/cart')).toMatchObject({ ok: true, path: '/cart' })
    expect(judgeStorePath('GET', '/checkout')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/checkout')).toMatchObject({ ok: true })
    expect(judgeStorePath('GET', '/orders')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/cart/add')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/cart/update')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/cart/remove')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/cart/promo')).toMatchObject({ ok: true })
  })

  it('publishes the shop\'s own door — the mission about it is about the door', () => {
    // `m1-guard-the-gate` has the shop's sign-up page as its target path. A
    // window that hid it would leave that mission's frame empty in the room.
    expect(judgeStorePath('GET', '/signup')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/signup')).toMatchObject({ ok: true })
    expect(judgeStorePath('GET', '/login')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/login')).toMatchObject({ ok: true })
    expect(judgeStorePath('GET', '/logout')).toMatchObject({ ok: true })
  })

  it('publishes a product page, and only one with an id', () => {
    expect(judgeStorePath('GET', '/product/doi-tang-kolo')).toMatchObject({
      ok: true,
      path: '/product/doi-tang-kolo',
    })
    expect(judgeStorePath('GET', '/product/')).toMatchObject({ ok: false, status: 404 })
    expect(judgeStorePath('GET', '/product/a/b')).toMatchObject({ ok: false, status: 404 })
  })

  it('refuses the store\'s back door, and refuses it as not found', () => {
    for (const path of ['/__test__/reset', '/__test__/worlds', '/__test__/scenario']) {
      expect(judgeStorePath('GET', path)).toMatchObject({ ok: false, status: 404 })
      expect(judgeStorePath('POST', path)).toMatchObject({ ok: false, status: 404 })
    }
  })

  it('tells the back door apart from any other path, so the second lock can be proved', () => {
    // The **answer** a visitor gets is the same for both — *not found* — so
    // that the window never says "that door exists but is not for you". But
    // the two refusals have to be tellable apart *here*, or the second lock
    // on the back door is a lock nobody can prove is locked (D-047's method:
    // two layers that cannot be told apart are one layer that cannot be
    // proved).
    expect(judgeStorePath('GET', '/__test__/reset')).toMatchObject({
      ok: false,
      status: 404,
      reason: BACK_DOOR_REASON,
    })
    expect(judgeStorePath('GET', '/nowhere')).toMatchObject({
      ok: false,
      status: 404,
      reason: 'the shop does not publish that path',
    })
  })

  it('refuses a path the store does not serve', () => {
    expect(judgeStorePath('GET', '/nowhere')).toMatchObject({ ok: false, status: 404 })
    expect(judgeStorePath('GET', '/cart/secret')).toMatchObject({ ok: false, status: 404 })
    expect(judgeStorePath('GET', '/orders/1')).toMatchObject({ ok: false, status: 404 })
  })

  it('refuses the method the shop does not answer', () => {
    expect(judgeStorePath('GET', '/cart/add')).toMatchObject({ ok: false, status: 405 })
    expect(judgeStorePath('POST', '/cart')).toMatchObject({ ok: false, status: 405 })
    expect(judgeStorePath('DELETE', '/cart')).toMatchObject({ ok: false, status: 405 })
    expect(judgeStorePath('PUT', '/cart')).toMatchObject({ ok: false, status: 405 })
  })

  it('refuses a path that tries to walk out of the window', () => {
    // The segments arrive from the URL. A segment that decodes into a path
    // separator or a dot segment is not a segment.
    expect(shopPathFromSegments(['..', '__test__', 'reset'])).toMatchObject({ ok: false })
    expect(shopPathFromSegments(['%2e%2e', '__test__'])).toMatchObject({ ok: false })
    expect(shopPathFromSegments(['a%2Fb'])).toMatchObject({ ok: false })
    expect(shopPathFromSegments(['.'])).toMatchObject({ ok: false })
    expect(shopPathFromSegments([])).toMatchObject({ ok: true, path: '/' })
    expect(shopPathFromSegments(undefined)).toMatchObject({ ok: true, path: '/' })
    expect(shopPathFromSegments(['cart'])).toMatchObject({ ok: true, path: '/cart' })
  })
})

describe('the links in the shop\'s pages', () => {
  it('points them at the window, so the shop\'s own navigation works', () => {
    const html = '<a href="/cart">Cart</a><a href="/">Shop</a><form action="/cart/add"></form>'

    const rewritten = rewriteShopHtml(html)

    expect(rewritten).toContain('href="/shop/cart"')
    expect(rewritten).toContain('href="/shop"')
    expect(rewritten).toContain('action="/shop/cart/add"')
    // The window's home is the prefix itself, not the prefix with a slash —
    // the arena would answer that with a redirect.
    expect(rewritten).not.toContain('"/shop/"')
  })

  it('leaves another site\'s link alone', () => {
    expect(rewriteShopHtml('<a href="//example.com/x">x</a>')).toBe(
      '<a href="//example.com/x">x</a>',
    )
  })

  it('points the shop\'s redirect at the window, and keeps the shop\'s words', () => {
    expect(rewriteShopLocation('/cart')).toBe('/shop/cart')
    expect(rewriteShopLocation('/')).toBe('/shop')
    expect(rewriteShopLocation('/signup?err=Email%20is%20taken&email=a@b')).toBe(
      '/shop/signup?err=Email%20is%20taken&email=a@b',
    )
    expect(rewriteShopLocation('//example.com/x')).toBe('//example.com/x')
  })

  it('keeps the shop\'s cookie in the shop', () => {
    expect(rewriteShopSetCookie('session=abc; Path=/; HttpOnly; SameSite=Lax')).toBe(
      'session=abc; HttpOnly; SameSite=Lax; Path=/shop',
    )
  })

  it('drops the world\'s cookie: a world\'s name is a capability', () => {
    expect(rewriteShopSetCookie(`world=${WORLD}; Path=/; HttpOnly`)).toBeNull()
  })
})

describe('the window, asked for a page', () => {
  it('asks the store, on loopback', async () => {
    const fetcher = aFetch(shopResponse({ body: '<a href="/cart">Cart</a>' }))

    const response = await proxyShopRequest(
      aRequest('/shop/cart'),
      ['cart'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(response.status).toBe(200)
    expect(fetcher.calls).toHaveLength(1)
    expect(fetcher.calls[0]?.url).toBe(`${STORE}/cart`)
    expect(await response.text()).toContain('href="/shop/cart"')
  })

  it('never carries the client\'s own world — the server names the shop', async () => {
    const fetcher = aFetch(shopResponse({}))

    await proxyShopRequest(
      aRequest('/shop/cart', { headers: { cookie: `world=${OTHER_WORLD}` } }),
      ['cart'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    const cookie = sentHeaders(fetcher.calls[0]!).get('cookie') ?? ''
    expect(cookie).toContain(`world=${WORLD}`)
    expect(cookie).not.toContain(OTHER_WORLD)
  })

  it('never carries the arena\'s session cookie to the shop', async () => {
    const fetcher = aFetch(shopResponse({}))

    await proxyShopRequest(
      aRequest('/shop/cart', {
        headers: { cookie: `${SESSION_COOKIE}=bba1.person.1.sig; session=shop-cookie` },
      }),
      ['cart'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    const cookie = sentHeaders(fetcher.calls[0]!).get('cookie') ?? ''
    expect(cookie).not.toContain(SESSION_COOKIE)
    // The shop's own cookie is the shop's: it is how the person stays signed
    // in to the shop.
    expect(cookie).toContain('session=shop-cookie')
  })

  it('never carries the store\'s reset key', async () => {
    const fetcher = aFetch(shopResponse({}))

    await proxyShopRequest(
      aRequest('/shop/cart', { headers: { 'x-demo-reset': '1' } }),
      ['cart'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(sentHeaders(fetcher.calls[0]!).get('x-demo-reset')).toBeNull()
  })

  it('does not ask the store at all about a path the store does not serve', async () => {
    const fetcher = aFetch(shopResponse({}))

    const response = await proxyShopRequest(
      aRequest('/shop/__test__/reset', { method: 'POST' }),
      ['__test__', 'reset'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(response.status).toBe(404)
    expect(fetcher.calls).toHaveLength(0)
  })

  it('answers the back door the same way as any other path, so nothing leaks', async () => {
    const fetcher = aFetch(shopResponse({}))

    const backDoor = await proxyShopRequest(
      aRequest('/shop/__test__/reset', { method: 'POST' }),
      ['__test__', 'reset'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )
    const nowhere = await proxyShopRequest(
      aRequest('/shop/nowhere'),
      ['nowhere'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    // The same answer, so the window never says "that door exists but is not
    // for you".
    expect(backDoor.status).toBe(nowhere.status)
    const said = await backDoor.text()
    expect(said).toBe(await nowhere.text())
    expect(said).not.toContain('back door')
  })

  it('answers the shop\'s redirect with the window\'s path', async () => {
    const fetcher = aFetch(
      shopResponse({ status: 303, headers: { location: '/cart?msg=Welcome' } }),
    )

    const response = await proxyShopRequest(
      aRequest('/shop/cart/add', { method: 'POST', body: 'productId=x' }),
      ['cart', 'add'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/shop/cart?msg=Welcome')
  })

  it('never hands the world\'s name back to the browser', async () => {
    const fetcher = aFetch(
      shopResponse({ headers: { 'set-cookie': `world=${WORLD}; Path=/; HttpOnly` } }),
    )

    const response = await proxyShopRequest(
      aRequest('/shop/cart'),
      ['cart'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('counts the attempts at the shop\'s door', async () => {
    const fetcher = aFetch(shopResponse({ status: 303, headers: { location: '/login?err=no' } }))

    const first = await proxyShopRequest(
      aRequest('/shop/login', { method: 'POST', body: 'email=a@b&password=x' }),
      ['login'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE, authAttemptLimit: 2 },
    )
    const second = await proxyShopRequest(
      aRequest('/shop/login', { method: 'POST', body: 'email=a@b&password=y' }),
      ['login'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE, authAttemptLimit: 2 },
    )
    const third = await proxyShopRequest(
      aRequest('/shop/login', { method: 'POST', body: 'email=a@b&password=z' }),
      ['login'],
      { worldId: WORLD, clientKey: 'client-1' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE, authAttemptLimit: 2 },
    )

    expect(first.status).toBe(303)
    expect(second.status).toBe(303)
    expect(third.status).toBe(429)
    expect(fetcher.calls).toHaveLength(2)
  })

  it('does not count the attempts at the shop\'s basket', async () => {
    const fetcher = aFetch(shopResponse({ status: 303, headers: { location: '/cart' } }))

    for (let index = 0; index < 5; index += 1) {
      const response = await proxyShopRequest(
        aRequest('/shop/cart/add', { method: 'POST', body: 'productId=x' }),
        ['cart', 'add'],
        { worldId: WORLD, clientKey: 'client-1' },
        { fetchImpl: fetcher.impl, storeOrigin: STORE, authAttemptLimit: 2 },
      )
      expect(response.status).toBe(303)
    }

    expect(fetcher.calls).toHaveLength(5)
  })
})

describe('the world a person is standing in', () => {
  it('is remembered for the person, and for nobody else', () => {
    rememberPersonWorld('person-1', WORLD, 1_000)

    expect(findPersonWorld('person-1', 1_000)).toBe(WORLD)
    expect(findPersonWorld('person-2', 1_000)).toBeUndefined()
  })

  it('refuses a name that is not a world\'s name', () => {
    rememberPersonWorld('person-1', 'main', 1_000)

    expect(findPersonWorld('person-1', 1_000)).toBeUndefined()
  })

  it('slides: a person who keeps looking keeps their shop', () => {
    rememberPersonWorld('person-1', WORLD, 1_000)

    // The person is here now.
    expect(findPersonWorld('person-1', 1_000)).toBe(WORLD)

    // Nearly an hour later, still here — so the window slides.
    const later = 1_000 + 60 * 60 * 1000 - 1
    expect(findPersonWorld('person-1', later)).toBe(WORLD)

    // And an hour after **that**, the shop is still theirs. Without the slide
    // the entry would have died with the first hour, and the person would
    // have come back to a shop somebody else had emptied.
    expect(findPersonWorld('person-1', later + 60 * 60 * 1000)).toBe(WORLD)
  })
})

describe('the window as the arena runs it', () => {
  /** A room is a room: the deployment says so, and the machine is not the perimeter. */
  function roomDeployment(): Deployment {
    return readDeployment({
      BOT_BOSS_ROOM: '1',
      BOT_BOSS_SESSION_SECRET: 'the key',
      BOT_BOSS_PUBLIC_ORIGIN: 'https://arena.example.com',
    })
  }

  /** On loopback the machine is the perimeter, so nobody has to sign in. */
  function localDeployment(): Deployment {
    return readDeployment({ BOT_BOSS_SESSION_SECRET: 'the key' })
  }

  /**
   * A database that must not be opened.
   *
   * The window answers *"who is asking"* from the cookie alone, and a request
   * that carries no session needs no records — so a window that opened the
   * database here would be doing work it does not need.
   */
  function noDatabase(): () => Db {
    return () => {
      throw new Error('the window opened the database')
    }
  }

  it('refuses a request that belongs to nobody', async () => {
    const handler = createShopHandler({
      db: noDatabase(),
      config: () => roomDeployment(),
      now: () => 1_000,
      proxy: async () => new Response('the shop', { status: 200 }),
    })

    const response = await handler(new Request('http://127.0.0.1:3066/shop/cart'), {
      params: Promise.resolve({ path: ['cart'] }),
    })

    expect(response.status).toBe(403)
    expect(await response.text()).toContain('belongs to nobody')
  })

  it('stands the person in a shop of their own, and keeps it', async () => {
    const seen: string[] = []
    const handler = createShopHandler({
      db: noDatabase(),
      config: () => localDeployment(),
      now: () => 1_000,
      proxy: async (_request, _segments, viewer) => {
        seen.push(viewer.worldId)
        return new Response('the shop', { status: 200 })
      },
    })

    const context = { params: Promise.resolve({ path: ['cart'] }) }
    await handler(new Request('http://127.0.0.1:3066/shop/cart'), context)
    await handler(new Request('http://127.0.0.1:3066/shop/cart'), context)

    // The same person, the same shop — twice.
    expect(seen).toHaveLength(2)
    expect(seen[0]).toBe(seen[1])
    // And the name is a uuid v4: a name a client could choose would be a name
    // a client could collide on (D-079).
    expect(seen[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('never puts the world\'s name in the browser\'s jar', async () => {
    // The **real** proxy, with only the shop's answer faked — so the guard
    // being proved is the one the arena runs.
    const fetcher = aFetch(
      shopResponse({ headers: { 'set-cookie': `world=${WORLD}; Path=/; HttpOnly` } }),
    )
    const handler = createShopHandler({
      db: noDatabase(),
      config: () => localDeployment(),
      now: () => 1_000,
      proxy: (request, segments, viewer) =>
        proxyShopRequest(request, segments, viewer, {
          fetchImpl: fetcher.impl,
          storeOrigin: STORE,
        }),
    })

    const response = await handler(new Request('http://127.0.0.1:3066/shop/cart'), {
      params: Promise.resolve({ path: ['cart'] }),
    })

    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('counts each caller\'s attempts at the shop\'s door separately', async () => {
    // The shop's door is limited, and the limit is **per caller**: one
    // visitor guessing must not lock another visitor out of the shop.
    const fetcher = aFetch(shopResponse({ status: 303, headers: { location: '/login?err=no' } }))
    const handler = createShopHandler({
      db: noDatabase(),
      config: () => localDeployment(),
      now: () => 1_000,
      proxy: (request, segments, viewer) =>
        proxyShopRequest(request, segments, viewer, {
          fetchImpl: fetcher.impl,
          storeOrigin: STORE,
          authAttemptLimit: 2,
        }),
    })

    const context = { params: Promise.resolve({ path: ['login'] }) }
    const attempt = (host: string) =>
      handler(
        new Request('http://127.0.0.1:3066/shop/login', {
          method: 'POST',
          headers: { host },
          body: 'email=a@b&password=x',
        }),
        context,
      )

    expect((await attempt('127.0.0.1:3066')).status).toBe(303)
    expect((await attempt('127.0.0.1:3066')).status).toBe(303)
    expect((await attempt('127.0.0.1:3066')).status).toBe(429)

    // A different caller has their own budget.
    expect((await attempt('10.0.0.7:3066')).status).toBe(303)
  })
})
