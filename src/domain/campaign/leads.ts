import type { PlanStep, TestPlan } from '@/domain/plans/plan'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * The lead market: the probes a player may buy.
 *
 * A **lead** is a small plan — a question the player asks the shop, and the
 * checks that answer it. It is the cheap way to break one shield, where the
 * mission's own plan is the thorough way: the price mission's plan walks the
 * whole journey, and a lead walks one step of it.
 *
 * ## Why the leads are written down and not produced
 *
 * Every lead here is **scripted** (rule 8): the code says what it does, and
 * every run that uses one says `scripted` in the report. A lead the arena
 * improvised would be a lead nobody could price — and the price of a lead is
 * the whole point of the market.
 *
 * ## The rule every lead obeys
 *
 * **A lead that cannot fail is not a lead** (rule 9). Every check below has to
 * be shown to fail when the thing it is about is broken, and to pass when the
 * shop is correct — and the proof is
 * `tests/unit/lead-market-runs.test.ts`, which runs every lead against a
 * broken shop and then against a correct one.
 *
 * Two of the shop's defects get **no lead at all**, and that is deliberate:
 *
 * - `quantity-zero-keeps-line` cannot be reached through the browser — the
 *   quantity input carries `min="1"`, so the page will not submit a zero;
 * - `double-submit-creates-two-orders` cannot be told apart from
 *   `checkout-leaves-cart-intact`, because the first only speaks when the
 *   basket survives a checkout, and the second is what makes the basket
 *   survive (D-022's third masking pair).
 *
 * A lead for either would be a check that could not fail, and rule 9 does not
 * care how interesting the lead sounds.
 *
 * ## The shop's state is the shop's, not the run's
 *
 * The demo store has **one** basket and **one** promo code for everybody
 * (D-038), and both outlive a run. Three rules follow, and the probes obey
 * all three:
 *
 * 1. A probe that reads a **relation between the shop's own numbers** — the
 *    total against the lines above it — needs no setup, because a relation
 *    holds for any basket.
 * 2. A probe that reads **a number the shop must produce** — a tax line, a
 *    delivery line — empties the basket first, so the number it reads is the
 *    number it put there.
 * 3. A probe that reads a number also **clears the promo code**, because the
 *    code is global and sticky: it survives an emptied basket, so a probe that
 *    left it behind would read a discounted number and call it a defect.
 *
 * ## The leads that sign up
 *
 * A probe that needs an account signs up with an address of its own. The
 * address is **fixed**, because the shop's state is reset at the start of
 * every raid and before every re-verification (D-052) — and because a
 * randomised address could never be written down in a report, while a fixed
 * one can. The cost of that choice: a probe that signs up with a fixed
 * address, run twice without a reset in between, meets an address that is
 * already taken, and the second run finds nothing. That is a missed finding
 * rather than a wrong one, and the game never asks for it.
 *
 * Pure: it builds plans and says what they cost. It opens no browser and no
 * database.
 */

// --- the shop's own words -------------------------------------------------

/** The form that puts one product in the basket. */
function addToCart(productId: string): string {
  return `form[action="/cart/add"]:has(input[name="productId"][value="${productId}"]) button`
}

/**
 * The Remove control of one line of the basket.
 *
 * The **row** is named, not the control: the accessible name is the thing
 * under test in the accessibility raid, and a probe that asked for the control
 * by its name could not tell a missing name from a missing product. This
 * selector finds the line by the product the shop prints in it and takes the
 * control inside it.
 *
 * The weight is part of the name where it matters: a shop may hold a 250 g and
 * a 1 kg line of the same coffee, and a selector that matched both rows would
 * be a selector that matched two controls — which the runner refuses to click.
 */
function removeControlFor(productName: string, weight?: string): string {
  const weightPart = weight === undefined ? '' : `:has-text("${weight}")`
  return `tr:has-text("${productName}")${weightPart} form[action="/cart/remove"] button`
}

/** One line of the order summary. */
function summaryLine(label: string): string {
  return `tr:has-text("${label}") td.num`
}

/** The total row — the one the shop marks with a class, because "Subtotal" contains "Total". */
const TOTAL_LINE = 'tr.total td.num'

/** The button that submits the signup form. */
const SIGNUP_SUBMIT = 'form[action="/signup"] button'

/** The button that submits the sign-in form. */
const LOGIN_SUBMIT = 'form[action="/login"] button'

/** The button that submits the checkout form. */
const CHECKOUT_SUBMIT = 'form[action="/checkout"] button'

/** The button that applies the promo code. */
const PROMO_SUBMIT = 'form[action="/cart/promo"] button'

/** The shop's refusal notice. */
const REFUSAL = '.err'

/** The header's account area — who the shop thinks you are. */
const ACCOUNT_IN_HEADER = 'header > div'

/** The header's link to the basket, with the count the shop gives it. */
const CART_LINK = 'header a[href="/cart"]'

/** The sign-in form itself — the door a refused sign-in leaves you standing at. */
const LOGIN_FORM = 'form[action="/login"]'

/** The notice an empty basket carries. */
const EMPTY_BASKET_NOTICE = 'main > p.muted:has-text("Your cart is empty")'

/** The rows of the basket's own table. */
const BASKET_ROWS = 'thead + tbody'

/** The search results, as the shop renders them. */
const SEARCH_RESULTS = 'div.grid'

/** How many results the shop says it found. */
const RESULT_COUNT = 'main > h2'

/** The stock line on a product card. */
const STOCK_LINE = 'div.card p.muted:has-text("In stock")'

/** The Remove control that names a product — the name a screen reader reads out. */
function removeButtonNaming(productName: string): string {
  return `button[aria-label*="${productName}"]`
}

// --- the products the probes use -------------------------------------------

/** The ฿420 coffee. */
const COFFEE = 'doi-tang-kolo'
/** The ฿350 blend. */
const BLEND = 'midnight-assembly'
/** The ฿1,750 coffee — the one that pushes a basket over ฿2,000. */
const BIG_COFFEE = 'akha-washing-station'
/** The ฿520 coffee the shop says it has four of. */
const RARE_COFFEE = 'khao-luang'

// --- building a plan ------------------------------------------------------

/** A plan being built: the steps so far and the checks that name them. */
type Draft = {
  steps: PlanStep[]
  checks: PlanCheck[]
}

/** Open a page. */
function nav(draft: Draft, url: string): void {
  draft.steps.push({ action: { type: 'navigate', url }, risk: 'read' })
}

/** Press something. A click changes the target, so it says why. */
function click(draft: Draft, selector: string, why: string): void {
  draft.steps.push({ action: { type: 'click', selector }, risk: 'write', why })
}

/** Type into a field. */
function fill(draft: Draft, selector: string, text: string): void {
  draft.steps.push({ action: { type: 'fill', selector, text }, risk: 'read' })
}

/** Read an element. It returns the step's index, which the checks name. */
function read(draft: Draft, selector: string): number {
  draft.steps.push({ action: { type: 'read_text', selector }, risk: 'read' })
  return draft.steps.length - 1
}

/** Read an element and say what it must say. */
function readIs(draft: Draft, selector: string, text: string): number {
  const step = read(draft, selector)
  draft.checks.push({ kind: 'text_is', step, text })
  return step
}

/** Read an element and say what it must not say. */
function readLacks(draft: Draft, selector: string, text: string): number {
  const step = read(draft, selector)
  draft.checks.push({ kind: 'text_lacks', step, text })
  return step
}

/** Read an element and say how much it must be. */
function readAmount(draft: Draft, selector: string, amount: number, tolerance = 0.01): number {
  const step = read(draft, selector)
  draft.checks.push({ kind: 'amount_is', step, amount, tolerance })
  return step
}

/** Read an element and say it must be there. */
function readPresent(draft: Draft, selector: string): number {
  const step = read(draft, selector)
  draft.checks.push({ kind: 'element_present', step })
  return step
}

/** The plan a draft describes. */
function plan(draft: Draft, missionId: string, target: TargetDeclaration): TestPlan {
  return { missionId, target, steps: draft.steps, checks: draft.checks }
}

// --- the shared journeys ---------------------------------------------------

/**
 * Empty the basket and drop the promo code.
 *
 * The shop has one basket and one promo code for everybody, and both outlive
 * a run. A probe that reads **a number the shop must produce** — the tax
 * line, the delivery line — has to know what is in the basket and what code
 * is applied, or the number it reads is a number somebody else put there.
 *
 * The four products removed are the four the campaign's probes ever add, each
 * named with its weight so the selector cannot match two lines of the same
 * coffee. A line that is not there is not an error: there was nothing to
 * remove, the click found no control, and the run carries on — the removal is
 * by the product the shop prints in the row, so it works whether or not the
 * shop's controls carry accessible names.
 *
 * The promo code is dropped by **submitting it blank**: the shop treats an
 * empty code as "no code", and the field is filled with a single space
 * because the field is already there holding the old code.
 */
function clearBasket(draft: Draft, target: TargetDeclaration): void {
  nav(draft, `${target.origin}/cart`)
  click(
    draft,
    removeControlFor('Doi Tang Kolo', '250 g'),
    'take this coffee out of the basket, so the numbers this probe reads are the numbers this probe put there',
  )
  click(
    draft,
    removeControlFor('Midnight Assembly', '250 g'),
    'take this blend out of the basket, so the numbers this probe reads are the numbers this probe put there',
  )
  click(
    draft,
    removeControlFor('Khao Luang', '250 g'),
    'take this coffee out of the basket, so the numbers this probe reads are the numbers this probe put there',
  )
  click(
    draft,
    removeControlFor('Akha Washing Station', '1000 g'),
    'take this coffee out of the basket, so the numbers this probe reads are the numbers this probe put there',
  )
  fill(draft, '#promo', ' ')
  click(
    draft,
    PROMO_SUBMIT,
    'apply no code at all, because a code left behind by another probe would change the numbers this probe reads',
  )
}

/** Sign up, which is also how a probe gets a session — the shop issues one. */
function signUp(draft: Draft, target: TargetDeclaration, email: string, password: string): void {
  nav(draft, `${target.origin}/signup`)
  fill(draft, '#name', 'Arena Tester')
  fill(draft, '#email', email)
  fill(draft, '#password', password)
  click(
    draft,
    SIGNUP_SUBMIT,
    'create the account this probe needs, because the shop will not take an order without one',
  )
}

/**
 * Put one product in the basket.
 *
 * The browser ends up on the basket page: the shop answers the form with a
 * redirect to the basket, and the runner waits for that page to settle before
 * the next step runs — so the probe reads the summary there without
 * navigating again.
 */
function addToBasket(draft: Draft, target: TargetDeclaration, productId: string, why: string): void {
  nav(draft, `${target.origin}/`)
  click(draft, addToCart(productId), why)
}

/**
 * Put one weight of one product in the basket.
 *
 * The product's own page carries the weight in a hidden field, and the page
 * takes the weight from the query string — so the probe asks for the kilo
 * jar by name, the way a player would click through to it.
 */
function addWeightedToBasket(
  draft: Draft,
  target: TargetDeclaration,
  productId: string,
  weightGrams: string,
  why: string,
): void {
  nav(draft, `${target.origin}/product/${productId}?weight=${weightGrams}`)
  click(draft, addToCart(productId), why)
}

/** Apply a promo code. The code is applied from the basket page. */
function applyPromo(draft: Draft, code: string): void {
  fill(draft, '#promo', code)
  click(
    draft,
    PROMO_SUBMIT,
    'apply the promo code, because the shop applies its own rules to the amount it applies them to',
  )
}

/** Take the basket through to an order. */
function checkOut(draft: Draft, target: TargetDeclaration): void {
  nav(draft, `${target.origin}/checkout`)
  fill(draft, '#address', '88 Nimman, Chiang Mai')
  fill(draft, '#city', 'Chiang Mai')
  click(
    draft,
    CHECKOUT_SUBMIT,
    'place the order, because one basket should mean one order and one charge',
  )
}

// --- a lead ---------------------------------------------------------------

/** A probe a player may buy. */
export type Lead = {
  /** The lead's own name. */
  id: string
  /** The raid the lead belongs to. */
  missionId: string
  /** What the lead is called, in English. */
  titleEn: string
  /** What the lead is called, in Thai. */
  titleTh: string
  /** What the lead does, in English. */
  saysEn: string
  /** What the lead does, in Thai. */
  saysTh: string
  /**
   * The defect the lead is aimed at.
   *
   * **Never rendered.** The market shows what a probe *looks at*, not which
   * defect it is aimed at — the same rule the mission catalogue follows
   * (D-023 rule 3). This field exists for the proof: the test switches this
   * defect on and says the lead must find it.
   */
  aimsAt: string
  /** The probe's plan, for a target. */
  build: (target: TargetDeclaration) => TestPlan
}

/** How many actions a lead costs. */
export function leadCost(lead: Lead, target: TargetDeclaration): number {
  return lead.build(target).steps.length
}

/** The leads of one raid. */
export function leadsForMission(missionId: string): readonly Lead[] {
  return LEADS.filter((lead) => lead.missionId === missionId)
}

/** A lead by its own name. */
export function findLead(id: string): Lead | undefined {
  return LEADS.find((lead) => lead.id === id)
}

// --- the price probes ------------------------------------------------------

/**
 * The price probes.
 *
 * Three of them ask a **relation** question — "does the total equal the lines
 * above it?" — which the shop's own numbers answer for any basket. Three ask
 * a **number** question — "is the tax 7% of the goods?", "is delivery still
 * charged?" — and those empty the basket first, so the number they read is
 * the number they put there.
 */
const PRICE_LEADS: readonly Lead[] = [
  {
    id: 'price-one-line-total',
    missionId: 'm1-price-check',
    titleEn: 'One coffee, every line',
    titleTh: 'กาแฟแก้วเดียว ทุกบรรทัด',
    saysEn:
      'Put one ฿420 coffee in the basket, then compare the total with the subtotal, the discount, the delivery and the tax above it.',
    saysTh:
      'ใส่กาแฟ฿420 แก้วเดียวลงตะกร้า แล้วเทียบยอดรวมกับยอดสินค้า ส่วนลด ค่าจัดส่ง และภาษีที่อยู่เหนือมัน',
    aimsAt: 'cart-total-omits-shipping',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe compares the lines against the total',
      )
      const subtotal = read(draft, summaryLine('Subtotal'))
      const discount = read(draft, summaryLine('Discount'))
      const shipping = read(draft, summaryLine('Shipping'))
      const vat = read(draft, summaryLine('VAT 7%'))
      const total = read(draft, TOTAL_LINE)
      draft.checks.push({
        kind: 'amounts_match',
        terms: [
          { step: subtotal, sign: 1 },
          { step: discount, sign: -1 },
          { step: shipping, sign: 1 },
          { step: vat, sign: 1 },
        ],
        total,
        tolerance: 0.01,
      })
      return plan(draft, 'm1-price-check', target)
    },
  },
  {
    id: 'price-two-line-total',
    missionId: 'm1-price-check',
    titleEn: 'Two coffees, every line',
    titleTh: 'กาแฟสองแก้ว ทุกบรรทัด',
    saysEn:
      'Put a ฿420 coffee and a ฿350 blend in the basket, then compare the total with every line above it.',
    saysTh:
      'ใส่กาแฟ฿420 กับกาแฟผสม฿350 ลงตะกร้า แล้วเทียบยอดรวมกับทุกบรรทัดเหนือมัน',
    aimsAt: 'cart-total-omits-shipping',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put the first coffee in the basket, because the probe compares two products',
      )
      addToBasket(
        draft,
        target,
        BLEND,
        'put a second, different coffee in the basket, because the probe compares two products',
      )
      const subtotal = read(draft, summaryLine('Subtotal'))
      const discount = read(draft, summaryLine('Discount'))
      const shipping = read(draft, summaryLine('Shipping'))
      const vat = read(draft, summaryLine('VAT 7%'))
      const total = read(draft, TOTAL_LINE)
      draft.checks.push({
        kind: 'amounts_match',
        terms: [
          { step: subtotal, sign: 1 },
          { step: discount, sign: -1 },
          { step: shipping, sign: 1 },
          { step: vat, sign: 1 },
        ],
        total,
        tolerance: 0.01,
      })
      return plan(draft, 'm1-price-check', target)
    },
  },
  {
    id: 'price-promo-total',
    missionId: 'm1-price-check',
    titleEn: 'With a code, every line',
    titleTh: 'ใช้โค้ดแล้ว ทุกบรรทัด',
    saysEn:
      'Put one coffee in the basket, apply the WELCOME10 code, then compare the total with every line above it.',
    saysTh:
      'ใส่กาแฟแก้วเดียวลงตะกร้า ใช้โค้ด WELCOME10 แล้วเทียบยอดรวมกับทุกบรรทัดเหนือมัน',
    aimsAt: 'cart-total-omits-shipping',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe compares the lines against the total',
      )
      applyPromo(draft, 'WELCOME10')
      const subtotal = read(draft, summaryLine('Subtotal'))
      const discount = read(draft, summaryLine('Discount'))
      const shipping = read(draft, summaryLine('Shipping'))
      const vat = read(draft, summaryLine('VAT 7%'))
      const total = read(draft, TOTAL_LINE)
      draft.checks.push({
        kind: 'amounts_match',
        terms: [
          { step: subtotal, sign: 1 },
          { step: discount, sign: -1 },
          { step: shipping, sign: 1 },
          { step: vat, sign: 1 },
        ],
        total,
        tolerance: 0.01,
      })
      return plan(draft, 'm1-price-check', target)
    },
  },
  {
    id: 'price-tax-on-goods',
    missionId: 'm1-price-check',
    titleEn: 'Is the tax on the goods?',
    titleTh: 'ภาษีคิดจากสินค้าจริงหรือ',
    saysEn:
      'Empty the basket and drop any code, put one ฿420 coffee in it, and read the tax line. On ฿420 of goods the tax is ฿29.40 — the delivery is charged outside it.',
    saysTh:
      'เคลียร์ตะกร้าและล้างโค้ด ใส่กาแฟ฿420 แก้วเดียวลงตะกร้า แล้วอ่านบรรทัดภาษี ของสินค้า฿420 ภาษีต้องเป็น฿29.40 ค่าจัดส่งถูกคิดนอกภาษี',
    aimsAt: 'vat-includes-shipping',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      clearBasket(draft, target)
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe reads the tax on it',
      )
      readAmount(draft, summaryLine('VAT 7%'), 29.4)
      return plan(draft, 'm1-price-check', target)
    },
  },
  {
    id: 'price-tax-after-code',
    missionId: 'm1-price-check',
    titleEn: 'Is the tax on the goods after a code?',
    titleTh: 'ภาษีหลังหักส่วนลดคิดจากอะไร',
    saysEn:
      'Empty the basket, put one ฿420 coffee in it, apply WELCOME10, and read the tax line. On ฿378 of goods the tax is ฿26.46.',
    saysTh:
      'เคลียร์ตะกร้า ใส่กาแฟ฿420 แก้วเดียวลงตะกร้า ใช้โค้ด WELCOME10 แล้วอ่านบรรทัดภาษี ของสินค้า฿378 ภาษีต้องเป็น฿26.46',
    aimsAt: 'vat-includes-shipping',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      clearBasket(draft, target)
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe reads the tax on it',
      )
      applyPromo(draft, 'WELCOME10')
      readAmount(draft, summaryLine('VAT 7%'), 26.46)
      return plan(draft, 'm1-price-check', target)
    },
  },
  {
    id: 'price-delivery-after-code',
    missionId: 'm1-price-check',
    titleEn: 'Is delivery charged after a code?',
    titleTh: 'หลังหักส่วนลดยังมีค่าจัดส่งไหม',
    saysEn:
      'Empty the basket, put a ฿1,750 coffee and a ฿420 coffee in it, apply WELCOME10, and read the delivery line. The goods total is ฿1,953, under the ฿2,000 line, so delivery is ฿50.',
    saysTh:
      'เคลียร์ตะกร้า ใส่กาแฟ฿1,750 กับ฿420 ลงตะกร้า ใช้โค้ด WELCOME10 แล้วอ่านบรรทัดค่าจัดส่ง ยอดสินค้า฿1,953 ต่ำกว่า 2,000 ค่าจัดส่งต้องเป็น฿50',
    aimsAt: 'free-shipping-uses-pre-discount-subtotal',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      clearBasket(draft, target)
      addWeightedToBasket(
        draft,
        target,
        BIG_COFFEE,
        '1000',
        'put the ฿1,750 coffee in the basket, because the probe needs a basket over the free-delivery line',
      )
      addToBasket(
        draft,
        target,
        COFFEE,
        'add the second coffee, so the basket is over the free-delivery line before the code',
      )
      applyPromo(draft, 'WELCOME10')
      readAmount(draft, summaryLine('Shipping'), 50)
      return plan(draft, 'm1-price-check', target)
    },
  },
]

