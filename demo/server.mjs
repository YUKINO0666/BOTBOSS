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
  PRODUCTS,
  PROMO_CODES,
  SHIPPING_FLAT,
  FREE_SHIPPING_THRESHOLD,
  VAT_RATE,
  productById,
} from './data.mjs'
import { esc, flash, layout, productCard } from './render.mjs'
import { applyDefects, isDefectEnabled } from './defects.mjs'
import { formatTHB, quote } from './pricing.mjs'

const PORT = Number(process.env.DEMO_PORT ?? 3101)

// ---------------------------------------------------------------------------
// State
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
 * @typedef {Object} State
 * @property {CartLine[]} cart
 * @property {string|null} promoCode
 * @property {User[]} users
 * @property {Order[]} orders
 * @property {Map<string, import('./data.mjs').Product[]>} searchCache
 * @property {Record<string, number>} stock
 * @property {number} seq
 */

/**
 * Stock lives in state, not on the product objects.
 *
 * Checkout used to do `p.stock -= quantity` on the imported `PRODUCTS` array.
 * That is a permanent edit to module state: `reset()` replaced `state` with a
 * fresh object and the stock never came back. One checkout, and every later run
 * saw a different shop — which quietly breaks the one property the arena leans
 * on, that the same inputs produce the same result so that two runs can be
 * compared. It also made `oversell-ignores-stock` harder to reproduce, since the
 * starting point moved each time.
 *
 * @returns {State}
 */
function freshState() {
  return {
    cart: [],
    promoCode: null,
    users: [],
    orders: [],
    // Search results are recomputed on every request. The seeded defect makes
    // this a cache instead; until it is enabled the map stays empty.
    searchCache: new Map(),
    stock: Object.fromEntries(PRODUCTS.map((p) => [p.id, p.stock])),
    seq: 0,
  }
}

/**
 * Current stock for a product id.
 *
 * @param {string} productId
 * @returns {number}
 */
function stockOf(productId) {
  return state.stock[productId] ?? 0
}

/** @type {State} */
let state = freshState()

function reset() {
  state = freshState()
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
 * @returns {Promise<URLSearchParams>}
 */
async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8')
  return new URLSearchParams(raw)
}

/**
 * @param {Res} res
 * @param {number} status
 * @param {string} body
 * @param {Record<string, string>} [headers]
 */
function sendHtml(res, status, body, headers = {}) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  })
  res.end(body)
}

/**
 * @param {Res} res
 * @param {string} location
 * @param {Record<string, string>} [headers]
 */
function redirect(res, location, headers = {}) {
  res.writeHead(303, { location, ...headers })
  res.end()
}

/**
 * @param {Req} req
 * @returns {User|null}
 */
function currentUser(req) {
  const sid = parseCookies(req).session
  if (!sid) return null
  return state.users.find((u) => u.session === sid) ?? null
}

