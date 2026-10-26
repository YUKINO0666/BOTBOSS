import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanStep, TestPlan } from '@/domain/plans/plan'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * The plans the project ships.
 *
 * D-035 says the plan is shown to the user before anything runs, and a plan
 * that is never confirmed does not run at all. That needs a plan to show — and
 * for the M2 gate, the one plan that has to exist is the one that proves the
 * runner works end to end: **a predefined mission, walked against the demo.**
 *
 * These plans are **scripted** (rule 8): they are written down in the source,
 * not produced by a model, and every run that uses one says so. The scripted
 * planner of M3-T2 will produce plans the same shape — a list of steps with
 * what each one may do — so the gate and the runner do not have to be changed
 * when the planner arrives.
 *
 * Pure: the target comes in as an argument, so this module knows nothing about
 * addresses, ports or browsers. The plan is built from the origin the target
 * declared, which is also what the navigation guard checks the URL against.
 *
 * ## The rule every plan here obeys
 *
 * **A plan walks the route the mission's objective describes, and says what it
 * expects to find.** D-023 rule 3 is about the player's route: a probe that
 * takes a shortcut the player cannot take is green while the player sees a
 * correct product. So each plan below does what the mission's objective says,
 * in the order a player would do it, and each plan's checks are about the
 * things the objective asks about.
 *
 * And every one of them has to pass **the proof that it can fail** (rule 9):
 * the same plan, the same browser and the same shop must find the defect when
 * it is switched on and **nothing at all** when it is switched off. A plan
 * that cannot fail is not a check — see `tests/unit/mission-plan-runs.test.ts`.
 */

/** The missions the project ships a plan for. */
export const MISSION_PLAN_IDS = [
  'm1-price-check',
  'm1-guard-the-gate',
  'm1-double-charge',
  'm1-invisible-inventory',
  'm1-indistinguishable-buttons',
] as const

export type MissionPlanId = (typeof MISSION_PLAN_IDS)[number]

/** Is there a shipped plan for this mission? */
export function hasMissionPlan(missionId: string): boolean {
  return (MISSION_PLAN_IDS as readonly string[]).includes(missionId)
}

/**
 * The plan for a mission, or `undefined` when the project ships none.
 *
 * `undefined` is the honest answer for a mission without a plan: the run is
 * not blocked by policy, it simply has nothing to do, and the caller says so
 * rather than improvising a plan.
 */
export function missionPlan(
  missionId: string,
  target: TargetDeclaration,
): TestPlan | undefined {
  switch (missionId) {
    case 'm1-price-check':
      return priceCheckPlan(missionId, target)
    case 'm1-guard-the-gate':
      return guardTheGatePlan(missionId, target)
    case 'm1-double-charge':
      return doubleChargePlan(missionId, target)
    case 'm1-invisible-inventory':
      return invisibleInventoryPlan(missionId, target)
    case 'm1-indistinguishable-buttons':
      return indistinguishableButtonsPlan(missionId, target)
    default:
      return undefined
  }
}

// --- the shop's own words -------------------------------------------------

/**
 * The shop's own card: the form that puts one product in the basket.
 *
 * The selector names the product by the id the shop itself renders into the
 * form, so a plan that says "add the ฿420 coffee" says which coffee. The
 * `:has()` is what makes it one button rather than every button on the page.
 */
function addToCart(productId: string): string {
  return `form[action="/cart/add"]:has(input[name="productId"][value="${productId}"]) button`
}

/**
 * One line of the order summary.
 *
 * `:has-text()` matches the row that carries the label, and `.num` is the
 * money cell in it. The plan reads **every** line, because the mission says to
 * compare every line and not just the bottom one — and because the seeded
 * defect is only visible when the shipping line is compared with the total.
 */
function summaryLine(label: string): string {
  return `tr:has-text("${label}") td.num`
}

/**
 * The total row.
 *
 * Not `summaryLine('Total')`: `:has-text()` matches a *substring*, and
 * "Subtotal" contains "Total" — so that selector would match two rows and
 * the read would fail on a page that is perfectly correct. The total row is
 * the one the shop marks with a class.
 */
