import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createShopHandler } from '@/app/shop/[[...path]]/route'
import { type Db } from '@/db/database'
import { readDeployment, type Deployment } from '@/runner/http/deployment'
import { resetRateLimits } from '@/runner/http/rate-limit'
import { APP_KIND_IDS } from '@/domain/rogue/app-kinds'
import {
  APP_PUBLICATION,
  PUBLISHED_COLLECTIONS,
  PUBLISHED_PATHS,
  appOwningPath,
  pathBelongsToApp,
  publishedPath,
  publishedPathsFor,
} from '@/domain/rogue/apps/published-paths'
import {
  BACK_DOOR_REASON,
  SHOP_PRIVATE_NAMESPACE,
  judgeStorePath,
  type StorePathVerdict,
} from '@/domain/shop/store-paths'
import { proxyShopRequest } from '@/runner/shop/shop-proxy'

/**
 * The apps, published to the room (D-085, D-094, M9-T5).
 *
 * The store hosts **five** apps today, and the room serves their pages from
 * the arena's own origin (D-071 §4). So the window publishes paths — and this
 * file is about the four things that has to be true of that list:
 *
 * 1. **The list is built, not written.** It comes from the app kinds' own
 *    reach tables, so a path no app owns cannot be published and a path an
 *    app owns cannot be forgotten.
 * 2. **The back door is locked twice** — by the list and by the namespace —
 *    and the two refusals are told apart, so the second lock is a lock
 *    somebody can prove is locked (D-047's method).
 * 3. **A world is one app** (D-094): a path that belongs to another app is
 *    *not found* in this world, and it says exactly what an unpublished path
 *    says, so the window never leaks that the path exists.
 * 4. **The method a path answers with** is the store's own routing, and the
 *    table of methods can only ever narrow the closed list.
 */

const STORE = 'http://127.0.0.1:3101'

/**
 * The refusal, or a failure.
 *
 * **The verdict is a union** ✅ ✅ — a path that is published answers with a
 * **method** ✅ ✅ and a path that is not answers with a **status and a
 * reason** ✅ ✅ — so a test that wants the refusal says so ✅ ✅, and a
 * published path in a refusal's place is a **failure of the test** ✅ ✅
 * rather than a property of a union ✅ ✅.
 */
function refusal(verdict: StorePathVerdict): { status: number; reason: string } {
  if (verdict.ok) {
    throw new Error(`the path was published: ${verdict.method} ${verdict.path}`)
  }
  return { status: verdict.status, reason: verdict.reason }
}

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

/** A fetch that records what went out. */
function aFetch(answer: Response | (() => Response)): {
  impl: (input: string | URL, init?: RequestInit) => Promise<Response>
  calls: { url: string; init: RequestInit | undefined }[]
} {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  return {
    calls,
    impl: async (input, init) => {
      calls.push({ url: String(input), init })
      return typeof answer === 'function' ? answer().clone() : answer.clone()
    },
  }
}

beforeEach(() => {
  resetRateLimits()
})

afterEach(() => {
  resetRateLimits()
})

