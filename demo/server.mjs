/**
 * The demo store — a deliberately imperfect e-commerce site used as the system
 * under test.
 *
 * Design constraints, all of them load-bearing:
 *
 *  - ZERO dependencies. node:http and node:crypto only.
 *  - DETERMINISTIC. Never calls Date.now() or Math.random(). Orders are stamped
 *    from FIXED_NOW. Two identical runs produce identical output, which is what
 *    makes the characterisation tests in tests/unit/ meaningful.
 *  - NON-DESTRUCTIVE. No purchase, no real payment, no account deletion, no
 *    external request (spec §4, Journey B: destructive actions are not permitted
 *    by default). Checkout is a simulation and says so on the page.
 *  - CORRECT FIRST. The bugs are injected afterwards through named seams in
 *    demo/defects.mjs, not sprinkled through the handlers.
 *  - ONE WORLD PER VISITOR. Everything a visitor can change — the basket, the
 *    promo code, the stock, the search cache, the accounts, the orders — belongs
 *    to the world their cookie names (D-071, D-079). The catalogue is shared;
 *    the state is not.
 *
 * Run with `npm run demo` → http://127.0.0.1:3101
 */

import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

/** @typedef {import('node:http').IncomingMessage} Req */
/** @typedef {import('node:http').ServerResponse} Res */

import {
  CATEGORIES,
  FIXED_NOW,
  GRINDS,
  VAT_RATE,
  productById,
} from './data.mjs'
import { esc, flash, layout, productCard } from './render.mjs'
import { applyDefects, isDefectEnabled } from './defects.mjs'
import { copyFor } from './pages.mjs'
import {
  isBoardStatus,
  moveTask,
  renderBoard,
  renderFilter,
  renderNotFound,
  renderSprint,
  renderTaskPage,
} from './board.mjs'
import {
  bookService,
  renderNotFound as renderBookingNotFound,
  renderSchedule,
  renderService,
  renderServices,
  renderSlots,
} from './booking.mjs'
import {
  renderNotFound as renderHelpdeskNotFound,
  renderQueue,
  renderReport,
  renderTicket,
  renderTickets,
  replyToTicket,
} from './helpdesk.mjs'
import {
  parseLedgerCommand,
  renderLedgerNotFound,
  renderTerminal,
} from './ledger.mjs'
import {
  BOARD_APP,
  BOOKING_APP,
  HELPDESK_APP,
  LEDGER_APP,
  appOfScenario,
  validateContentForApp,
} from './apps.mjs'
import { formatTHB, quote } from './pricing.mjs'
import { applyScenario, defaultScenario, validateScenario } from './scenario.mjs'

const PORT = Number(process.env.DEMO_PORT ?? 3101)

// ---------------------------------------------------------------------------
// State: one world per visitor
// ---------------------------------------------------------------------------

/**
 * @typedef {import('./pricing.mjs').CartLine} CartLine
 * @typedef {import('./pricing.mjs').Quote} Quote
 *
 * @typedef {Object} User
 * @property {string} id
 * @property {string} email
 * @property {string} password
 * @property {string} name
 * @property {string} session
 *
 * @typedef {Object} Order
 * @property {string} id
 * @property {string} userId
 * @property {string} placedAt
 * @property {string} status
 * @property {string} address
 * @property {string} city
 * @property {CartLine[]} items
 * @property {number} subtotal
 * @property {number} discount
 * @property {number} goodsTotal
 * @property {number} shipping
 * @property {number} vat
 * @property {number} total
 *
 * @typedef {Object} World
 * @property {string} id
 * @property {import('./apps.mjs').DemoApp} app  the app this world is (D-085, M9-T18)
 * @property {import('./scenario.mjs').Scenario} scenario  the app this world is in
 * @property {Record<string, Record<string, string>>} content  the words this world's pages are made of
 * @property {CartLine[]} cart
 * @property {string|null} promoCode
 * @property {User[]} users
 * @property {Order[]} orders
 * @property {Map<string, import('./data.mjs').Product[]>} searchCache
 * @property {Record<string, number>} stock
 * @property {import('./scenario.mjs').BoardTask[]} tasks  the board's cards
 * @property {import('./scenario.mjs').BookingService[]} services  the desk's services
 * @property {import('./scenario.mjs').HelpdeskTicket[]} tickets  the helpdesk's tickets
 * @property {Record<string, number>} replies  how many replies each ticket has had
 * @property {import('./scenario.mjs').LedgerTransaction[]} transactions  the ledger's transactions
 * @property {number} seq
 *
 * @typedef {Object} Shop
 * @property {World} world
 * @property {boolean} isNew  true when the store is issuing the world's
 *   cookie — the visitor did not arrive with one
 */

/**
 * The scenario a **new** world is born into (M9-T3).
 *
 * The arena arms the shop before a run starts, and the run's browser arrives
 * with no cookie — so the world the run walks into does not exist yet, and its
 * scenario cannot be named in advance. The armed scenario therefore waits here
 * for the next world to be made, and every world made after it inherits it.
 *
 * It is **not** a global switch on the shop: the faults are read from the
 * world, so two worlds in the same process may be in two different shops at
 * the same time. What is shared is the *arming*, not the shop.
 *
 * @type {import('./scenario.mjs').Scenario}
 */
let pendingScenario = defaultScenario()

/**
 * The app the **next** world will be (M9-T18).
 *
 * The world's app is its scenario's answer — a board's scenario names the
 * board, and the shop's names nothing, so absent means the shop — so this is
 * **derived** from the armed scenario and never stored. A stored copy would
 * be a second answer to "which app is this?", and two answers can disagree:
 * arm a board's scenario and a world that still said "shop" would render the
 * board's words on the shop's pages.
 *
 * @returns {string}
 */
function pendingApp() {
  return appOfScenario(pendingScenario)
}

/**
 * The words a **new** world is born with (M9-T4).
 *
 * The same arrangement as the scenario: the arena arms the shop's wording
 * before the run's browser arrives, so the wording waits here for the next
 * world to be made. An empty object means "the shop's own words" — which is
 * what a shop nobody armed says.
 *
 * @type {Record<string, Record<string, string>>}
 */
let pendingContent = {}

/**
 * A visitor's world: everything about the shop that one visitor can change.
 *
 * The store used to have one global state that every visitor shared — one
 * basket, one stock, one list of accounts. Two things were true at once, and
 * both of them were wrong. A run that inherited somebody else's basket could
 * report a defect that was not there, and **the same mission run twice gave two
 * different answers**: the second run's sign-up was refused because the first
 * run had already taken the address, so the second run found fewer defects
 * than the first. A finding has to be defensible, and a shop that answers
 * differently the second time is not one.
 *
 * So the mutable state moved into the world, and the world is named by the
 * `world` cookie the store hands to every visitor. The catalogue — products,
 * prices, promo codes — stays shared, because a visitor does not change it.
 *
 * **The scenario is the exception, and deliberately so** (M9-T3): a level is a
 * different *shop*, so the scenario belongs to the world as much as the basket
 * does. A visitor who changes nothing still walks into the shop their session
 * was given.
 *
 * @param {string} id
 * @returns {World}
 */