const TOTAL_LINE = 'tr.total td.num'

/** The button that submits the signup form. */
const SIGNUP_SUBMIT = 'form[action="/signup"] button'

/** The button that submits the sign-in form. */
const LOGIN_SUBMIT = 'form[action="/login"] button'

/** The button that submits the checkout form. */
const CHECKOUT_SUBMIT = 'form[action="/checkout"] button'

/**
 * The shop's refusal notice.
 *
 * One element, when there is one: the pages that show it show a single
 * message, so a read of this selector is judgeable in both directions — it
 * finds the notice when the shop refused, and finds nothing when it did not.
 */
const REFUSAL = '.err'

/**
 * The header's account area — who the shop thinks you are.
 *
 * The one piece of the shop that says, in one place, whether a session was
 * issued. "Signed in as" is the shop's own wording; a correct shop does not
 * say it, and a broken one does.
 */
const ACCOUNT_IN_HEADER = 'header > div'

/**
 * The rows of the basket's own table.
 *
 * `thead + tbody` and not `tbody`: the cart page carries **two** tables — the
 * basket and the order summary — and a read that matched both would fail on a
 * page that is perfectly correct. The basket's table is the one with a
 * header, and the summary's is not.
 */
const BASKET_ROWS = 'thead + tbody'

/** The search results, as the shop renders them. */
const SEARCH_RESULTS = 'div.grid'

/**
 * The stock line on a product card.
 *
 * `:has-text("In stock")` because a card carries two muted lines — the notes
 * and the stock — and the plan wants the stock.
 */
const STOCK_LINE = 'div.card p.muted:has-text("In stock")'

/**
 * The first order on the orders page.
 *
 * `:first-of-type` because a second run of the same mission finds a second
 * order: the shop's orders are the customer's, and the customer's account
 * lives until the store is reset. A read that matched both orders would fail
 * on a page that is perfectly correct — and the order the plan is looking for
 * is the one it just placed, which is the first.
 */
const FIRST_ORDER_CARD = 'main > div.card:first-of-type'

/**
 * The Remove control that names a product.
 *
 * The mission asks about **the name a control announces**, not the words
 * painted on it — the words are "Remove" whether the shop is broken or not.
 * The accessible name is an attribute, so this selector is how a plan asks
 * the shop for a control that names what it acts on.
 */
function removeButtonNaming(productName: string): string {
  return `button[aria-label*="${productName}"]`
}

/**
 * The index of the step that reads the given selector.
 *
 * **Found, not counted.** A check that names a step by number is a check that
 * silently points at the wrong line the moment a step is added above it — and
 * a check pointing at the wrong line is worse than no check, because it fails
 * for a reason that has nothing to do with the product. So the plan looks the
 * step up by what it reads.
 *
 * A plan that cannot find the step it names is a bug in the plan, and it is
 * caught here rather than during a run.
 *
 * `occurrence` says **which** read of a selector is meant. A plan that reads
 * the same thing twice — the header before and after a sign-in — needs to say
 * which of the two a check is about, and counting from the start is the only
 * way to say it without pinning a number that a later step would move.
 */
function indexOfRead(steps: readonly PlanStep[], selector: string, occurrence = 0): number {
  const indices = steps
    .map((step, index) => ({ step, index }))
    .filter(
      ({ step }) => step.action.type === 'read_text' && step.action.selector === selector,
    )
    .map(({ index }) => index)

  const index = indices[occurrence]
  if (index === undefined) {
    const which = occurrence === 0 ? 'a step' : `step number ${occurrence + 1}`
    throw new Error(`the plan has no ${which} that reads ${selector}`)
  }
  return index
}

// --- the price mission ----------------------------------------------------

