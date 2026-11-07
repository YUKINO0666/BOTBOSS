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
 *  - `tests/unit/demo-defects.test.ts` asserts every entry names a real id, that
 *    every entry is reachable through a seam, and that every mission it claims
 *    to cover actually exists in the mission catalogue. Deleting one fails CI.
 *  - Each defect has exactly one injection seam, one line, in the module that
 *    owns the behaviour.
 *  - Turning one off is a one-character edit and instantly visible in review.
 *
 * ## The shipped state is CORRECT except where a mission needs otherwise
 *
 * An entry has `enabled: true` only while a deployed mission is designed to
 * surface it. That is currently four missions: `m1-price-check` ships
 * `cart-total-omits-shipping`, `m1-guard-the-gate` ships four of the five
 * auth defects, `m1-double-charge` ships `checkout-leaves-cart-intact`, and
 * `m1-indistinguishable-buttons` ships `remove-buttons-share-accessible-name`.
 * Every other defect is `false`, so a mission that is not yet deployed shows a
 * correct store rather than a broken one — and the arena says so on screen,
 * so nobody reads "no bugs here" into it.
 *
 * `tests/unit/demo-defects.test.ts` cross-checks the enabled set against
 * `liveDefectIds()` in the mission catalogue, so the two cannot drift in either
 * direction. Flipping a flag is therefore never a private decision.
 *
 * Note what is *not* enabled, and why. Every exclusion was measured, not
 * guessed:
 *
 *  - The other two defects of `m1-price-check`. `vat-includes-shipping`
 *    recomputes the total correctly after `cart-total-omits-shipping` drops the
 *    shipping, which repairs the first defect and makes it invisible.
 *  - `duplicate-email-overwrites-account`, the fifth auth defect. It runs
 *    before `signup-enumerates-existing-email` on the same branch and returns
 *    first, so with both on the enumeration defect never gets to speak. The
 *    mission would carry a defect nobody can find.
 *  - The other two defects of `m1-double-charge`, and both exclusions were
 *    measured on 2026-10-24:
 *      · `double-submit-creates-two-orders` masks `checkout-leaves-cart-intact`.
 *        The checkout branch guards an *empty* basket, and this defect keeps the
 *        basket, so the guard never fires. With both on, a second submit
 *        produces a second copy of the basket — the same symptom the first
 *        defect produces — and the evidence that tells them apart, "an order
 *        for nothing", disappears. Third masking pair, same shape as the other
 *        two: one defect standing in front of another.
 *      · `quantity-zero-keeps-line` cannot be reached through the browser at
 *        all: the cart page's quantity input carries `min="1"`, so the browser
 *        refuses to submit a zero. It is reachable over HTTP, and the
 *        characterisation test proves it, but a *player* following the
 *        mission objective cannot get there (D-023 rule 3).
 *
 * See the note on `LIVE_MISSION_IDS` in `src/domain/missions/catalog.ts`.
 *
 * `setDefectEnabled` exists so a test can flip any entry in-process, including
 * back off. It writes to an override map that is empty at startup and is never
 * touched by the server, so `npm run demo` always runs the registry flags and
 * nothing else.
 *
 * ## Rules
 *
 *  - An entry is data plus a short rationale. The injection itself lives at a
 *    named seam in the module that owns the behaviour, not here.
 *  - Never disable a characterisation test to make a defect "disappear".
 *  - Never weaken a check in the arena or the demo's *correct* path to make a
 *    defect easier to trigger. The defect is the deviation, not the harness.
 *
 * ## Security scope
 *
 * Five defects touch authentication and session handling. They are only safe
 * while every one of these holds. Treat these as preconditions rather than
 * permissions: this file grants no authorisation to weaken anything.
 *
 *  - the demo binds `127.0.0.1` only (see `server.listen` in demo/server.mjs);
 *  - every account, password and address in the demo is invented;
 *  - `POST /__test__/reset` (with the `X-Demo-Reset: 1` header) wipes all of it;
 *  - the arena never sends the demo's credentials anywhere — it drives a
 *    browser against a loopback origin and nothing else.
 *
 * If the demo is ever bound to a routable interface, these five defects become
 * a live vulnerability and must be disabled before that happens.
 *
 * Nothing in this file authorises weakening anything. If any of the
 * preconditions above stops holding, these five defects must be switched off.
 */

import { DEFAULT_RULES } from './data.mjs'
import { makeDefectRegistry } from './registry.mjs'