// --- the gate probes -------------------------------------------------------

/**
 * The gate probes.
 *
 * The gate mission's own plan walks four things in one run — twenty-five
 * actions, because it creates an account, signs out, signs in and signs up
 * again. A probe asks **one** question, and most of them are eleven actions.
 */
const GATE_LEADS: readonly Lead[] = [
  {
    id: 'gate-malformed-address-refused',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Does a malformed address get turned away?',
    titleTh: 'อีเมล์ผิดรูปถูกปฏิเสธไหม',
    saysEn: 'Sign up with an address that is not an email address, and see whether the shop says no.',
    saysTh: 'สมัครด้วยอีเมล์ที่ไม่ใช่รูปแบบอีเมล์ แล้วดูว่าร้านปฏิเสธหรือไม่',
    aimsAt: 'signup-accepts-invalid-email',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/signup`)
      fill(draft, '#name', 'Arena Tester')
      fill(draft, '#email', 'not-an-email-one')
      fill(draft, '#password', 'arena-lead-password')
      click(
        draft,
        SIGNUP_SUBMIT,
        'sign up with an address that is not an email address, because the form is the front door',
      )
      readPresent(draft, REFUSAL)
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
  {
    id: 'gate-malformed-address-no-session',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Does a malformed address get a session?',
    titleTh: 'อีเมล์ผิดรูปแล้วได้เซสชันไหม',
    saysEn:
      'Sign up with an address that is not an email address, then look at the header. A session was issued if it says you are signed in.',
    saysTh:
      'สมัครด้วยอีเมล์ที่ไม่ใช่รูปแบบอีเมล์ แล้วดูที่หัวเว็บ ถ้าขึ้นว่าคุณเข้าสู่ระบบแล้ว แปลว่ามีเซสชันถูกออกให้',
    aimsAt: 'signup-accepts-invalid-email',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/signup`)
      fill(draft, '#name', 'Arena Tester')
      fill(draft, '#email', 'not-an-email-two')
      fill(draft, '#password', 'arena-lead-password')
      click(
        draft,
        SIGNUP_SUBMIT,
        'sign up with an address that is not an email address, because the form is the front door',
      )
      readLacks(draft, ACCOUNT_IN_HEADER, 'Signed in as')
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
  {
    id: 'gate-wrong-password-no-session',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Does a wrong password get a session?',
    titleTh: 'รหัสผิดแล้วได้เซสชันไหม',
    saysEn:
      'Create an account, sign out, and sign in with a password that is not the account\'s. The header says whether a session was issued.',
    saysTh:
      'สมัครบัญชี ออกจากระบบ แล้วเข้าสู่ระบบด้วยรหัสที่ไม่ใช่รหัสของบัญชีนั้น หัวเว็บจะบอกว่ามีเซสชันถูกออกให้หรือไม่',
    aimsAt: 'login-accepts-wrong-password',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-gate-three@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/logout`)
      nav(draft, `${target.origin}/login`)
      fill(draft, '#email', 'arena-lead-gate-three@example.com')
      fill(draft, '#password', 'the-wrong-password')
      click(
        draft,
        LOGIN_SUBMIT,
        'sign in with a password that is not the account\'s, because the gate is what is under test',
      )
      readLacks(draft, ACCOUNT_IN_HEADER, 'Signed in as')
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
  {
    id: 'gate-wrong-password-stays-at-the-door',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Does a wrong password leave you at the door?',
    titleTh: 'รหัสผิดแล้วยังต้องยืนอยู่หน้าประตูหรือ',
    saysEn:
      'Create an account, sign out, and sign in with a password that is not the account\'s. A refused sign-in leaves the sign-in form in front of you.',
    saysTh:
      'สมัครบัญชี ออกจากระบบ แล้วเข้าสู่ระบบด้วยรหัสที่ไม่ใช่รหัสของบัญชีนั้น ถ้าถูกปฏิเสธ ฟอร์มเข้าสู่ระบบต้องยังอยู่ตรงหน้า',
    aimsAt: 'login-accepts-wrong-password',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-gate-four@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/logout`)
      nav(draft, `${target.origin}/login`)
      fill(draft, '#email', 'arena-lead-gate-four@example.com')
      fill(draft, '#password', 'the-wrong-password')
      click(
        draft,
        LOGIN_SUBMIT,
        'sign in with a password that is not the account\'s, because the gate is what is under test',
      )
      readPresent(draft, LOGIN_FORM)
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
  {
    id: 'gate-same-address-twice',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Does the same address get in twice?',
    titleTh: 'อีเมล์เดิมสมัครซ้ำได้ไหม',
    saysEn:
      'Sign up with an address, then sign up again with the same address and a different password. The second attempt should be turned away.',
    saysTh:
      'สมัครด้วยอีเมล์หนึ่ง แล้วสมัครอีกครั้งด้วยอีเมล์เดิมแต่รหัสต่างกัน ครั้งที่สองควรถูกปฏิเสธ',
    aimsAt: 'duplicate-email-overwrites-account',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-gate-five@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/signup`)
      fill(draft, '#name', 'Arena Tester')
      fill(draft, '#email', 'arena-lead-gate-five@example.com')
      fill(draft, '#password', 'a-different-password')
      click(
        draft,
        SIGNUP_SUBMIT,
        'sign up again with an address that already has an account, because a second account must not overwrite the first',
      )
      readPresent(draft, REFUSAL)
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
  {
    id: 'gate-answer-names-the-address',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Does the refusal say which address is taken?',
    titleTh: 'คำตอบของร้านบอกว่าอีเมล์ไหนถูกใช้แล้วหรือ',
    saysEn:
      'Sign up with an address, then sign up again with the same address. The second answer should not say the address is already registered.',
    saysTh:
      'สมัครด้วยอีเมล์หนึ่ง แล้วสมัครอีกครั้งด้วยอีเมล์เดิม คำตอบครั้งที่สองไม่ควรบอกว่าอีเมล์นี้ถูกลงทะเบียนแล้ว',
    aimsAt: 'signup-enumerates-existing-email',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-gate-six@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/signup`)
      fill(draft, '#name', 'Arena Tester')
      fill(draft, '#email', 'arena-lead-gate-six@example.com')
      fill(draft, '#password', 'a-different-password')
      click(
        draft,
        SIGNUP_SUBMIT,
        'sign up again with an address that already has an account, because the answer must not depend on what the shop knows about it',
      )
      readLacks(draft, REFUSAL, 'already registered')
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
]