function freshWorld(id) {
  const scenario = pendingScenario
  // The app is the **scenario's** answer (D-085): the shop's scenario names no
  // app, so absent means the shop, and the board's names its own. A world
  // that changed app is a world whose old state is meaningless, so the board
  // carries tasks and no stock, and the shop the other way round.
  const app = appOfScenario(scenario)
  return {
    id,
    app,
    scenario,
    content: pendingContent,
    cart: [],
    promoCode: null,
    users: [],
    orders: [],
    // Search results are recomputed on every request. The seeded defect makes
    // this a cache instead; until it is enabled the map stays empty.
    searchCache: new Map(),
    // Stock lives in the world, not on the product objects.
    //
    // Checkout used to do `p.stock -= quantity` on the imported `PRODUCTS`
    // array. That is a permanent edit to module state: `reset()` replaced
    // `state` with a fresh object and the stock never came back. One checkout,
    // and every later run saw a different shop — which quietly breaks the one
    // property the arena leans on, that the same inputs produce the same result
    // so that two runs can be compared. It also made `oversell-ignores-stock`
    // harder to reproduce, since the starting point moved each time.
    //
    // The stock is the **scenario's** stock (M9-T3): it belongs to the
    // catalogue, and the catalogue is what the scenario changes.
    //
    // The scenario is narrowed by **the app it names**, so the shop's stock is
    // read from the shop's scenario and the board's cards from the board's —
    // one answer each, and no cast that could be wrong.
    stock:
      'app' in scenario
        ? {}
        : Object.fromEntries(scenario.products.map((p) => [p.id, p.stock])),
    // The board's cards, and the board's own copy of the scenario's tasks:
    // a card that moves changes the world, not the scenario.
    tasks:
      'app' in scenario && scenario.app === BOARD_APP
        ? scenario.tasks.map((task) => ({ ...task }))
        : [],
    // The desk's services, and the desk's own copy of the scenario's services:
    // a booking changes the world's slot, not the scenario's.
    services:
      'app' in scenario && scenario.app === BOOKING_APP
        ? scenario.services.map((service) => ({
            ...service,
            slots: service.slots.map((slot) => ({ ...slot })),
          }))
        : [],
    // The helpdesk's tickets, and the helpdesk's own copy of the scenario's
    // tickets: a reply changes the world's ticket, not the scenario's.
    tickets:
      'app' in scenario && scenario.app === HELPDESK_APP
        ? scenario.tickets.map((ticket) => ({ ...ticket }))
        : [],
    // The ledger's transactions, and the ledger's own copy of the scenario's
    // transactions: a ledger of a world is the ledger **that** world holds.
    transactions:
      'app' in scenario && scenario.app === LEDGER_APP
        ? scenario.transactions.map((entry) => ({ ...entry }))
        : [],
    // How many replies each ticket has had — the desk's own count, and it
    // starts at nothing.
    replies: {},
    seq: 0,
  }
}

/**
 * The world's scenario, as the **shop's**.
 *
 * A world is **one** app (M9-T18): the router hands a board's request to the
 * board's handlers and a shop's request to the shop's, so a shop's handler
 * only ever reads the shop's scenario. The type system cannot see that, so the
 * narrowing is written **once**, here — and it **refuses** rather than guesses:
 * a board's scenario in a shop's world is a bug in the store, and a handler
 * that guessed would print the shop's pages over the board's words.
 *
 * @param {World} world
 * @returns {import('./scenario.mjs').ShopScenario}
 */
function shopScenario(world) {
  const scenario = world.scenario
  if ('app' in scenario) {
    throw new Error(`the world ${world.id} is a ${scenario.app}, not a shop`)
  }
  return scenario
}

/** The cookie that names the visitor's world. */
const WORLD_COOKIE = 'world'

/**
 * The shape of a world's name: a uuid **v4**, and nothing else.
 *
 * The arena names the world (D-079), so the store has to accept a name it did
 * not issue — but only a name that is **unpredictable**. A name a client can
 * choose is a name a client can collide: `world=main` would put every visitor
 * in the same shop, and a shop whose visitors share a basket is the bug this
 * whole arrangement exists to remove. A v4 uuid is somebody else's randomness,
 * so it cannot be collided on purpose and cannot be guessed.
 *
 * The version matters: a v1 uuid is built from a timestamp and the machine's
 * network address, so it can be guessed. Only v4 is accepted.
 *
 * Kept in step with `src/domain/shop/world.ts` by a unit test, not by a
 * comment.
 */
const WORLD_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/**
 * How many worlds the store keeps at once.
 *
 * The store is a sandbox in one process, so the worlds live in memory and are
 * forgotten when the process ends. The bound keeps a long-running room from
 * growing without limit; the least recently used world is dropped when it is
 * reached. A dropped world is a dropped basket — the visitor gets a new one on
 * the next request.
 */
const MAX_WORLDS = 512

/** @type {Map<string, World>} */
const worlds = new Map()

/**
 * Drop the least recently used worlds until the bound is met again.
 */
function evictOldestWorlds() {
  while (worlds.size > MAX_WORLDS) {
    const oldest = worlds.keys().next()
    if (oldest.done) break
    worlds.delete(oldest.value)
  }
}

/**
 * The world a request belongs to, and whether this request created it.
 *
 * A visitor that arrives without the cookie gets a new world **and** the
 * cookie that names it, so the very first request of a session already acts on
 * the world it will keep.
 *
 * A visitor that presents a name the store **did not issue** gets a new world
 * too — unless the name is a uuid v4, in which case the store makes that world
 * now, empty, and stands in it (D-079). That is the arena naming the world: the
 * arena mints the name, hands it to the run's browser, and the shop adopts it.
 * A name that is *not* a uuid is refused and replaced, because a client that
 * could choose a world's name could collide on purpose.
 *
 * @param {Req} req
 * @returns {Shop}
 */
function resolveWorld(req) {
  const asked = parseCookies(req)[WORLD_COOKIE]

  if (asked && WORLD_NAME.test(asked)) {
    const existing = worlds.get(asked)
    if (existing) {
      // Touch it: the map is kept in order of use, and the least recently used
      // world is the one dropped when the bound is reached.
      worlds.delete(asked)
      worlds.set(asked, existing)
      return { world: existing, isNew: false }
    }

    // A world named by the arena that the store has not seen: it is made now,
    // empty, with the name it was given. The visitor already holds the cookie,
    // so there is nothing to hand back.
    const named = freshWorld(asked)
    worlds.set(named.id, named)
    evictOldestWorlds()
    return { world: named, isNew: false }
  }

  const world = freshWorld(randomUUID())
  worlds.set(world.id, world)
  evictOldestWorlds()
  return { world, isNew: true }
}

/**
 * Forget every world: the shop is as it was when the process started.
 *
 * The store's reset is a back door for the arena (D-024), and it wipes every
 * visitor's world, not just one — which is the only honest reading of "reset
 * the shop" now that the shop is a shop per visitor.
 *
 * The **armed scenario** goes with it (M9-T3): a reset means the shop is as it
 * was, and a shop that kept the last level's catalogue and its last boss is
 * not the shop that was. The arena arms the shop again after every reset.
 *
 * The **armed words** go with it too (M9-T4): the shop's wording is part of
 * the shop, and a shop that kept the last level's words is not the shop that
 * was.
 */
function reset() {
  worlds.clear()
  pendingScenario = defaultScenario()
  pendingContent = {}
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * @param {Req} req
 * @returns {Record<string, string>}
 */
function parseCookies(req) {
  const header = req.headers.cookie
  if (!header) return {}
  /** @type {Record<string, string>} */
  const out = {}
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 1) continue
    const k = part.slice(0, eq).trim()
    out[k] = decodeURIComponent(part.slice(eq + 1))
  }
  return out
}

/**
 * @param {Req} req
 * @returns {Promise<string>}
 */
async function readRawBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * @param {Req} req
 * @returns {Promise<URLSearchParams>}
 */
async function readBody(req) {
  return new URLSearchParams(await readRawBody(req))
}

/**
 * The cookies a response has to carry.
 *
 * Two of them can be needed at once — the world's cookie and the account's —
 * and a response may carry both, so they are merged into a list instead of one
 * replacing the other.
 *
 * @param {Shop} shop
 * @param {Record<string, string | string[]>} [headers]
 * @returns {Record<string, string | string[]>}
 */
function withWorldCookie(shop, headers = {}) {
  const cookies = []
  if (shop.isNew) {
    cookies.push(`${WORLD_COOKIE}=${shop.world.id}; Path=/; HttpOnly; SameSite=Lax`)
  }
  const asked = headers['set-cookie']
  if (asked) cookies.push(...(Array.isArray(asked) ? asked : [asked]))
  if (cookies.length === 0) return headers
  return { ...headers, 'set-cookie': cookies }
}