/** @returns {number} */
function cartCount() {
  return state.cart.reduce((n, line) => n + line.quantity, 0)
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

/** Every page renders from this one result rather than recomputing totals. @returns {Quote} */
function currentQuote() {
  const base = quote(state.cart, (id) => productById(id, PRODUCTS), state.promoCode)
  return applyDefects(base, { page: 'cart' })
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/**
 * Search results. Products with no stock left are excluded — you cannot buy
 * them, so listing them in results is noise. This is also what makes the
 * seeded staleness defect observable: selling out changes the result set, and
 * a cached set keeps serving the pre-sale one.
 *
 * @param {string} query
 * @param {string} category
 * @returns {import('./data.mjs').Product[]}
 */
function searchProducts(query, category) {
  const q = query.trim().toLowerCase()
  return PRODUCTS.filter((p) => {
    if (stockOf(p.id) <= 0) return false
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
 * @param {string} query
 * @param {string} category
 * @returns {import('./data.mjs').Product[]}
 */
function resultsFor(query, category) {
  // seam: search-stale-after-add
  if (isDefectEnabled('search-stale-after-add')) {
    const key = `${query}|${category ?? ''}`
    const cached = state.searchCache.get(key)
    if (cached) return cached
    const items = searchProducts(query, category)
    state.searchCache.set(key, items)
    return items
  }
  return searchProducts(query, category)
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Signup validation. The email seam is where a seeded defect lets a malformed
 * address through; every other rule here is correct.
 *
 * @param {URLSearchParams} form
 * @returns {{errors: string[], email: string, password: string, name: string}}
 */
function validateSignup(form) {
  const errors = []
  const email = (form.get('email') ?? '').trim()
  const password = form.get('password') ?? ''
  const name = (form.get('name') ?? '').trim()

  // seam: signup-accepts-invalid-email
  if (!isDefectEnabled('signup-accepts-invalid-email') && !EMAIL_RE.test(email)) {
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

/** @param {Req} req @param {Res} res @param {URL} url @returns {Promise<void>} */
async function handleHome(req, res, url) {
  const query = url.searchParams.get('q') ?? ''
  const category = url.searchParams.get('category') ?? ''
  const results = resultsFor(query, category)
  const message = url.searchParams.get('msg')
  const error = url.searchParams.get('err')

  const body = `
<h1>Shop</h1>
<p class="th">กาแฟคั่วสด จัดส่งทั่วประเทศไทย · ราคารวม VAT แล้ว</p>
${flash('err', error)}${flash('ok', message)}

<form method="get" action="/">
  <div class="row">
    <div>
      <label for="q">Search products</label>
      <input id="q" name="q" value="${esc(query)}" placeholder="Doi, chocolate, filter">
    </div>
    <div>
      <label for="category">Category</label>
      <select id="category" name="category">
        <option value="">All categories</option>
        ${CATEGORIES.map(
          (c) => `<option value="${esc(c.id)}"${c.id === category ? ' selected' : ''}>${esc(c.label)} — ${esc(c.labelTh)}</option>`,
        ).join('')}
      </select>
    </div>
  </div>
  <button type="submit">Search</button>
</form>

<h2>${results.length} product${results.length === 1 ? '' : 's'}</h2>
<div class="grid">
${results
  .map((p) =>
    productCard(p, {
      priceLabel: `From ${formatTHB(Math.min(...Object.values(p.prices)))}`,
      stockLabel: stockOf(p.id) > 0 ? `In stock: ${stockOf(p.id)}` : 'Out of stock',
    }),
  )
  .join('')}
</div>`

  sendHtml(res, 200, layout({ title: 'Shop', description: 'หน้าร้าน', user: currentUser(req), cartCount: cartCount(), body }))
}

/** @param {Req} req @param {Res} res @param {URL} url @param {string} id @returns {Promise<void>} */
async function handleProduct(req, res, url, id) {
  const product = productById(id, PRODUCTS)
  if (!product) return handleNotFound(req, res)

  const grind = GRINDS.find((g) => g.id === url.searchParams.get('grind'))
  const weight = Number(url.searchParams.get('weight') ?? '250')
  const price = product.prices[weight] ?? Math.min(...Object.values(product.prices))

  const body = `
<h1>${esc(product.name)}</h1>
<p class="th">${esc(product.nameTh)}</p>
<div class="card">
  <p class="muted" style="margin-top:0">${esc(product.notes)}</p>
  <p class="muted">${esc(product.notesTh)}</p>
  <p class="muted">Origin: ${esc(product.origin)} — ${esc(product.originTh)}</p>
  ${product.roastDate ? `<p class="muted">Roasted on ${esc(product.roastDate)}</p>` : ''}
  <p style="font-size:1.2rem"><strong>${esc(formatTHB(price))}</strong></p>
  <p class="muted">In stock: ${stockOf(product.id)}</p>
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
              (g) => `<option value="${esc(g.id)}"${g.id === grind?.id ? ' selected' : ''}>${esc(g.label)} — ${esc(g.labelTh)}</option>`,
            ).join('')}
          </select>
        </div>`
      : ''}
  </div>
  <button type="submit">Update price</button>
</form>

<form method="post" action="/cart/add">
  <input type="hidden" name="productId" value="${esc(product.id)}">
  <input type="hidden" name="weightGrams" value="${esc(String(weight === 1 ? 1 : weight))}">
  <button type="submit">Add to cart</button>
</form>`

  sendHtml(res, 200, layout({ title: product.name, user: currentUser(req), cartCount: cartCount(), body }))
}

function cartTable() {
  if (state.cart.length === 0) {
    return `<p class="muted">Your cart is empty.</p><p class="th">ตะกร้ายังว่างอยู่</p>`
  }
  return `
<table>
  <thead><tr><th>Product</th><th>Weight</th><th class="num">Unit</th><th class="num">Qty</th><th class="num">Line total</th><th></th></tr></thead>
  <tbody>
  ${state.cart
    .map((line) => {
      const p = productById(line.productId, PRODUCTS)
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
            isDefectEnabled('remove-buttons-share-accessible-name')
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

/** @param {Quote} q @returns {string} */
function summaryTable(q) {
  return `
<table style="max-width:420px;margin-left:auto">
  <tbody>
    <tr><td>Subtotal — ยอดรวมสินค้า</td><td class="num">${esc(formatTHB(q.subtotal))}</td></tr>
    <tr><td>Discount — ส่วนลด</td><td class="num">${esc(formatTHB(q.discount))}</td></tr>
    <tr><td>Shipping — ค่าจัดส่ง</td><td class="num">${esc(formatTHB(q.shipping))}</td></tr>
    <tr><td>VAT ${Math.round(VAT_RATE * 100)}% — ภาษีมูลค่าเพิ่ม</td><td class="num">${esc(formatTHB(q.vat))}</td></tr>
    <tr class="total"><td>Total — ยอดชำระ</td><td class="num">${esc(formatTHB(q.total))}</td></tr>
  </tbody>
</table>`
}

/** @param {Req} req @param {Res} res @param {URL} url @returns {Promise<void>} */
async function handleCart(req, res, url) {
  const q = currentQuote()
  const promo = state.promoCode
  const promoError = url.searchParams.get('promoErr')
  const stockError = url.searchParams.get('stockErr')

  const body = `
<h1>Cart</h1>
<p class="th">ตะกร้าของคุณ</p>
${flash('err', promoError)}
${flash('err', stockError)}
${cartTable()}

<h2>Order summary</h2>
<form method="post" action="/cart/promo">
  <label for="promo">Promo code — รหัสส่วนลด</label>
  <input id="promo" name="code" value="${esc(promo ?? '')}" placeholder="WELCOME10">
  <button type="submit">Apply code</button>
  ${promo ? '<p class="ok">Applied: ' + esc(promo) + '</p>' : ''}
</form>
${summaryTable(q)}

<p class="muted">Free shipping over ${esc(formatTHB(FREE_SHIPPING_THRESHOLD))}, otherwise ${esc(formatTHB(SHIPPING_FLAT))}.</p>

${state.cart.length === 0 ? '' : '<p><a href="/checkout"><button>Proceed to checkout</button></a></p>'}`

  sendHtml(res, 200, layout({ title: 'Cart', user: currentUser(req), cartCount: cartCount(), body }))
}

/** @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleCheckout(req, res) {
  const user = currentUser(req)
  if (!user) return redirect(res, '/login?err=Sign in to check out')
  if (state.cart.length === 0) return redirect(res, '/cart')

  const q = currentQuote()
  const body = `
<h1>Checkout</h1>
<p class="th">ชำระเงิน</p>
<div class="notice">SANDBOX CHECKOUT — no real payment is taken and no order is fulfilled. This is a test store.</div>
${cartTable()}
${summaryTable(q)}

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

  sendHtml(res, 200, layout({ title: 'Checkout', user, cartCount: cartCount(), body }))
}

/** @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleOrders(req, res) {
  const user = currentUser(req)
  if (!user) return redirect(res, '/login?err=Sign in to see orders')
  const orders = state.orders.filter((o) => o.userId === user.id)

  const body = `
<h1>Orders</h1>
<p class="th">ประวัติคำสั่งซื้อ</p>
${
  orders.length === 0
    ? '<p class="muted">No orders yet.</p><p class="th">ยังไม่มีคำสั่งซื้อ</p>'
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

  sendHtml(res, 200, layout({ title: 'Orders', user, cartCount: cartCount(), body }))
}

/** @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleSignup(req, res) {
  const error = urlParam(req, 'err')
  const email = urlParam(req, 'email')

  const body = `
<h1>Create an account</h1>
<p class="th">สมัครสมาชิก</p>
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

  sendHtml(res, 200, layout({ title: 'Sign up', user: currentUser(req), cartCount: cartCount(), body }))
}

/** @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleLogin(req, res) {
  const body = `
<h1>Sign in</h1>
<p class="th">เข้าสู่ระบบ</p>
<form method="post" action="/login">
  <label for="email">Email — อีเมล์</label>
  <input id="email" name="email" type="text">
  <label for="password">Password — รหัสผ่าน</label>
  <input id="password" name="password" type="password">
  <button type="submit">Sign in</button>
</form>
<p class="muted">No account? <a href="/signup">Sign up</a></p>`

  sendHtml(res, 200, layout({ title: 'Sign in', user: currentUser(req), cartCount: cartCount(), body }))
}

/** @param {Req} req @param {Res} res @returns {Promise<void>} */
async function handleNotFound(req, res) {
  const body = `<h1>Not found</h1><p class="th">ไม่พบหน้าที่ต้องการ</p>`
  sendHtml(res, 404, layout({ title: 'Not found', user: currentUser(req), cartCount: cartCount(), body }))
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`)
  const path = url.pathname

  try {
    if (path === '/' && req.method === 'GET') return handleHome(req, res, url)

    if (path.startsWith('/product/') && req.method === 'GET') {
      return handleProduct(req, res, url, decodeURIComponent(path.slice('/product/'.length)))
    }

    if (path === '/cart' && req.method === 'GET') return handleCart(req, res, url)

    if (path === '/cart/add' && req.method === 'POST') {
      const form = await readBody(req)
      const productId = form.get('productId') ?? ''
      const weightGrams = Number(form.get('weightGrams') ?? '250')
      const product = productById(productId, PRODUCTS)
      if (!product) return redirect(res, '/')
      const existing = state.cart.find((l) => l.productId === productId && l.weightGrams === weightGrams)
      const requested = (existing?.quantity ?? 0) + 1
      // seam: oversell-ignores-stock
      if (!isDefectEnabled('oversell-ignores-stock') && requested > stockOf(product.id)) {
        return redirect(
          res,
          `/cart?stockErr=${encodeURIComponent(`Only ${stockOf(product.id)} left of ${product.name}`)}`,
        )
      }
      if (existing) existing.quantity = requested
      else state.cart.push({ productId, weightGrams, quantity: 1 })
      return redirect(res, '/cart?msg=Added to cart')
    }

    if (path === '/cart/update' && req.method === 'POST') {
      const form = await readBody(req)
      const productId = form.get('productId') ?? ''
      const weightGrams = Number(form.get('weightGrams') ?? '250')
      const raw = Number(form.get('quantity') ?? '1')
      const line = state.cart.find((l) => l.productId === productId && l.weightGrams === weightGrams)
      const product = productById(productId, PRODUCTS)
      const wanted = Number.isFinite(raw) ? Math.trunc(raw) : 1

      // seam: quantity-zero-keeps-line
      const quantity =
        isDefectEnabled('quantity-zero-keeps-line') && wanted === 0 ? 0 : Math.max(1, wanted)

      // seam: oversell-ignores-stock
      if (
        product &&
        !isDefectEnabled('oversell-ignores-stock') &&
        quantity > stockOf(product.id)
      ) {
        return redirect(
          res,
          `/cart?stockErr=${encodeURIComponent(`Only ${stockOf(product.id)} left of ${product.name}`)}`,
        )
      }

      if (line) line.quantity = quantity
      return redirect(res, '/cart?msg=Cart updated')
    }

    if (path === '/cart/remove' && req.method === 'POST') {
      const form = await readBody(req)
      const productId = form.get('productId') ?? ''
      const weightGrams = Number(form.get('weightGrams') ?? '250')
      state.cart = state.cart.filter((l) => !(l.productId === productId && l.weightGrams === weightGrams))
      return redirect(res, '/cart?msg=Item removed')
    }

    if (path === '/cart/promo' && req.method === 'POST') {
      const form = await readBody(req)
      const code = (form.get('code') ?? '').trim().toUpperCase()
      if (!code) state.promoCode = null
      else if (PROMO_CODES[code]) state.promoCode = code
      else return redirect(res, `/cart?promoErr=Unknown promo code: ${encodeURIComponent(code)}`)
      return redirect(res, '/cart?msg=Promo code applied')
    }

    if (path === '/checkout' && req.method === 'GET') return handleCheckout(req, res)

    if (path === '/checkout' && req.method === 'POST') {
      const user = currentUser(req)
      if (!user) return redirect(res, '/login?err=Sign in to check out')
      const form = await readBody(req)
      const address = (form.get('address') ?? '').trim()
      const city = (form.get('city') ?? '').trim()
      if (address === '' || city === '') {
        return redirect(res, '/checkout?err=Address and city are required')
      }
      // seam: double-submit-creates-two-orders
      // A basket can only be bought once. Without this guard a repeated submit —
      // a double click, a retried request, a refresh — quietly becomes a second
      // order for goods the customer already has.
      if (state.cart.length === 0 && !isDefectEnabled('double-submit-creates-two-orders')) {
        return redirect(res, '/checkout?err=Your cart is empty')
      }
      const q = currentQuote()
      state.seq += 1
      const order = {
        id: `RG-${String(state.seq).padStart(4, '0')}`,
        userId: user.id,
        placedAt: FIXED_NOW.slice(0, 10),
        status: 'Simulated — not fulfilled',
        address,
        city,
        items: state.cart.map((l) => ({ ...l })),
        ...q,
      }
      state.orders.push(order)
      for (const line of state.cart) {
        state.stock[line.productId] = stockOf(line.productId) - line.quantity
      }
      // seam: checkout-leaves-cart-intact
      if (!isDefectEnabled('checkout-leaves-cart-intact')) {
        state.cart = []
        state.promoCode = null
      }
      return redirect(res, '/orders?msg=Order placed (simulated)')
    }

    if (path === '/orders' && req.method === 'GET') return handleOrders(req, res)

    if (path === '/signup' && req.method === 'GET') return handleSignup(req, res)

    if (path === '/signup' && req.method === 'POST') {
      const form = await readBody(req)
      const { errors, email, password, name } = validateSignup(form)
      if (errors.length > 0) {
        return redirect(res, `/signup?err=${encodeURIComponent(errors.join(' · '))}&email=${encodeURIComponent(email)}`)
      }

      const existing = state.users.find((u) => u.email === email)

      if (existing) {
        // seam: duplicate-email-overwrites-account
        if (!isDefectEnabled('duplicate-email-overwrites-account')) {
          // seam: signup-enumerates-existing-email
          // Correct behaviour gives the same refusal either way, so the form
          // cannot be used to discover which addresses have accounts. Naming
          // the problem is what turns signup into an account-enumeration oracle.
          const message = isDefectEnabled('signup-enumerates-existing-email')
            ? 'That email is already registered'
            : 'Could not create an account with those details'
          return redirect(res, `/signup?err=${encodeURIComponent(message)}`)
        }
        existing.password = password
        existing.name = name
        return redirect(res, '/?msg=Welcome, you are signed in', {
          'set-cookie': `session=${existing.session}; Path=/; HttpOnly; SameSite=Lax`,
        })
      }

      const created = { id: randomUUID(), email, password, name, session: randomUUID() }
      state.users.push(created)
      return redirect(res, '/?msg=Welcome, you are signed in', {
        'set-cookie': `session=${created.session}; Path=/; HttpOnly; SameSite=Lax`,
      })
    }

    if (path === '/login' && req.method === 'GET') return handleLogin(req, res)

    if (path === '/login' && req.method === 'POST') {
      const form = await readBody(req)
      const email = (form.get('email') ?? '').trim()
      const password = form.get('password') ?? ''
      const user = state.users.find((u) => u.email === email)
      if (!user) return redirect(res, '/login?err=Email or password is incorrect')
      // seam: login-accepts-wrong-password
      if (!isDefectEnabled('login-accepts-wrong-password') && user.password !== password) {
        return redirect(res, '/login?err=Email or password is incorrect')
      }
      return redirect(res, '/?msg=Signed in', {
        'set-cookie': `session=${user.session}; Path=/; HttpOnly; SameSite=Lax`,
      })
    }

    if (path === '/logout') {
      // seam: session-survives-logout
      // Clearing the cookie only edits the browser. Unless the session is also
      // invalidated here, the old cookie value still authenticates anyone who
      // kept a copy of it.
      const user = currentUser(req)
      if (user && !isDefectEnabled('session-survives-logout')) user.session = randomUUID()
      return redirect(res, '/', { 'set-cookie': 'session=; Path=/; Max-Age=0' })
    }

    if (path === '/__test__/reset' && req.method === 'POST') {
      // The reset hook is a back door on purpose, so it is closed to everything
      // but the arena. A cross-origin form post from a page in the player's
      // browser cannot set a custom header, and a cross-origin fetch would need
      // a preflight this server never answers — so only the arena's own
      // server-side call reaches it.
      //
      // The sandbox holds no secrets and no real money, so what is being
      // protected here is the player's shop state: without this, any website
      // the player visited could empty their basket behind their back.
      if (req.headers['x-demo-reset'] !== '1') {
        res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' })
        return res.end(JSON.stringify({ ok: false, reason: 'not asked for by the arena' }))
      }
      reset()
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
      return res.end(JSON.stringify({ ok: true }))
    }

    return handleNotFound(req, res)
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