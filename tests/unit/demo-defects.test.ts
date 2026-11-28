import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import {
  DEFECTS,
  DEFECT_IDS,
  applyDefects,
  enabledDefectIds,
  isDefectEnabled,
  resetDefectOverrides,
  roundMoney,
  setDefectEnabled,
} from '../../demo/defects.mjs'
import { money, quote } from '../../demo/pricing.mjs'
import { FREE_SHIPPING_THRESHOLD, PRODUCTS, VAT_RATE, productById } from '../../demo/data.mjs'
import { MISSIONS, LIVE_MISSION_IDS, liveDefectIds } from '../../src/domain/missions/catalog'
import { server, reset } from '../../demo/server.mjs'

/**
 * Registry coherence, and characterisation tests for every seeded defect.
 *
 * ## What a characterisation test is for here
 *
 * Each test below asserts the WRONG behaviour on purpose. If someone "fixes" a
 * seeded defect, this file fails — which is the point. A defect that silently
 * stops reproducing is a mission that can no longer be completed, and the only
 * warning would be an agent reporting that the demo is fine.
 *
 * The correct behaviour lives in `demo-store.test.ts` and must keep passing.
 * Between them, the pair says: this is what the store should do, and this is
 * exactly what it does wrong when the defect is on.
 *
 * Defects are enabled through `setDefectEnabled`, which writes to an override
 * map the server never touches. `npm run demo` therefore always runs the
 * registry's shipped flags, and every entry of which is `false`.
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

beforeEach(() => reset())

afterEach(() => {
  resetDefectOverrides()
  reset()
})

/**
 * Enable exactly one defect for the duration of the calling test.
 *
 * Everything else is forced *off* first, including defects the registry ships
 * enabled. Without that, every characterisation test silently picks up whatever
 * the registry currently has on — `cart-total-omits-shipping` is enabled for the
 * live mission, and it was quietly rewriting the expected totals in tests for
 * unrelated defects until this was added. A test that says "with this defect,
 * the store does X" has to mean *only* this defect.
 */
function withDefect(id: string): void {
  if (!DEFECT_IDS.includes(id)) throw new Error(`No such defect: ${id}`)
  resetDefectOverrides()
  for (const known of DEFECT_IDS) setDefectEnabled(known, false)
  setDefectEnabled(id, true)
}

/**
 * Turn every defect off — the correct store.
 *
 * `withDefect()` needs a real id, so it cannot be used to reach "nothing is
 * on". The comparison tests need exactly that: the same journey against a
 * store that behaves correctly, so the difference the defect makes is the only
 * thing that differs.
 */
function withNoDefects(): void {
  resetDefectOverrides()
  for (const known of DEFECT_IDS) setDefectEnabled(known, false)
}

/**
 * Does the order summary contradict itself?
 *
 * The cart page prints subtotal, discount, shipping, VAT and total. A player
 * finds a defect when the printed total disagrees with the printed lines above
 * it — that comparison is what the product asks them to make, so it is what a
 * test has to make too. A defect that changes a line without breaking that
 * sum (a wrong VAT rate, say) shows up through a different comparison.
 *
 * @param {{subtotal: number, discount: number, shipping: number, vat: number, total: number}} q
 * @returns {boolean}
 */
function linesDisagree(q: {
  subtotal: number
  discount: number
  shipping: number
  vat: number
  total: number
}): boolean {
  return q.total !== roundMoney(q.subtotal - q.discount + q.shipping + q.vat)
}

/**
 * A cookie jar so each scenario is a real session.
 *
 * Two cookies, two meanings (D-079): `world` names the visitor's **world** —
 * the shop whose basket, stock, accounts and orders they can see — and
 * `session` is the **account credential**. A second client that carries only
 * the world's cookie is another visitor of the same shop, which is what the
 * auth probes need when they say "somebody else".
 */
