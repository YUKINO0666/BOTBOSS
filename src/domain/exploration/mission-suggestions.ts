import type { ExplorationSuggestion, SuggestionOrigin } from '@/domain/exploration/suggestion'
import { CHECKOUT_EMAIL, CHECKOUT_PASSWORD } from '@/domain/plans/mission-plans'
import type { PlanStep } from '@/domain/plans/plan'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'
import type { Mission } from '@/domain/missions/mission'

/**
 * The suggestions the project ships.
 *
 * M3-T4 asks for an **Explorer** and a **Chaos Tester** to suggest additional
 * tests once a run has gathered some evidence. This module is the **scripted**
 * half of that (rule 8, and the same seam the planner uses): the suggestions
 * are written down in the source, and every run that uses one says so.
 *
 * ## Why the project ships suggestions at all
 *
 * The mission plans are the *detectors* — each one finds the defect its
 * mission is about (rule 9: the same plan, the same browser and the same shop
 * must find the defect when it is on and nothing when it is off). A suggestion
 * is the other half: it is **additional ground**, asked for by a role that
 * reads what the run found and looks for the next thing worth looking at.
 *
 * So the ten suggestions below are chosen for what they *add*:
 *
 * - they walk a route the mission's own plan does not walk (the gate mission's
 *   plan never opens the signup form; the buttons mission's plan never looks at
 *   the shop's other controls);
 * - each one states **what it expects to find**, so a person can tell a
 *   finding from a non-finding before approving it;
 * - each one is a **bounded** probe — a promo code the shop does not know, an
 *   address that has no account, a search that must find nothing.
 *
 * ## The rule every suggestion here obeys
 *
 * **It must be able to fail.** A check that cannot fail is not a check (rule 9).
 * Each suggestion below is proved against a **broken shop** — a proxy in front
 * of the demo that rewrites one thing in the response — so the named check
 * goes red when the thing it checks is wrong, and green when it is right.
 * See `tests/unit/mission-suggestion-runs.test.ts`.
 *
 * ## The rule they are bounded by
 *
 * A suggestion may not use more actions than the run it follows had left
 * (`src/domain/exploration/suggestion.ts`). The five mission plans use 11,
 * 25, 22, 28 and 11 of the 30 actions, so the budgets the suggestions have to
 * fit are **19, 5, 8, 2 and 19** — and two of the suggestions use every
 * action their mission has left, which is the bound doing its job.
 *
 * Pure: the target comes in as an argument, so this module knows nothing
 * about addresses, ports or browsers.
 */

// --- the shop's own words -------------------------------------------------

/**
 * The shop's own card: the form that puts one product in the basket.
 *
 * The selector names the product by the id the shop itself renders into the
 * form, so a suggestion that says "add the coffee" says which coffee.
 */
function addToCart(productId: string): string {
  return `form[action="/cart/add"]:has(input[name="productId"][value="${productId}"]) button`
}

/** One line of the order summary. */
function summaryLine(label: string): string {
  return `tr:has-text("${label}") td.num`
}

/** The button that submits the sign-in form. */
const LOGIN_SUBMIT = 'form[action="/login"] button'

/** The button that submits the signup form. */
const SIGNUP_SUBMIT = 'form[action="/signup"] button'

/** The button that applies a promo code. */
const PROMO_SUBMIT = 'form[action="/cart/promo"] button'

/** The shop's refusal notice — one element, when there is one. */
const REFUSAL = '.err'

/** The header's account area — who the shop thinks you are. */
const ACCOUNT_IN_HEADER = 'header > div'

/**
 * The rows of the basket's own table.
 *
 * `thead + tbody` and not `tbody`: the cart page carries **two** tables — the
 * basket and the order summary — and a read that matched both would fail on a
 * page that is perfectly correct.
 */
const BASKET_ROWS = 'thead + tbody'

/** The search results, as the shop renders them. */
const SEARCH_RESULTS = 'div.grid'

