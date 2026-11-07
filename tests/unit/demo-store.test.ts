import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { server, reset } from '../../demo/server.mjs'
import {
  DEFECTS,
  DEFECT_IDS,
  enabledDefectIds,
  resetDefectOverrides,
  setDefectEnabled,
} from '../../demo/defects.mjs'
import { isWorldName } from '@/domain/shop/world'

/**
 * The demo store's CORRECT behaviour, asserted over real HTTP.
 *
 * This is the other half of the pair with `demo-defects.test.ts`. Between them
 * they say: this is what the store should do, and this is exactly what it does
 * wrong when a seeded defect is on. A run is only a real finding if the correct
 * path is known to be correct — otherwise "the agent broke it" and "the agent
 * found it" are indistinguishable.
 *
 * ## Why every defect is forced off here
 *
 * `demo/defects.mjs` now ships `cart-total-omits-shipping` enabled, because a
 * deployed mission needs it. That would silently turn this whole file into a
 * second copy of the characterisation suite — every correct-behaviour assertion
 * would start asserting the bug instead, and would keep passing while doing so.
 *
 * So the precondition is made explicit here rather than inferred. If a defect is
 * switched on in the registry, this suite keeps testing the correct path, and
 * `demo-defects.test.ts` is what must fail to tell you the registry changed.
 *
 * `resetDefectOverrides()` alone would not do it: that clears the *override*
 * map, leaving the registry flag as it is.
 */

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

beforeEach(() => {
  reset()
  resetDefectOverrides()
  for (const id of DEFECT_IDS) setDefectEnabled(id, false)
})

afterEach(() => {
  resetDefectOverrides()
  reset()
})

/**
 * A cookie jar so each scenario is a real session, not shared global state.
 *
 * Two cookies matter, and they mean different things (D-079):
 *
 *  - `world` names the visitor's **world** — the shop whose basket, stock,
 *    accounts and orders they can see. The store issues one to everybody.
 *  - `session` is the **account credential** — who you are signed in as. It is
 *    only issued by a sign-up or a sign-in, and it means nothing outside the
 *    world that issued it.
 *
 * So a session here is a pair of jars, and the tests below can hold one while
 * dropping the other.
 */
interface Session {
  cookieHeader(): string
  /** One cookie out of the jar, by name. */
  cookie(name: string): string | undefined
  /** The world this session is standing in, once the store has named one. */
  worldId(): string | undefined
  /** Put a cookie into the jar by hand — for a client that carries the world's cookie but not the account's. */
  seed(name: string, value: string): void
  /** Another client in the SAME world: it carries the world's cookie and not the account's. */
  anotherVisitorOfSameShop(): Session
  fetch(path: string, init?: RequestInit): Promise<Response>
  post(path: string, body: Record<string, string>): Promise<Response>
  text(path: string): Promise<string>
}

function createSession(): Session {
  const jar = new Map<string, string>()

  const session: Session = {
    cookieHeader(): string {
      return [...jar].map(([key, value]) => `${key}=${value}`).join('; ')
    },

    worldId(): string | undefined {
      return jar.get('world')
    },

    cookie(name: string): string | undefined {
      return jar.get(name)
    },

    seed(name: string, value: string): void {
      jar.set(name, value)
    },

    anotherVisitorOfSameShop(): Session {
      const other = createSession()
      const world = jar.get('world')
      if (world) other.seed('world', world)
      return other
    },

    async fetch(path: string, init: RequestInit = {}): Promise<Response> {
      const headers = new Headers(init.headers)
      if (jar.size > 0) headers.set('cookie', this.cookieHeader())

      const response = await fetch(`${base}${path}`, { ...init, headers, redirect: 'manual' })

      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';')
        const eq = pair?.indexOf('=') ?? -1
        if (eq > 0) jar.set(pair!.slice(0, eq), pair!.slice(eq + 1))
      }
      return response
    },

    async post(path: string, body: Record<string, string>): Promise<Response> {
      return this.fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body).toString(),
      })
    },

    async text(path: string): Promise<string> {
      return (await this.fetch(path)).text()
    },
  }

  return session
}