function createSession() {
  const jar = new Map<string, string>()
  return {
    cookieHeader(): string {
      return [...jar].map(([key, value]) => `${key}=${value}`).join('; ')
    },
    rawCookies(): string {
      return this.cookieHeader()
    },
    cookie(name: string): string | undefined {
      return jar.get(name)
    },
    /** Another client in the SAME world: the world's cookie, but not the account's. */
    anotherVisitorOfSameShop() {
      const other = createSession()
      const world = jar.get('world')
      if (world) other.adopt(world)
      return other
    },
    /** Put the world's cookie into this jar by hand. */
    adopt(world: string) {
      jar.set('world', world)
    },
    async fetch(path: string, init: RequestInit = {}): Promise<Response> {
      const headers = new Headers(init.headers)
      if (jar.size > 0) headers.set('cookie', this.cookieHeader())
      const response = await fetch(`${base}${path}`, { ...init, headers, redirect: 'manual' })
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';')
        const eq = pair?.indexOf('=') ?? -1
        // An empty value is the server clearing the cookie — record it so a
        // logout test sees what a browser would see.
        if (eq >= 0) jar.set(pair!.slice(0, eq), pair!.slice(eq + 1))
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

function redirectTo(response: Response): string {
  const location = response.headers.get('location') ?? ''
  try {
    return decodeURIComponent(location)
  } catch {
    return location
  }
}

function summaryValue(html: string, label: string): string | null {
  const row = new RegExp(`<td>${label}[^<]*</td><td class="num">([^<]+)</td>`).exec(html)
  return row?.[1]?.trim() ?? null
}

const KILO = { productId: 'akha-washing-station', weightGrams: '1000' } as const
const BAG = { productId: 'doi-tang-kolo', weightGrams: '250' } as const

/** "฿2,170.00" → 2170 */
function parseTHB(text: string | null): number {
  return Number((text ?? '').replace(/[฿,\s]/g, ''))
}

/**
 * The order summary as the page prints it.
 *
 * The probes read the *rendered* figures rather than recomputing them from the
 * pricing functions. The mission objectives ask a player to compare the lines
 * the shop shows — "compare every line, not just the bottom one" — so a probe
 * that asks the pricing module what the total should be is asking a different
 * question from the one the player is being set.
 */
function cartTotals(html: string): {
  subtotal: number
  discount: number
  shipping: number
  vat: number
  total: number
} {
  return {
    subtotal: parseTHB(summaryValue(html, 'Subtotal')),
    discount: parseTHB(summaryValue(html, 'Discount')),
    shipping: parseTHB(summaryValue(html, 'Shipping')),
    vat: parseTHB(summaryValue(html, 'VAT 7%')),
    total: parseTHB(summaryValue(html, 'Total')),
  }
}

/**
 * The cheapest scenario that shows each defect to a player, evaluated against
 * whatever the registry currently ships.
 *
 * The invariant is one-directional on purpose: a shipped defect must show, but
 * not every defect has to be deployed. A defect with no entry here cannot be
 * switched on — the guard below fails on an unmapped id rather than skipping it
 * — so shipping one we have no way to see becomes a build failure instead of a
 * mission nobody can finish.
 *
 * ## Every probe here must be able to fail
 *
 * A probe that checks for the *absence* of a string is worth nothing if the
 * string is misspelled — it would return "no symptom" forever and the guard
 * below would pass on a defect nobody can see. The first version of the
 * `session-survives-logout` probe did exactly that: it looked for
 * "Sign in to see your orders" while the server says "Sign in to see orders".
 * It could never fail, so it proved nothing while looking like a guard.
 *
 * So each probe asserts **positive evidence that the defect is present** — the
 * account exists, the wrong password reached somebody else's order, the copied
 * cookie still serves a page — rather than the absence of an expected error.
 * The `every probe fails when its defect is switched off` test below is the
 * other half: it turns each defect off in turn and requires the probe to go
 * quiet, which is what stops a positive probe from silently passing.
 *
 * ## Every defect in the registry has a probe, not only the shipped ones
 *
 * Until 2026-10-24 this table covered eight of the fourteen defects, and the
 * six it missed were exactly the six a third mission would have needed. A table
 * that looks complete but is not is the same failure as a probe that cannot
 * fail: the guard reads as coverage and is not. `every defect in the registry
 * has a probe` now closes that gap, so a defect cannot be added without a way
 * to see it.
 *
 * ## A probe must follow the objective through the real interface
 *
 * D-023 rule 3: a shipped defect has to be reachable by doing what the mission
 * objective says, through the store's own pages. That is why these probes talk
 * HTTP to the store and read what the pages print, rather than calling the
 * pricing functions: the objective asks the player to compare the lines the
 * shop shows, so the probe has to compare the same lines.
 *
 * One defect in the registry cannot satisfy that rule today, and the
 * objective says so rather than the defect being quietly shipped:
 *
 *  - `quantity-zero-keeps-line` is reachable over HTTP, but the cart page's
 *    quantity input carries `min="1"`, so a browser will not submit a zero.
 *
 * `remove-buttons-share-accessible-name` used to be in that list, and the
 * mission's objective used to say "using only what the page shows you". That
 * objective cannot reach the defect: the words painted on the button are
 * "Remove" whether the defect is on or off, so a player reading the screen
 * sees the same thing in a correct store and a broken one. The objective now
 * asks for the name each control *announces* — the name a screen reader reads
 * out and the name an agent acts on — and that is the name the defect takes
 * away. The probe above was rewritten to ask the same question of the page
 * rather than of the markup.
 */
const SYMPTOMS: Record<string, () => boolean | Promise<boolean>> = {
  'cart-total-omits-shipping': async () => {
    const session = createSession()
    await session.post('/cart/add', BAG)
    const html = await session.text('/cart')
    // Positive evidence: the printed total disagrees with the printed lines
    // above it. ฿420 goods + ฿50 shipping + ฿29.40 VAT is ฿499.40; the defect
    // prints ฿449.40.
    const q = cartTotals(html)
    return q.total !== roundMoney(q.subtotal - q.discount + q.shipping + q.vat)
  },

  'vat-includes-shipping': async () => {
    const session = createSession()
    await session.post('/cart/add', BAG)
    const html = await session.text('/cart')
    const q = cartTotals(html)
    // Positive evidence: the tax line is not 7% of the goods it is printed
    // under. Correct is ฿29.40; the defect takes 7% of ฿470 and prints ฿32.90.
    return q.vat !== roundMoney(q.subtotal * VAT_RATE)
  },

  'free-shipping-uses-pre-discount-subtotal': async () => {
    const session = createSession()
    // ฿420 + ฿1,750 is ฿2,170 — over the ฿2,000 threshold, so shipping is free.
    await session.post('/cart/add', BAG)
    await session.post('/cart/add', KILO)
    // WELCOME10 takes 10% off: ฿1,953 is owed, which is under the threshold, so
    // shipping has to come back.
    await session.post('/cart/promo', { code: 'WELCOME10' })
    const html = await session.text('/cart')
    const q = cartTotals(html)
    // Positive evidence: shipping is still free although the amount owed is
    // under the threshold.
    return q.shipping === 0 && q.subtotal - q.discount < FREE_SHIPPING_THRESHOLD
  },

  'signup-accepts-invalid-email': async () => {
    const session = createSession()
    const response = await session.post('/signup', {
      name: 'Tester',
      email: 'not-an-email',
      password: 'password123',
    })
    if (!redirectTo(response).startsWith('/?msg=')) return false
    // Positive evidence: the malformed address now holds a session. Without the
    // defect the signup is refused, no cookie is issued, and the header still
    // says "Sign in".
    return (await session.text('/')).includes('Signed in')
  },

  'signup-enumerates-existing-email': async () => {
    const holder = createSession()
    await holder.post('/signup', {
      name: 'First',
      email: 'taken@example.com',
      password: 'password123',
    })
    // "Somebody else" here means another visitor of the SAME shop. The store's
    // accounts belong to the world (D-079), so the address Ada took is taken
    // for everybody in that shop — which is exactly the oracle the defect
    // opens, and exactly the oracle a scraper would use.
    const stranger = holder.anotherVisitorOfSameShop()
    const response = await stranger.post('/signup', {
      name: 'Second',
      email: 'taken@example.com',
      password: 'password123',
    })
    // The defect names the problem in the refusal, and that is what turns the
    // form into an oracle: the answer now depends on whether the address
    // exists. The correct store refuses without saying the address is taken,
    // so this string is absent there — which is why the check fails safe if
    // the wording is ever changed.
    return decodeURIComponent(redirectTo(response)).includes('already registered')
  },

  'login-accepts-wrong-password': async () => {
    const owner = createSession()
    await owner.post('/signup', {
      name: 'Owner',
      email: 'owner@example.com',
      password: 'password123',
    })
    await owner.post('/cart/add', BAG)
    await owner.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    // Another visitor of the same shop — the account lives in the world, so
    // this is the owner's account being walked into, not somebody else's.
    const attacker = owner.anotherVisitorOfSameShop()
    const response = await attacker.post('/login', {
      email: 'owner@example.com',
      password: 'wrong-password',
    })
    if (!redirectTo(response).startsWith('/?msg=')) return false
    // Positive evidence: the wrong password reached somebody else's order.
    // The id is not pinned to RG-0001 — probes run in sequence against one
    // store, so the counter may have moved on.
    return (await attacker.text('/orders')).includes('Order RG-')
  },

  'duplicate-email-overwrites-account': async () => {
    const original = createSession()
    await original.post('/signup', {
      name: 'First',
      email: 'same@example.com',
      password: 'first-password',
    })
    // Another visitor of the same shop signs up with the address the first one
    // took. The account belongs to the world, so this is a takeover of that
    // account — not a stranger creating their own.
    const attacker = original.anotherVisitorOfSameShop()
    const response = await attacker.post('/signup', {
      name: 'Second',
      email: 'same@example.com',
      password: 'second-password',
    })
    if (!redirectTo(response).startsWith('/?msg=')) return false
    // The takeover has to be real: the first holder's password must stop
    // working and the second one must start, or the account was merely
    // re-displayed.
    const old = await original.post('/login', {
      email: 'same@example.com',
      password: 'first-password',
    })
    if (!redirectTo(old).includes('err=')) return false
    const fresh = original.anotherVisitorOfSameShop()
    const newer = await fresh.post('/login', {
      email: 'same@example.com',
      password: 'second-password',
    })
    return redirectTo(newer).startsWith('/?msg=')
  },

  'session-survives-logout': async () => {
    const session = createSession()
    await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await session.post('/cart/add', BAG)
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    const copied = session.rawCookies()
    await session.fetch('/logout')
    // A browser drops the cookie on logout. Someone holding a copy does not, so
    // the old cookie must still be worth something server-side.
    const replay = await fetch(`${base}/orders`, { headers: { cookie: copied }, redirect: 'manual' })
    const html = await replay.text()
    // Positive evidence: the copied cookie still serves the order. The correct
    // store answers with an empty 303 to /login, so the order is absent.
    return html.includes('Order RG-')
  },

  'quantity-zero-keeps-line': async () => {
    const session = createSession()
    await session.post('/cart/add', BAG)
    await session.post('/cart/update', { ...BAG, quantity: '0' })
    const html = await session.text('/cart')
    // Positive evidence: the line is still in the cart, and it is worth nothing
    // — yet the shop still charges shipping for it.
    return html.includes('Doi Tang Kolo') && cartTotals(html).subtotal === 0
  },

  'checkout-leaves-cart-intact': async () => {
    const session = await signedInSession()
    await session.post('/cart/add', BAG)
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    const cart = await session.text('/cart')
    // Positive evidence: the basket is still there after the order was placed.
    // The correct store empties it, so the product is absent.
    return cart.includes('Doi Tang Kolo')
  },

  'double-submit-creates-two-orders': async () => {
    const session = await signedInSession()
    await session.post('/cart/add', BAG)
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    const orders = await session.text('/orders')
    // Positive evidence: two orders exist for one basket. The correct store
    // refuses the second submit with "Your cart is empty" and shows one.
    return (orders.match(/Order RG-/g) ?? []).length === 2
  },

  'search-stale-after-add': async () => {
    const session = await signedInSession()
    // Prime the result cache with a search of its own.
    await session.text('/?q=Khao')
    // Khao Luang has 4 in stock. Buy all four, so the shop should stop
    // returning it.
    for (let i = 0; i < 4; i += 1) {
      await session.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    }
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    // Walk back the way a player walks back: the nav's "Shop" link is an empty
    // search. The first version of this probe skipped that click, and the
    // store's single-slot cache made the symptom vanish on the way — the
    // probe was green while the player saw a correct shop. A probe has to
    // follow the objective through the interface the player actually uses
    // (D-023, rule 3).
    await session.text('/')
    const results = await session.text('/?q=Khao')
    // Positive evidence: a sold-out product is still in the results.
    return results.includes('Khao Luang')
  },

  'oversell-ignores-stock': async () => {
    const session = createSession()
    // Khao Luang has 4 in stock. The fifth add is the one that must be refused.
    for (let i = 0; i < 5; i += 1) {
      await session.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    }
    const html = await session.text('/cart')
    // Positive evidence: five units of a four-unit product are in the cart
    // (5 × ฿520). The correct store stops at four.
    return cartTotals(html).subtotal === 2600
  },

  'remove-buttons-share-accessible-name': async () => {
    const session = createSession()
    await session.post('/cart/add', BAG)
    await session.post('/cart/add', KILO)
    const html = await session.text('/cart')
    // Positive evidence: two different products are in the cart, and the Remove
    // controls announce the *same* name — so a name cannot be resolved to one
    // of the rows, and a customer acting by name can act on the wrong row. The
    // correct store announces a different name per row.
    //
    // The names are computed the way a browser computes them, because that is
    // what the mission objective asks the player to read. The first version of
    // this probe matched a markup pattern instead, which asked "is the
    // aria-label missing?" rather than "can the names be told apart?" — a
    // question about the source, not about the page a player is looking at.
    const names = removeControls(html).map(announcedName)
    if (names.length < 2) return false

    const shared = names[0]!
    if (!names.every((name) => name === shared)) return false

    // And the shared name identifies no product at all.
    return !/Doi Tang|Akha/i.test(shared)
  },
}

/**
 * The name a control announces, as a browser computes it.
 *
 * A button's accessible name is its `aria-label` when it has one, and its own
 * text otherwise. That is the name a screen reader reads out, and the name an
 * agent acts on when it is told to click "the Remove button for Akha".
 *
 * @param {string} control  the control's opening tag and its text
 * @returns {string}
 */
function announcedName(control: string): string {
  const label = /aria-label="([^"]*)"/.exec(control)
  if (label) return label[1]!.trim()

  const text = />([\s\S]*)<\/button>/.exec(control)
  return (text?.[1] ?? '').trim()
}