/** The heading that counts the search results. */
const SEARCH_COUNT = 'main > h2'

/** The first order on the orders page. */
const FIRST_ORDER_CARD = 'main > div.card:first-of-type'

/**
 * The Remove control that acts on one product.
 *
 * The button's words are "Remove" whether the shop is broken or not, so the
 * control is named by the **hidden fields of the form it belongs to** — the
 * product and the weight it acts on.
 */
function removeControlFor(productId: string, weightGrams: number): string {
  return `form[action="/cart/remove"]:has(input[name="productId"][value="${productId}"]):has(input[name="weightGrams"][value="${weightGrams}"]) button`
}

/**
 * The index of the step that reads the given selector.
 *
 * **Found, not counted** — the same rule the mission plans follow. A check that
 * names a step by number points at the wrong line the moment a step is added
 * above it.
 *
 * `occurrence` says **which** read of a selector is meant: a suggestion that
 * reads the basket twice — before and after a removal — has to say which of
 * the two a check is about.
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
    throw new Error(`the suggestion has no ${which} that reads ${selector}`)
  }
  return index
}

// --- the shipped suggestions -----------------------------------------------

/**
 * One suggestion, with the id the arena names it by.
 *
 * The id is **stable**: it is written down here, so the browser can ask for a
 * suggestion by id and the server can look up its own copy — the same rule the
 * plans follow (D-044). A digest is a hash, not a secret, so a client that
 * could send the suggestion *and* its id could send one of its own making.
 */
export type MissionSuggestion = {
  /** The id the arena names this suggestion by. */
  id: string
  /** The mission it follows. */
  missionId: string
  /** The suggestion itself. */
  suggestion: ExplorationSuggestion
}

/**
 * The suggestions the project ships for a mission.
 *
 * An unknown mission has none — the honest answer, the same one the mission
 * plans give.
 */
export function missionSuggestions(
  missionId: string,
  target: TargetDeclaration,
): readonly MissionSuggestion[] {
  switch (missionId) {
    case 'm1-price-check':
      return priceSuggestions(missionId, target)
    case 'm1-guard-the-gate':
      return gateSuggestions(missionId, target)
    case 'm1-double-charge':
      return doubleChargeSuggestions(missionId, target)
    case 'm1-invisible-inventory':
      return inventorySuggestions(missionId, target)
    case 'm1-indistinguishable-buttons':
      return buttonsSuggestions(missionId, target)
    default:
      return []
  }
}

/**
 * Whether a mission has suggestions at all ✅ ✅.
 *
 * The suggestions the project **ships** ✅ ✅ are the **shop's** ✅ ✅ — the ten
 * in `missionSuggestions` ✅ ✅ — and the ones a **model** writes ✅ ✅ are read
 * from **the target's pages** ✅ ✅. A mission of **another app** ✅ ✅ is
 * played on **that** app ✅ ✅, so the pages the Explorer would read are the
 * **shop's** ✅ ✅ — and a suggestion written from them would be about the shop
 * ✅ ⚠️ ✅ and not about the mission ✅ ⚠️ ✅ ✅.
 *
 * So the honest answer for another app's mission is a **refusal with a
 * reason** ✅ ✅ — and **the same answer whichever source is configured** ✅ ✅
 * (rule 8 ✅ ✅: the source is chosen once ✅ ✅, and the answer does not depend
 * on it ✅ ✅ ✅).
 */
export type SuggestionAvailability =
  | { ok: true }
  | { ok: false; reason: string }

/**
 * The mission's answer to *"is there anything to suggest next?"* ✅ ✅.
 *
 * **Pure** ✅ ✅ — the mission comes in as an argument ✅ ✅, so this reads
 * nothing but the mission itself ✅ ✅ ✅.
 */