/**
 * @param {Shop} shop
 * @param {Res} res
 * @param {number} status
 * @param {string} body
 * @param {Record<string, string | string[]>} [headers]
 */
function sendHtml(shop, res, status, body, headers = {}) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
    ...withWorldCookie(shop, headers),
  })
  res.end(body)
}

/**
 * @param {Shop} shop
 * @param {Res} res
 * @param {string} location
 * @param {Record<string, string | string[]>} [headers]
 */
function redirect(shop, res, location, headers = {}) {
  res.writeHead(303, { location, ...withWorldCookie(shop, headers) })
  res.end()
}

/**
 * The customer this request is signed in as, in this world.
 *
 * The account's cookie is the store's own credential and it means nothing
 * outside the world that issued it: a visitor cannot carry an account from one
 * world into another.
 *
 * @param {World} world
 * @param {Req} req
 * @returns {User|null}
 */
function currentUser(world, req) {
  const sid = parseCookies(req).session
  if (!sid) return null
  return world.users.find((u) => u.session === sid) ?? null
}

/**
 * @param {World} world
 * @returns {number}
 */
function cartCount(world) {
  return world.cart.reduce((n, line) => n + line.quantity, 0)
}

/**
 * The words of one part, as this world's shop prints them (M9-T4).
 *
 * A word the level did not write is the shop's own, so a shop nobody armed
 * says exactly what it has always said.
 *
 * @param {World} world
 * @param {string} group
 * @returns {Record<string, string>}
 */
function copy(world, group) {
  return copyFor(world.content, group)
}

/**
 * One word of a part.
 *
 * The catalogue says which words a part has, so a word asked for by name is
 * there — and if it is not, that is a mistake in the code, and it says so
 * instead of printing "undefined" on the page. A page that says "undefined" is
 * a page nobody can read a finding from.
 *
 * @param {Record<string, string>} words
 * @param {string} slot
 * @returns {string}
 */
function w(words, slot) {
  const value = words[slot]
  if (value === undefined) throw new Error(`the page has no word called "${slot}"`)
  return value
}

/**
 * The shop's own name, as this world's shop prints it (M9-T4).
 *
 * @param {World} world
 * @returns {string}
 */
function shopName(world) {
  return w(copy(world, 'shop'), 'name')
}

/**
 * Query string of the current request, without constructing a new URL.
 * @param {Req} req
 * @param {string} name
 * @returns {string|null}
 */
function urlParam(req, name) {
  const query = (req.url ?? '').slice((req.url ?? '').indexOf('?') + 1)
  return new URLSearchParams(query).get(name)
}

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------

/**
 * Every page renders from this one result rather than recomputing totals.
 *
 * The quote is computed against the **world's scenario** (M9-T3): its
 * catalogue, its rules and its armed faults. A defect that recomputes a figure
 * has to recompute it with the same rules the shop quotes with, or the defect
 * and the shop would be arguing about two different shops.
 *
 * @param {World} world
 * @returns {Quote}
 */
function currentQuote(world) {
  const scenario = shopScenario(world)
  const base = quote(
    world.cart,
    (id) => productById(id, scenario.products),
    world.promoCode,
    scenario.rules,
  )
  return applyDefects(base, { page: 'cart' }, scenario.rules, scenario.armedFaults)
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/**
 * Current stock for a product id, in this world.
 *
 * @param {World} world
 * @param {string} productId
 * @returns {number}
 */
function stockOf(world, productId) {
  return world.stock[productId] ?? 0
}

/**
 * Search results. Products with no stock left are excluded — you cannot buy
 * them, so listing them in results is noise. This is also what makes the
 * seeded staleness defect observable: selling out changes the result set, and
 * a cached set keeps serving the pre-sale one.
 *
 * @param {World} world
 * @param {string} query
 * @param {string} category
 * @returns {import('./data.mjs').Product[]}
 */
function searchProducts(world, query, category) {
  const q = query.trim().toLowerCase()
  return shopScenario(world).products.filter((p) => {
    if (stockOf(world, p.id) <= 0) return false
    if (category && p.category !== category) return false
    if (!q) return true
    return (
      p.name.toLowerCase().includes(q) ||
      p.nameTh.includes(query.trim()) ||
      p.notes.toLowerCase().includes(q) ||
      p.origin.toLowerCase().includes(q)
    )
  })
}

/**
 * Search results. Correct behaviour recomputes on every request — the seeded
 * defect swaps this for a cache that only invalidates on explicit reset.
 *
 * The cache is keyed by the search itself, so every query keeps serving the
 * result set it was given the first time. A single-slot cache — one entry,
 * overwritten by the next search — was a weaker defect than this one claims to
 * be, and an unfindable one: the nav's "Shop" link is an empty search, so
 * clicking it on the way back from the checkout replaced the cached result and
 * the sold-out product disappeared from the results again. The probe passed
 * and the player saw nothing. Measured, not assumed — see docs/DECISIONS.md
 * D-026.
 *
 * The cache belongs to the world, and it has to: the result set it holds was
 * computed against **this world's stock**, so a cache shared between worlds
 * would show one visitor a catalogue another visitor cannot buy from.
 *
 * @param {World} world
 * @param {string} query
 * @param {string} category
 * @returns {import('./data.mjs').Product[]}
 */
function resultsFor(world, query, category) {
  // seam: search-stale-after-add
  if (isDefectEnabled('search-stale-after-add', world.scenario.armedFaults)) {
    const key = `${query}|${category ?? ''}`
    const cached = world.searchCache.get(key)
    if (cached) return cached
    const items = searchProducts(world, query, category)
    world.searchCache.set(key, items)
    return items
  }
  return searchProducts(world, query, category)
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Signup validation. The email seam is where a seeded defect lets a malformed
 * address through; every other rule here is correct.
 *
 * @param {URLSearchParams} form
 * @param {string[]} [armedFaults] the world's armed faults
 * @returns {{errors: string[], email: string, password: string, name: string}}
 */
function validateSignup(form, armedFaults) {
  const errors = []
  const email = (form.get('email') ?? '').trim()
  const password = form.get('password') ?? ''
  const name = (form.get('name') ?? '').trim()

  // seam: signup-accepts-invalid-email
  if (
    !isDefectEnabled('signup-accepts-invalid-email', armedFaults) &&
    !EMAIL_RE.test(email)
  ) {
    errors.push('Email must look like name@example.com')
  } else if (email === '') {
    errors.push('Email is required')
  }

  if (password.length < 8) errors.push('Password must be at least 8 characters')
  if (name === '') errors.push('Name is required')
  return { errors, email, password, name }
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/** @param {Shop} shop @param {Req} req @param {Res} res @param {URL} url @returns {Promise<void>} */
async function handleHome(shop, req, res, url) {
  const world = shop.world
  const home = copy(world, 'home')
  const search = copy(world, 'search')
  const list = copy(world, 'list')
  const query = url.searchParams.get('q') ?? ''
  const category = url.searchParams.get('category') ?? ''
  const results = resultsFor(world, query, category)
  const message = url.searchParams.get('msg')
  const error = url.searchParams.get('err')

  const body = `
<h1>${esc(w(home, 'heading'))}</h1>
<p class="th">${esc(w(home, 'tagline'))}</p>
${flash('err', error)}${flash('ok', message)}

<form method="get" action="/">
  <div class="row">
    <div>
      <label for="q">${esc(w(search, 'label'))}</label>
      <input id="q" name="q" value="${esc(query)}" placeholder="${esc(w(search, 'placeholder'))}">
    </div>
    <div>
      <label for="category">${esc(w(search, 'categoryLabel'))}</label>
      <select id="category" name="category">
        <option value="">${esc(w(search, 'allCategories'))}</option>
        ${CATEGORIES.map(
          (c) => `<option value="${esc(c.id)}"${c.id === category ? ' selected' : ''}>${esc(c.label)} — ${esc(c.labelTh)}</option>`,
        ).join('')}
      </select>
    </div>
  </div>
  <button type="submit">Search</button>
</form>

<h2>${results.length} ${results.length === 1 ? esc(w(list, 'countOne')) : esc(w(list, 'countMany'))}</h2>
<div class="grid">
${results
  .map((p) =>
    productCard(p, {
      priceLabel: `From ${formatTHB(Math.min(...Object.values(p.prices)))}`,
      stockLabel: stockOf(world, p.id) > 0 ? `In stock: ${stockOf(world, p.id)}` : 'Out of stock',
    }),
  )
  .join('')}
</div>`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: w(home, 'heading'),
      description: w(home, 'subtitle'),
      shopName: shopName(world),
      user: currentUser(world, req),
      cartCount: cartCount(world),
      body,
    }),
  )
}

