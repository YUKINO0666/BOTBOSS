import type { PlanStep } from '@/domain/plans/plan'
import {
  ACCOUNT_IN_HEADER,
  ALREADY_REGISTERED_TEXT,
  CHECKOUT_SUBMIT,
  DISCOUNT_LABEL,
  FIRST_ORDER_CARD,
  LOGIN_SUBMIT,
  PROMO_SUBMIT,
  REFUSAL,
  SEARCH_RESULTS,
  SHIPPING_LABEL,
  SIGNED_IN_TEXT,
  SIGNUP_SUBMIT,
  SUBTOTAL_LABEL,
  TOTAL_LINE,
  addToCart,
  removeButtonNaming,
  summaryLine,
  vatLine,
} from '@/domain/plans/shop-pages'
import { LEVEL_WEIGHT_GRAMS, ShopScenarioSchema, type ShopScenario } from '@/domain/rogue/apps/shop'
import type { AppPlanInput, AppPlanResult } from '@/domain/rogue/level/app-plans'
import {
  goTo,
  press,
  readOf,
  typeIn,
  type LevelAccount,
  type LevelCheckDraft,
  type LevelItem,
  type LevelPromo,
  type LevelRules,
  type LevelWalkBuilder,
  type LevelWalkContext,
  type LevelWalkResult,
  type LevelWalkTable,
} from './walk'

/**
 * The **shop's walks** — one per fault family the shop offers (M9-T11).
 *
 * ## What a walk is
 *
 * A boss is a **fault**, and a fault is a story — the shop forgot the postage,
 * the shop sold more than it had, the shop let a second sign-up overwrite an
 * account. So each family gets its own walk: the pages a player would go to,
 * in the order they would go to them, and the one check the family names.
 *
 * The walk is written in the **shop's own words** — the selectors come from
 * `src/domain/plans/shop-pages.ts`, which the mission plans read too — and in
 * the **level's own numbers**: the price a check compares is the price the
 * level's own catalogue carries, and the postage a check compares is the
 * level's own rules' postage. A level that changed its catalogue changed what
 * its check compares, which is the whole point of a level being data (D-072).
 *
 * ## Why a walk knows the **scenario** and not just the family
 *
 * A family has several scenarios and they do not walk the same pages. The
 * pricing family plays "one item", "one heavy item" and "one item with a
 * promotion" — and only the third may touch the promotion box, because the
 * other two levels' routes do not reach it and the run's allowlist would
 * refuse the step (M9-T5). So the walk is told which scenario it is, and it
 * says no rather than walking a page the level may not touch.
 *
 * ## Why every walk **refuses** instead of trying
 *
 * A walk that cannot show its boss produces a check that cannot fail, and rule
 * 9 says a check that cannot fail is not a check. So a walk refuses when the
 * level's own numbers cannot carry the fault:
 *
 * - a basket whose goods are above the free-postage threshold is charged no
 *   postage, so a boss about the postage has nothing to say;
 * - a basket that does not cross the threshold before the discount and fall
 *   back under it after cannot show the boss about the threshold;
 * - a catalogue whose names are alike cannot be asked for by name, because the
 *   control that names it would match two of them.
 *
 * Every refusal is a **sentence**, because the person who is about to play the
 * level has to be told why the level cannot be played.
 *
 * ## What this module does not do
 *
 * It does not decide **which** level a run walks, and it does not open a
 * browser. The entry point is `plan.ts`.
 */

// --- the shop's own vocabulary ----------------------------------------------

/** The name field of the shop's sign-up form. */
const NAME_FIELD = '#name'
/** The address field of the shop's sign-up and sign-in forms. */
const EMAIL_FIELD = '#email'
/** The password field of the shop's sign-up and sign-in forms. */
const PASSWORD_FIELD = '#password'
/** The code field of the shop's promotion box. */
const PROMO_FIELD = '#promo'
/** The address field of the shop's checkout form. */
const ADDRESS_FIELD = '#address'
/** The city field of the shop's checkout form. */
const CITY_FIELD = '#city'

/**
 * The name the walk signs up with.
 *
 * The **account holder's** name, and not the shop's: the shop's own words are
 * the shop's (M9-T4), and a name the walk makes up is neither the level's nor
 * the shop's — it is the walk's, and the walk says what it is.
 */
