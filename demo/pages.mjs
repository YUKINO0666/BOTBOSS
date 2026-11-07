/**
 * The shop's **page catalogue** (M9-T4).
 *
 * ## What a level brings to the shop
 *
 * A roguelike needs a new level every run, and a new level is not a new
 * *programme* — it is the same shop with a new **catalogue**, new **rules**,
 * new **faults** (M9-T3) and new **words**. This file is the last of those: the
 * words the pages are made of.
 *
 * So the shop does not carry its own wording in the middle of its handlers any
 * more. It carries a **catalogue of the words a page may be given**, and a
 * level writes some of them. The shop renders the page it always rendered and
 * the level's words are in it.
 *
 * ## The catalogue is **closed**
 *
 * A page is a **kind**, not a URL, and the kinds are the nine the shop knows
 * how to render (D-072 §3): `home`, `product`, `list`, `basket`, `checkout`,
 * `account`, `search`, `orders`, `promo`. A level that names a page outside
 * this list is **refused** — the shop never has to cope with a page it has
 * never seen, and a level cannot smuggle a page in through a name.
 *
 * The same list lives in the arena (`src/domain/rogue/page-archetypes.ts`) and
 * the two are held to each other by a unit test.
 *
 * ## What a level may write, and what it may not
 *
 * The words are split in two, and the split is the whole design:
 *
 * - **the level's own** — the words in this catalogue: what a page is called,
 *   what it says about itself, what it says when it is empty, what the shop
 *   calls itself. These are the words that make a level feel like a different
 *   shop;
 * - **the shop's** — every other word on the page: the buttons, the form
 *   labels, the order summary's lines, the stock line. Those are the words a
 *   **check reads** and a **plan clicks** ("Subtotal", "In stock", "Add to
 *   cart"), and a level that could rewrite them would be able to write a
 *   finding off the page. A level that tries to write one is **refused**.
 *
 * The rule is simple enough to state in one line: *a word a finding is read
 * through belongs to the shop.*
 *
 * ## The words are bounded, and they are escaped
 *
 * A word is a **string with a length**, checked before it is stored (see
 * `validatePageContent`), and it reaches the page through the shop's own
 * `esc()` — so a word that carries markup is **text on the page**, never
 * markup in it. There is no path from a level's words to the page's structure.
 *
 * ## The defaults are the shop of today
 *
 * Every word in the catalogue carries the shop's own wording as its default,
 * and the words the shop does not give a level are simply not in the
 * catalogue. So a shop nobody armed renders **exactly** what it rendered
 * before — which is what the characterisation suite and the page fixtures
 * check.
 *
 * The shop's own **name** is not written here either: it is derived from
 * `data.mjs`'s `SHOP` (M9-T3's rule — the default is derived from the code it
 * came from, so it cannot drift), and the other defaults are the wording the
 * shop's own handlers have always printed.
 */

import { SHOP } from './data.mjs'

/** The kinds of page the shop knows how to render — a closed list. */
export const PAGE_ARCHETYPES = [
  'home',
  'product',
  'list',
  'basket',
  'checkout',
  'account',
  'search',
  'orders',
  'promo',
]

/**
 * The words a level may write, group by group.
 *
 * `shop` is the shop's identity — it is printed in the header of every page,
 * so it has no page of its own. The other nine groups are the archetypes.
 *
 * Each word carries the shop's own wording (`value`) and the longest it may
 * be (`max`). The bounds are the arena's bounds too (M9-T4's two checkers).
 *
 * @typedef {Object} Word
 * @property {string} value  the shop's own wording — the default
 * @property {number} max    the longest the word may be
 *
 * @typedef {Record<string, Record<string, Word>>} PageCatalogue
 */