describe('the published paths', () => {
  it('are the app kinds\' own reach tables — not a list written by hand', () => {
    // Every published path is a path some app kind's reach table names, and
    // every path a reach table names is published. A list written by hand
    // could drift in either direction; a list built from the tables cannot.
    const fromTheTables = APP_KIND_IDS.flatMap((id) => publishedPathsFor(id).paths)
    const unique = [...new Set(fromTheTables)].sort()

    expect([...PUBLISHED_PATHS].sort()).toEqual(unique)
  })

  it('name every app in the catalogue, and no app that is not there', () => {
    expect(Object.keys(APP_PUBLICATION).sort()).toEqual([...APP_KIND_IDS].sort())
  })

  it('give each app its own paths — and no app another app\'s', () => {
    for (const id of APP_KIND_IDS) {
      const publication = publishedPathsFor(id)
      for (const path of publication.paths) {
        expect(appOwningPath(path), `${path} is claimed by more than one app`).toBe(id)
      }
    }
  })

  it('are owned by the app that publishes them, and by nobody else', () => {
    for (const id of APP_KIND_IDS) {
      for (const path of publishedPathsFor(id).paths) {
        expect(pathBelongsToApp(path, id)).toBe(true)
        for (const other of APP_KIND_IDS) {
          if (other === id) continue
          expect(pathBelongsToApp(path, other)).toBe(false)
        }
      }
    }
  })

  it('say that a path no app owns is not published', () => {
    expect(publishedPath('/nowhere')).toBeUndefined()
    expect(appOwningPath('/nowhere')).toBeUndefined()
    expect(pathBelongsToApp('/nowhere', 'shop')).toBe(false)
  })

  it('publish the shop\'s own pages, and the other apps\' own pages', () => {
    // The five apps, and the page each of them opens on.
    expect(appOwningPath('/cart')).toBe('shop')
    expect(appOwningPath('/board')).toBe('task-board')
    expect(appOwningPath('/services')).toBe('booking')
    expect(appOwningPath('/tickets')).toBe('helpdesk')
    expect(appOwningPath('/terminal')).toBe('ledger')
  })

  it('publish a collection\'s items — one id, and no more', () => {
    // The product page is the shop's collection; the card, the service and
    // the ticket are the other apps'.
    expect(publishedPath('/product/doi-tang-kolo')).toEqual({
      app: 'shop',
      kind: 'collection',
    })
    expect(publishedPath('/task/sign-in-rework')).toEqual({
      app: 'task-board',
      kind: 'collection',
    })
    expect(publishedPath('/product/')).toBeUndefined()
    expect(publishedPath('/product/a/b')).toBeUndefined()
  })

  it('name a collection\'s prefix and the app that owns it', () => {
    const prefixes = PUBLISHED_COLLECTIONS.map((entry) => entry.prefix).sort()
    expect(prefixes).toEqual(['/product/', '/service/', '/task/', '/ticket/'])
    expect(PUBLISHED_COLLECTIONS.find((entry) => entry.prefix === '/ticket/')?.app).toBe('helpdesk')
  })
})

describe('the back door', () => {
  it('is in no app\'s reach table — the list does not publish it', () => {
    // **The first lock.** The store's own hooks live in a namespace, and no
    // app kind's reach table names it — so the closed list cannot publish it,
    // whatever else is true.
    for (const id of APP_KIND_IDS) {
      const publication = publishedPathsFor(id)
      expect(publication.paths).not.toContain(SHOP_PRIVATE_NAMESPACE)
      for (const path of publication.paths) {
        expect(path.startsWith(`${SHOP_PRIVATE_NAMESPACE}/`)).toBe(false)
      }
      for (const prefix of publication.collections) {
        expect(prefix.startsWith(SHOP_PRIVATE_NAMESPACE)).toBe(false)
      }
    }

    expect(PUBLISHED_PATHS).not.toContain('/__test__/reset')
    expect(appOwningPath('/__test__/reset')).toBeUndefined()
  })

  it('is refused by the namespace as well — the second lock', () => {
    // **The second lock**, and the two refusals are **told apart** so that
    // this one can be proved: two layers that cannot be told apart are one
    // layer that cannot be proved (D-047's method).
    for (const path of ['/__test__/reset', '/__test__/worlds', '/__test__/scenario']) {
      expect(judgeStorePath('GET', path)).toMatchObject({
        ok: false,
        status: 404,
        reason: BACK_DOOR_REASON,
      })
      expect(judgeStorePath('GET', path, 'shop')).toMatchObject({
        ok: false,
        status: 404,
        reason: BACK_DOOR_REASON,
      })
    }
  })
})