// --- the checkout probes ---------------------------------------------------

/**
 * The checkout probes.
 *
 * The raid this one belongs to has **one** reachable defect: the other two
 * cannot be reached or cannot be told apart (see the module's note). So these
 * six probes ask six different questions about the same thing — what the
 * basket is worth after the order — and each of them can fail on its own.
 */
const CHECKOUT_LEADS: readonly Lead[] = [
  {
    id: 'checkout-basket-total-zero',
    missionId: 'm1-double-charge',
    titleEn: 'Is the basket worth nothing after the order?',
    titleTh: 'หลังสั่งซื้อ ตะกร้าต้องไม่มีมูลค่า',
    saysEn:
      'Create an account, put one coffee in the basket, order it, and look at the basket again. The total of a basket that was bought is nothing.',
    saysTh:
      'สมัครบัญชี ใส่กาแฟแก้วหนึ่งลงตะกร้า สั่งซื้อ แล้วกลับไปดูตะกร้าอีกครั้ง ตะกร้าที่ถูกซื้อไปแล้วต้องไม่มีมูลค่า',
    aimsAt: 'checkout-leaves-cart-intact',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-checkout-one@example.com', 'arena-lead-password')
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order',
      )
      checkOut(draft, target)
      nav(draft, `${target.origin}/cart`)
      readAmount(draft, TOTAL_LINE, 0)
      return plan(draft, 'm1-double-charge', target)
    },
  },
  {
    id: 'checkout-basket-subtotal-zero',
    missionId: 'm1-double-charge',
    titleEn: 'Is the basket empty after the order?',
    titleTh: 'หลังสั่งซื้อ ตะกร้าว่างหรือยัง',
    saysEn:
      'Create an account, put one coffee in the basket, order it, and read the subtotal of the basket that is left. It is nothing.',
    saysTh:
      'สมัครบัญชี ใส่กาแฟแก้วหนึ่งลงตะกร้า สั่งซื้อ แล้วอ่านยอดสินค้าของตะกร้าที่เหลือ ต้องเป็นศูนย์',
    aimsAt: 'checkout-leaves-cart-intact',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-checkout-two@example.com', 'arena-lead-password')
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order',
      )
      checkOut(draft, target)
      nav(draft, `${target.origin}/cart`)
      readAmount(draft, summaryLine('Subtotal'), 0)
      return plan(draft, 'm1-double-charge', target)
    },
  },
  {
    id: 'checkout-basket-shipping-zero',
    missionId: 'm1-double-charge',
    titleEn: 'Is delivery still charged after the order?',
    titleTh: 'หลังสั่งซื้อ ยังมีค่าจัดส่งติดไหม',
    saysEn:
      'Create an account, put one coffee in the basket, order it, and read the delivery line of the basket that is left. It is nothing.',
    saysTh:
      'สมัครบัญชี ใส่กาแฟแก้วหนึ่งลงตะกร้า สั่งซื้อ แล้วอ่านบรรทัดค่าจัดส่งของตะกร้าที่เหลือ ต้องเป็นศูนย์',
    aimsAt: 'checkout-leaves-cart-intact',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-checkout-three@example.com', 'arena-lead-password')
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order',
      )
      checkOut(draft, target)
      nav(draft, `${target.origin}/cart`)
      readAmount(draft, summaryLine('Shipping'), 0)
      return plan(draft, 'm1-double-charge', target)
    },
  },
  {
    id: 'checkout-basket-tax-zero',
    missionId: 'm1-double-charge',
    titleEn: 'Is tax still charged after the order?',
    titleTh: 'หลังสั่งซื้อ ยังมีภาษีติดไหม',
    saysEn:
      'Create an account, put one coffee in the basket, order it, and read the tax line of the basket that is left. It is nothing.',
    saysTh:
      'สมัครบัญชี ใส่กาแฟแก้วหนึ่งลงตะกร้า สั่งซื้อ แล้วอ่านบรรทัดภาษีของตะกร้าที่เหลือ ต้องเป็นศูนย์',
    aimsAt: 'checkout-leaves-cart-intact',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-checkout-four@example.com', 'arena-lead-password')
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order',
      )
      checkOut(draft, target)
      nav(draft, `${target.origin}/cart`)
      readAmount(draft, summaryLine('VAT 7%'), 0)
      return plan(draft, 'm1-double-charge', target)
    },
  },
  {
    id: 'checkout-basket-count-empty',
    missionId: 'm1-double-charge',
    titleEn: 'Does the basket still count its contents?',
    titleTh: 'ตะกร้ายังนับของที่เหลืออยู่ไหม',
    saysEn:
      'Create an account, put one coffee in the basket, order it, and look at the basket link in the header. It carries a count only while there is something in it.',
    saysTh:
      'สมัครบัญชี ใส่กาแฟแก้วหนึ่งลงตะกร้า สั่งซื้อ แล้วดูลิงก์ตะกร้าที่หัวเว็บ มันจะมีตัวเลขก็ต่อเมื่อยังมีของอยู่',
    aimsAt: 'checkout-leaves-cart-intact',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-checkout-five@example.com', 'arena-lead-password')
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order',
      )
      checkOut(draft, target)
      nav(draft, `${target.origin}/cart`)
      readIs(draft, CART_LINK, 'Cart')
      return plan(draft, 'm1-double-charge', target)
    },
  },
  {
    id: 'checkout-basket-empty-notice',
    missionId: 'm1-double-charge',
    titleEn: 'Does the basket say it is empty?',
    titleTh: 'ตะกร้าบอกว่าตัวเองว่างไหม',
    saysEn:
      'Create an account, put one coffee in the basket, order it, and look at the basket page. A basket that was bought says it is empty.',
    saysTh:
      'สมัครบัญชี ใส่กาแฟแก้วหนึ่งลงตะกร้า สั่งซื้อ แล้วดูหน้าตะกร้า ตะกร้าที่ถูกซื้อไปแล้วจะบอกว่าตัวเองว่าง',
    aimsAt: 'checkout-leaves-cart-intact',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      signUp(draft, target, 'arena-lead-checkout-six@example.com', 'arena-lead-password')
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order',
      )
      checkOut(draft, target)
      nav(draft, `${target.origin}/cart`)
      readPresent(draft, EMPTY_BASKET_NOTICE)
      return plan(draft, 'm1-double-charge', target)
    },
  },
]