/** @param {Shop} shop @param {Req} req @param {Res} res @param {URL} url @param {string} id @returns {Promise<void>} */
async function handleProduct(shop, req, res, url, id) {
  const world = shop.world
  const product = productById(id, shopScenario(world).products)
  if (!product) return handleNotFound(shop, req, res)
  const words = copy(world, 'product')

  const grind = GRINDS.find((g) => g.id === url.searchParams.get('grind'))
  // **The smallest weight the product is sold in** (M9-T3).
  //
  // The default used to be a flat 250g, which is right for a bag of coffee and
  // wrong for anything the scenario's catalogue sells by the piece: a product
  // with one price of one item was given a hidden field of "250", and the shop
  // then tried to price a 250g order of a thing that has no 250g — which is
  // not a price the shop can answer.
  const weights = Object.keys(product.prices)
    .map(Number)
    .sort((a, b) => a - b)
  const asked = url.searchParams.get('weight')
  const askedWeight = asked === null ? Number.NaN : Number(asked)
  const weight = Number.isFinite(askedWeight) ? askedWeight : weights[0]
  const price = product.prices[String(weight)] ?? Math.min(...Object.values(product.prices))

  const body = `
<h1>${esc(product.name)}</h1>
<p class="th">${esc(product.nameTh)}</p>
<div class="card">
  <p class="muted" style="margin-top:0">${esc(product.notes)}</p>
  <p class="muted">${esc(product.notesTh)}</p>
  <p class="muted">${esc(w(words, 'originLabel'))}: ${esc(product.origin)} — ${esc(product.originTh)}</p>
  ${product.roastDate ? `<p class="muted">${esc(w(words, 'roastedLabel'))} ${esc(product.roastDate)}</p>` : ''}
  <p style="font-size:1.2rem"><strong>${esc(formatTHB(price))}</strong></p>
  <p class="muted">In stock: ${stockOf(world, product.id)}</p>
</div>

<form method="get" action="/product/${esc(product.id)}">
  <div class="row">
    <div>
      <label for="weight">Weight</label>
      <select id="weight" name="weight">
        ${Object.keys(product.prices)
          .map(
            (w) =>
              `<option value="${esc(w)}"${Number(w) === weight ? ' selected' : ''}>${esc(w === '1' ? '1 item' : `${w} g`)} — ${esc(formatTHB(product.prices[w] ?? 0))}</option>`,
          )
          .join('')}
      </select>
    </div>
    ${product.category !== 'gear'
      ? `<div>
          <label for="grind">Grind</label>
          <select id="grind" name="grind">
            ${GRINDS.map(
              (g) =>
                `<option value="${esc(g.id)}"${g.id === grind?.id ? ' selected' : ''}>${esc(g.label)} — ${esc(g.labelTh)}</option>`,
            ).join('')}
          </select>
        </div>`
      : ''}
  </div>
  <button type="submit">Update price</button>
</form>

<form method="post" action="/cart/add">
  <input type="hidden" name="productId" value="${esc(product.id)}">
  <input type="hidden" name="weightGrams" value="${esc(String(weight))}">
  <button type="submit">Add to cart</button>
</form>`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: product.name,
      shopName: shopName(world),
      user: currentUser(world, req),
      cartCount: cartCount(world),
      body,
    }),
  )
}

/**
 * @param {World} world
 * @returns {string}
 */
function cartTable(world) {
  if (world.cart.length === 0) {
    return `<p class="muted">Your cart is empty.</p><p class="th">${esc(w(copy(world, 'basket'), 'emptyTh'))}</p>`
  }
  return `
<table>
  <thead><tr><th>Product</th><th>Weight</th><th class="num">Unit</th><th class="num">Qty</th><th class="num">Line total</th><th></th></tr></thead>
  <tbody>
  ${world.cart
    .map((line) => {
      const p = productById(line.productId, shopScenario(world).products)
      if (!p) return ''
      const unit = p.prices[line.weightGrams] ?? 0
      return `
    <tr>
      <td>${esc(p.name)}<div class="muted">${esc(p.nameTh)}</div></td>
      <td>${line.weightGrams === 1 ? '—' : `${line.weightGrams} g`}</td>
      <td class="num">${esc(formatTHB(unit))}</td>
      <td class="num">${line.quantity}</td>
      <td class="num">${esc(formatTHB(unit * line.quantity))}</td>
      <td>
        <form method="post" action="/cart/update" style="display:inline">
          <input type="hidden" name="productId" value="${esc(line.productId)}">
          <input type="hidden" name="weightGrams" value="${esc(String(line.weightGrams))}">
          <label for="qty-${esc(line.productId)}-${esc(String(line.weightGrams))}">Qty for ${esc(p.name)}</label>
          <input id="qty-${esc(line.productId)}-${esc(String(line.weightGrams))}" name="quantity" type="number" min="1" max="99" value="${line.quantity}">
          <button type="submit" class="secondary">Update</button>
        </form>
        <form method="post" action="/cart/remove" style="display:inline">
          <input type="hidden" name="productId" value="${esc(line.productId)}">
          <input type="hidden" name="weightGrams" value="${esc(String(line.weightGrams))}">
          <!-- seam: remove-buttons-share-accessible-name. Without an accessible
               name that names the row, every one of these reads as "Remove" and
               an agent acting by label cannot tell which product it is about. -->
          <button type="submit" class="secondary"${
            isDefectEnabled(
              'remove-buttons-share-accessible-name',
              world.scenario.armedFaults,
            )
              ? ''
              : ` aria-label="Remove ${esc(p.name)} ${line.weightGrams === 1 ? '' : `${line.weightGrams} g`}"`.trimEnd()
          }>Remove</button>
        </form>
      </td>
    </tr>`
    })
    .join('')}
  </tbody>
</table>`
}

/**
 * The order summary, as the page prints it.
 *
 * The tax line is labelled with the **shop's own rate** (M9-T3): a level's shop
 * has its own rate, and a label that said 7% over a 5% figure would be a lie
 * the page tells on every screen.
 *
 * @param {Quote} q
 * @param {number} [vatRate]
 * @returns {string}
 */
function summaryTable(q, vatRate = VAT_RATE) {
  return `
<table style="max-width:420px;margin-left:auto">
  <tbody>
    <tr><td>Subtotal — ยอดรวมสินค้า</td><td class="num">${esc(formatTHB(q.subtotal))}</td></tr>
    <tr><td>Discount — ส่วนลด</td><td class="num">${esc(formatTHB(q.discount))}</td></tr>
    <tr><td>Shipping — ค่าจัดส่ง</td><td class="num">${esc(formatTHB(q.shipping))}</td></tr>
    <tr><td>VAT ${Math.round(vatRate * 100)}% — ภาษีมูลค่าเพิ่ม</td><td class="num">${esc(formatTHB(q.vat))}</td></tr>
    <tr class="total"><td>Total — ยอดชำระ</td><td class="num">${esc(formatTHB(q.total))}</td></tr>
  </tbody>
</table>`
}