describe('the world check', () => {
  it('publishes a path in the world of the app that owns it', () => {
    expect(judgeStorePath('GET', '/board', 'task-board')).toMatchObject({ ok: true, path: '/board' })
    expect(judgeStorePath('GET', '/terminal', 'ledger')).toMatchObject({
      ok: true,
      path: '/terminal',
    })
    expect(judgeStorePath('GET', '/cart', 'shop')).toMatchObject({ ok: true, path: '/cart' })
  })

  it('does not publish a path of another app in this world', () => {
    // A world is **one** app (D-094): the store hands a board's world to the
    // board's handlers, so the shop's basket does not answer in it.
    expect(judgeStorePath('GET', '/cart', 'task-board')).toMatchObject({ ok: false, status: 404 })
    expect(judgeStorePath('GET', '/board', 'shop')).toMatchObject({ ok: false, status: 404 })
    expect(judgeStorePath('GET', '/terminal', 'helpdesk')).toMatchObject({
      ok: false,
      status: 404,
    })
  })

  it('says the same as an unpublished path — nothing leaks', () => {
    // A window that answered "that path belongs to the board" would be
    // telling a stranger that the board exists in the room.
    const other = refusal(judgeStorePath('GET', '/board', 'shop'))
    const nowhere = refusal(judgeStorePath('GET', '/nowhere', 'shop'))

    expect(other.status).toBe(nowhere.status)
    expect(other.reason).toBe(nowhere.reason)
  })

  it('is asked after the back door, so the two refusals stay tellable apart', () => {
    expect(judgeStorePath('GET', '/__test__/reset', 'task-board')).toMatchObject({
      ok: false,
      status: 404,
      reason: BACK_DOOR_REASON,
    })
  })
})

describe('the methods', () => {
  it('answer every published path — a path the table forgot is not published', () => {
    // The closed list says **which** paths exist; the store's own routing
    // says which method each answers. A path with no method at all would be a
    // page nobody could open, so the two lists are held to each other: a
    // published path is never *not found*.
    for (const path of PUBLISHED_PATHS) {
      const app = appOwningPath(path) ?? 'shop'
      const read = judgeStorePath('GET', path, app)
      const written = judgeStorePath('POST', path, app)
      const answers = read.ok || (read.ok === false && read.status === 405)
      const answersWhenWritten = written.ok || (written.ok === false && written.status === 405)
      expect(answers, `${path} is published with no method`).toBe(true)
      expect(answersWhenWritten, `${path} is published with no method`).toBe(true)
    }
  })

  it('cannot publish a path the app kinds do not own', () => {
    // The method table only ever **narrows** the closed list: a path that is
    // not in it is not published, whatever the table says.
    expect(judgeStorePath('GET', '/nowhere', 'shop')).toMatchObject({ ok: false, status: 404 })
    expect(judgeStorePath('GET', '/cart/secret', 'shop')).toMatchObject({
      ok: false,
      status: 404,
    })
  })

  it('answer a collection\'s item with GET only', () => {
    expect(judgeStorePath('GET', '/product/doi-tang-kolo', 'shop')).toMatchObject({ ok: true })
    expect(judgeStorePath('POST', '/product/doi-tang-kolo', 'shop')).toMatchObject({
      ok: false,
      status: 405,
    })
  })
})

