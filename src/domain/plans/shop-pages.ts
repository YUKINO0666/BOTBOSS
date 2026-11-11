/**
 * The shop's own pages — the selectors a plan acts on, and the words a check
 * reads.
 *
 * ## Why these live in one place
 *
 * Two writers plan against the demo store: the **mission plans**
 * (`mission-plans.ts`) and the **level plans** (`src/domain/rogue/level/plan.ts`).
 * Both have to say the same thing about the same page — "the line that says
 * the postage" is one selector, and a second copy of it is a second answer.
 * The two would drift, and the drift would show up as a plan that reads a
 * line that is not there: a failed read is `inconclusive`, and an
 * `inconclusive` finding is a check that cannot fail.
 *
 * So the shop's own vocabulary lives here, and both writers read it.
 *
 * ## What is here, and what is not
 *
 * **The shop's words, not the level's.** "Subtotal", "In stock", "Add to
 * cart" and "Signed in as" are the shop's own (M9-T4), and a level may not
 * rewrite them — a level that could rewrite the word a finding is read
 * through could write the finding off the page. A level supplies its
 * **products**, and a product's **name** is the level's own: it is what an
 * accessibility check has to name a control by.
 *
 * So the functions here take the product's id or name as an argument, and
 * nothing else about a level.
 */

/**
 * The shop's own card: the form that puts one product in the basket.
 *
 * The selector names the product by the id the shop itself renders into the
 * form, so a plan that says "add the coffee" says **which** coffee. The
 * `:has()` is what makes it one button rather than every button on the page.
 */
export function addToCart(productId: string): string {
  return `form[action="/cart/add"]:has(input[name="productId"][value="${productId}"]) button`
}

/**
 * One line of the order summary.
 *
 * `:has-text()` matches the row that carries the label, and `.num` is the
 * money cell in it. A plan reads **every** line, because the boss is only
 * visible when the shipping line is compared with the total.
 */
export function summaryLine(label: string): string {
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
export const TOTAL_LINE = 'tr.total td.num'

/**
 * The demo shop's own tax rate — the rate its tax line is named after.
 *
 * The demo's pricing rules are the shop's own (`demo/pricing.mjs`), and the
 * default scenario mirrors them (`src/domain/rogue/apps/shop.ts`). A test
 * holds the two together, so a rate that moved on one side and not the other
 * is caught rather than read.
 */
export const DEMO_VAT_RATE = 0.07

/**
 * The tax line, named by the shop's **own rate**.
 *
 * The shop prints `VAT 7%`, and the 7 is the rate the scenario carries — so a
 * level that changed the rate would change the line's name, and a plan that
 * hard-coded "VAT 7%" would read a line that is not there.
 */
export function vatLine(vatRate: number): string {
  return summaryLine(`VAT ${Math.round(vatRate * 100)}%`)
}

/** The button that submits the signup form. */
export const SIGNUP_SUBMIT = 'form[action="/signup"] button'

/** The button that submits the sign-in form. */
export const LOGIN_SUBMIT = 'form[action="/login"] button'

/** The button that submits the checkout form. */
export const CHECKOUT_SUBMIT = 'form[action="/checkout"] button'

/** The button that submits the promo code form. */
export const PROMO_SUBMIT = 'form[action="/cart/promo"] button'

/**
 * The shop's refusal notice.
 *
 * One element, when there is one: the pages that show it show a single
 * message, so a read of this selector is judgeable in both directions — it
 * finds the notice when the shop refused, and finds nothing when it did not.
 */
export const REFUSAL = '.err'

/**
 * The header's account area — who the shop thinks you are.
 *
 * The one piece of the shop that says, in one place, whether a session was
 * issued. "Signed in as" is the shop's own wording; a correct shop does not
 * say it, and a broken one does.
 */
export const ACCOUNT_IN_HEADER = 'header > div'

/**
 * The rows of the basket's own table.
 *
 * `thead + tbody` and not `tbody`: the cart page carries **two** tables — the
 * basket and the order summary — and a read that matched both would fail on a
 * page that is perfectly correct. The basket's table is the one with a
 * header, and the summary's is not.
 */
export const BASKET_ROWS = 'thead + tbody'

/** The search results, as the shop renders them. */
export const SEARCH_RESULTS = 'div.grid'

/**
 * The stock line on a product card.
 *
 * `:has-text("In stock")` because a card carries two muted lines — the notes
 * and the stock — and the plan wants the stock.
 */
export const STOCK_LINE = 'div.card p.muted:has-text("In stock")'

/**
 * The first order on the orders page.
 *
 * `:first-of-type` because a second run of the same level finds a second
 * order: the shop's orders are the customer's, and the customer's account
 * lives until the shop is reset. A read that matched both orders would fail
 * on a page that is perfectly correct — and the order the plan is looking for
 * is the one it just placed, which is the first.
 */
export const FIRST_ORDER_CARD = 'main > div.card:first-of-type'

/**
 * The Remove control that names a product.
 *
 * The mission asks about **the name a control announces**, not the words
 * painted on it — the words are "Remove" whether the shop is broken or not.
 * The accessible name is an attribute, so this selector is how a plan asks
 * the shop for a control that names what it acts on.
 */
export function removeButtonNaming(productName: string): string {
  return `button[aria-label*="${productName}"]`
}

// --- the shop's own words -------------------------------------------------

/** The label of the subtotal line. */
export const SUBTOTAL_LABEL = 'Subtotal'

/** The label of the discount line. */
export const DISCOUNT_LABEL = 'Discount'

/** The label of the postage line. */
export const SHIPPING_LABEL = 'Shipping'

/**
 * What the header says when a session was issued.
 *
 * The shop's own wording, and the one thing a plan can read to know whether a
 * sign-in was accepted.
 */
export const SIGNED_IN_TEXT = 'Signed in as'

/**
 * What the shop says when it tells a stranger that an address is taken.
 *
 * Lower case, because the shop's sentence carries it in the middle: *"That
 * email is already registered"*. A check that must **not** see it reads for
 * this and not for the whole sentence, because the sentence is the shop's
 * copy and the copy may change while the shape of the leak may not.
 */
export const ALREADY_REGISTERED_TEXT = 'already registered'