export function missionSuggestionsAvailability(mission: Mission): SuggestionAvailability {
  if (mission.app === undefined) return { ok: true }

  // **The Explorer's eyes are the target's pages** ✅ ✅ — and for another
  // app's mission ✅ ✅ those pages are another app's ✅ ✅, which the arena
  // does not read ✅ ✅ ✅.
  return {
    ok: false,
    reason: `the mission is played on the ${mission.app}, and the Explorer's eyes are the target's pages — the arena ships no suggestion for that app yet`,
  }
}

/** Build one suggestion, with its stable id. */
function make(
  missionId: string,
  origin: SuggestionOrigin,
  slug: string,
  suggestion: ExplorationSuggestion,
): MissionSuggestion {
  return { id: `${missionId}:${origin}:${slug}`, missionId, suggestion }
}

// --- the price mission ----------------------------------------------------

/**
 * The price mission's suggestions.
 *
 * The mission's plan asks whether the **total** adds up. These two ask about
 * the two things the plan never looks at: the **shipping rule** on its own,
 * and the shop's answer to a promo code it does not know.
 */
function priceSuggestions(
  missionId: string,
  target: TargetDeclaration,
): readonly MissionSuggestion[] {
  const origin = target.origin

  // The free-shipping threshold, asked on its own.
  //
  // Two bags of ฿1,520 and ฿1,750 are ฿3,270 — over the shop's own ฿2,000
  // line, whatever else the (global) basket holds. The shop prints the rule on
  // the cart page: *"Free shipping over ฿2,000, otherwise ฿50."* So the
  // suggestion is the shop's stated rule against the shop's own number.
  const shippingSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/product/doi-tang-kolo?weight=1000` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put a ฿1,520 bag of coffee in the basket, so the basket is over the shop\'s own ฿2,000 free-shipping line whatever else it holds',
    },
    { action: { type: 'navigate', url: `${origin}/product/akha-washing-station?weight=1000` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('akha-washing-station') },
      risk: 'write',
      why: 'put a second bag in the basket, so the basket is over the free-shipping line on its own',
    },
    { action: { type: 'read_text', selector: summaryLine('Subtotal') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Shipping') }, risk: 'read' },
  ]

  const shippingChecks: PlanCheck[] = [
    {
      kind: 'amount_is',
      step: indexOfRead(shippingSteps, summaryLine('Shipping')),
      amount: 0,
      tolerance: 0.01,
    },
  ]

  // A promo code the shop does not know.
  const promoSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'fill', selector: '#promo', text: 'NOT-A-CODE' }, risk: 'read' },
    {
      action: { type: 'click', selector: PROMO_SUBMIT },
      risk: 'write',
      why: 'apply a promo code the shop does not know, because a code that does not exist must be refused rather than accepted',
    },
    { action: { type: 'read_text', selector: REFUSAL }, risk: 'read' },
  ]

  const promoChecks: PlanCheck[] = [
    { kind: 'element_present', step: indexOfRead(promoSteps, REFUSAL) },
  ]

  return [
    make(missionId, 'explorer', 'free-shipping', {
      origin: 'explorer',
      title: 'A basket over ฿2,000 must not be charged for delivery',
      why: 'the run compared the total with the lines above it; the shipping line itself was never asked about, and the shop prints its own rule for it',
      ambiguous: false,
      steps: shippingSteps,
      checks: shippingChecks,
    }),
    make(missionId, 'chaos', 'unknown-promo', {
      origin: 'chaos',
      title: 'A promo code the shop does not know must be refused',
      why: 'the run found a difference in the price the shop asked; an unknown promo code is a bounded edge case the mission plan never tried',
      ambiguous: false,
      steps: promoSteps,
      checks: promoChecks,
    }),
  ]
}

// --- the gate mission -----------------------------------------------------

/**
 * The gate mission's suggestions.
 *
 * The mission's plan asks whether a **session** survives the front door. These
 * two ask about the two answers the shop gives when the door should stay shut:
 * an address nobody owns, and a password the form is too short to accept.
 */
function gateSuggestions(
  missionId: string,
  target: TargetDeclaration,
): readonly MissionSuggestion[] {
  const origin = target.origin

  // An address that has no account.
  //
  // The shop's own wording is in the header: a signed-in customer reads
  // "Signed in as …", a signed-out one reads "Sign in · Sign up". So the
  // header is the one place that says, in one line, whether the door opened.
  const strangerSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/login` }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: 'nobody-at-all@example.com' }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: 'not-the-password' }, risk: 'read' },
    {
      action: { type: 'click', selector: LOGIN_SUBMIT },
      risk: 'write',
      why: 'try to sign in with an address that has no account, because the front door must not open for a stranger',
    },
    { action: { type: 'read_text', selector: ACCOUNT_IN_HEADER }, risk: 'read' },
  ]

  const strangerChecks: PlanCheck[] = [
    {
      kind: 'text_lacks',
      step: indexOfRead(strangerSteps, ACCOUNT_IN_HEADER),
      text: 'Signed in as',
    },
  ]

  // A password that is too short.
  //
  // The shop names its own rule on the form: *"Password — รหัสผ่าน (อย่างน้อย
  // 8 ตัวอักษร)"* — at least 8 characters. The signup page is a surface the
  // mission plan never opens, so this rule is still unchecked.
  const shortPasswordSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/signup` }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: 'arena-short@example.com' }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: 'short' }, risk: 'read' },
    {
      action: { type: 'click', selector: SIGNUP_SUBMIT },
      risk: 'write',
      why: 'sign up with a password that is too short, because the form must refuse it and say which rule it broke',
    },
    { action: { type: 'read_text', selector: REFUSAL }, risk: 'read' },
  ]

  const shortPasswordChecks: PlanCheck[] = [
    {
      kind: 'text_contains',
      step: indexOfRead(shortPasswordSteps, REFUSAL),
      text: 'at least 8 characters',
    },
  ]

  return [
    make(missionId, 'explorer', 'unknown-account', {
      origin: 'explorer',
      title: 'An address with no account must not open the door',
      why: 'the run checked what the shop does with a session; the other side of the same question is what it does with an address nobody owns',
      ambiguous: false,
      steps: strangerSteps,
      checks: strangerChecks,
    }),
    make(missionId, 'chaos', 'short-password', {
      origin: 'chaos',
      title: 'A password that is too short must be refused',
      why: 'the run looked at what the shop accepts at the front door; the plan only tried a malformed address, so the password rule is still unchecked',
      ambiguous: false,
      steps: shortPasswordSteps,
      checks: shortPasswordChecks,
    }),
  ]
}

// --- the double-charge mission --------------------------------------------

/**
 * The double-charge mission's suggestions.
 *
 * The mission's plan asks whether one basket means one order. These two ask
 * about the two records the shop keeps: **the order it wrote down**, and **the
 * basket it was told to forget**.
 */
function doubleChargeSuggestions(
  missionId: string,
  target: TargetDeclaration,
): readonly MissionSuggestion[] {
  const origin = target.origin

  // The shop's own record of the order.
  //
  // **This follows the run it is suggested from.** The run signed the customer
  // in and placed the order; this signs the same customer back in and looks
  // at what the shop wrote down. After the demo store is reset the account is
  // gone, and this suggestion has to be asked for again from a fresh run.
  const orderSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/login` }, risk: 'read' },
    { action: { type: 'fill', selector: '#email', text: CHECKOUT_EMAIL }, risk: 'read' },
    { action: { type: 'fill', selector: '#password', text: CHECKOUT_PASSWORD }, risk: 'read' },
    {
      action: { type: 'click', selector: LOGIN_SUBMIT },
      risk: 'write',
      why: 'sign back in as the customer the run ordered as, because the order record belongs to that account',
    },
    { action: { type: 'navigate', url: `${origin}/orders` }, risk: 'read' },
    { action: { type: 'read_text', selector: FIRST_ORDER_CARD }, risk: 'read' },
  ]

  const orderChecks: PlanCheck[] = [
    { kind: 'element_present', step: indexOfRead(orderSteps, FIRST_ORDER_CARD) },
  ]

  // The basket must forget what was taken out of it.
  //
  // Two products go in and one comes out, so the basket is never empty and the
  // last read has a table to read. Eight actions: **exactly** what the
  // double-charge run has left.
  const removalSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put a product in the basket, so the basket is never empty and the removal has something to leave behind',
    },
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('filter-papers') },
      risk: 'write',
      why: 'put a second product in the basket, so the one that is taken out is not the only one',
    },
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: BASKET_ROWS }, risk: 'read' },
    {
      action: { type: 'click', selector: removeControlFor('filter-papers', 1) },
      risk: 'write',
      why: 'take that product back out of the basket, because the basket must forget what was taken out of it',
    },
    { action: { type: 'read_text', selector: BASKET_ROWS }, risk: 'read' },
  ]

  const removalChecks: PlanCheck[] = [
    {
      kind: 'text_contains',
      step: indexOfRead(removalSteps, BASKET_ROWS),
      text: 'Filter Papers',
    },
    {
      kind: 'text_lacks',
      step: indexOfRead(removalSteps, BASKET_ROWS, 1),
      text: 'Filter Papers',
    },
  ]

  return [
    make(missionId, 'explorer', 'order-record', {
      origin: 'explorer',
      title: "The shop's own record of the order",
      why: 'the run placed an order and looked at the basket afterwards; what the shop wrote down about that order is the other half of the question',
      ambiguous: false,
      steps: orderSteps,
      checks: orderChecks,
    }),
    make(missionId, 'chaos', 'basket-forgets', {
      origin: 'chaos',
      title: 'The basket must forget what was taken out of it',
      why: 'the run found that the basket survived its own checkout; whether the shop forgets what a customer removes is the other half of the same question',
      ambiguous: false,
      steps: removalSteps,
      checks: removalChecks,
    }),
  ]
}