/** @param {Shop} shop @param {Req} req @param {Res} res @param {URL} url @returns {Promise<void>} */
async function handleCart(shop, req, res, url) {
  const world = shop.world
  const rules = shopScenario(world).rules
  const basket = copy(world, 'basket')
  const promo = copy(world, 'promo')
  const q = currentQuote(world)
  const code = world.promoCode
  const promoError = url.searchParams.get('promoErr')
  const stockError = url.searchParams.get('stockErr')

  const body = `
<h1>${esc(w(basket, 'heading'))}</h1>
<p class="th">${esc(w(basket, 'subtitle'))}</p>
${flash('err', promoError)}
${flash('err', stockError)}
${cartTable(world)}

<h2>${esc(w(basket, 'summaryHeading'))}</h2>
<form method="post" action="/cart/promo">
  <label for="promo">${esc(w(promo, 'label'))}</label>
  <input id="promo" name="code" value="${esc(code ?? '')}" placeholder="WELCOME10">
  <button type="submit">Apply code</button>
  ${code ? `<p class="ok">${esc(w(promo, 'appliedLabel'))} ${esc(code)}</p>` : ''}
</form>
${summaryTable(q, rules.vatRate)}

<p class="muted">Free shipping over ${esc(formatTHB(rules.freeShippingThreshold))}, otherwise ${esc(formatTHB(rules.shippingFlat))}.</p>

${world.cart.length === 0 ? '' : '<p><a href="/checkout"><button>Proceed to checkout</button></a></p>'}`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: w(basket, 'heading'),
      shopName: shopName(world),
      user: currentUser(world, req),
      cartCount: cartCount(world),
      body,
    }),
  )
}

/** @param {Shop} shop @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleCheckout(shop, req, res) {
  const world = shop.world
  const user = currentUser(world, req)
  if (!user) return redirect(shop, res, '/login?err=Sign in to check out')
  if (world.cart.length === 0) return redirect(shop, res, '/cart')

  const words = copy(world, 'checkout')
  const q = currentQuote(world)
  const body = `
<h1>${esc(w(words, 'heading'))}</h1>
<p class="th">${esc(w(words, 'subtitle'))}</p>
<div class="notice">${esc(w(words, 'notice'))}</div>
${cartTable(world)}
${summaryTable(q, shopScenario(world).rules.vatRate)}

<form method="post" action="/checkout">
  <div class="row">
    <div>
      <label for="address">Shipping address</label>
      <input id="address" name="address" placeholder="88 Nimman, Chiang Mai">
    </div>
    <div>
      <label for="city">City</label>
      <input id="city" name="city" placeholder="Chiang Mai">
    </div>
  </div>
  <button type="submit">Place order (simulated)</button>
</form>`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: w(words, 'heading'),
      shopName: shopName(world),
      user,
      cartCount: cartCount(world),
      body,
    }),
  )
}

/** @param {Shop} shop @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleOrders(shop, req, res) {
  const world = shop.world
  const user = currentUser(world, req)
  if (!user) return redirect(shop, res, '/login?err=Sign in to see orders')
  const orders = world.orders.filter((o) => o.userId === user.id)
  const words = copy(world, 'orders')

  const body = `
<h1>${esc(w(words, 'heading'))}</h1>
<p class="th">${esc(w(words, 'subtitle'))}</p>
${
  orders.length === 0
    ? `<p class="muted">No orders yet.</p><p class="th">${esc(w(words, 'emptyTh'))}</p>`
    : orders
        .map(
          (o) => `
  <div class="card">
    <p style="margin:0"><strong>Order ${esc(o.id)}</strong></p>
    <p class="muted" style="margin:4px 0">Placed ${esc(o.placedAt)} · ${esc(o.status)}</p>
    <table>
      <tbody>
        <tr><td>Subtotal — ยอดรวมสินค้า</td><td class="num">${esc(formatTHB(o.subtotal))}</td></tr>
        <tr><td>Discount — ส่วนลด</td><td class="num">${esc(formatTHB(o.discount))}</td></tr>
        <tr><td>Shipping — ค่าจัดส่ง</td><td class="num">${esc(formatTHB(o.shipping))}</td></tr>
        <tr><td>VAT — ภาษีมูลค่าเพิ่ม</td><td class="num">${esc(formatTHB(o.vat))}</td></tr>
        <tr class="total"><td>Total — ยอดชำระ</td><td class="num">${esc(formatTHB(o.total))}</td></tr>
      </tbody>
    </table>
  </div>`,
        )
        .join('')
}`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: w(words, 'heading'),
      shopName: shopName(world),
      user,
      cartCount: cartCount(world),
      body,
    }),
  )
}

/** @param {Shop} shop @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleSignup(shop, req, res) {
  const world = shop.world
  const error = urlParam(req, 'err')
  const email = urlParam(req, 'email')
  const words = copy(world, 'account')

  const body = `
<h1>${esc(w(words, 'signUpHeading'))}</h1>
<p class="th">${esc(w(words, 'signUpSubtitle'))}</p>
${flash('err', error)}
<form method="post" action="/signup">
  <label for="name">Name — ชื่อ</label>
  <input id="name" name="name">
  <label for="email">Email — อีเมล์</label>
  <input id="email" name="email" type="text" value="${esc(email)}" placeholder="you@example.com">
  <label for="password">Password — รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)</label>
  <input id="password" name="password" type="password">
  <button type="submit">Create account</button>
</form>
<p class="muted">Already registered? <a href="/login">Sign in</a></p>`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: w(words, 'titleSignUp'),
      shopName: shopName(world),
      user: currentUser(world, req),
      cartCount: cartCount(world),
      body,
    }),
  )
}

/** @param {Shop} shop @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleLogin(shop, req, res) {
  const world = shop.world
  const words = copy(world, 'account')
  const body = `
<h1>${esc(w(words, 'signInHeading'))}</h1>
<p class="th">${esc(w(words, 'signInSubtitle'))}</p>
<form method="post" action="/login">
  <label for="email">Email — อีเมล์</label>
  <input id="email" name="email" type="text">
  <label for="password">Password — รหัสผ่าน</label>
  <input id="password" name="password" type="password">
  <button type="submit">Sign in</button>
</form>
<p class="muted">No account? <a href="/signup">Sign up</a></p>`

  sendHtml(
    shop,
    res,
    200,
    layout({
      title: w(words, 'titleSignIn'),
      shopName: shopName(world),
      user: currentUser(world, req),
      cartCount: cartCount(world),
      body,
    }),
  )
}

/** @param {Shop} shop @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleNotFound(shop, req, res) {
  const world = shop.world
  const body = `<h1>Not found</h1><p class="th">ไม่พบหน้าที่ต้องการ</p>`
  sendHtml(
    shop,
    res,
    404,
    layout({
      title: 'Not found',
      shopName: shopName(world),
      user: currentUser(world, req),
      cartCount: cartCount(world),
      body,
    }),
  )
}

// ---------------------------------------------------------------------------
// The task board — the demo's second app (M9-T18)
// ---------------------------------------------------------------------------

/**
 * The board's pages.
 *
 * A world is **one** app (D-085): the store's router hands a board world here
 * and a shop world to the shop's handlers, and each app's routes answer
 * "not found" in the other's world. So `/cart` in a board's world is the
 * board's "not found" — not the shop's basket, and not a redirect to the
 * shop. A board is not a shop with different words, and the router is where
 * that stops being an intention and becomes a fact.
 *
 * @param {Shop} shop
 * @param {Req} req
 * @param {Res} res
 * @param {URL} url
 * @returns {Promise<void>}
 */