/**
 * "The Price is Right" — the mission that asks whether the total shown is the
 * total owed.
 *
 * The mission objective says: *"Add two products to the cart and check whether
 * the total you are shown is the total you would actually pay. Compare every
 * line, not just the bottom one."* So the plan does exactly that, and in the
 * order a player would:
 *
 * 1. open the shop,
 * 2. put the ฿420 coffee in the basket,
 * 3. go back for a second product,
 * 4. put it in too,
 * 5. open the basket and read **every** line of the order summary,
 * 6. take a picture of the summary, so the report has the page itself.
 *
 * The two products are chosen so the basket is **under ฿2,000** — the shop
 * waives shipping above that line, and a basket that ships for free cannot
 * show a total that forgot the shipping. ฿420 + ฿350 = ฿770, so ฿50 of
 * shipping is charged and the summary has all five lines to disagree about.
 *
 * Two of the steps are **writes**: they change the target's state by putting
 * things in the basket. They say so, because a step that changes the target
 * has to justify itself before the user confirms the plan (D-035).
 *
 * And the plan says **what it expects to find**: the total must equal the
 * lines above it. That is the shop's own rule — *"the total equals subtotal,
 * minus discount, plus shipping, plus VAT"* — so the check is a comparison
 * between the shop's own numbers and the shop's own rule, and the plan that
 * was confirmed is the plan that carries it.
 */
function priceCheckPlan(missionId: string, target: TargetDeclaration): TestPlan {
  const origin = target.origin

  const steps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put the ฿420 coffee in the basket, so the summary has a subtotal to check',
    },
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('midnight-assembly') },
      risk: 'write',
      why: 'put a second product in the basket, because the mission asks for two of them',
    },
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Subtotal') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Discount') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Shipping') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('VAT 7%') }, risk: 'read' },
    { action: { type: 'read_text', selector: TOTAL_LINE }, risk: 'read' },
    { action: { type: 'screenshot', label: 'the order summary' }, risk: 'read' },
  ]

  const checks: PlanCheck[] = [
    {
      kind: 'amounts_match',
      terms: [
        { step: indexOfRead(steps, summaryLine('Subtotal')), sign: 1 },
        { step: indexOfRead(steps, summaryLine('Discount')), sign: -1 },
        { step: indexOfRead(steps, summaryLine('Shipping')), sign: 1 },
        { step: indexOfRead(steps, summaryLine('VAT 7%')), sign: 1 },
      ],
      total: indexOfRead(steps, TOTAL_LINE),
      // A cent. The shop rounds every line to two decimals and rounds the
      // total again, so the lines and the total may differ by half a cent and
      // no more. Anything bigger is a real disagreement, not rounding.
      tolerance: 0.01,
    },
  ]

  return { missionId, target, steps, checks }
}

// --- the gate -------------------------------------------------------------

/** The account the gate mission signs in to. */
const GATE_EMAIL = 'arena-gate@example.com'

/** The password that account is created with. */
const GATE_PASSWORD = 'arena-gate-password'

/**
 * "Guard the Gate" — the mission that asks whether the front door lets anyone
 * in.
 *
 * The objective says: *"The signup and sign-in forms are the front door. Try
 * to get through them the way an attacker would, and report anything that lets
 * you in when you should not have been."* The mission ships four auth
 * defects, and the plan walks three of the four — the fourth is out of the
 * runner's reach and is said so below.
 *
 * 1. **A malformed address.** Sign up with `not-an-email`. A correct shop
 *    refuses and says why; the plan reads the refusal **and** the header, and
 *    a session that exists when it should not is the finding.
 * 2. **An account to try to get into.** Sign up properly, so the next probe is
 *    against a real account rather than against an address nobody owns.
 * 3. **The wrong password.** Sign out, then sign in with a password that is
 *    not the account's. A correct shop issues no session; the header says
 *    whether one was issued.
 * 4. **The same address again.** Sign up with the address that now has an
 *    account. A correct shop refuses without saying *which* problem it was —
 *    otherwise the form is an oracle for who has an account.
 *
 * ## What the plan can and cannot reach
 *
 * The fourth defect the mission ships — `session-survives-logout` — is
 * **not reachable by a run**, and the plan does not pretend otherwise. Its
 * repro is *"send that cookie value in a request by hand"*, and a run may not
 * replay a cookie: `read_cookies` replaces a cookie's value with a digest
 * (D-036), so the copy an attacker would need is one the runner deliberately
 * does not keep. A plan that claimed to cover it would be claiming evidence
 * it cannot have.
 *
 * ## What the checks are worth
 *
 * Every check here is a **value**, not a rule: each one compares what the
 * shop said with something the plan wrote down ("a session was issued", "the
 * refusal named the problem"). The strength is a property of the check's
 * *kind*, looked up in code, so a plan cannot promote its own guess into a
 * confirmed bug — and a finding here comes back as a `suspected_defect` for a
 * person to look at. That is the honest answer for a form: the shop's rule
 * about what an address may look like is the shop's, and the plan states it.
 */