// --- the invisible inventory mission --------------------------------------

/**
 * The invisible inventory mission's suggestions.
 *
 * The mission's plan asks whether the shop offers what it has run out of.
 * These two ask about the other end of the same list: a product it **does**
 * have, and a search that must find **nothing**.
 *
 * Two actions each: the inventory run uses 28 of its 30 actions, so **two is
 * all there is** — and both suggestions use exactly that.
 */
function inventorySuggestions(
  missionId: string,
  target: TargetDeclaration,
): readonly MissionSuggestion[] {
  const origin = target.origin

  // A product the shop says it has must still be offered.
  const offeredSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/?q=Steel` }, risk: 'read' },
    { action: { type: 'read_text', selector: SEARCH_RESULTS }, risk: 'read' },
  ]

  const offeredChecks: PlanCheck[] = [
    {
      kind: 'text_contains',
      step: indexOfRead(offeredSteps, SEARCH_RESULTS),
      text: 'Steel V60 Dripper',
    },
  ]

  // A search for something the shop does not have finds nothing.
  const nothingSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/?q=zzzznotathing` }, risk: 'read' },
    { action: { type: 'read_text', selector: SEARCH_COUNT }, risk: 'read' },
  ]

  const nothingChecks: PlanCheck[] = [
    {
      kind: 'text_contains',
      step: indexOfRead(nothingSteps, SEARCH_COUNT),
      text: '0 products',
    },
  ]

  return [
    make(missionId, 'explorer', 'still-offered', {
      origin: 'explorer',
      title: 'A product the shop says it has must still be offered',
      why: 'the run found that the shop kept offering a product it had run out of; the other side of that is a product it still has, which must still be offered',
      ambiguous: false,
      steps: offeredSteps,
      checks: offeredChecks,
    }),
    make(missionId, 'chaos', 'search-finds-nothing', {
      origin: 'chaos',
      title: 'A search for something the shop does not have must find nothing',
      why: 'the run found that the shop served stale results; the bounded edge case is the other way round — a search that must find nothing',
      ambiguous: false,
      steps: nothingSteps,
      checks: nothingChecks,
    }),
  ]
}