async function handleBoard(shop, req, res, url) {
  const world = shop.world
  const path = url.pathname

  if (path === '/board' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderBoard(world))
    return
  }

  if (path.startsWith('/task/') && req.method === 'GET') {
    const id = decodeURIComponent(path.slice('/task/'.length))
    const task = world.tasks.find((candidate) => candidate.id === id)
    if (!task) {
      sendHtml(shop, res, 404, renderNotFound(world))
      return
    }
    sendHtml(shop, res, 200, renderTaskPage(world, task))
    return
  }

  if (path === '/sprint' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderSprint(world))
    return
  }

  if (path === '/board/filter' && req.method === 'GET') {
    const status = url.searchParams.get('status') ?? ''
    // A status the board does not have is a question with no answer — and
    // answering it with *some* board would be a lie.
    if (!isBoardStatus(status)) {
      sendHtml(shop, res, 404, renderNotFound(world))
      return
    }
    sendHtml(shop, res, 200, renderFilter(world, status))
    return
  }

  if (path === '/board/move' && req.method === 'POST') {
    const form = await readBody(req)
    moveTask(world, form.get('taskId') ?? '')
    return redirect(shop, res, '/board')
  }

  sendHtml(shop, res, 404, renderNotFound(world))
}

// ---------------------------------------------------------------------------
// The booking desk — the demo's third app (M9-T19)
// ---------------------------------------------------------------------------

/**
 * The desk's pages.
 *
 * A world is **one** app (D-085): the store's router hands a desk world here
 * and a shop world to the shop's handlers, and each app's routes answer "not
 * found" in the other's world. So `/cart` in a desk's world is the desk's "not
 * found" — not the shop's basket. A desk is not a shop with different words.
 *
 * @param {Shop} shop
 * @param {Req} req
 * @param {Res} res
 * @param {URL} url
 * @returns {Promise<void>}
 */
async function handleBooking(shop, req, res, url) {
  const world = shop.world
  const path = url.pathname

  if (path === '/services' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderServices(world))
    return
  }

  if (path.startsWith('/service/') && req.method === 'GET') {
    const id = decodeURIComponent(path.slice('/service/'.length))
    const service = world.services.find((candidate) => candidate.id === id)
    if (!service) {
      sendHtml(shop, res, 404, renderBookingNotFound(world))
      return
    }
    sendHtml(shop, res, 200, renderService(world, service))
    return
  }

  if (path === '/schedule' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderSchedule(world))
    return
  }

  if (path === '/slots' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderSlots(world))
    return
  }

  if (path === '/booking/create' && req.method === 'POST') {
    // The desk's own operation: book a service at a slot. A slot that has
    // already been taken is refused — the desk does not double-book.
    const form = await readBody(req)
    bookService(world, form.get('serviceId') ?? '', form.get('time') ?? '')
    return redirect(shop, res, '/schedule')
  }

  sendHtml(shop, res, 404, renderBookingNotFound(world))
}

// ---------------------------------------------------------------------------
// The helpdesk — the demo's fourth app (M9-T19)
// ---------------------------------------------------------------------------

/**
 * The helpdesk's pages.
 *
 * A world is **one** app (D-085): the store's router hands a helpdesk world
 * here and a shop world to the shop's handlers, and each app's routes answer
 * "not found" in the other's world. So `/cart` in a helpdesk's world is the
 * helpdesk's "not found" — not the shop's basket. A helpdesk is not a shop with
 * different words, and the router is where that stops being an intention and
 * becomes a fact.
 *
 * @param {Shop} shop
 * @param {Req} req
 * @param {Res} res
 * @param {URL} url
 * @returns {Promise<void>}
 */
async function handleHelpdesk(shop, req, res, url) {
  const world = shop.world
  const path = url.pathname

  if (path === '/tickets' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderTickets(world))
    return
  }

  if (path.startsWith('/ticket/') && req.method === 'GET') {
    const id = decodeURIComponent(path.slice('/ticket/'.length))
    const ticket = world.tickets.find((candidate) => candidate.id === id)
    if (!ticket) {
      sendHtml(shop, res, 404, renderHelpdeskNotFound(world))
      return
    }
    sendHtml(shop, res, 200, renderTicket(world, ticket))
    return
  }

  if (path === '/queue' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderQueue(world))
    return
  }

  if (path === '/report' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderReport(world))
    return
  }

  if (path === '/reply/create' && req.method === 'POST') {
    // The desk's own operation: answer a ticket. A ticket that does not exist
    // is refused — the desk does not answer a question nobody asked.
    const form = await readBody(req)
    const ticketId = form.get('ticketId') ?? ''
    const answered = replyToTicket(world, ticketId)
    return redirect(shop, res, answered ? `/ticket/${encodeURIComponent(ticketId)}` : '/tickets')
  }

  sendHtml(shop, res, 404, renderHelpdeskNotFound(world))
}

/**
 * The **ledger**'s handler (M9-T20).
 *
 * The ledger is the demo's **fifth** app and the first that is not a website: it
 * is a **program**, so it has one page — the **terminal** — and one operation —
 * running a command. The tester types into the prompt and presses **Run**, and
 * the program answers on the same page.
 *
 * The handler is the ledger's own, and it is here for the same reason the
 * helpdesk's is: a world is **one** app (M9-T18), so a ledger's request never
 * reaches the shop's handlers and the shop's paths answer "not found" in a
 * ledger's world. The program's own paths are `/terminal` (the page) and
 * `/terminal/run` (the operation), and every other path is the ledger's honest
 * "not found".
 *
 * @param {Shop} shop
 * @param {Req} req
 * @param {Res} res
 * @param {URL} url
 * @returns {Promise<void>}
 */
async function handleLedger(shop, req, res, url) {
  const world = shop.world
  const path = url.pathname

  if (path === '/terminal' && req.method === 'GET') {
    sendHtml(shop, res, 200, renderTerminal(world))
    return
  }

  if (path === '/terminal/run' && req.method === 'POST') {
    // The command the tester typed. The program reads it and prints what it
    // holds — and the **output block is always there**, so "the program said
    // nothing" is an answer and not a missing page.
    const form = await readBody(req)
    const command = parseLedgerCommand(form.get('command') ?? '')
    sendHtml(shop, res, 200, renderTerminal(world, command))
    return
  }

  sendHtml(shop, res, 404, renderLedgerNotFound(world))
}

// ---------------------------------------------------------------------------
// Test hooks
// ---------------------------------------------------------------------------

/**
 * The reset hook: a back door, closed to everything but the arena.
 *
 * A cross-origin form post from a page in the player's browser cannot set a
 * custom header, and a cross-origin fetch would need a preflight this server
 * never answers — so only the arena's own server-side call reaches it.
 *
 * The sandbox holds no secrets and no real money, so what is being protected
 * here is the player's shop state: without this, any website the player
 * visited could empty their basket behind their back.
 *
 * @param {Req} req
 * @param {Res} res
 * @returns {Promise<void>}
 */
async function handleReset(req, res) {
  if (req.headers['x-demo-reset'] !== '1') {
    res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: 'not asked for by the arena' }))
    return
  }
  reset()
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ ok: true }))
  return
}

/**
 * The **arming hook**: the back door that puts a shop in place (M9-T3).
 *
 * A level is a shop — a catalogue, a set of rules and one fault switched on —
 * and the arena has to be able to tell the store which one this run is walking
 * into. So the store has a door of its own, and it is closed to everything but
 * the arena in exactly the way the reset hook is closed: the request has to
 * carry `X-Demo-Reset: 1`, which a cross-origin form post cannot set and a
 * cross-origin fetch cannot send without a preflight this server never
 * answers.
 *
 * The door is **not** in the runner's allowlist, for the same reason the reset
 * hook is not (D-024): a run may not re-arm the shop it is testing, or a plan
 * could turn the shop into whatever it liked and then report on it.
 *
 * Two things can be armed:
 *
 * - **a named world** — the world the request names is re-armed in place;
 * - **the next world** — with no world named, the scenario waits for the next
 *   world to be made, and every world made after it inherits it. This is the
 *   path a run takes: its browser arrives with no cookie, so the world does
 *   not exist yet and cannot be named.
 *
 * A scenario that does not check out is **refused**, and the shop keeps the
 * scenario it had. A half-armed shop is worse than a shop that was never
 * armed.
 *
 * The **words** are armed through the same door (M9-T4): the level's own
 * wording is part of the shop, and it is armed the same way — refused when it
 * does not check out, kept when it is refused, and applied together with the
 * scenario so that a shop is never half-written.
 *
 * @param {Req} req
 * @param {Res} res
 * @returns {Promise<void>}
 */