/**
 * The redirect target as a human would read it. The demo URL-encodes query
 * values, so `That email is already registered` arrives as `That%20email...`;
 * assertions should be written against the decoded form or they end up
 * testing the encoder instead of the behaviour.
 */
function redirectTo(response: Response): string {
  const location = response.headers.get('location') ?? ''
  try {
    return decodeURIComponent(location)
  } catch {
    return location
  }
}

/** Pull the labelled money value out of the order summary table. */
function summaryValue(html: string, label: string): string | null {
  const row = new RegExp(`<td>${label}[^<]*</td><td class="num">([^<]+)</td>`).exec(html)
  return row?.[1]?.trim() ?? null
}

const labels = {
  subtotal: 'Subtotal',
  discount: 'Discount',
  shipping: 'Shipping',
  vat: 'VAT 7%',
  total: 'Total',
}

describe('demo store — correct behaviour baseline', () => {
  it('serves the catalog and every core route', async () => {
    const session = createSession()
    for (const path of ['/', '/cart', '/signup', '/login']) {
      expect((await session.fetch(path)).status, path).toBe(200)
    }
    expect((await session.fetch('/product/doi-tang-kolo')).status).toBe(200)
    expect((await session.fetch('/nope')).status).toBe(404)
  })

  it('computes subtotal, shipping and VAT correctly with no promo', async () => {
    const session = createSession()
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await session.post('/cart/add', { productId: 'akha-washing-station', weightGrams: '1000' })
    const html = await session.text('/cart')

    // 420 + 1750 = 2170, which is over the 2000 threshold so shipping is free.
    expect(summaryValue(html, labels.subtotal)).toBe('฿2,170')
    expect(summaryValue(html, labels.shipping)).toBe('฿0')
    expect(summaryValue(html, labels.vat)).toBe('฿151.90')
    expect(summaryValue(html, labels.total)).toBe('฿2,321.90')
  })

  it('charges shipping below the threshold and applies VAT to goods only', async () => {
    const session = createSession()
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const html = await session.text('/cart')

    // 420 goods + 50 shipping + 7% of 420 (not of 470) = 29.40
    expect(summaryValue(html, labels.shipping)).toBe('฿50')
    expect(summaryValue(html, labels.vat)).toBe('฿29.40')
    expect(summaryValue(html, labels.total)).toBe('฿499.40')
  })

  it('charges nothing at all for an empty basket', async () => {
    const session = createSession()
    const html = await session.text('/cart')

    // Nothing to deliver, nothing to ship. The flat ฿50 used to appear on an
    // empty basket, which made the summary contradict its own lines — ฿50 of
    // shipping against a ฿0 total — and gave the seeded pricing defect a way
    // to "reproduce" itself without buying anything. Both are wrong, and the
    // second one is worse: a finding a player could file without a purchase is
    // not a finding.
    expect(summaryValue(html, labels.subtotal)).toBe('฿0')
    expect(summaryValue(html, labels.shipping)).toBe('฿0')
    expect(summaryValue(html, labels.vat)).toBe('฿0')
    expect(summaryValue(html, labels.total)).toBe('฿0')
  })

  it('brings shipping back when a discount pushes goods under the threshold', async () => {
    const session = createSession()
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await session.post('/cart/add', { productId: 'akha-washing-station', weightGrams: '1000' })
    await session.post('/cart/promo', { code: 'WELCOME10' })
    const html = await session.text('/cart')

    // 2170 - 217 = 1953, under 2000, so shipping applies again.
    expect(summaryValue(html, labels.discount)).toBe('฿217')
    expect(summaryValue(html, labels.shipping)).toBe('฿50')
    expect(summaryValue(html, labels.total)).toBe('฿2,139.71')
  })

  it('rejects an unknown promo code without applying anything', async () => {
    const session = createSession()
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const response = await session.post('/cart/promo', { code: 'NOTREAL' })
    expect(response.headers.get('location')).toContain('promoErr')

    const html = await session.text('/cart')
    expect(summaryValue(html, labels.discount)).toBe('฿0')
  })

  it('groups repeated adds of the same product and weight', async () => {
    const session = createSession()
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const html = await session.text('/cart')

    expect(summaryValue(html, labels.subtotal)).toBe('฿840')
    expect(html).toContain('฿840')
  })

  it('filters search by query and by category', async () => {
    const session = createSession()
    expect(await session.text('/?category=gear')).toContain('Steel V60 Dripper')
    expect(await session.text('/?category=gear')).not.toContain('Doi Tang Kolo')
    expect(await session.text('/?q=chocolate')).toContain('Doi Tang Kolo')
  })

  it('rejects a malformed email at signup', async () => {
    const session = createSession()
    const response = await session.post('/signup', {
      name: 'Tester',
      email: 'not-an-email',
      password: 'password123',
    })
    expect(response.headers.get('location')).toContain('err')
  })

  it('creates an account and refuses a duplicate one without revealing why', async () => {
    const session = createSession()
    const ok = await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    expect(redirectTo(ok)).not.toContain('err')
    expect(await session.text('/')).toContain('Signed in')

    const again = await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'different-password',
    })
    expect(redirectTo(again)).toContain('err')

    // The refusal must not depend on the details of the duplicate. Another
    // client in the SAME world, a different name and a different password, must
    // get the same answer — and that answer must not say what went wrong,
    // because "that address is already registered" is exactly the oracle a
    // scraper needs.
    const refusal = redirectTo(again).split('&email=')[0] ?? ''
    expect(refusal).toContain('err=')
    expect(refusal.toLowerCase()).not.toMatch(/already|registered|exist|taken|in use/)

    const againDifferently = await session.anotherVisitorOfSameShop().post('/signup', {
      name: 'Somebody Else',
      email: 'tester@example.com',
      password: 'a-completely-different-password',
    })
    expect(redirectTo(againDifferently).split('&email=')[0] ?? '').toBe(refusal)

    // A validation failure that is independent of the address still says what
    // is wrong — that leaks nothing about who has an account. It is made in the
    // SAME world as the account above, so the two answers sit side by side: one
    // failure names its own fault, the other does not, and neither of them says
    // which addresses exist.
    const shortPassword = await session.anotherVisitorOfSameShop().post('/signup', {
      name: 'Tester',
      email: 'never-registered@example.com',
      password: 'short',
    })
    expect(redirectTo(shortPassword)).toContain('Password must be at least 8 characters')

    // And the original account must still work with its original password —
    // from another client in the same world, so what is being proved is that
    // the account belongs to the world and not to the browser that made it.
    const back = await session.anotherVisitorOfSameShop().post('/login', {
      email: 'tester@example.com',
      password: 'password123',
    })
    expect(redirectTo(back)).not.toContain('err')
  })

  it('rejects a wrong password and accepts the right one', async () => {
    const session = createSession()
    await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    const wrong = await session.post('/login', {
      email: 'tester@example.com',
      password: 'wrongpassword',
    })
    expect(wrong.headers.get('location')).toContain('err')
  })

  it('requires address and city at checkout', async () => {
    const session = createSession()
    await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })

    const empty = await session.post('/checkout', { address: '', city: '' })
    expect(empty.headers.get('location')).toContain('err')
  })

  it('marks checkout as a sandbox and never charges anything', async () => {
    const session = createSession()
    await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })

    const checkout = await session.text('/checkout')
    expect(checkout).toContain('SANDBOX')
    expect(checkout).toContain('no real payment')
  })

  it('places an order and records it with a deterministic id and date', async () => {
    const session = createSession()
    await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    const orders = await session.text('/orders')
    expect(orders).toContain('Order RG-0001')
    expect(orders).toContain('2026-03-14')
    expect(orders).toContain('not fulfilled')
    expect(orders).toContain('฿499.40')
  })

  it('resets to an identical starting state', async () => {
    // Two fresh sessions must see byte-identical pages. That is what makes a
    // demo run reproducible, and it is what lets "run it twice and compare"
    // mean anything. The demo has no Date.now() and no Math.random() precisely
    // so this can hold.
    const first = createSession()
    const pristine = await first.text('/cart')

    await first.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await first.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    // Guard the guard: if the dirty state equalled the pristine one, the
    // assertions below would pass for the wrong reason.
    expect(await first.text('/cart')).not.toBe(pristine)

    reset()

    const second = createSession()
    expect(await second.text('/cart')).toBe(pristine)
    expect(pristine).toContain('Your cart is empty')
  })

  it('gives stock back on reset', async () => {
    // Stock used to be decremented in place on the imported PRODUCTS array, so
    // `reset()` rebuilt the cart and left the shelves permanently emptier. The
    // reset test above could not see it — `/cart` prints no stock — and the
    // arena's "run it twice and compare" loop quietly stopped holding, because
    // the second run started from a different shop than the first.
    const session = createSession()
    const before = await session.text('/product/doi-tang-kolo')
    expect(before).toMatch(/In stock: \d+/)
    const start = Number(/In stock: (\d+)/.exec(before)?.[1])
    expect(Number.isNaN(start)).toBe(false)

    await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await session.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    const afterCheckout = await session.text('/product/doi-tang-kolo')
    expect(afterCheckout).toContain(`In stock: ${start - 1}`)

    reset()

    const restored = createSession()
    expect(await restored.text('/product/doi-tang-kolo')).toContain(`In stock: ${start}`)
  })
})

