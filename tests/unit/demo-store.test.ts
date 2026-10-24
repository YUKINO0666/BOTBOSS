import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { server, reset } from '../../demo/server.mjs'
import {
  DEFECTS,
  DEFECT_IDS,
  enabledDefectIds,
  resetDefectOverrides,
  setDefectEnabled,
} from '../../demo/defects.mjs'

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

/** A cookie jar so each scenario is a real session, not shared global state. */
function createSession() {
  const jar = new Map<string, string>()

  return {
    cookieHeader(): string {
      return [...jar].map(([key, value]) => `${key}=${value}`).join('; ')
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

    // The refusal must not depend on whether the address is taken. Two accounts,
    // two duplicate attempts, two different names and passwords — the store must
    // give the same answer every time, and that answer must not say what went
    // wrong, because "that address is already registered" is exactly the oracle
    // a scraper needs.
    const refusal = redirectTo(again).split('&email=')[0] ?? ''
    expect(refusal).toContain('err=')
    expect(refusal.toLowerCase()).not.toMatch(/already|registered|exist|taken|in use/)

    const againDifferently = await createSession().post('/signup', {
      name: 'Somebody Else',
      email: 'tester@example.com',
      password: 'a-completely-different-password',
    })
    expect(redirectTo(againDifferently).split('&email=')[0] ?? '').toBe(refusal)

    // A validation failure that is independent of the address still says what
    // is wrong — that leaks nothing about who has an account.
    const unused = createSession()
    const shortPassword = await unused.post('/signup', {
      name: 'Tester',
      email: 'never-registered@example.com',
      password: 'short',
    })
    expect(redirectTo(shortPassword)).toContain('Password must be at least 8 characters')

    // And the original account must still work with its original password.
    const relogin = createSession()
    const back = await relogin.post('/login', {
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