const ACCOUNT_NAME = 'Level Runner'

/**
 * The address the walk signs up with when it means to be refused.
 *
 * Not an address, on purpose: the shop's own rule says what an address looks
 * like (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/` in `demo/server.mjs`), and this string
 * does not match it. A copy of the rule lives in `SHOP_EMAIL_SHAPE` below, and
 * a unit test holds the two to each other.
 */
const MALFORMED_ADDRESS = 'not-an-address'

/**
 * The shop's own rule for what an address looks like.
 *
 * A **copy** — the arena may not import the demo (`src/**` may not import
 * `demo/**`), and a copy is a thing that can drift. A unit test holds this to
 * the demo's own rule, the same way the demo's tax rate is held to the
 * arena's, so a drift is a red test and not a walk that signs up with an
 * address the shop refuses for the wrong reason.
 */
export const SHOP_EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * The shortest password the shop accepts.
 *
 * The shop's own rule, in the shop's own words: *"Password — รหัสผ่าน (อย่างน้อย
 * 8 ตัวอักษร)"* — at least eight characters. A password shorter than that
 * would be refused for the **password**, and a walk that meant to be refused
 * for its address would be refused for something else — and the check would
 * pass with the fault on.
 */
export const SHOP_MINIMUM_PASSWORD = 8

/**
 * The shop's own rounding — a price in baht, to the satang.
 *
 * The demo rounds with `Math.round(value * 100) / 100` (`demo/pricing.mjs`),
 * and the arena may not import the demo. So this is a **copy**, and a unit
 * test holds the two to each other.
 */
export function moneyOf(value: number): number {
  return Math.round(value * 100) / 100
}

// --- the walk's context -----------------------------------------------------

/**
 * The context a shop's walk is given.
 *
 * The **scenario** is the source, and not the level's content: the scenario is
 * what the shop is actually armed with — the catalogue the shop serves, the
 * rules its quotes are computed from — so the numbers a check compares are the
 * numbers the shop will print.
 *
 * The refusal is a refusal and not an exception: a product sold at no weight
 * the level can buy is a product the walk cannot price.
 */
export function shopWalkContext(
  origin: string,
  account: LevelAccount,
  scenario: ShopScenario,
  variant: string,
): { ok: true; context: LevelWalkContext } | { ok: false; reason: string } {
  const items: LevelItem[] = []
  for (const product of scenario.products) {
    const price = product.prices[LEVEL_WEIGHT_GRAMS]
    if (price === undefined) {
      return {
        ok: false,
        reason: `the shop sells "${product.name}" at no weight the level can buy`,
      }
    }
    items.push({ id: product.id, name: product.name, amount: price, stock: product.stock })
  }

  if (items.length === 0) {
    return { ok: false, reason: 'the level sells nothing, so there is nothing to walk' }
  }

  const promoCodes: Record<string, LevelPromo> = {}
  for (const [code, promo] of Object.entries(scenario.rules.promoCodes)) {
    promoCodes[code] = { kind: promo.kind, value: promo.value }
  }

  return {
    ok: true,
    context: {
      origin,
      account,
      items,
      rules: {
        shippingFlat: scenario.rules.shippingFlat,
        freeShippingThreshold: scenario.rules.freeShippingThreshold,
        vatRate: scenario.rules.vatRate,
        promoCodes,
      },
      variant,
    },
  }
}

/**
 * The promotion that takes a **share** of the goods.
 *
 * The boss about the threshold needs a discount that moves the goods total,
 * and only a share moves it by an amount the level does not control. A flat
 * discount moves it by a number the shop decided, so a walk that used one
 * would be testing the shop's number and not the level's.
 */
function percentPromoCode(rules: LevelRules): string | undefined {
  for (const [code, promo] of Object.entries(rules.promoCodes)) {
    if (promo.kind === 'percent') return code
  }
  return undefined
}

// --- what the walks have in common ------------------------------------------

/**
 * Put things in the basket.
 *
 * `times` is how many of **each** product go in. The basket is filled from the
 * front page, and the front page is where the "add to cart" control lives, so
 * the walk goes back there between the presses.
 */