/** @type {PageCatalogue} */
export const PAGE_CONTENT = {
  shop: {
    // The shop's name is **derived** from the shop's own record, the way the
    // default scenario is derived from the code it came from (M9-T3): the name
    // has one source, and a level that writes a different one over it does not
    // change what the shop of today is called.
    name: { value: SHOP.name, max: 60 },
  },
  home: {
    heading: { value: 'Shop', max: 60 },
    subtitle: { value: 'หน้าร้าน', max: 120 },
    tagline: {
      value: 'กาแฟคั่วสด จัดส่งทั่วประเทศไทย · ราคารวม VAT แล้ว',
      max: 200,
    },
  },
  search: {
    label: { value: 'Search products', max: 60 },
    placeholder: { value: 'Doi, chocolate, filter', max: 80 },
    categoryLabel: { value: 'Category', max: 40 },
    allCategories: { value: 'All categories', max: 40 },
  },
  list: {
    countOne: { value: 'product', max: 20 },
    countMany: { value: 'products', max: 20 },
  },
  product: {
    originLabel: { value: 'Origin', max: 20 },
    roastedLabel: { value: 'Roasted on', max: 30 },
  },
  basket: {
    heading: { value: 'Cart', max: 40 },
    subtitle: { value: 'ตะกร้าของคุณ', max: 120 },
    emptyTh: { value: 'ตะกร้ายังว่างอยู่', max: 120 },
    summaryHeading: { value: 'Order summary', max: 60 },
  },
  promo: {
    label: { value: 'Promo code — รหัสส่วนลด', max: 80 },
    appliedLabel: { value: 'Applied:', max: 30 },
  },
  checkout: {
    heading: { value: 'Checkout', max: 40 },
    subtitle: { value: 'ชำระเงิน', max: 120 },
    notice: {
      value:
        'SANDBOX CHECKOUT — no real payment is taken and no order is fulfilled. This is a test store.',
      max: 240,
    },
  },
  orders: {
    heading: { value: 'Orders', max: 40 },
    subtitle: { value: 'ประวัติคำสั่งซื้อ', max: 120 },
    emptyTh: { value: 'ยังไม่มีคำสั่งซื้อ', max: 120 },
  },
  account: {
    signUpHeading: { value: 'Create an account', max: 60 },
    signUpSubtitle: { value: 'สมัครสมาชิก', max: 120 },
    signInHeading: { value: 'Sign in', max: 60 },
    signInSubtitle: { value: 'เข้าสู่ระบบ', max: 120 },
    titleSignUp: { value: 'Sign up', max: 60 },
    titleSignIn: { value: 'Sign in', max: 60 },
  },
}

/**
 * The groups the catalogue holds: the shop's identity and the nine archetypes.
 */
export const PAGE_CONTENT_GROUPS = Object.keys(PAGE_CONTENT)

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Check a level's words against a **catalogue**, and say what is wrong with them.
 *
 * The catalogue is a parameter, because the demo hosts **more than one app**
 * (D-085): the shop's words are checked against the shop's catalogue and the
 * board's words against the board's (M9-T18). One implementation, two
 * catalogues — so a rule that holds for the shop holds for the board, and a
 * rule that drifts is a red test in one place rather than a bug in two.
 *
 * The shop keeps the words it had when this refuses — a half-written shop is
 * worse than a shop that was never written.
 *
 * @param {PageCatalogue} catalogue  the words this app may write
 * @param {unknown} input
 * @param {string} owner  the app's own name, as a refusal reads
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validateContentFor(catalogue, input, owner = 'shop') {
  if (!isObject(input)) return { ok: false, reason: 'the words are an object' }

  /** @type {Record<string, Record<string, string>>} */
  const content = {}

  for (const [group, words] of Object.entries(input)) {
    // A group nobody wrote is a group with no words — and the app's own words
    // stand for it. (The arena's copy of this rule is the same: every group
    // there is optional, and an unknown group is still refused.)
    if (words === undefined) continue

    const groupCatalogue = catalogue[group]
    if (groupCatalogue === undefined) {
      return { ok: false, reason: `the ${owner} has no part called "${group}"` }
    }
    if (!isObject(words)) {
      return { ok: false, reason: `the words of "${group}" are an object` }
    }

    /** @type {Record<string, string>} */
    const written = {}
    for (const [slot, value] of Object.entries(words)) {
      // A word nobody wrote is a word the app keeps its own — the same rule
      // as a group nobody wrote, and the arena's copy of it is the same.
      if (value === undefined) continue

      const word = groupCatalogue[slot]
      if (word === undefined) {
        return { ok: false, reason: `the "${group}" part has no word called "${slot}"` }
      }
      if (typeof value !== 'string' || value.length === 0) {
        return { ok: false, reason: `the word "${slot}" of "${group}" is not text` }
      }
      if (value.length > word.max) {
        return {
          ok: false,
          reason: `the word "${slot}" of "${group}" is longer than ${word.max} characters`,
        }
      }
      written[slot] = value
    }
    content[group] = written
  }

  return { ok: true, content }
}

/**
 * Check a level's words for the **shop**, and say what is wrong with them.
 *
 * @param {unknown} input
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validatePageContent(input) {
  return validateContentFor(PAGE_CONTENT, input, 'shop')
}

/**
 * The words of one part of a **catalogue**, as the page prints them.
 *
 * The level's words **over** the app's own: a word the level did not write is
 * the app's, so a level that changes nothing changes nothing.
 *
 * @param {PageCatalogue} catalogue
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                    the part
 * @returns {Record<string, string>}
 */
export function copyForCatalogue(catalogue, content, group) {
  const groupCatalogue = catalogue[group]
  if (groupCatalogue === undefined) return {}
  const written = content[group] ?? {}

  /** @type {Record<string, string>} */
  const copy = {}
  for (const [slot, word] of Object.entries(groupCatalogue)) {
    copy[slot] = written[slot] ?? word.value
  }
  return copy
}

/**
 * The words of one part, as the shop's page prints them.
 *
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                      the part
 * @returns {Record<string, string>}
 */
export function copyFor(content, group) {
  return copyForCatalogue(PAGE_CONTENT, content, group)
}
