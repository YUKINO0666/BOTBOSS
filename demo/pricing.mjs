/**
 * Pricing calculations for the demo store — CORRECT behaviour.
 *
 * Every function here is pure and takes its inputs explicitly, so the
 * characterisation tests can call them directly with exact values.
 *
 * This file contains no bugs. That is deliberate and it is the point: the demo
 * is built correct first, verified correct, and only then are defects injected
 * through the single seam in `applyDefects` (see demo/defects.mjs). If a
 * characterisation test starts failing with no corresponding change in
 * defects.mjs, a defect has been accidentally fixed by a refactor.
 *
 * Money is stored as a number of THB. Satoshis appear only through rounding,
 * which is where one of the seeded defects lives.
 */

import { DEFAULT_RULES } from './data.mjs'

/**
 * @typedef {import('./data.mjs').Product} Product
 * @typedef {import('./data.mjs').Rules} Rules
 * @typedef {{productId: string, weightGrams: number, quantity: number}} CartLine
 * @typedef {Object} Quote
 * @property {number} subtotal
 * @property {number} discount
 * @property {number} goodsTotal
 * @property {number} shipping
 * @property {number} vat
 * @property {number} total
 */

/**
 * Rounds to 2 decimal places, the way a real till would.
 * @param {number} value
 * @returns {number}
 */
export function money(value) {
  return Math.round(value * 100) / 100
}

/**
 * ฿1,520 — with a thousands separator, which one seeded defect forgets.
 * @param {number} value
 * @returns {string}
 */
export function formatTHB(value) {
  const fixed = Number.isInteger(value) ? String(value) : value.toFixed(2)
  const [whole = '0', frac] = fixed.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `฿${frac ? `${grouped}.${frac}` : grouped}`
}

/**
 * @param {Product} product
 * @param {number} weightGrams
 * @returns {number}
 */
export function unitPrice(product, weightGrams) {
  const price = product.prices[String(weightGrams)]
  if (price === undefined) throw new Error(`No price for ${product.id} at ${weightGrams}g`)
  return price
}

/**
 * @param {CartLine} line
 * @param {Product} product
 * @returns {number}
 */
export function lineSubtotal(line, product) {
  return unitPrice(product, line.weightGrams) * line.quantity
}

/**
 * @param {CartLine[]} lines
 * @param {(id: string) => Product|undefined} resolveProduct
 * @returns {number}
 */
export function cartSubtotal(lines, resolveProduct) {
  return lines.reduce((sum, line) => {
    const product = resolveProduct(line.productId)
    return product ? sum + lineSubtotal(line, product) : sum
  }, 0)
}

/**
 * Discount is computed against the raw subtotal, never the shipping.
 *
 * The rules are the shop's, and a level's shop has its own (M9-T3): the
 * default rules are the shop as it has always been, so a call that says
 * nothing about rules gets the shop of today.
 *
 * @param {string|null} code
 * @param {number} subtotal
 * @param {Rules} [rules]
 * @returns {number}
 */
export function discountFor(code, subtotal, rules = DEFAULT_RULES) {
  const promo = code ? rules.promoCodes[code.toUpperCase()] : undefined
  if (!promo) return 0
  const raw = promo.kind === 'percent' ? (subtotal * promo.value) / 100 : promo.value
  return money(Math.min(raw, subtotal))
}

/**
 * Flat postage, waived once the post-discount goods total reaches the threshold.
 * @param {number} goodsTotal
 * @param {Rules} [rules]
 * @returns {number}
 */
export function shippingFor(goodsTotal, rules = DEFAULT_RULES) {
  return goodsTotal >= rules.freeShippingThreshold ? 0 : rules.shippingFlat
}

/**
 * Thai VAT is 7% on goods and services; shipping is charged outside it.
 * @param {number} goodsTotal
 * @param {Rules} [rules]
 * @returns {number}
 */
export function vatFor(goodsTotal, rules = DEFAULT_RULES) {
  return money(goodsTotal * rules.vatRate)
}

/**
 * The full order breakdown. Callers render every field rather than recomputing
 * one of them, because the seeded defects live in places where a page recomputes
 * instead of reusing this result.
 *
 * @param {CartLine[]} lines
 * @param {(id: string) => Product|undefined} resolveProduct
 * @param {string|null} code
 * @param {Rules} [rules]
 * @returns {Quote}
 */
export function quote(lines, resolveProduct, code, rules = DEFAULT_RULES) {
  const subtotal = cartSubtotal(lines, resolveProduct)
  const discount = discountFor(code, subtotal, rules)
  const goodsTotal = subtotal - discount
  // Nothing to deliver means nothing to ship.
  //
  // Without this, an empty basket quoted ฿50 of shipping against a ฿0 total —
  // a summary that contradicts its own lines on a basket with nothing in it,
  // and a basket a customer would rightly refuse to pay for. It also put the
  // seeded pricing defect's symptom on the empty basket, where a player could
  // "reproduce" a pricing finding without buying anything.
  //
  // The basket is checked by *lines*, not by its value. The seeded defect
  // `quantity-zero-keeps-line` keeps a line at quantity zero, so its basket is
  // not empty — the lines are there, they are simply worth nothing — and the
  // shipping is still charged. That is the symptom the registry describes, and
  // it now comes from the defect rather than from the pricing rules.
  const shipping = lines.length === 0 ? 0 : shippingFor(goodsTotal, rules)
  const vat = vatFor(goodsTotal, rules)
  const total = money(goodsTotal + shipping + vat)
  return { subtotal, discount, goodsTotal, shipping, vat, total }
}

/*
 * `applyDefectsToQuote` used to live here as a second entry point onto the same
 * seam, and this file used to import `applyDefects` to reach it. It had no
 * callers — the server calls `applyDefects` directly — so a reader could
 * reasonably conclude the cart page went through it and conclude wrongly. It is
 * gone, and so is the import: there is now exactly one way defects enter a
 * quote, and it is the one the server uses.
 *
 * This file therefore has no dependency on `defects.mjs` at all. The pricing
 * pipeline below is correct by construction, and the only way a defect can
 * enter it is the single seam in `defects.mjs`.
 */