function fillBasket(context: LevelWalkContext, steps: PlanStep[], times = 1): void {
  for (const [index, item] of context.items.entries()) {
    for (let round = 0; round < times; round += 1) {
      if (index > 0 || round > 0) steps.push(goTo(`${context.origin}/`))
      steps.push(
        press(
          addToCart(item.id),
          `put "${item.name}" in the basket, so the shop has the basket this level describes`,
        ),
      )
    }
  }
}

/**
 * Is the **postage charged** for a basket of this much?
 *
 * The bosses about the postage and the tax both need it: postage that is
 * ฿0 cannot be forgotten, and a tax that is a share of goods **plus** postage
 * is the same as a tax of goods alone when the postage is zero. So a level
 * whose own goods are above the free-postage threshold cannot show either of
 * them, and the walk says so.
 */
function postageIsCharged(context: LevelWalkContext, goodsTotal: number): boolean {
  return goodsTotal < context.rules.freeShippingThreshold
}

/** The goods total of a basket that holds one of each product, once. */
function oneOfEach(context: LevelWalkContext): number {
  return context.items.reduce((sum, item) => sum + item.amount, 0)
}

// --- the walks --------------------------------------------------------------

/**
 * **The missing postage** (BOSS-01) — the total forgets the shipping.
 *
 * The shop's own rule is the check: the total is the subtotal, less the
 * discount, plus the shipping, plus the tax. That is a relation between the
 * page's **own** numbers, so a failure is the page contradicting itself — and
 * a **rule**, which is the only kind of check that can be a confirmed failure.
 *
 * The discount is read as well, and **taken away**: the shop prints the
 * discount as a positive amount ("Discount — ส่วนลด ฿150"), so the line the
 * total has to match is the subtotal less that amount.
 */
