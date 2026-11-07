import { roundMoney } from '../../../demo/defects.mjs'
import { FREE_SHIPPING_THRESHOLD, VAT_RATE } from '../../../demo/data.mjs'

/**
 * The **probes** — the cheapest journey that shows each seeded defect to a
 * player.
 *
 * ## Why these live here
 *
 * A probe answers one question: *is this fault showing, right now, in the shop
 * the player is looking at?* Two things need that answer, and they must get
 * the **same** answer:
 *
 * - the characterisation suite (`tests/unit/demo-defects.test.ts`), which asks
 *   it of a shop whose faults were switched on **in the test's own map**;
 * - the scenario suite (`tests/unit/demo-scenario.test.ts`), which asks it of a
 *   shop whose fault was switched on **through the shop's own scenario**
 *   (M9-T3).
 *
 * ## Why there are two copies, and what holds them together
 *
 * The characterisation suite keeps its own copy of these probes. M9-T3's own
 * acceptance says the existing characterisation tests pass **unchanged**, so
 * that file is not this milestone's to edit — and a file that must not change
 * cannot be changed to import from here.
 *
 * So there are two copies, and what holds them together is **not** a promise
 * in a comment: it is the test in the scenario suite that arms every fault
 * **both ways** — through the test's override map and through the shop's own
 * scenario — and requires the same answer. A copy that drifted would give two
 * answers and that test would go red.
 *
 * ## What a probe has to be
 *
 * **Positive evidence that the fault is present** — the account exists, the
 * wrong password reached somebody else's order, the copied cookie still serves
 * a page — rather than the absence of an expected error. A probe that looks
 * for a string the shop never emits returns "no symptom" forever and proves
 * nothing while looking like a guard. The first version of the
 * `session-survives-logout` probe did exactly that.
 *
 * And a probe has to follow the objective **through the shop's own pages**
 * (D-023, rule 3): a probe that takes a shortcut the player cannot take is
 * green while the player sees a correct product.
 *
 * ## The base address
 *
 * The probes talk to a shop over HTTP, so they are given the address of the
 * shop they are talking to — as a **getter**, because the address is known
 * only once the shop has bound its port.
 */

export type DemoProbe = () => boolean | Promise<boolean>

/**
 * A client of the shop — a cookie jar and three requests.
 *
 * The jar matters: the shop is **a world per visitor** (D-079), so a client
 * that forgets its cookie is a visitor who walks into an empty shop. A test
 * that adds to a basket and then reads the cart with a *new* client reads a
 * different shop's basket, and sees nothing.
 *
 * @param getBase  the shop's address, as a getter (the port is known late)
 */
export function createDemoSession(getBase: () => string) {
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
      const other = createDemoSession(getBase)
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
      const response = await fetch(`${getBase()}${path}`, { ...init, headers, redirect: 'manual' })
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

/** The two things the probes put in a basket. */
const KILO = { productId: 'akha-washing-station', weightGrams: '1000' } as const
const BAG = { productId: 'doi-tang-kolo', weightGrams: '250' } as const

/**
 * Build the probe table for one shop.
 *
 * @param getBase  the shop's address, as a getter (the port is known late)
 */
export function createDemoProbes(getBase: () => string): Record<string, DemoProbe> {
  const createSession = () => createDemoSession(getBase)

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

  /** "฿2,170.00" → 2170 */
  function parseTHB(text: string | null): number {
    return Number((text ?? '').replace(/[฿,\s]/g, ''))
  }

  /**
   * The order summary as the page prints it.
   *
   * The probes read the *rendered* figures rather than recomputing them from
   * the pricing functions. The mission objectives ask a player to compare the
   * lines the shop shows — "compare every line, not just the bottom one" — so
   * a probe that asks the pricing module what the total should be is asking a
   * different question from the one the player is being set.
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

  return {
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
      const replay = await fetch(`${getBase()}/orders`, {
        headers: { cookie: copied },
        redirect: 'manual',
      })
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
}