// --- the indistinguishable buttons mission --------------------------------

/**
 * The indistinguishable-buttons mission's suggestions.
 *
 * The mission's plan asks whether the **Remove** controls can be told apart.
 * These two ask about the shop's other controls: the fields' own labels, and
 * what happens when a control is asked for by a name it does not have.
 */
function buttonsSuggestions(
  missionId: string,
  target: TargetDeclaration,
): readonly MissionSuggestion[] {
  const origin = target.origin

  // The shop's own field labels.
  //
  // A `<label>` is the control's accessible name, so this is the same question
  // the mission asks — of the controls the mission never touched.
  const labelsSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    { action: { type: 'read_text', selector: 'label[for="q"]' }, risk: 'read' },
    { action: { type: 'read_text', selector: 'label[for="category"]' }, risk: 'read' },
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: 'label[for="promo"]' }, risk: 'read' },
  ]

  const labelsChecks: PlanCheck[] = [
    { kind: 'text_contains', step: indexOfRead(labelsSteps, 'label[for="q"]'), text: 'Search products' },
    { kind: 'text_contains', step: indexOfRead(labelsSteps, 'label[for="category"]'), text: 'Category' },
    { kind: 'text_contains', step: indexOfRead(labelsSteps, 'label[for="promo"]'), text: 'Promo code' },
  ]

  // A control that is not there must not take something away.
  //
  // The shop's Remove controls cannot be told apart, so a control asked for by
  // a name it does not have is the shape of the mistake an agent (or a person
  // using a screen reader) makes: it must do **nothing**, and certainly must
  // not remove some other product.
  //
  // **Two** products go in, not one. The check reads the basket, and a basket
  // with one product that the control wrongly takes away is an *empty* basket:
  // there is no table to read, so the check could not be judged at all and the
  // answer would have been "inconclusive" — which is not a verdict about the
  // shop. With a second product the basket is never empty, so the check can
  // be judged whatever the control does (D-041). The second product is one
  // the mission's own plan never touches, so this suggestion does not depend
  // on what the run before it left in the basket.
  const mistargetedSteps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put a product in the basket, so there is something a mistargeted control could take away',
    },
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('akha-washing-station') },
      risk: 'write',
      why: 'put a second product in the basket, so the basket is never empty and the check can be judged even when the control takes the first one away',
    },
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    {
      action: { type: 'click', selector: 'button[aria-label*="Filter Papers"]' },
      risk: 'write',
      why: 'ask the shop for the control that names a product the basket does not hold, because a control that is not there must not remove anything',
    },
    { action: { type: 'read_text', selector: BASKET_ROWS }, risk: 'read' },
  ]

  const mistargetedChecks: PlanCheck[] = [
    {
      kind: 'text_contains',
      step: indexOfRead(mistargetedSteps, BASKET_ROWS),
      text: 'Doi Tang Kolo',
    },
  ]

  return [
    make(missionId, 'explorer', 'field-labels', {
      origin: 'explorer',
      title: 'The shop\'s other controls must name themselves',
      why: 'the run found that the shop\'s Remove controls did not say what they removed; the same question asked of the shop\'s other controls has not been asked yet',
      ambiguous: false,
      steps: labelsSteps,
      checks: labelsChecks,
    }),
    make(missionId, 'chaos', 'mistargeted-control', {
      origin: 'chaos',
      title: 'A control that is not there must remove nothing',
      why: 'the run found that the shop\'s controls could not be told apart; a control asked for by a name it does not have is the mistake that follows from that, and it must do nothing',
      ambiguous: false,
      steps: mistargetedSteps,
      checks: mistargetedChecks,
    }),
  ]
}