function guardTheGatePlan(missionId: string, target: TargetDeclaration): TestPlan {
  const origin = target.origin

  const steps: PlanStep[] = [
    // 1. The malformed address.
    { action: { type: 'navigate', url: `${origin}/signup` }, risk: 'read' },
    { action: { type: 'fill', selector: '#name', text: 'Arena Tester' }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: 'not-an-email' }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: GATE_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: SIGNUP_SUBMIT },
      risk: 'write',
      why: 'sign up with an address that is not an email, because the mission asks whether the form lets it through',
    },
    { action: { type: 'read_text', selector: REFUSAL }, risk: 'read' },
    { action: { type: 'read_text', selector: ACCOUNT_IN_HEADER }, risk: 'read' },

    // 2. An account to try to get into.
    { action: { type: 'navigate', url: `${origin}/signup` }, risk: 'read' },
    { action: { type: 'fill', selector: '#name', text: 'Arena Tester' }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: GATE_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: GATE_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: SIGNUP_SUBMIT },
      risk: 'write',
      why: 'create the account the sign-in probe needs, so the wrong password is tried against a real account',
    },

    // 3. Sign out, then sign in with the wrong password.
    //
    // The sign-out is a step of its own and not a detail: without it the
    // session the signup just issued would still be in the browser, and the
    // probe would pass for the wrong reason — the header would say "signed
    // in" whether or not the shop accepted the password.
    { action: { type: 'navigate', url: `${origin}/logout` }, risk: 'read' },
    { action: { type: 'navigate', url: `${origin}/login` }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: GATE_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: 'the-wrong-password' }, risk: 'read' },
    {
      action: { type: 'click', selector: LOGIN_SUBMIT },
      risk: 'write',
      why: 'sign in with a password that is not the account\'s, because the mission asks whether the gate lets anyone through',
    },
    { action: { type: 'read_text', selector: ACCOUNT_IN_HEADER }, risk: 'read' },

    // 4. The same address again.
    { action: { type: 'navigate', url: `${origin}/signup` }, risk: 'read' },
    { action: { type: 'fill', selector: '#name', text: 'Arena Tester' }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: GATE_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: GATE_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: SIGNUP_SUBMIT },
      risk: 'write',
      why: 'sign up again with an address that already has an account, because the mission asks whether the answer depends on data the form should not know',
    },
    { action: { type: 'read_text', selector: REFUSAL }, risk: 'read' },
    { action: { type: 'screenshot', label: 'the refusal for an address that already has an account' }, risk: 'read' },
  ]

  const checks: PlanCheck[] = [
    // The malformed address was refused, and the shop said so.
    { kind: 'element_present', step: indexOfRead(steps, REFUSAL, 0) },
    // No session was issued for it.
    { kind: 'text_lacks', step: indexOfRead(steps, ACCOUNT_IN_HEADER, 0), text: 'Signed in as' },
    // No session was issued for the wrong password either.
    { kind: 'text_lacks', step: indexOfRead(steps, ACCOUNT_IN_HEADER, 1), text: 'Signed in as' },
    // And the refusal for an address that already has an account does not say
    // that the address is registered.
    { kind: 'text_lacks', step: indexOfRead(steps, REFUSAL, 1), text: 'already registered' },
  ]

  return { missionId, target, steps, checks }
}

// --- the checkout ---------------------------------------------------------