async function handleScenario(req, res) {
  if (req.headers['x-demo-reset'] !== '1') {
    res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: 'not asked for by the arena' }))
    return
  }

  let body
  try {
    body = JSON.parse(await readRawBody(req))
  } catch {
    res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: 'the body is not JSON' }))
    return
  }

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: 'the body is not an object' }))
    return
  }
  const names = Object.keys(body)
  const allowed = ['scenario', 'content', 'worldId']
  if (names.length === 0 || names.some((name) => !allowed.includes(name))) {
    res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: `the body carries ${allowed.join(' and ')}` }))
    return
  }
  if (body.scenario === undefined && body.content === undefined) {
    res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: 'the body carries a scenario or words to arm' }))
    return
  }

  const worldId = body.worldId
  /** @type {World|undefined} */
  let namedWorld
  if (worldId !== undefined) {
    if (typeof worldId !== 'string') {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, reason: 'the world id is not a string' }))
      return
    }
    namedWorld = worlds.get(worldId)
    if (!namedWorld) {
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, reason: 'there is no world with that id' }))
      return
    }
  }

  /** @type {import('./scenario.mjs').Scenario|undefined} */
  let scenario
  if (body.scenario !== undefined) {
    const validated = validateScenario(body.scenario)
    if (!validated.ok) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, reason: validated.reason }))
      return
    }
    scenario = validated.scenario
  }

  // **Whose words are these?** (M9-T18) The scenario names the app when it is
  // there — a board's scenario says so, and the shop's says nothing, so
  // absent means the shop. Without a scenario the words belong to the app of
  // the world they are aimed at, or to the app the next world will be.
  //
  // The words are checked against **that** app's catalogue and no other: a
  // board's words offered to a shop would be refused for the wrong reason,
  // and worse, a shop's group written into a board would be accepted and
  // rendered as nothing.
  const app = scenario !== undefined ? appOfScenario(scenario) : (namedWorld?.app ?? pendingApp())

  /** @type {Record<string, Record<string, string>>|undefined} */
  let content
  if (body.content !== undefined) {
    const validated = validateContentForApp(app, body.content)
    if (!validated.ok) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, reason: validated.reason }))
      return
    }
    content = validated.content
  }

  if (namedWorld !== undefined) {
    // **Both, or neither.** A shop that has a new catalogue and the old words
    // is a shop that is half-written, and a reader would not know which half
    // to believe.
    if (scenario !== undefined) applyScenario(namedWorld, scenario)
    if (content !== undefined) namedWorld.content = content
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, world: namedWorld.id, app: namedWorld.app }))
    return
  }

  if (scenario !== undefined) pendingScenario = scenario
  if (content !== undefined) pendingContent = content
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ ok: true, app }))
  return
}

/**
 * What the store's worlds hold, for the tests that have to see inside one.
 *
 * A world's contents are invisible from outside it — that is what a world
 * *is* — so an outside observer (a test's own HTTP client, a browser that did
 * not carry the world's cookie) gets a world of its own and sees an empty
 * shop. Without this hook the end-to-end tests could not tell "the run really
 * changed the shop" from "the runner wrote down something".
 *
 * The answer goes to the arena and to nobody else, by the same header that
 * guards the reset hook, and it carries **no account and no password**: the
 * baskets and the orders, so a test can stand in the run's world and read the
 * shop's own pages. A run may not reach it — `/__test__/worlds` is not in the
 * runner's allowlist (D-024), exactly like the reset hook.
 *
 * @param {Req} req
 * @param {Res} res
 * @returns {Promise<void>}
 */
async function handleWorlds(req, res) {
  if (req.headers['x-demo-reset'] !== '1') {
    res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: false, reason: 'not asked for by the arena' }))
    return
  }
  const summary = [...worlds.values()].map((world) => ({
    id: world.id,
    // **Which app is this world?** (M9-T18) A world is one app, and a reader
    // that cannot tell the shop from the board cannot tell an empty board
    // from a shop with nothing in it.
    app: world.app,
    armedFaults: world.scenario.armedFaults,
    productIds:
      'products' in world.scenario
        ? world.scenario.products.map((product) => product.id)
        : [],
    taskIds: 'tasks' in world.scenario ? world.scenario.tasks.map((task) => task.id) : [],
    serviceIds: 'services' in world.scenario ? world.scenario.services.map((service) => service.id) : [],
    ticketIds: 'tickets' in world.scenario ? world.scenario.tickets.map((ticket) => ticket.id) : [],
    transactionIds:
      'transactions' in world.scenario
        ? world.scenario.transactions.map((entry) => entry.id)
        : [],
    content: world.content,
    cart: world.cart.map((line) => ({ ...line })),
    promoCode: world.promoCode,
    orders: world.orders.map((order) => ({
      id: order.id,
      userId: order.userId,
      items: order.items.map((line) => ({ ...line })),
      subtotal: order.subtotal,
      discount: order.discount,
      shipping: order.shipping,
      vat: order.vat,
      total: order.total,
    })),
  }))
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ ok: true, worlds: summary }))
  return
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

/**
 * The store's **dispatch** — which app answers a request.
 *
 * A world is **one** app (D-085, M9-T18), so the dispatch is here, in one
 * place: a board's world never reaches the shop's handlers, a desk's world
 * never reaches the board's, a helpdesk's world never reaches either of them,
 * a **ledger's** world never reaches any of them — and each app's routes answer
 * "not found" in the other's world.
 *
 * It is a **table**, not a chain of `if`s, because the chain grows a branch
 * for every app and the table grows a row — and a table cannot grow a branch
 * that forgets to ask whether the world is that app at all. The shop is not in
 * the table: it is the app every other app's world is *not*, and the shop's own
 * routes below are its answer.
 *
 * @type {Readonly<Record<string, (shop: Shop, req: Req, res: Res, url: URL) => Promise<void>>>}
 */