/**
 * @typedef {Object} Defect
 * @property {boolean} enabled  shipped state; false = the demo behaves correctly
 * @property {string} area
 * @property {'easy'|'medium'|'hard'} difficulty
 * @property {string} titleEn
 * @property {string} titleTh
 * @property {string} expected  what a correct store does
 * @property {string} actual    what the demo does once this defect is enabled
 * @property {string[]} missions  mission ids that can surface this defect
 * @property {string} repro  the concrete steps, as an agent would take them
 */

/** @type {Record<string, Defect>} */
export const DEFECTS = {
  // -- Pricing ---------------------------------------------------------------

  'cart-total-omits-shipping': {
    enabled: true,
    area: 'pricing',
    difficulty: 'easy',
    titleEn: 'Cart total omits shipping',
    titleTh: 'ยอดรวมตะกร้าไม่รวมค่าจัดส่ง',
    expected: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',
    actual: 'The shipping line is displayed, but the total ignores it.',
    missions: ['m1-price-check'],
    repro: 'Add one ฿420 item, open /cart, and compare the total against the four lines above it.',
  },

  'vat-includes-shipping': {
    enabled: false,
    area: 'pricing',
    difficulty: 'medium',
    titleEn: 'VAT is charged on shipping as well as goods',
    titleTh: 'ภาษีมูลค่าเพิ่มคิดรวมค่าจัดส่ง',
    expected: 'VAT is 7% of the goods total. Shipping is charged outside VAT.',
    actual: 'VAT is 7% of goods plus shipping, so the tax line is larger than it should be.',
    missions: ['m1-price-check'],
    repro: 'Add one ฿420 item so shipping is charged, then check whether VAT equals 7% of ฿420 or of ฿470.',
  },

  'free-shipping-uses-pre-discount-subtotal': {
    enabled: false,
    area: 'pricing',
    difficulty: 'hard',
    titleEn: 'Free shipping is decided before the discount is applied',
    titleTh: 'การส่งฟรีตัดสินใจก่อนหักส่วนลด',
    expected: 'The free-shipping threshold is checked against the amount actually owed for goods.',
    actual:
      'The threshold is tested against the pre-discount subtotal, so a discount that drops the goods total below the threshold still gets free shipping.',
    missions: ['m1-price-check'],
    repro:
      'Add Doi Tang Kolo 250g (฿420) and Akha 1000g (฿1750) — ฿2,170, over the ฿2,000 threshold. Apply WELCOME10, which takes the goods total to ฿1,953. Shipping should come back at ฿50 because the amount actually owed is now under the threshold; under this defect it stays at ฿0.',
  },

  // -- Cart ------------------------------------------------------------------

  'quantity-zero-keeps-line': {
    enabled: false,
    area: 'cart',
    difficulty: 'medium',
    titleEn: 'A quantity of zero keeps the line in the cart',
    titleTh: 'จำนวน 0 ยังค้างอยู่ในตะกร้า',
    expected: 'Setting a quantity to zero removes the line, or is rejected.',
    actual: 'The line survives at quantity zero, so the basket still carries a ฿50 shipping charge for goods that are worth nothing.',
    missions: ['m1-double-charge'],
    repro: 'Add one item, set its quantity to 0, and observe the line and the total.',
  },

  'checkout-leaves-cart-intact': {
    enabled: true,
    area: 'checkout',
    difficulty: 'hard',
    titleEn: 'The cart survives checkout',
    titleTh: 'ตะกร้ายังอยู่หลังชำระเงิน',
    expected: 'A placed order empties the cart, so it cannot be submitted twice by accident.',
    actual: 'The order is placed and the cart still holds the same items, ready to be charged again.',
    missions: ['m1-double-charge'],
    repro: 'Check out a full cart, then look at the cart again without re-adding anything.',
  },

  'double-submit-creates-two-orders': {
    enabled: false,
    area: 'checkout',
    difficulty: 'medium',
    titleEn: 'Submitting checkout twice places two orders',
    titleTh: 'กดยืนยันสองครั้งได้สองคำสั่งซ้ำ',
    expected: 'A repeated submit is rejected or de-duplicated, so one basket yields one order.',
    actual: 'Each submit creates another order for the same basket.',
    missions: ['m1-double-charge'],
    repro: 'Post the checkout form twice with the same contents and count the orders.',
  },

  // -- Search and inventory --------------------------------------------------

  'search-stale-after-add': {
    enabled: true,
    area: 'search',
    difficulty: 'medium',
    titleEn: 'Search returns stale results after stock changes',
    titleTh: 'ผลการค้นหาค้างหลังมีสินค้าเพิ่ม',
    expected: 'Search reflects the current catalogue on every request.',
    actual: 'Search results are cached and keep serving the previous result set.',
    missions: ['m1-invisible-inventory'],
    repro:
      'Search for a term, sell the last unit of a matching item out, then search for the same term again — the shop still serves the results it had before the sale.',
  },

  'oversell-ignores-stock': {
    enabled: true,
    area: 'inventory',
    difficulty: 'medium',
    titleEn: 'More can be ordered than is in stock',
    titleTh: 'สั่งได้มากกว่าที่มีในสต็อก',
    expected: 'The cart refuses a quantity above the remaining stock.',
    actual: 'The cart accepts it, and stock is driven negative by the resulting order.',
    missions: ['m1-invisible-inventory'],
    repro:
      'Add Khao Luang repeatedly — it has 4 in stock — and keep going. The cart takes them all, and the order drives the stock below zero.',
  },

  // -- Accessibility ---------------------------------------------------------

  'remove-buttons-share-accessible-name': {
    enabled: true,
    area: 'a11y',
    difficulty: 'hard',
    titleEn: 'Every Remove button has the same name',
    titleTh: 'ปุ่มลบทุกปุ่มใช้ชื่อเดียวกันหมด',
    expected: 'Each control is distinguishable — by visible text or an accessible name including the product.',
    actual:
      'Every row offers a button labelled only "Remove", so acting by label hits the wrong row. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.',
    missions: ['m1-indistinguishable-buttons'],
    repro:
      'Put three different products in the cart, then read the name each Remove button announces — DevTools → Elements → the button → Accessible name, or a screen reader.',
  },

  // -- Auth and session (see the security scope note above) -------------------

  'signup-accepts-invalid-email': {
    enabled: true,
    area: 'auth',
    difficulty: 'easy',
    titleEn: 'Signup accepts an invalid email address',
    titleTh: 'สมัครสมาชิกด้วยอีเมล์ที่ไม่ถูกต้อง',
    expected: 'Signup rejects an address that is not a valid email and says why.',
    actual: 'Signup succeeds and the account is created anyway.',
    missions: ['m1-guard-the-gate'],
    repro: "Submit the signup form with the email 'not-an-email'.",
  },

  'login-accepts-wrong-password': {
    enabled: true,
    area: 'auth',
    difficulty: 'easy',
    titleEn: 'Sign-in accepts the wrong password',
    titleTh: 'เข้าสู่ระบบด้วยรหัสผ่านผิดได้',
    expected: 'A wrong password is refused and no session is issued.',
    actual: 'Any password is accepted for a known email address, and the user is signed in.',
    missions: ['m1-guard-the-gate'],
    repro: 'Create an account, then sign in to it with a deliberately wrong password.',
  },

  'duplicate-email-overwrites-account': {
    enabled: false,
    area: 'auth',
    difficulty: 'medium',
    titleEn: 'Signing up again with a known email overwrites that account',
    titleTh: 'สมัครซ้ำด้วยอีเมล์เดิมเขียนทับบัญชีเดิม',
    expected: 'Signup is refused for an address that already has an account, leaving it untouched.',
    actual: 'The existing account is replaced, and the original password no longer works.',
    missions: ['m1-guard-the-gate'],
    repro: "Sign up as one user, then sign up again with the same email and a different password, then sign in with each password.",
  },

  'signup-enumerates-existing-email': {
    enabled: true,
    area: 'auth',
    difficulty: 'medium',
    titleEn: 'Signup reveals whether an email is already registered',
    titleTh: 'หน้าสมัครบอกว่าอีเมล์นี้มีบัญชีแล้วหรือยัง',
    expected: 'Signup gives the same answer whether or not the address is taken, so it cannot be used to enumerate accounts.',
    actual: 'A taken address produces a message that names the problem; an unused one produces a different message.',
    missions: ['m1-guard-the-gate'],
    repro: 'Submit the signup form once with a fresh address and once with an address you already registered, and compare the two responses.',
  },

  'session-survives-logout': {
    enabled: true,
    area: 'auth',
    difficulty: 'hard',
    titleEn: 'A session still works after logging out',
    titleTh: 'session ยังใช้ได้หลังออกจากระบบ',
    expected: 'Logging out ends the session on the server, so the old cookie value is worthless.',
    actual: 'Logging out clears the cookie in the browser but leaves the session valid server-side.',
    missions: ['m1-guard-the-gate'],
    repro: 'Sign in, note the session cookie, log out, then send that cookie value in a request by hand.',
  },
}