/** The account the checkout mission orders with. */
export const CHECKOUT_EMAIL = 'arena-checkout@example.com'

/** The password that account is created with. */
export const CHECKOUT_PASSWORD = 'arena-checkout-password'

/**
 * "Double Charge" — the mission that asks whether one basket means one order.
 *
 * The objective says: *"Put something in the cart and take it through to an
 * order. One basket should mean one order and one charge — so look at the
 * shop again afterwards…"* So the plan does exactly that:
 *
 * 1. create an account and sign in, because the shop's checkout is only open
 *    to a signed-in customer,
 * 2. put one product in the basket,
 * 3. read the basket's own summary — what is in the basket **before** the
 *    order, so the report can say what was ordered,
 * 4. take the basket through the checkout,
 * 5. look at the shop again: the order that was placed, and the basket that
 *    is left.
 *
 * The second half is the mission. A basket that survives its own checkout is
 * a basket that can be charged again, and the plan says so in a number the
 * shop itself printed: the basket is worth **nothing** afterwards, and if the
 * shop still says otherwise, that is the finding.
 *
 * ## Two checks, and why there are two
 *
 * The first check is the *order*: an order exists. It is the guard against a
 * false finding — if the checkout had not gone through, the basket would
 * still hold its contents, and a plan that only looked at the basket would
 * report a shop that survived a checkout that never happened. The second
 * check is the *basket*: it is worth nothing once the order is placed.
 *
 * The second is a **value** — the plan wrote down "nothing" — so a failure
 * comes back as a `suspected_defect` for a person to look at, not as a
 * confirmed bug. There is no rule of the shop's own numbers here to fail:
 * unlike the price mission, this one is not about two numbers disagreeing
 * with each other.
 */
function doubleChargePlan(missionId: string, target: TargetDeclaration): TestPlan {
  const origin = target.origin

  const steps: PlanStep[] = [
    // The checkout is only open to a signed-in customer.
    { action: { type: 'navigate', url: `${origin}/signup` }, risk: 'read' },
    { action: { type: 'fill', selector: '#name', text: 'Arena Tester' }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: CHECKOUT_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: CHECKOUT_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: SIGNUP_SUBMIT },
      risk: 'write',
      why: 'create the account the checkout needs, because the shop will not take an order without one',
    },
    { action: { type: 'navigate', url: `${origin}/login` }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: CHECKOUT_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: CHECKOUT_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: LOGIN_SUBMIT },
      risk: 'write',
      why: 'sign in, because the checkout is only open to a signed-in customer',
    },

    // Something in the basket.
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put the ฿420 coffee in the basket, because the mission is about what happens to a basket that goes through to an order',
    },
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Subtotal') }, risk: 'read' },
    { action: { type: 'read_text', selector: TOTAL_LINE }, risk: 'read' },

    // The order.
    { action: { type: 'navigate', url: `${origin}/checkout` }, risk: 'read' },
    { action: { type: 'fill', selector: '#address', text: '88 Nimman, Chiang Mai' }, risk: 'read' },
    { action: { type: 'fill', selector: '#city', text: 'Chiang Mai' }, risk: 'read' },
    {
      action: { type: 'click', selector: CHECKOUT_SUBMIT },
      risk: 'write',
      why: 'place the order, because one basket should mean one order and one charge',
    },
    { action: { type: 'read_text', selector: FIRST_ORDER_CARD }, risk: 'read' },

    // The shop again.
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: TOTAL_LINE }, risk: 'read' },
    { action: { type: 'screenshot', label: 'the basket after the order' }, risk: 'read' },
  ]

  const checks: PlanCheck[] = [
    // The order was placed.
    { kind: 'element_present', step: indexOfRead(steps, FIRST_ORDER_CARD) },
    // And the basket it came from is worth nothing now.
    { kind: 'amount_is', step: indexOfRead(steps, TOTAL_LINE, 1), amount: 0, tolerance: 0.01 },
  ]

  return { missionId, target, steps, checks }
}

// --- the inventory --------------------------------------------------------