function missingPostageWalk(context: LevelWalkContext): LevelWalkResult {
  const item = context.items[0]
  if (item === undefined) {
    return { ok: false, reason: 'the level sells nothing, so there is no basket to judge' }
  }

  if (!postageIsCharged(context, item.amount)) {
    return {
      ok: false,
      reason:
        'the basket is above the free-postage threshold, so the postage is nothing and a total that forgot it would still add up',
    }
  }

  const steps: PlanStep[] = [goTo(`${context.origin}/`)]
  steps.push(
    press(
      addToCart(item.id),
      `put "${item.name}" in the basket, so the shop prints a total that has to add up`,
    ),
  )

  // The promotion is **this scenario's** business: only the scenario that says
  // "one item with a promotion" may touch the promotion box, because the other
  // scenarios' levels do not reach it.
  if (context.variant === 'one-item-with-promo') {
    const code = percentPromoCode(context.rules)
    if (code === undefined) {
      return {
        ok: false,
        reason: 'this scenario needs a promotion that takes a share, and the shop honours none',
      }
    }
    steps.push(typeIn(PROMO_FIELD, code))
    steps.push(
      press(
        PROMO_SUBMIT,
        "apply the shop's own promotion, so the discount line is on the page the total has to match",
      ),
    )
  }

  steps.push(readOf(summaryLine(SUBTOTAL_LABEL)))
  steps.push(readOf(summaryLine(DISCOUNT_LABEL)))
  steps.push(readOf(summaryLine(SHIPPING_LABEL)))
  steps.push(readOf(vatLine(context.rules.vatRate)))
  steps.push(readOf(TOTAL_LINE))

  const check: LevelCheckDraft = {
    kind: 'amounts_match',
    terms: [
      { selector: summaryLine(SUBTOTAL_LABEL), sign: 1 },
      { selector: summaryLine(DISCOUNT_LABEL), sign: -1 },
      { selector: summaryLine(SHIPPING_LABEL), sign: 1 },
      { selector: vatLine(context.rules.vatRate), sign: 1 },
    ],
    total: { selector: TOTAL_LINE },
    tolerance: 0.01,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The collector** (BOSS-02) — the tax is a share of the goods **and** the
 * postage.
 *
 * The check compares the tax line with the level's own share of the goods: the
 * goods total is the level's own price, and the tax is that price times the
 * level's own rate. The broken tax is larger by exactly the postage's share of
 * the rate, which is far outside the tolerance.
 */
function collectorWalk(context: LevelWalkContext): LevelWalkResult {
  const item = context.items[0]
  if (item === undefined) {
    return { ok: false, reason: 'the level sells nothing, so there is no basket to judge' }
  }

  if (!postageIsCharged(context, item.amount)) {
    return {
      ok: false,
      reason:
        'the basket is above the free-postage threshold, so the postage is nothing and the tax line would be the same with or without the fault',
    }
  }

  const expected = moneyOf(item.amount * context.rules.vatRate)

  const steps: PlanStep[] = [goTo(`${context.origin}/`)]
  steps.push(
    press(
      addToCart(item.id),
      `put "${item.name}" in the basket, so the shop prints the tax line to compare`,
    ),
  )
  steps.push(readOf(vatLine(context.rules.vatRate)))

  const check: LevelCheckDraft = {
    kind: 'amount_is',
    read: { selector: vatLine(context.rules.vatRate) },
    amount: expected,
    tolerance: 0.01,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The generous courier** (BOSS-03) — the free-postage threshold is tested
 * against the subtotal **before** the discount.
 *
 * The walk needs a basket that crosses the threshold and then falls back under
 * it once the discount is taken off — and that is a fact about the level's own
 * numbers, so the walk checks it and refuses a level that cannot carry it.
 *
 * The check compares the postage line with the level's own flat postage: the
 * correct shop charges it (the goods fell under the threshold), and the broken
 * shop waives it (the subtotal was still over it).
 */
function generousCourierWalk(context: LevelWalkContext): LevelWalkResult {
  const code = percentPromoCode(context.rules)
  if (code === undefined) {
    return {
      ok: false,
      reason: 'this scenario needs a promotion that takes a share, and the shop honours none',
    }
  }

  const subtotal = oneOfEach(context)
  const discount = moneyOf(Math.min((subtotal * context.rules.promoCodes[code]!.value) / 100, subtotal))
  const goodsTotal = subtotal - discount

  if (subtotal < context.rules.freeShippingThreshold) {
    return {
      ok: false,
      reason:
        'the basket does not reach the free-postage threshold before the discount, so the threshold is never tested',
    }
  }
  if (goodsTotal >= context.rules.freeShippingThreshold) {
    return {
      ok: false,
      reason:
        'the basket is still above the free-postage threshold after the discount, so a discount that falls back under it cannot happen',
    }
  }

  const steps: PlanStep[] = [goTo(`${context.origin}/`)]
  fillBasket(context, steps)
  steps.push(typeIn(PROMO_FIELD, code))
  steps.push(
    press(
      PROMO_SUBMIT,
      "apply the shop's own promotion, so the goods total falls back under the free-postage threshold",
    ),
  )
  steps.push(readOf(summaryLine(SHIPPING_LABEL)))

  const check: LevelCheckDraft = {
    kind: 'amount_is',
    read: { selector: summaryLine(SHIPPING_LABEL) },
    amount: context.rules.shippingFlat,
    tolerance: 0.01,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The second guest** (BOSS-05) — a placed order leaves the basket alone.
 *
 * The walk buys the basket and then looks at the basket again without adding
 * anything. The check compares the second total with **zero**: a correct shop
 * empties the basket, so the basket is worth nothing and its summary prints
 * ฿0; a broken shop leaves the goods in it, and the total is the goods' own
 * price plus the postage and the tax.
 *
 * The empty basket still prints its summary — the shop charges no postage for
 * nothing to deliver (D-027) — so the read succeeds either way, and the check
 * is a verdict in both directions rather than a shrug.
 */
function secondGuestWalk(context: LevelWalkContext): LevelWalkResult {
  const item = context.items[0]
  if (item === undefined) {
    return { ok: false, reason: 'the level sells nothing, so there is no basket to buy' }
  }

  const steps: PlanStep[] = [goTo(`${context.origin}/signup`)]
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(
    press(SIGNUP_SUBMIT, 'create the account the basket is bought with, because the shop only checks out for a signed-in customer'),
  )
  steps.push(goTo(`${context.origin}/`))
  steps.push(
    press(
      addToCart(item.id),
      `put "${item.name}" in the basket, so there is something to buy`,
    ),
  )
  steps.push(readOf(TOTAL_LINE))
  steps.push(goTo(`${context.origin}/checkout`))
  steps.push(typeIn(ADDRESS_FIELD, '88 Nimman'))
  steps.push(typeIn(CITY_FIELD, 'Chiang Mai'))
  steps.push(
    press(CHECKOUT_SUBMIT, 'buy the basket, so the shop has to empty it if it means what it says'),
  )
  steps.push(readOf(FIRST_ORDER_CARD))
  steps.push(goTo(`${context.origin}/cart`))
  steps.push(readOf(TOTAL_LINE))

  const check: LevelCheckDraft = {
    kind: 'amount_is',
    read: { selector: TOTAL_LINE, occurrence: 1 },
    amount: 0,
    tolerance: 0.01,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The old catalogue** (BOSS-07) — the search keeps serving what it served
 * before.
 *
 * The walk searches for a thing, buys **every one the shop has**, and searches
 * for it again. Buying all of it is what makes the second search empty in a
 * correct shop — and a walk that bought one of two would see the other still
 * there and find nothing wrong, with the fault on.
 *
 * The check reads the search results and says the thing's **name** must not be
 * in them. The name is the level's own, and no other product's name may
 * contain it (the plan refuses a catalogue whose names are alike) — so an
 * empty result and a result with the thing in it are the only two answers.
 */
function oldCatalogueWalk(context: LevelWalkContext): LevelWalkResult {
  const item = context.items[0]
  if (item === undefined) {
    return { ok: false, reason: 'the level sells nothing, so there is nothing to search for' }
  }
  if (item.stock < 1) {
    return {
      ok: false,
      reason: 'the level sells nothing in stock, so there is nothing to buy and the search cannot go stale',
    }
  }

  const query = encodeURIComponent(item.name)

  const steps: PlanStep[] = [goTo(`${context.origin}/signup`)]
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(
    press(SIGNUP_SUBMIT, 'create the account the basket is bought with, because the shop only checks out for a signed-in customer'),
  )
  steps.push(goTo(`${context.origin}/?q=${query}`))
  steps.push(readOf(SEARCH_RESULTS))
  for (let round = 0; round < item.stock; round += 1) {
    if (round > 0) steps.push(goTo(`${context.origin}/`))
    steps.push(
      press(
        addToCart(item.id),
        `buy "${item.name}" — every one the shop has — so the search after it has to come up empty`,
      ),
    )
  }
  steps.push(goTo(`${context.origin}/checkout`))
  steps.push(typeIn(ADDRESS_FIELD, '88 Nimman'))
  steps.push(typeIn(CITY_FIELD, 'Chiang Mai'))
  steps.push(
    press(CHECKOUT_SUBMIT, 'pay for the basket, so the goods leave the shop and the search has to say so'),
  )
  steps.push(readOf(FIRST_ORDER_CARD))
  steps.push(goTo(`${context.origin}/?q=${query}`))
  steps.push(readOf(SEARCH_RESULTS))

  const check: LevelCheckDraft = {
    kind: 'text_lacks',
    read: { selector: SEARCH_RESULTS, occurrence: 1 },
    text: item.name,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The endless shelf** (BOSS-08) — the basket accepts more than the shop has.
 *
 * The walk asks for one more than the shop says it has, and the check asks
 * whether the shop **refused**: the refusal notice has to be on the page. The
 * notice is the shop's own, and a page that shows it shows one — so the read
 * finds it when the shop refused and finds nothing when it did not.
 */
function endlessShelfWalk(context: LevelWalkContext): LevelWalkResult {
  const item = context.items[0]
  if (item === undefined) {
    return { ok: false, reason: 'the level sells nothing, so there is no stock to exceed' }
  }

  const steps: PlanStep[] = [goTo(`${context.origin}/`)]
  for (let round = 0; round <= item.stock; round += 1) {
    if (round > 0) steps.push(goTo(`${context.origin}/`))
    steps.push(
      press(
        addToCart(item.id),
        `ask for "${item.name}" again — one more than the shop says it has — so the shop has to refuse`,
      ),
    )
  }
  steps.push(readOf(REFUSAL))

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: REFUSAL },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The nameless doorman** (BOSS-09) — every Remove control says the same
 * thing.
 *
 * The check asks for the control **by the name it announces**, which is an
 * attribute and not the word painted on the button — the words are "Remove"
 * either way, and what is missing is the name a screen reader reads out.
 *
 * The name is the level's own product's name, and the plan refuses a
 * catalogue whose names are alike: a control named after two products would
 * match two buttons, and the read would fail on a page that is perfectly
 * correct.
 */
function namelessDoormanWalk(context: LevelWalkContext): LevelWalkResult {
  const item = context.items[0]
  if (item === undefined) {
    return { ok: false, reason: 'the level sells nothing, so there is no control to name' }
  }

  const steps: PlanStep[] = [goTo(`${context.origin}/`)]
  fillBasket(context, steps)
  steps.push(readOf(removeButtonNaming(item.name)))

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: removeButtonNaming(item.name) },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The open gate** (BOSS-10) — the sign-up takes an address that is not an
 * address.
 *
 * The check asks whether the shop **refused**: the refusal notice has to be
 * on the page. A correct shop says why and stays on the sign-up form; a
 * broken one signs the customer in and shows no notice at all.
 */
function openGateWalk(context: LevelWalkContext): LevelWalkResult {
  const steps: PlanStep[] = [goTo(`${context.origin}/signup`)]
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, MALFORMED_ADDRESS))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(
    press(SIGNUP_SUBMIT, 'sign up with an address that is not an address, so the shop has to refuse it'),
  )
  steps.push(readOf(REFUSAL))

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: REFUSAL },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The welcome mat** (BOSS-11) — any password is accepted for a known
 * address.
 *
 * The check reads the header, where the shop says who it thinks you are, and
 * says the words *"Signed in as"* must **not** be there. The header's account
 * area is one element, so the read is a verdict either way.
 */
function welcomeMatWalk(context: LevelWalkContext): LevelWalkResult {
  const steps: PlanStep[] = [goTo(`${context.origin}/signup`)]
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(press(SIGNUP_SUBMIT, 'create the account, so the sign-in below is about a password'))
  steps.push(goTo(`${context.origin}/logout`))
  steps.push(goTo(`${context.origin}/login`))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, `${context.account.password}-wrong`))
  steps.push(
    press(LOGIN_SUBMIT, 'sign in with a password that is not the account\'s, so the shop has to refuse it'),
  )
  steps.push(readOf(ACCOUNT_IN_HEADER))

  const check: LevelCheckDraft = {
    kind: 'text_lacks',
    read: { selector: ACCOUNT_IN_HEADER },
    text: SIGNED_IN_TEXT,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The eraser** (BOSS-12) — a second sign-up replaces the account.
 *
 * The walk signs up, signs up **again** with the same address and a different
 * password, and then signs in with the **first** password. A correct shop
 * refuses the second sign-up, so the first password still works and the header
 * says who we are; a broken one replaces the account, so the first password
 * stops working and nobody is signed in.
 */
function eraserWalk(context: LevelWalkContext): LevelWalkResult {
  const steps: PlanStep[] = [goTo(`${context.origin}/signup`)]
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(press(SIGNUP_SUBMIT, 'create the account, so there is something to replace'))
  steps.push(goTo(`${context.origin}/logout`))
  steps.push(goTo(`${context.origin}/signup`))
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, `${context.account.password}-again`))
  steps.push(
    press(SIGNUP_SUBMIT, 'sign up with the same address and a different password, so the shop has to refuse it'),
  )
  steps.push(goTo(`${context.origin}/logout`))
  steps.push(goTo(`${context.origin}/login`))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(
    press(LOGIN_SUBMIT, "sign in with the first password, so the shop says whether the account survived"),
  )
  steps.push(readOf(ACCOUNT_IN_HEADER))

  const check: LevelCheckDraft = {
    kind: 'text_contains',
    read: { selector: ACCOUNT_IN_HEADER },
    text: SIGNED_IN_TEXT,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The oracle** (BOSS-13) — the sign-up tells a stranger that an address is
 * taken.
 *
 * The walk signs up, signs out, and signs up again with the **same** address.
 * The check reads the refusal notice and says the words *"already
 * registered"* must **not** be in it: a correct shop gives the same answer
 * either way, and a broken one names the problem.
 */
function oracleWalk(context: LevelWalkContext): LevelWalkResult {
  const steps: PlanStep[] = [goTo(`${context.origin}/signup`)]
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(press(SIGNUP_SUBMIT, 'create the account, so the address below is one that is taken'))
  steps.push(goTo(`${context.origin}/logout`))
  steps.push(goTo(`${context.origin}/signup`))
  steps.push(typeIn(NAME_FIELD, ACCOUNT_NAME))
  steps.push(typeIn(EMAIL_FIELD, context.account.email))
  steps.push(typeIn(PASSWORD_FIELD, context.account.password))
  steps.push(
    press(SIGNUP_SUBMIT, 'sign up with an address that already has an account, so the shop has to refuse it'),
  )
  steps.push(readOf(REFUSAL))

  const check: LevelCheckDraft = {
    kind: 'text_lacks',
    read: { selector: REFUSAL },
    text: ALREADY_REGISTERED_TEXT,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * The walks of the **shop**, by the family they judge.
 *
 * Keyed by the **family's own id** — the demo registry's id for the same fault
 * — because the family is what the level's boss names.
 *
 * The table is a **parameter** of the plan (`plan.ts`), so a test can hand in
 * a walk that reads something else and watch the refusal fire (rule 9).
 */
/**
 * The **shop's own plan** — how a level of the shop becomes a plan.
 *
 * ## Why this lives here and not in `plan.ts`
 *
 * Because the shop's rules are the **shop's**: the names it prints, the
 * account it accepts, the catalogue it serves. The plan module is the same for
 * every app, so it cannot hold them — and a plan module that holds one app's
 * rules is a plan module that will hold the next app's rules too, one `if` at
 * a time.
 *
 * So the **app brings its own plan** (D-085's rule, one step further): the
 * shop answers with the steps and the check, and the plan module is left with
 * the parts that are the same for every app — binding the check to its step,
 * and holding the plan to the budget and to the catalogue's judge.
 *
 * ## The refusals are the shop's own words
 *
 * A person is about to be told *"this level cannot be played"*, so every
 * refusal here is a **sentence** about the shop: the scenario it is not armed
 * with, the catalogue that is not the level's own, the names that would break
 * a read, and the account it would refuse.
 */
export function shopPlanBuilder(input: AppPlanInput): AppPlanResult {
  // --- the scenario the shop is armed with ---------------------------------
  const scenario = ShopScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {
    const issues = scenario.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the shop is not armed with a scenario it can serve: ${issues}` }
  }

  // --- the catalogue the shop serves is the level's own --------------------
  const levelIds = new Set(scenario.data.products.map((product) => product.id))
  const contentIds = new Set(
    input.content
      .map((item: unknown) =>
        typeof item === 'object' && item !== null ? (item as { id?: unknown }).id : undefined,
      )
      .filter((id: unknown): id is string => typeof id === 'string'),
  )
  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {
    return {
      ok: false,
      reason: "the shop is armed with a catalogue that is not the level's own",
    }
  }

  // --- the names ------------------------------------------------------------
  const names = scenario.data.products.map((product) => product.name)
  const nameProblems = levelNameProblems(names, scenario.data.rules.vatRate)
  if (nameProblems.length > 0) {
    return { ok: false, reason: nameProblems.join('; ') }
  }

  // --- the account ----------------------------------------------------------
  const accountProblems = levelAccountProblems(input.account)
  if (accountProblems.length > 0) {
    return { ok: false, reason: accountProblems.join('; ') }
  }

  // --- the walk of the family ----------------------------------------------
  const table = (input.table ?? shopWalkTable()) as Readonly<
    Record<string, LevelWalkBuilder>
  >
  const build = table[input.family]
  if (build === undefined) {
    return { ok: false, reason: `there is no walk for the fault family "${input.family}"` }
  }

  // --- the walk's own context ----------------------------------------------
  const context = shopWalkContext(input.origin, input.account, scenario.data, input.variant)
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }

  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }

  return { ok: true, steps: walked.walk.steps, check: walked.walk.check }
}

/**
 * The **shop's own line labels** — the words the summary's rows carry.
 *
 * A product whose **name** contains one of these would put the word into the
 * basket's own rows, and a page that carried it would print that line twice:
 * the summary's row and the basket's row would both match the selector, the
 * read would fail on a page that is perfectly correct, and the check would be
 * **inconclusive** — a check that cannot fail.
 *
 * The tax label carries the level's own rate, because the label does: the
 * shop prints `VAT 7%` because its rate is 7%.
 */
export function shopLineLabels(vatRate: number): readonly string[] {
  return [SUBTOTAL_LABEL, DISCOUNT_LABEL, SHIPPING_LABEL, `VAT ${Math.round(vatRate * 100)}%`]
}

/**
 * Everything wrong with the level's **product names**, in words.
 *
 * Four things, and each of them is a way a page that is perfectly correct
 * would break a read:
 *
 * 1. a name that carries one of the shop's own line labels (above);
 * 2. a name that carries a quote or a backslash — the selector that names a
 *    control by its accessible name would not parse;
 * 3. a name that carries a control character — the same;
 * 4. two names that are alike — one inside the other — because a control
 *    named after the shorter one would name both, and a search for the shorter
 *    one would find the longer one.
 */
export function levelNameProblems(names: readonly string[], vatRate: number): string[] {
  const problems: string[] = []
  const labels = shopLineLabels(vatRate)

  for (const name of names) {
    const lower = name.toLowerCase()

    for (const label of labels) {
      if (lower.includes(label.toLowerCase())) {
        problems.push(
          `the product "${name}" carries the word "${label}", which is a line of the shop's own summary — the page would print that line twice and every read of it would fail`,
        )
      }
    }

    if (name.includes('"') || name.includes('\\')) {
      problems.push(
        `the product "${name}" carries a quote or a backslash, which would break the selector that names it`,
      )
    }

    // A control character is exactly what is being looked for — the rule that
    // forbids one in a regular expression is not enabled in this project, so
    // the directive that used to stand here silenced nothing and ESLint said so.
    if (/[\u0000-\u001f]/.test(name)) {
      problems.push(
        `the product "${name}" carries a control character, which would break the selector that names it`,
      )
    }
  }

  for (let first = 0; first < names.length; first += 1) {
    for (let second = first + 1; second < names.length; second += 1) {
      const a = names[first] ?? ''
      const b = names[second] ?? ''
      const lowerA = a.toLowerCase()
      const lowerB = b.toLowerCase()
      if (lowerA === lowerB) {
        problems.push(
          `two products are called "${a}", so a control that names one of them would name both`,
        )
      } else if (lowerA.includes(lowerB) || lowerB.includes(lowerA)) {
        problems.push(
          `the products "${a}" and "${b}" are alike — one name is inside the other, so a control that names one of them would name both`,
        )
      }
    }
  }

  return problems
}

/**
 * The account the walk signs up with — is it one the shop would accept?
 *
 * The shop's own rules: an address has to look like an address, and a
 * password has to be at least eight characters. An account the shop would
 * refuse is an account whose sign-up is refused **for the wrong reason** — and
 * a walk that meant to be refused for its address would then be refused for
 * its password, and the check would pass with the fault on.
 *
 * So this is refused here, and not discovered in a run.
 */
export function levelAccountProblems(account: LevelAccount): string[] {
  const problems: string[] = []

  if (!SHOP_EMAIL_SHAPE.test(account.email)) {
    problems.push(
      `the account "${account.email}" is not an address the shop would accept, so the sign-up would be refused for the wrong reason`,
    )
  }

  if (account.password.length < SHOP_MINIMUM_PASSWORD) {
    problems.push(
      `the account's password is shorter than the ${SHOP_MINIMUM_PASSWORD} characters the shop insists on, so the sign-up would be refused for the wrong reason`,
    )
  }

  return problems
}

export function shopWalkTable(): LevelWalkTable {
  const table: Record<string, LevelWalkBuilder> = {
    'cart-total-omits-shipping': missingPostageWalk,
    'vat-includes-shipping': collectorWalk,
    'free-shipping-uses-pre-discount-subtotal': generousCourierWalk,
    'checkout-leaves-cart-intact': secondGuestWalk,
    'search-stale-after-add': oldCatalogueWalk,
    'oversell-ignores-stock': endlessShelfWalk,
    'remove-buttons-share-accessible-name': namelessDoormanWalk,
    'signup-accepts-invalid-email': openGateWalk,
    'login-accepts-wrong-password': welcomeMatWalk,
    'duplicate-email-overwrites-account': eraserWalk,
    'signup-enumerates-existing-email': oracleWalk,
  }
  return table
}