describe('the window, asked for another app\'s page', () => {
  it('does not ask the store at all', async () => {
    // The world check happens **before** the fetch: a path that is not this
    // world's is never sent to the store, so the store cannot even answer.
    const fetcher = aFetch(new Response('the board', { status: 200 }))

    const response = await proxyShopRequest(
      aRequest('/shop/board'),
      ['board'],
      { worldId: '11111111-2222-4333-8444-555555555555', clientKey: 'client-1', app: 'shop' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(response.status).toBe(404)
    expect(fetcher.calls).toHaveLength(0)
  })

  it('asks the store for the path its own world serves', async () => {
    const fetcher = aFetch(new Response('<html>the board</html>', { status: 200 }))

    const response = await proxyShopRequest(
      aRequest('/shop/board'),
      ['board'],
      { worldId: '11111111-2222-4333-8444-555555555555', clientKey: 'client-1', app: 'task-board' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(response.status).toBe(200)
    expect(fetcher.calls).toHaveLength(1)
    expect(fetcher.calls[0]?.url).toBe(`${STORE}/board`)
  })

  it('answers another app\'s path exactly as it answers an unpublished one', async () => {
    const fetcher = aFetch(new Response('the board', { status: 200 }))

    const other = await proxyShopRequest(
      aRequest('/shop/board'),
      ['board'],
      { worldId: '11111111-2222-4333-8444-555555555555', clientKey: 'client-1', app: 'shop' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )
    const nowhere = await proxyShopRequest(
      aRequest('/shop/nowhere'),
      ['nowhere'],
      { worldId: '11111111-2222-4333-8444-555555555555', clientKey: 'client-1', app: 'shop' },
      { fetchImpl: fetcher.impl, storeOrigin: STORE },
    )

    expect(other.status).toBe(nowhere.status)
    expect(await other.text()).toBe(await nowhere.text())
  })
})

describe('the window as the arena runs it', () => {
  /** On loopback the machine is the perimeter, so nobody has to sign in. */
  function localDeployment(): Deployment {
    return readDeployment({ BOT_BOSS_SESSION_SECRET: 'the key' })
  }

  /** A database that must not be opened. */
  function noDatabase(): () => Db {
    return () => {
      throw new Error('the window opened the database')
    }
  }

  it('stands the person in the app the path belongs to, and asks the store for it', async () => {
    const seen: { app: string | undefined; worldId: string }[] = []
    const armed: { app: string; worldId: string }[] = []

    const handler = createShopHandler({
      db: noDatabase(),
      config: () => localDeployment(),
      now: () => 1_000,
      open: async () => ({ ok: true }),
      arm: async (scenario, worldId) => {
        armed.push({ app: String((scenario as { app?: string }).app ?? 'shop'), worldId })
        return { ok: true }
      },
      proxy: async (_request, _segments, viewer) => {
        seen.push({ app: viewer?.app, worldId: viewer?.worldId ?? '' })
        return new Response('the board', { status: 200 })
      },
    })

    const context = { params: Promise.resolve({ path: ['board'] }) }
    await handler(new Request('http://127.0.0.1:3066/shop/board'), context)

    // The window is standing in the **board's** world, and the world was
    // armed as the board — so the board's pages answer in it (D-094).
    expect(seen[0]?.app).toBe('task-board')
    expect(armed).toHaveLength(1)
    expect(armed[0]?.app).toBe('task-board')
    expect(armed[0]?.worldId).toBe(seen[0]?.worldId)
  })

  it('gives each app a world of its own, and keeps it', async () => {
    const seen: string[] = []
    const handler = createShopHandler({
      db: noDatabase(),
      config: () => localDeployment(),
      now: () => 1_000,
      open: async () => ({ ok: true }),
      arm: async () => ({ ok: true }),
      proxy: async (_request, _segments, viewer) => {
        seen.push(viewer?.worldId ?? '')
        return new Response('the app', { status: 200 })
      },
    })

    const board = { params: Promise.resolve({ path: ['board'] }) }
    const cart = { params: Promise.resolve({ path: ['cart'] }) }
    await handler(new Request('http://127.0.0.1:3066/shop/board'), board)
    await handler(new Request('http://127.0.0.1:3066/shop/board'), board)
    await handler(new Request('http://127.0.0.1:3066/shop/cart'), cart)

    // The board's world and the shop's world are two worlds: a world is one
    // app (D-094), and the shop's basket is not the board's.
    expect(seen[0]).toBe(seen[1])
    expect(seen[2]).not.toBe(seen[0])
  })

  it('does not arm the shop — the store\'s own world is the shop', async () => {
    // The missions walk the demo's real shop, with its shipped faults. A room
    // that armed the shop would be serving a shop the missions do not walk.
    const armed: string[] = []
    const handler = createShopHandler({
      db: noDatabase(),
      config: () => localDeployment(),
      now: () => 1_000,
      open: async () => ({ ok: true }),
      arm: async (scenario) => {
        armed.push(String((scenario as { app?: string }).app ?? 'shop'))
        return { ok: true }
      },
      proxy: async () => new Response('the shop', { status: 200 }),
    })

    await handler(new Request('http://127.0.0.1:3066/shop/cart'), {
      params: Promise.resolve({ path: ['cart'] }),
    })

    expect(armed).toHaveLength(0)
  })
})