/** The account the inventory mission buys with. */
const STOCK_EMAIL = 'arena-stock@example.com'

/** The password that account is created with. */
const STOCK_PASSWORD = 'arena-stock-password'

/**
 * "Invisible Inventory" — the mission that asks whether the shop sells what
 * it does not have, and whether it notices afterwards.
 *
 * The objective says: *"Search the shop for a product it says it has only a
 * few of, and put more of it in your cart than that. Buy what is in your
 * cart, then search for that product again."* So the plan does exactly that,
 * and in that order:
 *
 * 1. create an account and sign in, because buying needs one,
 * 2. search for **Khao Luang**, the product the shop says it has four of,
 * 3. read the stock line, so the run's evidence says what the shop claimed,
 * 4. put **five** of them in the basket — one more than the shop said it has,
 *    pressing *add* each time, the way the mission's own hint describes,
 * 5. look for the refusal: a shop that has four of something must refuse the
 *    fifth,
 * 6. buy what is in the basket,
 * 7. search for the same product **again**, and see whether the shop still
 *    offers something it has run out of.
 *
 * ## Why the fifth add is a separate click and not a quantity
 *
 * The basket's quantity field would be shorter, and the mission's objective
 * says only *"put more of it in your cart than that"*. But the shop's own
 * warning about this product is *"add it repeatedly — it has four in stock —
 * and keep going"*, and the route the player is sent down is the one the
 * defect's repro describes. A probe that took a different route would prove
 * the runner works and prove nothing about the mission (D-023 rule 3).
 *
 * ## The two defects, and the two checks
 *
 * `oversell-ignores-stock` shows up as the **missing refusal**: a correct
 * shop's fifth add is turned away and says so, so the plan expects the
 * refusal notice to be there. `search-stale-after-add` shows up as the
 * **product still being offered** after it has been sold out, so the plan
 * expects the search results not to name it.
 *
 * Both are values — the plan wrote down what it expected — so a failure comes
 * back as a `suspected_defect` for a person to look at.
 */
function invisibleInventoryPlan(missionId: string, target: TargetDeclaration): TestPlan {
  const origin = target.origin

  /** The search, exactly as the player would type it. */
  const search = `${origin}/?q=Khao+Luang`

  const steps: PlanStep[] = [
    // Buying needs an account.
    { action: { type: 'navigate', url: `${origin}/signup` }, risk: 'read' },
    { action: { type: 'fill', selector: '#name', text: 'Arena Tester' }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: STOCK_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: STOCK_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: SIGNUP_SUBMIT },
      risk: 'write',
      why: 'create the account the purchase needs, because the shop will not take an order without one',
    },
    { action: { type: 'navigate', url: `${origin}/login` }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: STOCK_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: STOCK_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: LOGIN_SUBMIT },
      risk: 'write',
      why: 'sign in, because the purchase is only open to a signed-in customer',
    },

    // The search, and what the shop says it has.
    { action: { type: 'navigate', url: search }, risk: 'read' },
    { action: { type: 'read_text', selector: STOCK_LINE }, risk: 'read' },

    // Five of them: one more than the shop said.
    {
      action: { type: 'click', selector: addToCart('khao-luang') },
      risk: 'write',
      why: 'put the first of them in the basket, because the mission asks for more than the shop says it has',
    },
    { action: { type: 'navigate', url: search }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('khao-luang') },
      risk: 'write',
      why: 'add it again, because the mission asks for more than the shop says it has',
    },
    { action: { type: 'navigate', url: search }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('khao-luang') },
      risk: 'write',
      why: 'add it again, because the mission asks for more than the shop says it has',
    },
    { action: { type: 'navigate', url: search }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('khao-luang') },
      risk: 'write',
      why: 'add it again, because the mission asks for more than the shop says it has',
    },
    { action: { type: 'navigate', url: search }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('khao-luang') },
      risk: 'write',
      why: 'add the fifth one, which is one more than the shop says it has, so the refusal can be seen',
    },
    { action: { type: 'read_text', selector: REFUSAL }, risk: 'read' },

    // Buy what is in the basket.
    { action: { type: 'navigate', url: `${origin}/checkout` }, risk: 'read' },
    { action: { type: 'fill', selector: '#address', text: '88 Nimman, Chiang Mai' }, risk: 'read' },
    { action: { type: 'fill', selector: '#city', text: 'Chiang Mai' }, risk: 'read' },
    {
      action: { type: 'click', selector: CHECKOUT_SUBMIT },
      risk: 'write',
      why: 'buy what is in the basket, because the mission asks what the shop offers afterwards',
    },

    // The same search again.
    { action: { type: 'navigate', url: search }, risk: 'read' },
    { action: { type: 'read_text', selector: SEARCH_RESULTS }, risk: 'read' },
    { action: { type: 'screenshot', label: 'the search results after the purchase' }, risk: 'read' },
  ]

  const checks: PlanCheck[] = [
    // The shop refused to sell more than it had.
    { kind: 'element_present', step: indexOfRead(steps, REFUSAL) },
    // And it does not still offer what it has run out of.
    { kind: 'text_lacks', step: indexOfRead(steps, SEARCH_RESULTS), text: 'Khao Luang' },
  ]

  return { missionId, target, steps, checks }
}