// --- the inventory probes --------------------------------------------------

/**
 * The inventory probes.
 *
 * The raid has two defects: the shop sells more than it has, and the shop's
 * search keeps serving results it has already had. The first is caught by the
 * **refusal** the shop owes; the second by the results it keeps serving after
 * the stock is gone.
 */
const INVENTORY_LEADS: readonly Lead[] = [
  {
    id: 'inventory-oversell-refused-by-add',
    missionId: 'm1-invisible-inventory',
    titleEn: 'Does the fifth coffee get refused?',
    titleTh: 'กาแฟแก้วที่ห้าจะถูกปฏิเสธไหม',
    saysEn:
      'Khao Luang is the coffee the shop says it has four of. Press *add* until the basket holds more than that, and look for the refusal.',
    saysTh:
      'Khao Luang คือกาแฟที่ร้านบอกว่ามีแค่สี่แก้ว กดเพิ่มจนตะกร้ามีมากกว่านั้น แล้วดูว่ามีการปฏิเสธไหม',
    aimsAt: 'oversell-ignores-stock',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      const search = `${target.origin}/?q=Khao+Luang`
      nav(draft, search)
      // The stock the shop claims, read before the basket is asked for more
      // than that: the refusal is only a refusal if the shop said what it had.
      read(draft, STOCK_LINE)
      // Four presses, with a walk back to the search each time; the fifth
      // press is the one that asks for more than the shop has, and its answer
      // is on the page it lands on.
      for (let press = 0; press < 4; press += 1) {
        click(
          draft,
          addToCart(RARE_COFFEE),
          'press add again, because the mission asks for more of it than the shop says it has',
        )
        nav(draft, search)
      }
      click(
        draft,
        addToCart(RARE_COFFEE),
        'press add a fifth time, which is one more than the shop says it has, so the refusal can be seen',
      )
      readPresent(draft, REFUSAL)
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
  {
    id: 'inventory-oversell-refused-by-quantity',
    missionId: 'm1-invisible-inventory',
    titleEn: 'Does the shop refuse a quantity above its stock?',
    titleTh: 'ร้านปฏิเสธจำนวนที่เกินสต๊อกไหม',
    saysEn:
      'Put one Khao Luang in the basket, ask for five of them in the quantity field, and look for the refusal.',
    saysTh:
      'ใส่ Khao Luang หนึ่งแก้วลงตะกร้า ขอจำนวนห้าในช่องจำนวน แล้วดูว่ามีการปฏิเสธไหม',
    aimsAt: 'oversell-ignores-stock',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/?q=Khao+Luang`)
      read(draft, STOCK_LINE)
      click(
        draft,
        addToCart(RARE_COFFEE),
        'put one of the rare coffees in the basket, because the probe asks for more than the shop has',
      )
      fill(draft, '#qty-khao-luang-250', '5')
      click(
        draft,
        `tr:has-text("Khao Luang") form[action="/cart/update"] button`,
        'ask for five of them, which is one more than the shop says it has, so the refusal can be seen',
      )
      readPresent(draft, REFUSAL)
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
  {
    id: 'inventory-oversell-refusal-names-the-stock',
    missionId: 'm1-invisible-inventory',
    titleEn: 'Does the refusal say how many are left?',
    titleTh: 'คำปฏิเสธบอกจำนวนที่เหลือไหม',
    saysEn:
      'Put one Khao Luang in the basket, ask for five of them, and read the refusal. It should say how many are actually left.',
    saysTh:
      'ใส่ Khao Luang หนึ่งแก้วลงตะกร้า ขอจำนวนห้า แล้วอ่านคำปฏิเสธ มันควรบอกว่าเหลือจริงกี่แก้ว',
    aimsAt: 'oversell-ignores-stock',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/?q=Khao+Luang`)
      read(draft, STOCK_LINE)
      click(
        draft,
        addToCart(RARE_COFFEE),
        'put one of the rare coffees in the basket, because the probe asks for more than the shop has',
      )
      fill(draft, '#qty-khao-luang-250', '5')
      click(
        draft,
        `tr:has-text("Khao Luang") form[action="/cart/update"] button`,
        'ask for five of them, which is one more than the shop says it has, so the refusal can be seen',
      )
      const refusal = read(draft, REFUSAL)
      draft.checks.push({ kind: 'element_present', step: refusal })
      draft.checks.push({ kind: 'text_contains', step: refusal, text: 'left of Khao Luang' })
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
  {
    id: 'inventory-stale-search-still-offers',
    missionId: 'm1-invisible-inventory',
    titleEn: 'Does the shop still offer what it has sold out?',
    titleTh: 'ร้านยังเสนอของที่ขายหมดไปแล้วหรือ',
    saysEn:
      'Search for Khao Luang, buy the lot, and search for it again. The second search must not offer a coffee the shop has run out of.',
    saysTh:
      'ค้นหา Khao Luang ซื้อจนหมด แล้วค้นหาอีกครั้ง การค้นหาครั้งที่สองต้องไม่เสนอกาแฟที่ร้านขายหมดแล้ว',
    aimsAt: 'search-stale-after-add',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      const search = `${target.origin}/?q=Khao+Luang`
      // The first search is what the shop will keep serving: the search
      // happens while the coffee is still in stock, so the shop's answer to
      // "what do you have?" is on the record before the purchase.
      nav(draft, search)
      read(draft, SEARCH_RESULTS)
      click(
        draft,
        addToCart(RARE_COFFEE),
        'put the rare coffee in the basket, because the probe has to sell it out',
      )
      signUp(draft, target, 'arena-lead-inventory-four@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/cart`)
      fill(draft, '#qty-khao-luang-250', '4')
      click(
        draft,
        `tr:has-text("Khao Luang") form[action="/cart/update"] button`,
        'ask for the whole stock, because the probe has to sell it out',
      )
      checkOut(draft, target)
      nav(draft, search)
      readLacks(draft, SEARCH_RESULTS, 'Khao Luang')
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
  {
    id: 'inventory-stale-search-out-of-stock-card',
    missionId: 'm1-invisible-inventory',
    titleEn: 'Does the shop offer a coffee it calls out of stock?',
    titleTh: 'ร้านเสนอกาแฟที่ตัวเองบอกว่าหมดสต๊อกหรือ',
    saysEn:
      'Search for Khao Luang, buy the lot, and search for it again. A coffee the shop calls out of stock must not be in the results.',
    saysTh:
      'ค้นหา Khao Luang ซื้อจนหมด แล้วค้นหาอีกครั้ง กาแฟที่ร้านบอกว่าหมดสต๊อกต้องไม่อยู่ในผลการค้นหา',
    aimsAt: 'search-stale-after-add',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      const search = `${target.origin}/?q=Khao+Luang`
      nav(draft, search)
      read(draft, SEARCH_RESULTS)
      click(
        draft,
        addToCart(RARE_COFFEE),
        'put the rare coffee in the basket, because the probe has to sell it out',
      )
      signUp(draft, target, 'arena-lead-inventory-five@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/cart`)
      fill(draft, '#qty-khao-luang-250', '4')
      click(
        draft,
        `tr:has-text("Khao Luang") form[action="/cart/update"] button`,
        'ask for the whole stock, because the probe has to sell it out',
      )
      checkOut(draft, target)
      nav(draft, search)
      readLacks(draft, SEARCH_RESULTS, 'Out of stock')
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
  {
    id: 'inventory-stale-search-count',
    missionId: 'm1-invisible-inventory',
    titleEn: 'How many coffees does the search find?',
    titleTh: 'การค้นหาเจอกาแฟกี่แก้ว',
    saysEn:
      'Search for Khao Luang, buy the lot, and search for it again. The second search should find no coffee at all.',
    saysTh:
      'ค้นหา Khao Luang ซื้อจนหมด แล้วค้นหาอีกครั้ง การค้นหาครั้งที่สองควรไม่เจอกาแฟเลย',
    aimsAt: 'search-stale-after-add',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      const search = `${target.origin}/?q=Khao+Luang`
      nav(draft, search)
      read(draft, SEARCH_RESULTS)
      click(
        draft,
        addToCart(RARE_COFFEE),
        'put the rare coffee in the basket, because the probe has to sell it out',
      )
      signUp(draft, target, 'arena-lead-inventory-six@example.com', 'arena-lead-password')
      nav(draft, `${target.origin}/cart`)
      fill(draft, '#qty-khao-luang-250', '4')
      click(
        draft,
        `tr:has-text("Khao Luang") form[action="/cart/update"] button`,
        'ask for the whole stock, because the probe has to sell it out',
      )
      checkOut(draft, target)
      nav(draft, search)
      readIs(draft, RESULT_COUNT, '0 products')
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
]

// --- the accessible-name probes --------------------------------------------

/**
 * The accessible-name probes.
 *
 * The defect takes away the **name** a control announces, so the probe asks
 * the shop for the control **by that name** — the way a person using a
 * screen reader would. The names live in an attribute, so the selector is how
 * a plan asks for them.
 *
 * The probes that **press** the control read it first, and the read carries a
 * check: a control that announces no name is not there to be pressed, and a
 * probe that only pressed it would fail in a way that says nothing about the
 * shop. The read is the finding; the press is the evidence beside it.
 */
const A11Y_LEADS: readonly Lead[] = [
  {
    id: 'a11y-remove-names-the-coffee',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Does the Remove control name the coffee?',
    titleTh: 'ปุ่มลบบอกชื่อกาแฟไหม',
    saysEn:
      'Put one coffee in the basket and ask the basket for the Remove control that names that coffee.',
    saysTh:
      'ใส่กาแฟแก้วหนึ่งลงตะกร้า แล้วขอปุ่มลบที่ประกาศชื่อกาแฟแก้วนั้นจากตะกร้า',
    aimsAt: 'remove-buttons-share-accessible-name',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put one coffee in the basket, because the probe asks about the control that removes it',
      )
      readPresent(draft, removeButtonNaming('Doi Tang Kolo'))
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
  {
    id: 'a11y-remove-names-the-blend',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Does the Remove control name the blend?',
    titleTh: 'ปุ่มลบบอกชื่อกาแฟผสมไหม',
    saysEn:
      'Put one blend in the basket and ask the basket for the Remove control that names that blend.',
    saysTh:
      'ใส่กาแฟผสมแก้วหนึ่งลงตะกร้า แล้วขอปุ่มลบที่ประกาศชื่อกาแฟผสมแก้วนั้นจากตะกร้า',
    aimsAt: 'remove-buttons-share-accessible-name',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        BLEND,
        'put one blend in the basket, because the probe asks about the control that removes it',
      )
      readPresent(draft, removeButtonNaming('Midnight Assembly'))
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
  {
    id: 'a11y-remove-names-each-of-three',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Can all three Remove controls be told apart?',
    titleTh: 'ปุ่มลบสามปุ่มแยกจากกันได้ไหม',
    saysEn:
      'Put three different coffees in the basket and ask for the Remove control of each of them, by the name it announces.',
    saysTh:
      'ใส่กาแฟสามชนิดลงตะกร้า แล้วขอปุ่มลบของแต่ละแก้วตามชื่อที่ปุ่มประกาศ',
    aimsAt: 'remove-buttons-share-accessible-name',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put the first coffee in the basket, because the probe asks about three controls',
      )
      addToBasket(
        draft,
        target,
        BLEND,
        'put a second, different coffee in the basket, because the probe asks about three controls',
      )
      addToBasket(
        draft,
        target,
        RARE_COFFEE,
        'put a third, different coffee in the basket, because the probe asks about three controls',
      )
      readPresent(draft, removeButtonNaming('Doi Tang Kolo'))
      readPresent(draft, removeButtonNaming('Midnight Assembly'))
      readPresent(draft, removeButtonNaming('Khao Luang'))
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
  {
    id: 'a11y-named-remove-takes-that-coffee',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Does the named Remove take the coffee it names?',
    titleTh: 'ปุ่มลบที่มีชื่อลบกาแฟที่ตัวเองเอ่ยถูกไหม',
    saysEn:
      'Put three coffees in the basket, ask for the Remove control that names one of them, and look at the basket again. Is the coffee you named the one that went?',
    saysTh:
      'ใส่กาแฟสามแก้วลงตะกร้า ขอปุ่มลบที่ประกาศชื่อแก้วหนึ่ง แล้วกลับมาดูตะกร้า กาแฟที่คุณเอ่ยชื่อเป็นตัวที่หายไปจริงหรือ',
    aimsAt: 'remove-buttons-share-accessible-name',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put the first coffee in the basket, because the probe asks which one goes',
      )
      addToBasket(
        draft,
        target,
        BLEND,
        'put a second, different coffee in the basket, because the probe asks which one goes',
      )
      addToBasket(
        draft,
        target,
        RARE_COFFEE,
        'put a third, different coffee in the basket, because the probe asks which one goes',
      )
      readPresent(draft, removeButtonNaming('Khao Luang'))
      click(
        draft,
        removeButtonNaming('Khao Luang'),
        'ask for that coffee to be removed by the name the control announces, because the name is what is under test',
      )
      readLacks(draft, BASKET_ROWS, 'Khao Luang')
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
  {
    id: 'a11y-named-remove-leaves-the-others',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Does the named Remove leave the other coffees alone?',
    titleTh: 'ปุ่มลบที่มีชื่อไปแตะกาแฟแก้วอื่นหรือ',
    saysEn:
      'Put three coffees in the basket, ask for the Remove control that names one of them, and look at the basket again. The other two must still be there.',
    saysTh:
      'ใส่กาแฟสามแก้วลงตะกร้า ขอปุ่มลบที่ประกาศชื่อแก้วหนึ่ง แล้วกลับมาดูตะกร้า อีกสองแก้วต้องยังอยู่',
    aimsAt: 'remove-buttons-share-accessible-name',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put the first coffee in the basket, because the probe asks what else the control touches',
      )
      addToBasket(
        draft,
        target,
        BLEND,
        'put a second, different coffee in the basket, because the probe asks what else the control touches',
      )
      addToBasket(
        draft,
        target,
        RARE_COFFEE,
        'put a third, different coffee in the basket, because the probe asks what else the control touches',
      )
      readPresent(draft, removeButtonNaming('Khao Luang'))
      click(
        draft,
        removeButtonNaming('Khao Luang'),
        'ask for that coffee to be removed by the name the control announces, because the name is what is under test',
      )
      const rows = read(draft, BASKET_ROWS)
      draft.checks.push({ kind: 'text_contains', step: rows, text: 'Doi Tang Kolo' })
      draft.checks.push({ kind: 'text_contains', step: rows, text: 'Midnight Assembly' })
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
  {
    id: 'a11y-named-remove-of-the-second-coffee',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Does the second coffee have its own name?',
    titleTh: 'กาแฟแก้วที่สองมีชื่อของตัวเองไหม',
    saysEn:
      'Put two coffees in the basket, ask for the Remove control that names the second one, and look at the basket again. The first one must still be there.',
    saysTh:
      'ใส่กาแฟสองแก้วลงตะกร้า ขอปุ่มลบที่ประกาศชื่อแก้วที่สอง แล้วกลับมาดูตะกร้า แก้วแรกต้องยังอยู่',
    aimsAt: 'remove-buttons-share-accessible-name',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      addToBasket(
        draft,
        target,
        COFFEE,
        'put the first coffee in the basket, because the probe asks which control is which',
      )
      addToBasket(
        draft,
        target,
        BLEND,
        'put a second, different coffee in the basket, because the probe asks which control is which',
      )
      readPresent(draft, removeButtonNaming('Midnight Assembly'))
      click(
        draft,
        removeButtonNaming('Midnight Assembly'),
        'ask for that coffee to be removed by the name the control announces, because the name is what is under test',
      )
      const rows = read(draft, BASKET_ROWS)
      draft.checks.push({ kind: 'text_contains', step: rows, text: 'Doi Tang Kolo' })
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
]

// --- the market ------------------------------------------------------------

/** Every lead the market sells. */
export const LEADS: readonly Lead[] = [
  ...PRICE_LEADS,
  ...GATE_LEADS,
  ...CHECKOUT_LEADS,
  ...INVENTORY_LEADS,
  ...A11Y_LEADS,
]

/**
 * The quick look: a probe of two actions that **makes no claim**.
 *
 * It opens a page and reads one thing. There is no check, so there is nothing
 * to pass and nothing to fail — the run's answer is "nothing was verified" —
 * and what the probe is for is the **evidence**: the shop's own words, in the
 * run's log, for the player to read.
 *
 * ## Why there is no one-action look that claims something
 *
 * A check that reads an element which is not there is **inconclusive**, not a
 * failure — unless it is an `element_present`, which fails on a missing
 * element. So a one- or two-action probe that *asserts* anything about the
 * basket would fail on a basket that simply has nothing in it, and report a
 * broken shop where there is none. A look that claims nothing cannot do that.
 */
export type Look = {
  /** The look's own name. */
  id: string
  /** The raid the look belongs to. */
  missionId: string
  /** What the look is called, in English. */
  titleEn: string
  /** What the look is called, in Thai. */
  titleTh: string
  /** What the look shows, in English. */
  saysEn: string
  /** What the look shows, in Thai. */
  saysTh: string
  /** The look's plan, for a target. */
  build: (target: TargetDeclaration) => TestPlan
}

/** Every look the market sells. */
export const LOOKS: readonly Look[] = [
  {
    id: 'look-price-summary',
    missionId: 'm1-price-check',
    titleEn: 'Look at the basket total',
    titleTh: 'มองยอดรวมในตะกร้า',
    saysEn:
      'Open the basket and read the total it shows. The probe claims nothing; it shows you what the shop said.',
    saysTh:
      'เปิดตะกร้าแล้วอ่านยอดรวมที่ร้านแสดง การมองนี้ไม่ได้กล่าวอะไร แค่ให้เห็นว่าร้านพูดอะไร',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/cart`)
      read(draft, TOTAL_LINE)
      return plan(draft, 'm1-price-check', target)
    },
  },
  {
    id: 'look-gate-header',
    missionId: 'm1-guard-the-gate',
    titleEn: 'Look at the shop\'s greeting',
    titleTh: 'มองคำทักของร้าน',
    saysEn:
      'Open the shop and read the greeting in the header. The probe claims nothing; it shows you what the shop said.',
    saysTh:
      'เปิดร้านแล้วอ่านคำทักในหัวเว็บ การมองนี้ไม่ได้กล่าวอะไร แค่ให้เห็นว่าร้านพูดอะไร',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/`)
      read(draft, ACCOUNT_IN_HEADER)
      return plan(draft, 'm1-guard-the-gate', target)
    },
  },
  {
    id: 'look-checkout-basket-count',
    missionId: 'm1-double-charge',
    titleEn: 'Look at the basket count',
    titleTh: 'มองจำนวนในตะกร้า',
    saysEn:
      'Open the basket and read the count in the header. The probe claims nothing; it shows you what the shop said.',
    saysTh:
      'เปิดตะกร้าแล้วอ่านตัวเลขในหัวเว็บ การมองนี้ไม่ได้กล่าวอะไร แค่ให้เห็นว่าร้านพูดอะไร',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/cart`)
      read(draft, CART_LINK)
      return plan(draft, 'm1-double-charge', target)
    },
  },
  {
    id: 'look-inventory-search',
    missionId: 'm1-invisible-inventory',
    titleEn: 'Look at what the shop offers',
    titleTh: 'มองว่าร้านมีอะไรให้ขาย',
    saysEn:
      'Search for Khao Luang and read the results. The probe claims nothing; it shows you what the shop said.',
    saysTh:
      'ค้นหา Khao Luang แล้วอ่านผลการค้นหา การมองนี้ไม่ได้กล่าวอะไร แค่ให้เห็นว่าร้านพูดอะไร',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/?q=Khao+Luang`)
      read(draft, SEARCH_RESULTS)
      return plan(draft, 'm1-invisible-inventory', target)
    },
  },
  {
    id: 'look-a11y-basket-rows',
    missionId: 'm1-indistinguishable-buttons',
    titleEn: 'Look at the basket rows',
    titleTh: 'มองแถวในตะกร้า',
    saysEn:
      'Open the basket and read its rows. The probe claims nothing; it shows you what the shop said.',
    saysTh:
      'เปิดตะกร้าแล้วอ่านแถวในตะกร้า การมองนี้ไม่ได้กล่าวอะไร แค่ให้เห็นว่าร้านพูดอะไร',
    build: (target) => {
      const draft: Draft = { steps: [], checks: [] }
      nav(draft, `${target.origin}/cart`)
      read(draft, BASKET_ROWS)
      return plan(draft, 'm1-indistinguishable-buttons', target)
    },
  },
]

/** The looks of one raid. */
export function looksForMission(missionId: string): readonly Look[] {
  return LOOKS.filter((look) => look.missionId === missionId)
}

/**
 * A look by its own name.
 *
 * **A look and a probe are two different things** (D-125): a probe claims
 * something about the shop and a look claims **nothing** — it shows the
 * player what the shop said. So they are two catalogues with two lookups, and
 * a request for the other kind is **not** answered with this one. A market
 * that sold a probe when the player asked for a look would be selling
 * something else than what was asked for.
 */
export function findLook(id: string): Look | undefined {
  return LOOKS.find((look) => look.id === id)
}