const APP_HANDLERS = {
  [BOARD_APP]: handleBoard,
  [BOOKING_APP]: handleBooking,
  [HELPDESK_APP]: handleHelpdesk,
  [LEDGER_APP]: handleLedger,
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`)
  const path = url.pathname

  // The test hooks answer before a world is made: they are about the store, not
  // about one visitor's world.
  if (path === '/__test__/reset' && req.method === 'POST') return handleReset(req, res)
  if (path === '/__test__/scenario' && req.method === 'POST') return handleScenario(req, res)
  if (path === '/__test__/worlds' && req.method === 'GET') return handleWorlds(req, res)

  const shop = resolveWorld(req)

  try {
    // **One world is one app** (D-085, M9-T18). The dispatch is here, in one
    // place, so a path cannot be answered by the wrong app: a board's world
    // never reaches the shop's handlers, a desk's world never reaches
    // either of them, and a ledger's world never reaches any of them.
    const handler = APP_HANDLERS[shop.world.app]
    if (handler !== undefined) return handler(shop, req, res, url)

    if (path === '/' && req.method === 'GET') return handleHome(shop, req, res, url)

    if (path.startsWith('/product/') && req.method === 'GET') {
      return handleProduct(shop, req, res, url, decodeURIComponent(path.slice('/product/'.length)))
    }

    if (path === '/cart' && req.method === 'GET') return handleCart(shop, req, res, url)

    if (path === '/cart/add' && req.method === 'POST') {
      const world = shop.world
      const armed = world.scenario.armedFaults
      const form = await readBody(req)
      const productId = form.get('productId') ?? ''
      const weightGrams = Number(form.get('weightGrams') ?? '250')
      const product = productById(productId, shopScenario(world).products)
      if (!product) return redirect(shop, res, '/')
      const existing = world.cart.find(
        (l) => l.productId === productId && l.weightGrams === weightGrams,
      )
      const requested = (existing?.quantity ?? 0) + 1
      // seam: oversell-ignores-stock
      if (!isDefectEnabled('oversell-ignores-stock', armed) && requested > stockOf(world, product.id)) {
        return redirect(
          shop,
          res,
          `/cart?stockErr=${encodeURIComponent(`Only ${stockOf(world, product.id)} left of ${product.name}`)}`,
        )
      }
      if (existing) existing.quantity = requested
      else world.cart.push({ productId, weightGrams, quantity: 1 })
      return redirect(shop, res, '/cart?msg=Added to cart')
    }

    if (path === '/cart/update' && req.method === 'POST') {
      const world = shop.world
      const armed = world.scenario.armedFaults
      const form = await readBody(req)
      const productId = form.get('productId') ?? ''
      const weightGrams = Number(form.get('weightGrams') ?? '250')
      const raw = Number(form.get('quantity') ?? '1')
      const line = world.cart.find((l) => l.productId === productId && l.weightGrams === weightGrams)
      const product = productById(productId, shopScenario(world).products)
      const wanted = Number.isFinite(raw) ? Math.trunc(raw) : 1

      // seam: quantity-zero-keeps-line
      const quantity =
        isDefectEnabled('quantity-zero-keeps-line', armed) && wanted === 0 ? 0 : Math.max(1, wanted)

      // seam: oversell-ignores-stock
      if (
        product &&
        !isDefectEnabled('oversell-ignores-stock', armed) &&
        quantity > stockOf(world, product.id)
      ) {
        return redirect(
          shop,
          res,
          `/cart?stockErr=${encodeURIComponent(`Only ${stockOf(world, product.id)} left of ${product.name}`)}`,
        )
      }

      if (line) line.quantity = quantity
      return redirect(shop, res, '/cart?msg=Cart updated')
    }

    if (path === '/cart/remove' && req.method === 'POST') {
      const world = shop.world
      const form = await readBody(req)
      const productId = form.get('productId') ?? ''
      const weightGrams = Number(form.get('weightGrams') ?? '250')
      world.cart = world.cart.filter(
        (l) => !(l.productId === productId && l.weightGrams === weightGrams),
      )
      return redirect(shop, res, '/cart?msg=Item removed')
    }

    if (path === '/cart/promo' && req.method === 'POST') {
      const world = shop.world
      const form = await readBody(req)
      const code = (form.get('code') ?? '').trim().toUpperCase()
      if (!code) world.promoCode = null
      else if (shopScenario(world).rules.promoCodes[code]) world.promoCode = code
      else return redirect(shop, res, `/cart?promoErr=${encodeURIComponent(`Unknown promo code: ${encodeURIComponent(code)}`)}`)
      return redirect(shop, res, '/cart?msg=Promo code applied')
    }

    if (path === '/checkout' && req.method === 'GET') return handleCheckout(shop, req, res)

    if (path === '/checkout' && req.method === 'POST') {
      const world = shop.world
      const armed = world.scenario.armedFaults
      const user = currentUser(world, req)
      if (!user) return redirect(shop, res, '/login?err=Sign in to check out')
      const form = await readBody(req)
      const address = (form.get('address') ?? '').trim()
      const city = (form.get('city') ?? '').trim()
      if (address === '' || city === '') {
        return redirect(shop, res, '/checkout?err=Address and city are required')
      }
      // seam: double-submit-creates-two-orders
      // A basket can only be bought once. Without this guard a repeated submit —
      // a double click, a retried request, a refresh — quietly becomes a second
      // order for goods the customer already has.
      if (world.cart.length === 0 && !isDefectEnabled('double-submit-creates-two-orders', armed)) {
        return redirect(shop, res, '/checkout?err=Your cart is empty')
      }
      const q = currentQuote(world)
      world.seq += 1
      const order = {
        id: `RG-${String(world.seq).padStart(4, '0')}`,
        userId: user.id,
        placedAt: FIXED_NOW.slice(0, 10),
        status: 'Simulated — not fulfilled',
        address,
        city,
        items: world.cart.map((l) => ({ ...l })),
        ...q,
      }
      world.orders.push(order)
      for (const line of world.cart) {
        world.stock[line.productId] = stockOf(world, line.productId) - line.quantity
      }
      // seam: checkout-leaves-cart-intact
      if (!isDefectEnabled('checkout-leaves-cart-intact', armed)) {
        world.cart = []
        world.promoCode = null
      }
      return redirect(shop, res, '/orders?msg=Order placed (simulated)')
    }

    if (path === '/orders' && req.method === 'GET') return handleOrders(shop, req, res)

    if (path === '/signup' && req.method === 'GET') return handleSignup(shop, req, res)

    if (path === '/signup' && req.method === 'POST') {
      const world = shop.world
      const armed = world.scenario.armedFaults
      const form = await readBody(req)
      const { errors, email, password, name } = validateSignup(form, armed)
      if (errors.length > 0) {
        return redirect(
          shop,
          res,
          `/signup?err=${encodeURIComponent(errors.join(' · '))}&email=${encodeURIComponent(email)}`,
        )
      }

      const existing = world.users.find((u) => u.email === email)

      if (existing) {
        // seam: duplicate-email-overwrites-account
        if (!isDefectEnabled('duplicate-email-overwrites-account', armed)) {
          // seam: signup-enumerates-existing-email
          // Correct behaviour gives the same refusal either way, so the form
          // cannot be used to discover which addresses have accounts. Naming
          // the problem is what turns signup into an account-enumeration oracle.
          const message = isDefectEnabled('signup-enumerates-existing-email', armed)
            ? 'That email is already registered'
            : 'Could not create an account with those details'
          return redirect(shop, res, `/signup?err=${encodeURIComponent(message)}`)
        }
        existing.password = password
        existing.name = name
        return redirect(shop, res, '/?msg=Welcome, you are signed in', {
          'set-cookie': `session=${existing.session}; Path=/; HttpOnly; SameSite=Lax`,
        })
      }

      const created = { id: randomUUID(), email, password, name, session: randomUUID() }
      world.users.push(created)
      return redirect(shop, res, '/?msg=Welcome, you are signed in', {
        'set-cookie': `session=${created.session}; Path=/; HttpOnly; SameSite=Lax`,
      })
    }

    if (path === '/login' && req.method === 'GET') return handleLogin(shop, req, res)

    if (path === '/login' && req.method === 'POST') {
      const world = shop.world
      const armed = world.scenario.armedFaults
      const form = await readBody(req)
      const email = (form.get('email') ?? '').trim()
      const password = form.get('password') ?? ''
      const user = world.users.find((u) => u.email === email)
      if (!user) return redirect(shop, res, '/login?err=Email or password is incorrect')
      // seam: login-accepts-wrong-password
      if (!isDefectEnabled('login-accepts-wrong-password', armed) && user.password !== password) {
        return redirect(shop, res, '/login?err=Email or password is incorrect')
      }
      return redirect(shop, res, '/?msg=Signed in', {
        'set-cookie': `session=${user.session}; Path=/; HttpOnly; SameSite=Lax`,
      })
    }

    if (path === '/logout') {
      // seam: session-survives-logout
      // Clearing the cookie only edits the browser. Unless the session is also
      // invalidated here, the old cookie value still authenticates anyone who
      // kept a copy of it.
      const world = shop.world
      const user = currentUser(world, req)
      if (user && !isDefectEnabled('session-survives-logout', world.scenario.armedFaults)) {
        user.session = randomUUID()
      }
      return redirect(shop, res, '/', { 'set-cookie': 'session=; Path=/; Max-Age=0' })
    }

    return handleNotFound(shop, req, res)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(`Demo server error: ${message}`)
  }
})

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Demo store (sandbox, no real payments) → http://127.0.0.1:${PORT}`)
  })
}

export { server, reset }