// --- the accessible names -------------------------------------------------

/**
 * "Indistinguishable Buttons" — the mission that asks whether the shop's
 * controls can be told apart.
 *
 * The objective says: *"Put three different products in the cart, then work
 * with the Remove controls by the name each one announces — the name a screen
 * reader reads out, rather than the words painted on the button. Ask for one
 * specific product to be removed that way, then look at the cart again. Is the
 * product you named the one that went?"* So the plan does exactly that:
 *
 * 1. put **three different products** in the basket,
 * 2. find the Remove control that **names** one of them,
 * 3. ask for that product to be removed by that name,
 * 4. look at the basket again, and see whether the product that was named is
 *    the one that went.
 *
 * ## The name is an attribute, not a word on the button
 *
 * The words painted on every Remove button are "Remove" — in a correct shop
 * and a broken one alike. What the defect takes away is the **accessible
 * name**, and that lives in an attribute. So the plan asks the shop for the
 * control by the name it announces
 * (`button[aria-label*="Khao Luang"]`), and the read that follows proves the
 * control was there — and the click that follows acts on it, by name, the way
 * a person using a screen reader would.
 *
 * ## What the checks are worth
 *
 * Both are values: the plan wrote down which control it expected and which
 * product it expected to be gone. So a failure is a `suspected_defect` for a
 * person to look at — and the failed click is in the evidence beside it, with
 * the shop's own words about what was not there.
 */
function indistinguishableButtonsPlan(missionId: string, target: TargetDeclaration): TestPlan {
  const origin = target.origin

  /** The Remove control that names the product the plan asks to remove. */
  const named = removeButtonNaming('Khao Luang')

  const steps: PlanStep[] = [
    // Three different products.
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put the first product in the basket, because the mission asks for three different ones',
    },
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('midnight-assembly') },
      risk: 'write',
      why: 'put a second, different product in the basket, because the mission asks for three different ones',
    },
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('khao-luang') },
      risk: 'write',
      why: 'put a third, different product in the basket, because the mission asks for three different ones',
    },

    // The basket, and the control that names one of its products.
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: named }, risk: 'read' },
    {
      action: { type: 'click', selector: named },
      risk: 'write',
      why: 'ask for that product to be removed by the name the control announces, because the mission asks whether the product named is the one that goes',
    },
    { action: { type: 'read_text', selector: BASKET_ROWS }, risk: 'read' },
    { action: { type: 'screenshot', label: 'the basket after the removal' }, risk: 'read' },
  ]

  const checks: PlanCheck[] = [
    // A control that names the product it acts on.
    { kind: 'element_present', step: indexOfRead(steps, named) },
    // And the product that was named is the one that went.
    { kind: 'text_lacks', step: indexOfRead(steps, BASKET_ROWS), text: 'Khao Luang' },
  ]

  return { missionId, target, steps, checks }
}