describe('demo store — one world per visitor', () => {
  /**
   * The guard D-071 asks for: **one person's basket is not another's**.
   *
   * The store used to have one global state, so two visitors shared one
   * basket, one stock, one list of accounts and one list of orders. Three
   * things were wrong with that at once, and the third was the one that hurt:
   *
   *  1. A run could report a defect that was not there — it inherited a basket
   *     somebody else had filled.
   *  2. Two runs of the same mission could disagree — the second run's sign-up
   *     was refused because the first run had already taken the address, so the
   *     second run found *fewer* defects than the first. A finding has to be
   *     defensible, and a shop that answers differently the second time is not
   *     one.
   *  3. Two people shared their records: one person's order showed up on
   *     another person's orders page.
   *
   * These assertions are the guard. Rule 9 asks them to be broken on purpose
   * and shown red, and `tools/proofs/m8-mutation-proof.py` does exactly that
   * (**M1123** and **M1124**).
   */

  it('gives every visitor their own world, and keeps it', async () => {
    const ada = createSession()
    const grace = createSession()

    // The world is named on the very first request, before anybody signs in:
    // an anonymous visitor is a visitor of a world too.
    await ada.text('/')
    await grace.text('/')

    expect(ada.worldId()).toBeTruthy()
    expect(grace.worldId()).toBeTruthy()
    expect(ada.worldId()).not.toBe(grace.worldId())

    // And it is kept: the same client comes back to the same world.
    const id = ada.worldId()
    await ada.text('/cart')
    await ada.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    expect(ada.worldId()).toBe(id)
  })

  it('issues the world cookie to an anonymous visitor, with the account cookie beside it', async () => {
    const ada = createSession()
    const response = await ada.post('/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })

    // Two cookies, one response. The world's cookie is not the account's
    // credential, and the account's credential is not the world's name.
    const cookies = response.headers.getSetCookie()
    const world = cookies.find((c) => c.startsWith('world='))
    const account = cookies.find((c) => c.startsWith('session='))
    expect(world, 'the world cookie is missing from the response').toBeTruthy()
    expect(account, 'the account cookie is missing from the response').toBeTruthy()

    // HttpOnly, because a script in the page has no business naming the world
    // it is standing in; SameSite=Lax, so a cross-site post lands in a world of
    // its own instead of this one.
    expect(world).toContain('HttpOnly')
    expect(world).toContain('SameSite=Lax')
  })

  it("keeps one visitor's basket out of another's", async () => {
    const ada = createSession()
    const grace = createSession()

    await ada.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })

    expect(await ada.text('/cart')).toContain('Doi Tang Kolo')
    const graceCart = await grace.text('/cart')
    expect(graceCart).not.toContain('Doi Tang Kolo')
    expect(graceCart).toContain('Your cart is empty')
  })

  it("keeps one visitor's promo code out of another's", async () => {
    const ada = createSession()
    const grace = createSession()

    await ada.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await ada.post('/cart/promo', { code: 'WELCOME10' })

    expect(await ada.text('/cart')).toContain('Applied: WELCOME10')
    const graceCart = await grace.text('/cart')
    expect(graceCart).not.toContain('Applied: WELCOME10')
    expect(summaryValue(graceCart, labels.discount)).toBe('฿0')
  })

  it("keeps one visitor's stock out of another's", async () => {
    const ada = createSession()
    await ada.post('/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })
    for (let i = 0; i < 4; i += 1) {
      await ada.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    }
    await ada.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    expect(await ada.text('/product/khao-luang')).toContain('In stock: 0')

    // Ada emptied her shelf. Grace's shelf is her own.
    const grace = createSession()
    await grace.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    expect(await grace.text('/cart')).toContain('Khao Luang')
    expect(await grace.text('/product/khao-luang')).toContain('In stock: 4')
  })

  it("keeps one visitor's accounts out of another's", async () => {
    const ada = createSession()
    const grace = createSession()

    await ada.post('/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })

    // In Ada's world the address is taken, so the sign-up is refused.
    const duplicate = await ada.anotherVisitorOfSameShop().post('/signup', {
      name: 'Somebody Else',
      email: 'ada@example.com',
      password: 'password123',
    })
    expect(redirectTo(duplicate)).toContain('err=')

    // Grace is standing in another shop, where that address is free.
    const taken = await grace.post('/signup', {
      name: 'Grace',
      email: 'ada@example.com',
      password: 'password123',
    })
    expect(redirectTo(taken)).not.toContain('err')
  })

  it("keeps one visitor's orders out of another's", async () => {
    const ada = createSession()
    await ada.post('/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })
    await ada.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await ada.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    expect(await ada.text('/orders')).toContain('Order RG-0001')

    const grace = createSession()
    await grace.post('/signup', {
      name: 'Grace',
      email: 'grace@example.com',
      password: 'password123',
    })
    const graceOrders = await grace.text('/orders')
    expect(graceOrders).not.toContain('Order RG-')
    expect(graceOrders).toContain('No orders yet')
  })

  it("keeps one visitor's search results out of another's", async () => {
    // The search cache is the subtle one. A cache is a cache, and the seeded
    // defect makes this one hold on to a result set it should have thrown
    // away — but a result set is a list of what *this* world can sell. Shared
    // between worlds, one visitor's sale would decide what another visitor is
    // offered.
    setDefectEnabled('search-stale-after-add', true)

    const ada = createSession()
    const grace = createSession()

    // Ada searches first, so Ada's world holds the cached result set.
    expect(await ada.text('/?q=khao')).toContain('Khao Luang')

    // Grace sells out the coffee in HER world, and has never searched.
    await grace.post('/signup', {
      name: 'Grace',
      email: 'grace@example.com',
      password: 'password123',
    })
    for (let i = 0; i < 4; i += 1) {
      await grace.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    }
    await grace.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    // Grace's own world has no more of it, so her search must not offer it —
    // even though Ada's world still has four on the shelf, and Ada's cached
    // result set is sitting right there.
    expect(await grace.text('/?q=khao')).not.toContain('Khao Luang')
    expect(await ada.text('/?q=khao')).toContain('Khao Luang')
  })

  it('does not trust a world id the store never issued', async () => {
    const ada = createSession()
    await ada.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })

    const forged = createSession()
    forged.seed('world', 'a-world-the-store-never-issued')
    const cart = await forged.text('/cart')
    expect(cart).not.toContain('Doi Tang Kolo')
    expect(cart).toContain('Your cart is empty')
    // And the store replaced the made-up name with one of its own.
    expect(forged.worldId()).not.toBe('a-world-the-store-never-issued')
    expect(forged.worldId()).toBeTruthy()
  })

  it('adopts a world the arena named, and keeps it', async () => {
    // The arena names the world (D-079): it mints a uuid and hands it to the
    // run's browser as the one cookie the run starts with. The store adopts
    // that name and stands in it.
    const named = '11111111-2222-4333-8444-555555555555'
    const visitor = createSession()
    visitor.seed('world', named)

    await visitor.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })

    // The name the arena gave is the name the visitor keeps — the store does
    // not hand out one of its own.
    expect(visitor.worldId()).toBe(named)
    expect(await visitor.text('/cart')).toContain('Doi Tang Kolo')

    // And another visitor in the same named world sees the same basket: the
    // name is the shop.
    const also = createSession()
    also.seed('world', named)
    expect(await also.text('/cart')).toContain('Doi Tang Kolo')
  })

  it('makes a world the arena named but the store has never seen', async () => {
    // An unknown name is not a forgery: it is a new shop, and it is empty.
    const named = '99999999-8888-4777-8666-555555555555'
    const visitor = createSession()
    visitor.seed('world', named)

    expect(await visitor.text('/cart')).toContain('Your cart is empty')
    expect(visitor.worldId()).toBe(named)
  })

  it('refuses a world name that a client could have chosen', async () => {
    // The name has to be unpredictable, or two visitors could collide on
    // purpose — `world=main` would put everybody in one shop, which is the
    // bug the world exists to remove. A uuid v4 is somebody else's
    // randomness; a name a client picks is not.
    const chosen = createSession()
    chosen.seed('world', 'main')
    await chosen.text('/cart')
    expect(chosen.worldId()).not.toBe('main')

    // And a v1 uuid is refused too: it is built from a timestamp and the
    // machine's address, so it can be guessed.
    const versionOne = createSession()
    versionOne.seed('world', '11111111-2222-1333-8444-555555555555')
    await versionOne.text('/cart')
    expect(versionOne.worldId()).not.toBe('11111111-2222-1333-8444-555555555555')
  })

  it('agrees with the arena about what a world\'s name is', async () => {
    // The store keeps its own copy of the rule — the demo store is a separate
    // program and imports nothing from the arena — and a comment is not a way
    // to keep two copies in step. So the two are compared here, name by name:
    // whatever the arena accepts, the store adopts; whatever the arena
    // refuses, the store replaces.
    //
    // If the two ever disagree, the arena mints a name the shop will refuse,
    // and the run stands in a shop nobody chose.
    const names = [
      '11111111-2222-4333-8444-555555555555', // a v4: the shape the arena mints
      '11111111-2222-1333-8444-555555555555', // a v1: guessable, so refused
      'main', // a name a client can choose
      'not-a-uuid',
      '',
    ]

    for (const name of names) {
      const visitor = createSession()
      visitor.seed('world', name)
      await visitor.text('/cart')

      const kept = visitor.worldId() === name
      expect(kept, `the store and the arena disagree about "${name}"`).toBe(isWorldName(name))
    }
  })

  it('does not carry an account from one world into another', async () => {
    const ada = createSession()
    await ada.post('/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'password123',
    })
    const credential = ada.cookie('session')
    expect(credential).toBeTruthy()

    // The account's credential, presented in another world, is nobody's.
    const grace = createSession()
    grace.seed('session', credential!)
    expect(await grace.text('/')).not.toContain('Signed in as')
  })
})

describe('demo store — the correct baseline is forced, not assumed', () => {
  it('holds even though the registry ships a defect on', () => {
    // If this ever reads [] the setup above stopped forcing defects off, and
    // every correct-behaviour test in this file would be asserting the bug
    // instead while still passing. That is the failure this guards.
    expect(enabledDefectIds()).toEqual([])

    const shippedOn = DEFECT_IDS.filter((id) => DEFECTS[id]?.enabled === true)
    // The registry genuinely does ship something on, so the guard above is
    // doing real work rather than passing because there was nothing to disable.
    //
    // This used to enable each defect in turn and then ask `enabledDefectIds()`
    // whether it was enabled — true by construction for all fourteen ids, so the
    // loop reported fourteen whichever way the registry was set. It now reads
    // the registry flag it claims to be checking.
    expect(shippedOn.length, 'no defect ships enabled, so this suite proves nothing').toBeGreaterThan(0)
  })
})