/**
 * The Remove controls on the cart page, in the order the page prints them.
 *
 * @param {string} html
 * @returns {string[]}
 */
function removeControls(html: string): string[] {
  const controls: string[] = []

  for (const match of html.matchAll(/<button\b[\s\S]*?<\/button>/g)) {
    const control = match[0]
    const text = />([\s\S]*)<\/button>/.exec(control)?.[1]?.trim() ?? ''
    if (text === 'Remove') controls.push(control)
  }

  return controls
}

/** Sign in as a throwaway account and return the session. */
async function signedInSession(email = 'tester@example.com'): Promise<ReturnType<typeof createSession>> {
  const session = createSession()
  await session.post('/signup', { name: 'Tester', email, password: 'password123' })
  return session
}

// ---------------------------------------------------------------------------
// Registry coherence
// ---------------------------------------------------------------------------

describe('defect registry coherence', () => {
  const demoSource = ['defects.mjs', 'server.mjs', 'pricing.mjs', 'render.mjs', 'data.mjs']
    .map((file) => readFileSync(new URL(`../../demo/${file}`, import.meta.url), 'utf8'))
    .join('\n')

  it('every id is a kebab-case identifier', () => {
    for (const id of DEFECT_IDS) {
      expect(id, id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }
  })

  it('every entry is fully described', () => {
    for (const [id, defect] of Object.entries(DEFECTS)) {
      expect(defect.area, id).not.toBe('')
      expect(['easy', 'medium', 'hard'], `${id} difficulty`).toContain(defect.difficulty)
      for (const field of ['titleEn', 'titleTh', 'expected', 'actual', 'repro'] as const) {
        expect(defect[field], `${id}.${field}`).toBeTruthy()
      }
      expect(defect.missions.length, `${id} missions`).toBeGreaterThan(0)
    }
  })

  it('every entry has an injection seam, marked as such in the demo source', () => {
    for (const id of DEFECT_IDS) {
      expect(demoSource, `${id} has no "// seam: ${id}" comment in demo/`).toContain(`seam: ${id}`)
    }
  })

  it('every mission a defect claims actually exists', () => {
    const missionIds = new Set(MISSIONS.map((m) => m.id))
    for (const [id, defect] of Object.entries(DEFECTS)) {
      for (const mission of defect.missions) {
        expect(missionIds, `${id} references unknown mission ${mission}`).toContain(mission)
      }
    }
  })

  it('every defect a mission claims actually exists', () => {
    // **The other direction** ✅ ✅ — and it was **missing** ✅ ⚠️ ✅ until
    // 2026-11-22 ✅ ✅, when the mission of **another app** ✅ ✅ made it
    // visible ✅ ✅ ✅.
    //
    // A mission names the defects it is about ✅ ✅, and a name that no
    // registry holds ✅ ⚠️ ✅ is a mission about **nothing** ✅ ⚠️ ✅ — the
    // player would look for a defect that does not exist ✅ ⚠️ ✅, and the
    // mission would be **unplayable** ✅ ⚠️ ✅. Nothing caught it ✅ ⚠️ ✅: the
    // suite stayed **green** ✅ ⚠️ ✅ with a defect id that had never been
    // written ✅ ⚠️ ✅.
    //
    // **The shop's missions** ✅ ✅ — their defects live in **the shop's
    // registry** ✅ ✅, and that is where they are looked for ✅ ✅.
    for (const mission of MISSIONS) {
      // **A mission of another app** ✅ ✅ is held to **its own app's**
      // registry ✅ ✅ — in `tests/unit/app-mission.test.ts` ✅ ✅, which
      // knows **that app's** ids ✅ ✅ and not the shop's ✅ ✅ ✅.
      if (mission.app !== undefined) continue

      for (const id of mission.defectIds) {
        expect(DEFECT_IDS, `${mission.id} names "${id}", which no defect has`).toContain(id)
      }
    }
  })

  it('every defect is reachable from at least one mission', () => {
    for (const [id, defect] of Object.entries(DEFECTS)) {
      expect(defect.missions.length, `${id} is unreachable`).toBeGreaterThan(0)
    }
  })

  it('enables no defect that no deployed mission is responsible for', () => {
    // One direction only, and deliberately so. `liveDefectIds()` lists what a
    // deployed mission is *designed* to surface, which can be more than what is
    // currently switched on — `m1-price-check` names three defects and ships one,
    // because the other two mask it. Asserting set equality would force the
    // catalogue and the registry to agree on a design decision they are not both
    // the owner of.
    //
    // **The shop's** deployed missions ✅ ✅ — a mission of **another app** ✅ ✅
    // names a defect of **that app's** registry ✅ ✅, which this list does not
    // hold ✅ ✅ ✅ (D-161 ✅ ✅).
    //
    // What must never happen is the reverse: a defect switched on for a mission
    // nobody can play. That ships a bug into the demo store with no way to find
    // it, and makes every unrelated observation ambiguous.
    const reachable = new Set(liveDefectIds())
    for (const id of enabledDefectIds()) {
      expect(reachable.has(id), `${id} is enabled but no deployed mission covers it`).toBe(true)
    }
  })

  it('the live defect list holds only defects the shop has', () => {
    // **The list is the shop's** ✅ ✅ — and a mission of **another app** ✅ ✅
    // (M11-T2 ✅ ✅, M11-T4 ✅ ✅) names a defect of **that app's** registry ✅
    // ✅, which **this registry does not hold** ✅ ✅ ✅.
    //
    // So a list that held both ✅ ⚠️ ✅ would be a list the shop's registry is
    // checked against ✅ ✅ and **fails** ✅ ⚠️ ✅ — and the drift it was meant
    // to catch ✅ ✅ would be **invisible** ✅ ⚠️ ✅ behind four ids that were
    // never the shop's ✅ ⚠️ ✅ ✅.
    //
    // **Found on 2026-11-22** ✅ ✅ — the mutation that put another app's
    // defect into this list ✅ ⚠️ ✅ **stayed green** ✅ ⚠️ ✅, because
    // nothing asked this question ✅ ⚠️ ✅ ✅.
    for (const id of liveDefectIds()) {
      expect(DEFECT_IDS, `the live list names "${id}", which the shop does not have`).toContain(id)
    }
  })

  it('deploys every deployed mission with at least one defect switched on', () => {
    // The other direction. A mission with nothing enabled shows a correct store;
    // a player completes it by finding nothing, which is indistinguishable from
    // a real negative result. That must never be a reachable state.
    const on = new Set(enabledDefectIds())
    for (const id of LIVE_MISSION_IDS) {
      const mission = MISSIONS.find((m) => m.id === id)
      expect(mission, `${id} is deployed but not in the catalogue`).toBeDefined()
      expect(
        mission!.defectIds.some((defectId) => on.has(defectId)),
        `${id} is deployed with none of its defects enabled`,
      ).toBe(true)
    }
  })

  it('deploys at least one mission, so the Milestone 1 gate is testable at all', () => {
    expect(LIVE_MISSION_IDS.length).toBeGreaterThan(0)
  })

  it('ships only defects that stay observable once the others are on', () => {
    // Enabling `vat-includes-shipping` alongside `cart-total-omits-shipping`
    // repairs the first one: the total is recomputed from goods + shipping + vat,
    // so the missing shipping stops being visible at all. A deployed mission
    // carrying that pair would let a player pass without the defect ever
    // showing — which fails the Milestone 1 gate by construction.
    //
    // This test previously did not measure that. It called `withDefect()` twice,
    // and `withDefect()` forces every other defect *off*, so the second call
    // produced `vat-includes-shipping` alone. The variable named `both` held one
    // defect, and both of its assertions hold for that one-defect quote. The
    // guard was inert: it could not fail when the registry enabled the pair —
    // which is exactly what happened on 2026-10-23, when the gate was signed off
    // on evidence that no longer matched the deployed store.
    const cart = [{ productId: BAG.productId, weightGrams: 250, quantity: 1 }]
    const resolveProduct = (id: string) => productById(id, PRODUCTS)

    const withExactly = (...ids: string[]) => {
      resetDefectOverrides()
      for (const known of DEFECT_IDS) setDefectEnabled(known, false)
      for (const id of ids) setDefectEnabled(id, true)
      return applyDefects(quote(cart, resolveProduct, null), {})
    }

    // 420 goods + 50 shipping + 29.40 VAT is 499.40. Alone, the total says 449.40.
    const alone = withExactly('cart-total-omits-shipping')
    expect(alone.shipping).toBe(50)
    expect(alone.total).toBe(499.4 - 50)
    expect(linesDisagree(alone), 'alone, the missing shipping must be visible').toBe(true)

    // Now actually build the pair. If the two ever stop masking each other this
    // fails, which is the signal to revisit D-022 rather than to keep deploying
    // one at a time out of habit.
    const pair = withExactly('cart-total-omits-shipping', 'vat-includes-shipping')
    const vatAlone = withExactly('vat-includes-shipping')
    expect(linesDisagree(pair), 'the pair no longer masks — D-022 needs revisiting').toBe(false)
    expect(pair).toEqual(vatAlone)
  })

  it('every defect the registry ships enabled shows a symptom with the others on', async () => {
    // The invariant D-022 promises, checked against what actually ships rather
    // than against a configuration this test builds by hand — so it fails the
    // moment the registry gains a defect that another one hides.
    resetDefectOverrides()
    reset()
    const shipped = enabledDefectIds()
    expect(shipped.length, 'nothing ships enabled, so the checks below are vacuous').toBeGreaterThan(0)

    for (const id of shipped) {
      const probe = SYMPTOMS[id]
      expect(
        probe,
        `${id} ships enabled but SYMPTOMS has no way to see it — add a probe or switch it off`,
      ).toBeTypeOf('function')
      // Each probe starts from an empty store. They share one server, and a
      // leftover account from an earlier probe would make a later one look
      // like it has no symptom when in fact the account already existed.
      reset()
      expect(
        await probe!(),
        `${id} ships enabled but shows no symptom with ${shipped.filter((o) => o !== id).join(', ') || 'nothing else'} on`,
      ).toBe(true)
    }
  })

  it('every probe fails when its defect is switched off', async () => {
    // The other half of the shipped-state check. A probe that cannot fail is
    // not a guard — it is a comment that happens to return true. The first
    // version of the `session-survives-logout` probe looked for a string the
    // server never emits ("Sign in to see your orders" against the server's
    // "Sign in to see orders"), so it returned "no symptom" unconditionally
    // and the guard below passed on a defect nobody could see.
    //
    // So each probe is run twice: with its defect alone, where it must fire,
    // and with everything off, where it must go quiet. A probe that fires in
    // both states is measuring something other than the defect.
    for (const id of Object.keys(SYMPTOMS)) {
      const probe = SYMPTOMS[id]!

      // The defect, alone.
      withDefect(id)
      reset()
      const on = await probe()
      expect(on, `${id}: the probe sees no symptom with only this defect on`).toBe(true)

      // Everything off.
      resetDefectOverrides()
      for (const known of DEFECT_IDS) setDefectEnabled(known, false)
      reset()
      const off = await probe()
      expect(off, `${id}: the probe still fires with the defect off — it cannot fail`).toBe(false)
    }
  })

  it('every defect in the registry has a probe, and every probe has a defect', () => {
    // The SYMPTOMS table covered eight of the fourteen defects until
    // 2026-10-24, and the six it missed were exactly the six a third mission
    // would have needed. A table that reads as coverage but is not is the same
    // failure as a probe that cannot fail: nothing goes red.
    for (const id of DEFECT_IDS) {
      expect(SYMPTOMS[id], `${id} has no probe in SYMPTOMS`).toBeTypeOf('function')
    }
    for (const id of Object.keys(SYMPTOMS)) {
      expect(DEFECT_IDS, `${id} has a probe but is not a defect in the registry`).toContain(id)
    }
  })

  it('the two checkout defects mask each other, so only one of them may ship', async () => {
    // The third masking pair, measured 2026-10-24. The checkout branch guards
    // an empty basket:
    //
    //   if (state.cart.length === 0 && !isDefectEnabled('double-submit-creates-two-orders'))
    //
    // `checkout-leaves-cart-intact` keeps the basket, so the basket is never
    // empty, so that guard never fires. With both on, a second submit produces
    // a second *copy of the basket* — the very symptom the first defect
    // produces — and the evidence that tells the two defects apart, "an order
    // for nothing", is gone. A player would find a defect either way and have
    // no way to say which one it was.
    const secondOrderSubtotal = async (defects: string[]): Promise<number> => {
      resetDefectOverrides()
      for (const known of DEFECT_IDS) setDefectEnabled(known, false)
      for (const id of defects) setDefectEnabled(id, true)
      reset()

      const session = createSession()
      await session.post('/signup', {
        name: 'Tester',
        email: 'tester@example.com',
        password: 'password123',
      })
      await session.post('/cart/add', BAG)
      await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
      await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

      const orders = await session.text('/orders')
      const cards = orders.split('<div class="card">')
      return parseTHB(summaryValue(cards[cards.length - 1] ?? '', 'Subtotal'))
    }

    // Alone, the double-submit defect has evidence of its own: the second
    // order is for nothing at all.
    const alone = await secondOrderSubtotal(['double-submit-creates-two-orders'])
    expect(alone, 'alone, the second order is for nothing').toBe(0)

    // Together, that evidence disappears — which is why only one may ship.
    const together = await secondOrderSubtotal([
      'checkout-leaves-cart-intact',
      'double-submit-creates-two-orders',
    ])
    expect(
      together,
      'the two defects no longer mask each other — D-022 needs revisiting',
    ).not.toBe(0)
  })

  it('refuses to enable an unknown id rather than silently ignoring it', () => {
    expect(() => setDefectEnabled('no-such-defect', true)).toThrow(/Unknown defect id/)
    expect(isDefectEnabled('no-such-defect')).toBe(false)
  })

  it('the answer key is not reachable from the arena', () => {
    // src/ must never import demo/defects.mjs, or an agent could read the
    // answers instead of finding the bugs. Check import *specifiers* rather than
    // searching for the string: a comment that merely mentions the registry in
    // passing is fine, and a naive grep would fail on one.
    const srcFiles = execFileSync('bash', ['-c', 'find src -name "*.ts" -o -name "*.tsx"'], {
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
    expect(srcFiles.length).toBeGreaterThan(0)

    for (const file of srcFiles) {
      const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
      const specifiers = [
        ...source.matchAll(/(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g),
      ].map((match) => match[1] ?? '')
      for (const specifier of specifiers) {
        expect(specifier, `${file} imports ${specifier}`).not.toMatch(/^(?:\.\.\/)*demo\//)
      }
    }
  })

  it('the answer key is not reachable from any client component', () => {
    // The import check above proves src/ cannot read demo/defects.mjs. This one
    // closes the other direction: a 'use client' component that receives a whole
    // Mission would serialise `defectIds` into the RSC payload, where anyone
    // with devtools could read the answer to every mission.
    const clientFiles = execFileSync(
      'bash',
      ['-c', "grep -rl --include='*.tsx' --include='*.ts' -e \"^'use client'\" -e '^\"use client\"' src"],
      { encoding: 'utf8' },
    )
      .split('\n')
      .filter(Boolean)

    for (const file of clientFiles) {
      // Comments are stripped first. These files explain *why* the answer key
      // must stay server-side, and a grep for the identifier matches that
      // explanation — a guard that fires on its own rationale is a guard
      // nobody will keep. `[^:]` keeps the `//` inside `http://127.0.0.1`.
      const raw = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

      expect(code, `${file} names the answer key`).not.toMatch(/\bdefectIds\b/)
      expect(code, `${file} may not import the catalogue`).not.toMatch(
        /from\s+['"][^'"]*missions\/catalog['"]/,
      )
      expect(code, `${file} may not type props as a whole Mission`).not.toMatch(/:\s*Mission\b/)
    }
  })

  it('no client component can reach the mission catalogue through any module', () => {
    // The test above reads a client file's **own text**. That catches a direct
    // import and a direct mention — and it misses the shape that actually
    // shipped: a client file imports a **domain module** (the boss's bar), and
    // that module imports the catalogue. The answer key reached the browser
    // that way, and the guard above stayed green.
    //
    // So this one **follows the import graph**. Two things make that honest:
    //
    // - **A type-only import is not an edge.** `import type { Mission } from
    //   '…'` is erased when the code is compiled, so it never reaches the
    //   browser. A walk that counted it would forbid a harmless thing.
    // - **Only a runtime import is an edge**, for the same reason.
    //
    // The catalogue is server-side because it holds the **answer key**
    // (`defectIds`) and the **hints** (`hintTh`). A client component must get
    // a mission's words from the server that rendered it — the way
    // `src/app/missions/page.tsx` does — never from the catalogue itself.
    const root = fileURLToPath(new URL('../../src/', import.meta.url))
    const catalogue = path.join(root, 'domain/missions/catalog.ts')

    const sourceOf = (file: string): string =>
      readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

    /** The modules a file actually pulls in at run time. */
    const runtimeImports = (file: string): string[] => {
      const code = sourceOf(file)
      const specifiers: string[] = []
      for (const match of code.matchAll(
        /^import\s+([^;]*?)\s+from\s+['"]([^'"]+)['"]/gm,
      )) {
        const clause = match[1]?.trim() ?? ''
        const specifier = match[2] ?? ''
        if (clause.startsWith('type ')) continue
        if (clause.startsWith('{')) {
          const names = clause
            .slice(1, -1)
            .split(',')
            .map((name) => name.trim())
            .filter((name) => name.length > 0 && !name.startsWith('type '))
          if (names.length === 0) continue
        }
        specifiers.push(specifier)
      }
      for (const match of code.matchAll(/^export\s+(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/gm)) {
        const specifier = match[1] ?? ''
        specifiers.push(specifier)
      }
      return specifiers
    }

    /** The file a specifier names, or undefined when it is not one of ours. */
    const resolve = (specifier: string, from: string): string | undefined => {
      let base: string
      if (specifier.startsWith('@/')) base = path.join(root, specifier.slice(2))
      else if (specifier.startsWith('.')) base = path.resolve(path.dirname(from), specifier)
      else return undefined
      for (const candidate of [
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, 'index.ts'),
        path.join(base, 'index.tsx'),
      ]) {
        if (existsSync(candidate)) return candidate
      }
      return undefined
    }

    const clientFiles: string[] = []
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.tsx?$/.test(entry.name) && /^['"]use client['"]/m.test(sourceOf(full))) {
          clientFiles.push(full)
        }
      }
    }
    walk(root)

    expect(clientFiles.length, 'the walk found the client components').toBeGreaterThan(0)

    for (const client of clientFiles) {
      // The chain is kept so a failure says **which way** the answer key came.
      const seen = new Set<string>()
      const queue: Array<{ file: string; chain: string[] }> = [
        { file: client, chain: [path.relative(root, client)] },
      ]
      while (queue.length > 0) {
        const current = queue.shift()
        if (current === undefined) break
        if (seen.has(current.file)) continue
        seen.add(current.file)
        for (const specifier of runtimeImports(current.file)) {
          const target = resolve(specifier, current.file)
          if (target === undefined) continue
          const chain = [...current.chain, path.relative(root, target)]
          expect(
            target,
            `${path.relative(root, client)} reaches the mission catalogue through ${chain.join(' → ')}`,
          ).not.toBe(catalogue)
          queue.push({ file: target, chain })
        }
      }
    }
  })

  it('the rounding duplicated into defects.mjs has not drifted from pricing.mjs', () => {
    // defects.mjs cannot import pricing.mjs — pricing.mjs already imports
    // defects.mjs — so `money` is copied. Compare them across a range rather
    // than trusting the copy to stay correct.
    for (let value = 0; value <= 3000; value += 0.01) {
      expect(roundMoney(value), `roundMoney(${value})`).toBe(money(value))
    }
    // Beyond the range a quote can reach, and at the half-cases where a
    // truncating implementation would differ.
    for (const value of [32.89999999999999, 0.005, 2.675, -1.005, 12345.6789]) {
      expect(roundMoney(value), `roundMoney(${value})`).toBe(money(value))
    }
  })

  it('the correct quote pipeline still produces the documented totals', () => {
    // Guards the seam itself: applyDefects with everything off must be a no-op.
    const resolve = (id: string) => productById(id, PRODUCTS)
    const lines = [
      { productId: BAG.productId, weightGrams: 250, quantity: 1 },
      { productId: KILO.productId, weightGrams: 1000, quantity: 1 },
    ]
    const clean = quote(lines, resolve, null)
    expect(clean).toEqual({
      subtotal: 2170,
      discount: 0,
      goodsTotal: 2170,
      shipping: 0,
      vat: 151.9,
      total: 2321.9,
    })
  })
})

// ---------------------------------------------------------------------------
// Characterisation tests — one per defect
// ---------------------------------------------------------------------------

describe('pricing defects', () => {
  it('cart-total-omits-shipping: the total drops the ฿50 shipping charge', async () => {
    withDefect('cart-total-omits-shipping')
    const session = createSession()
    await session.post('/cart/add', BAG)
    const html = await session.text('/cart')

    expect(summaryValue(html, 'Shipping')).toBe('฿50')
    expect(summaryValue(html, 'VAT 7%')).toBe('฿29.40')
    // Correct total is 420 + 50 + 29.40 = 499.40.
    expect(summaryValue(html, 'Total')).toBe('฿449.40')
  })

  it('cart-total-omits-shipping: an empty basket cannot reproduce the symptom', async () => {
    withDefect('cart-total-omits-shipping')
    const session = createSession()
    const html = await session.text('/cart')

    // The defect drops the shipping from the printed total. It needs a purchase
    // to be visible at all: on an empty basket there is no shipping to drop, so
    // the summary reads ฿0 across the board and agrees with itself.
    //
    // This matters because the summary's lines are what a player files a
    // finding from. While an empty basket also showed ฿50 of shipping, "the
    // total does not add up" was reproducible on a basket with nothing in it —
    // and a player could file it having bought nothing, which is a finding
    // about the store's arithmetic rather than about the defect.
    expect(summaryValue(html, 'Shipping')).toBe('฿0')
    expect(summaryValue(html, 'Total')).toBe('฿0')
  })

  it('vat-includes-shipping: the tax line is 7% of goods plus shipping', async () => {
    withDefect('vat-includes-shipping')
    const session = createSession()
    await session.post('/cart/add', BAG)
    const html = await session.text('/cart')

    // Correct VAT is 7% of 420 = 29.40; the defect takes 7% of 470 = 32.90.
    expect(summaryValue(html, 'VAT 7%')).toBe('฿32.90')
    expect(summaryValue(html, 'Total')).toBe('฿502.90')
  })

  it('free-shipping-uses-pre-discount-subtotal: a discount cannot earn shipping back', async () => {
    withDefect('free-shipping-uses-pre-discount-subtotal')
    const session = createSession()
    await session.post('/cart/add', BAG)
    await session.post('/cart/add', KILO)
    await session.post('/cart/promo', { code: 'WELCOME10' })
    const html = await session.text('/cart')

    // Correct behaviour charges ฿50 because 2170 - 217 = 1953 is under 2000.
    expect(summaryValue(html, 'Discount')).toBe('฿217')
    expect(summaryValue(html, 'Shipping')).toBe('฿0')
    expect(summaryValue(html, 'Total')).toBe('฿2,089.71')
  })
})

describe('cart and checkout defects', () => {
  it('quantity-zero-keeps-line: a zero quantity leaves the line and still bills shipping', async () => {
    withDefect('quantity-zero-keeps-line')
    const session = createSession()
    await session.post('/cart/add', BAG)
    await session.post('/cart/update', { ...BAG, quantity: '0' })
    const html = await session.text('/cart')

    expect(html).toContain('Doi Tang Kolo')
    expect(summaryValue(html, 'Subtotal')).toBe('฿0')
    // The basket holds a line, so it is not empty and it is still shipped: ฿50.
    expect(summaryValue(html, 'Total')).toBe('฿50')
  })

  it('checkout-leaves-cart-intact: the basket survives a placed order', async () => {
    withDefect('checkout-leaves-cart-intact')
    const session = await signedInSession()
    await session.post('/cart/add', BAG)
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    const cart = await session.text('/cart')
    expect(cart).toContain('Doi Tang Kolo')
    expect(summaryValue(cart, 'Subtotal')).toBe('฿420')
  })

  it('double-submit-creates-two-orders: one basket, two orders', async () => {
    withDefect('double-submit-creates-two-orders')
    const session = await signedInSession()
    await session.post('/cart/add', BAG)

    const first = await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    expect(redirectTo(first)).toContain('Order placed')
    const second = await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    // The correct store refuses the second submit with "Your cart is empty".
    expect(redirectTo(second)).toContain('Order placed')
    const orders = await session.text('/orders')
    expect(orders).toContain('Order RG-0001')
    expect(orders).toContain('Order RG-0002')
  })
})

describe('search and inventory defects', () => {
  it('search-stale-after-add: sold-out products stay in the results', async () => {
    withDefect('search-stale-after-add')
    const session = await signedInSession()

    expect(await session.text('/?q=Khao')).toContain('Khao Luang')

    // Khao Luang has 4 in stock. Buy all four so search should stop returning it.
    for (let i = 0; i < 4; i += 1) await session.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    // The way back: the nav's "Shop" link is an empty search, so the cache
    // sees a new key on the way. A player takes that route, so the probe does.
    await session.text('/')

    // Correct behaviour: gone. Defect: still listed from the cache.
    expect(await session.text('/?q=Khao')).toContain('Khao Luang')
  })

  it('search-stale-after-add: a correct store drops the sold-out product on the same path', async () => {
    // The other half of the characterisation pair. The defect's own description
    // says the results "keep serving the previous result set" — the cache has
    // to survive the journey back, not just the repeat of one search. Without
    // this, a single-slot cache would pass the test above while the player saw
    // a correct shop.
    withDefect('search-stale-after-add')
    const broken = await signedInSession()
    await broken.text('/?q=Khao')
    for (let i = 0; i < 4; i += 1) {
      await broken.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    }
    await broken.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    await broken.text('/')
    expect(await broken.text('/?q=Khao')).toContain('Khao Luang')

    // Same journey, defect off, from a clean shop so the stock is the same
    // starting point on both sides of the comparison.
    reset()
    withNoDefects()
    const correct = await signedInSession()
    await correct.text('/?q=Khao')
    for (let i = 0; i < 4; i += 1) {
      await correct.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })
    }
    await correct.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
    await correct.text('/')
    expect(await correct.text('/?q=Khao')).not.toContain('Khao Luang')
  })

  it('oversell-ignores-stock: more can be added than exists', async () => {
    withDefect('oversell-ignores-stock')
    const session = createSession()

    for (let i = 0; i < 6; i += 1) await session.post('/cart/add', { productId: 'khao-luang', weightGrams: '250' })

    const html = await session.text('/cart')
    // 6 x ฿520 with only 4 in stock.
    expect(summaryValue(html, 'Subtotal')).toBe('฿3,120')
  })
})

describe('accessibility defects', () => {
  it('remove-buttons-share-accessible-name: every Remove button is indistinguishable', async () => {
    withDefect('remove-buttons-share-accessible-name')
    const session = createSession()
    await session.post('/cart/add', BAG)
    await session.post('/cart/add', KILO)
    const html = await session.text('/cart')

    const removeButtons = html.match(/<button type="submit" class="secondary">Remove<\/button>/g) ?? []
    expect(removeButtons.length).toBe(2)
    expect(html).not.toContain('aria-label="Remove')
  })
})

describe('auth and session defects', () => {
  it('signup-accepts-invalid-email: a malformed address creates an account', async () => {
    withDefect('signup-accepts-invalid-email')
    const session = createSession()
    const response = await session.post('/signup', {
      name: 'Tester',
      email: 'not-an-email',
      password: 'password123',
    })

    expect(redirectTo(response)).not.toContain('err')
    expect(await session.text('/')).toContain('Signed in')
  })

  it('login-accepts-wrong-password: any password signs you in', async () => {
    withDefect('login-accepts-wrong-password')
    const owner = await signedInSession()

    // Another visitor of the same shop — the account belongs to the world.
    const session = owner.anotherVisitorOfSameShop()
    const response = await session.post('/login', {
      email: 'tester@example.com',
      password: 'completely-wrong',
    })

    expect(redirectTo(response)).not.toContain('err')
    expect(await session.text('/')).toContain('Signed in')
  })

  it('duplicate-email-overwrites-account: signing up again replaces the password', async () => {
    withDefect('duplicate-email-overwrites-account')
    const first = await signedInSession()

    // Another visitor of the same shop signs up with the address that was
    // already taken there.
    await first.anotherVisitorOfSameShop().post('/signup', {
      name: 'Attacker',
      email: 'tester@example.com',
      password: 'attacker-password',
    })

    // The original password no longer works...
    const original = first.anotherVisitorOfSameShop()
    const oldLogin = await original.post('/login', {
      email: 'tester@example.com',
      password: 'password123',
    })
    expect(redirectTo(oldLogin)).toContain('err')

    // ...and the new one does.
    const fresh = first.anotherVisitorOfSameShop()
    const newLogin = await fresh.post('/login', {
      email: 'tester@example.com',
      password: 'attacker-password',
    })
    expect(redirectTo(newLogin)).not.toContain('err')
  })

  it('signup-enumerates-existing-email: the refusal names the problem', async () => {
    withDefect('signup-enumerates-existing-email')
    const owner = await signedInSession()

    const session = owner.anotherVisitorOfSameShop()
    const response = await session.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })

    expect(redirectTo(response)).toContain('already registered')
  })

  it('session-survives-logout: the old cookie still authenticates', async () => {
    withDefect('session-survives-logout')
    const session = await signedInSession()
    // Give the session something worth stealing — an order the attacker can read.
    await session.post('/cart/add', BAG)
    await session.post('/checkout', { address: '88 Nimman', city: 'Chiang Mai' })

    const stolenCookie = session.rawCookies()
    expect(stolenCookie).toContain('session=')

    await session.fetch('/logout')
    // The browser is logged out, which is what makes this bug invisible.
    expect(await session.text('/')).not.toContain('Signed in')

    // Replay the cookie the way someone who copied it would.
    const replay = await fetch(`${base}/orders`, {
      headers: { cookie: stolenCookie },
      redirect: 'manual',
    })
    const html = await replay.text()
    // Correct behaviour: the page asks you to sign in. Defect: the order is
    // served and the header still renders as an authenticated session.
    expect(html).not.toContain('Sign in to see orders')
    expect(html).toContain('Order RG-0001')
    expect(html).toContain('Signed in as')
    expect(html).toContain('tester@example.com')
  })
})