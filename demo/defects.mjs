/**
 * Registry of every seeded defect in the demo store.
 *
 * ## Why this file exists
 *
 * A deliberately buggy demo is dangerous: the bugs are the product, but they
 * look exactly like bugs in our own code. Every future maintainer — human or
 * agent — will eventually "helpfully" fix one of them and not notice.
 *
 * So all of them live here, in one file, one entry each, with the defect id in
 * the key and the id in a comment at the call site. Consequences:
 *
 *  - `tests/unit/demo-defects.test.ts` asserts every entry names a real id and
 *    that the count matches the mission catalogue, so deleting one fails CI.
 *  - Each defect has exactly one injection seam, one line, in the module that
 *    owns the behaviour.
 *  - Turning one off is a one-character edit and instantly visible in review.
 *
 * ## Rules
 *
 *  - An entry is data plus a short rationale. The injection itself lives at a
 *    named seam in the module that owns the behaviour, not here.
 *  - `enabled: false` means correct behaviour. The demo ships correct, is
 *    verified correct, and only then are defects enabled one at a time.
 *  - Never disable a characterisation test to make a defect "disappear".
 */

/**
 * @typedef {Object} Defect
 * @property {boolean} enabled
 * @property {string} area
 * @property {'easy'|'medium'|'hard'} difficulty
 * @property {string} titleEn
 * @property {string} titleTh
 * @property {string} expected
 * @property {string} actual
 * @property {string[]} missions
 */

/** @type {Record<string, Defect>} */
export const DEFECTS = {
  'cart-total-omits-shipping': {
    enabled: false,
    area: 'pricing',
    difficulty: 'easy',
    titleEn: 'Cart total omits shipping',
    titleTh: 'ยอดรวมตะกร้าไม่รวมค่าจัดส่ง',
    expected: 'The cart summary shows the shipping charge in the total.',
    actual: 'The line for shipping is displayed, but the total ignores it.',
    missions: ['m1-price-check'],
  },

  'signup-accepts-invalid-email': {
    enabled: false,
    area: 'auth',
    difficulty: 'easy',
    titleEn: 'Signup accepts an invalid email address',
    titleTh: 'สมัครสมาชิกด้วยอีเมล์ที่ไม่ถูกต้อง',
    expected: 'Signup rejects an address that is not a valid email and shows why.',
    actual: 'Signup succeeds and the account is created anyway.',
    missions: ['m1-guard-the-gate'],
  },

  'search-stale-after-add': {
    enabled: false,
    area: 'search',
    difficulty: 'medium',
    titleEn: 'Search returns stale results after an item is added',
    titleTh: 'ผลการค้นหาค้างหลังมีสินค้าเพิ่ม',
    expected: 'A newly added product appears in search results immediately.',
    actual: 'Search results are cached and keep serving the previous result set.',
    missions: ['m1-invisible-inventory'],
  },
}

export const DEFECT_IDS = Object.keys(DEFECTS)

/**
 * @param {string} id
 * @returns {boolean}
 */
export function isDefectEnabled(id) {
  return DEFECTS[id]?.enabled === true
}

/** @returns {string[]} */
export function enabledDefectIds() {
  return DEFECT_IDS.filter(isDefectEnabled)
}

/**
 * Injection seam for the quote pipeline. Each branch is a one-line deviation
 * from the correct value computed in pricing.mjs.
 *
 * @param {import('./pricing.mjs').Quote} quoteResult
 * @param {{page?: string}} context
 * @returns {import('./pricing.mjs').Quote}
 */
export function applyDefects(quoteResult, context) {
  let result = quoteResult

  if (isDefectEnabled('cart-total-omits-shipping')) {
    // The total is recomputed from the goods lines only, skipping shipping.
    result = { ...result, total: result.goodsTotal + result.vat }
  }

  void context
  return result
}