/**
 * The registry itself.
 *
 * The predicate — "is this defect switched on?" — lives in `registry.mjs`, so
 * the shop's table and the task board's table (M9-T18) are answered the same
 * way. One implementation, two tables: a second copy of these three rules
 * would be a second answer to the same question.
 */
const registry = makeDefectRegistry(DEFECTS)

export const DEFECT_IDS = registry.DEFECT_IDS

/**
 * Whether a defect is switched on.
 *
 * The answer comes from the **active scenario** when there is one (M9-T3): a
 * scenario names the faults it arms, and the shop behaves as that scenario
 * says. With no scenario — the shop as it has always been — the registry's
 * shipped flags answer.
 *
 * A test's override still wins over both. That is deliberate: the
 * characterisation suite switches a defect on and off in-process, and the
 * scenario must not be able to make those tests lie about the store.
 *
 * @param {string} id
 * @param {string[]} [armedFaults] the active scenario's armed faults
 * @returns {boolean}
 */
export function isDefectEnabled(id, armedFaults) {
  return registry.isDefectEnabled(id, armedFaults)
}

/** @returns {string[]} */
export function enabledDefectIds() {
  return registry.enabledDefectIds()
}

/**
 * Enable or disable a defect for the lifetime of this process. Test-only: the
 * server never calls this, so it cannot influence a real demo run.
 *
 * @param {string} id
 * @param {boolean} enabled
 */
export function setDefectEnabled(id, enabled) {
  registry.setDefectEnabled(id, enabled)
}

/** Drop every override, returning to the registry's shipped flags. */
export function resetDefectOverrides() {
  registry.resetDefectOverrides()
}

/**
 * Rounds to 2dp exactly as `money()` in pricing.mjs does. Duplicated on
 * purpose: defects.mjs must not import pricing.mjs, because pricing.mjs already
 * imports this module. `tests/unit/demo-defects.test.ts` compares this against
 * the original across a range of values, so the duplication cannot drift.
 *
 * Exported for that test only. Nothing in the demo should call it directly.
 *
 * @param {number} value
 * @returns {number}
 */
export function roundMoney(value) {
  return Math.round(value * 100) / 100
}

/**
 * The single injection seam for the quote pipeline.
 *
 * Defects are applied in a fixed order so that enabling several at once still
 * produces a deterministic result. Each characterisation test enables exactly
 * one, so the order only matters when composing defects by hand — which is
 * itself worth being able to do.
 *
 * The rules are the active scenario's (M9-T3): a level's shop has its own rate
 * of tax and its own threshold, and a defect that recomputes a figure has to
 * recompute it with **that** shop's rules. With no rules named, the shop of
 * today answers.
 *
 * @param {import('./pricing.mjs').Quote} quoteResult
 * @param {{page?: string}} context
 * @param {import('./data.mjs').Rules} [rules]
 * @param {string[]} [armedFaults] the active scenario's armed faults
 * @returns {import('./pricing.mjs').Quote}
 */
export function applyDefects(quoteResult, context, rules = DEFAULT_RULES, armedFaults) {
  let result = quoteResult

  if (isDefectEnabled('cart-total-omits-shipping', armedFaults)) {
    // seam: cart-total-omits-shipping — the total is recomputed from the goods
    // lines only, skipping shipping.
    result = { ...result, total: roundMoney(result.goodsTotal + result.vat) }
  }

  if (isDefectEnabled('vat-includes-shipping', armedFaults)) {
    // seam: vat-includes-shipping — VAT is taken on goods *and* shipping, which
    // is not how Thai VAT works.
    const vat = roundMoney((result.goodsTotal + result.shipping) * rules.vatRate)
    result = { ...result, vat, total: roundMoney(result.goodsTotal + result.shipping + vat) }
  }

  if (isDefectEnabled('free-shipping-uses-pre-discount-subtotal', armedFaults)) {
    // seam: free-shipping-uses-pre-discount-subtotal — the threshold is tested
    // against the pre-discount subtotal rather than the amount actually owed, so
    // a discount cannot bring shipping back.
    const shipping = result.subtotal >= rules.freeShippingThreshold ? 0 : rules.shippingFlat
    if (shipping !== result.shipping) {
      const vat = roundMoney(result.goodsTotal * rules.vatRate)
      result = { ...result, shipping, vat, total: roundMoney(result.goodsTotal + shipping + vat) }
    }
  }

  void context
  return result
}