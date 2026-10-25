import { z } from 'zod'

/**
 * What the plan expects to find.
 *
 * Spec §6 stage 4 is explicit: *"Use deterministic assertions where possible"*
 * and it names five kinds — the expected URL matches the actual URL, a required
 * element is visible, a success message is present, a required field rejects
 * invalid input, an expected record appears in the demo's state. Those are the
 * five kinds here, in the shape the runner can actually judge.
 *
 * A check is a **statement about what the run should have observed**, and it
 * names the step it is about. That is the whole design: the plan says what it
 * will look at and what it expects to see, the run does the looking, and the
 * verifier compares the two. Nothing here decides whether the target was
 * wrong — that is the verifier's job, and the verifier's job is separate on
 * purpose.
 *
 * Two kinds of check, and the difference matters:
 *
 * - a **rule** — a relation the target's own numbers have to satisfy with each
 *   other (`amounts_match`). The target contradicts *itself* when the rule
 *   fails, and no amount of "the tester guessed wrong" applies: the rule is
 *   the shop's own published rule, not a value somebody made up.
 * - a **value** — a thing written down in the plan, compared with what was
 *   read (`text_is`, `amount_is`, `url_is`). The target differs from what the
 *   plan expected, which may be the target's fault *or* the plan's.
 *
 * The verifier's classification table is built on that difference, and it is
 * **code, not data**: a plan cannot declare its own checks to be stronger than
 * they are.
 *
 * Zod, because a check may come from a model (M3-T3: an invalid plan is
 * rejected and repaired, never executed raw). Every object is `.strict()`, so
 * a check cannot carry a payload alongside a valid one.
 */

/** A step of the plan, by its index. */
const StepIndexSchema = z.number().int().min(0)

/** How much two amounts may differ and still be "the same". */
const ToleranceSchema = z.number().nonnegative().default(0.01)

/**
 * One term of an arithmetic rule: an amount the page printed, and whether it
 * is added or taken away.
 *
 * The sign is not a guess: a discount is a reduction and the shop says so on
 * the page ("Discount — ส่วนลด"), so a plan states the sign the shop's own
 * rules use.
 */
export const AmountTermSchema = z
  .object({
    step: StepIndexSchema,
    sign: z.union([z.literal(1), z.literal(-1)]).default(1),
  })
  .strict()

/**
 * The total the page printed must equal the sum of the lines above it.
 *
 * This is the shop's published rule — `cart-total-omits-shipping` says so in
 * the defect registry: *"expected: the total equals subtotal, minus discount,
 * plus shipping, plus VAT"*. A correct basket satisfies it whatever the
 * threshold, the tax rate or the promotion, because every one of those changes
 * *which* numbers are printed and not *how they add up*.
 */
export const AmountsMatchSchema = z
  .object({
    kind: z.literal('amounts_match'),
    /** The lines, in the order the page prints them. */
    terms: z.array(AmountTermSchema).min(1),
    /** The step that printed the total. */
    total: StepIndexSchema,
    tolerance: ToleranceSchema,
  })
  .strict()

/** The text of an element must be exactly this. */
export const TextIsSchema = z
  .object({
    kind: z.literal('text_is'),
    step: StepIndexSchema,
    text: z.string().min(1),
  })
  .strict()

/** The text of an element must contain this. */
export const TextContainsSchema = z
  .object({
    kind: z.literal('text_contains'),
    step: StepIndexSchema,
    text: z.string().min(1),
  })
  .strict()

/** The text of an element must not contain this. */
export const TextLacksSchema = z
  .object({
    kind: z.literal('text_lacks'),
    step: StepIndexSchema,
    text: z.string().min(1),
  })
  .strict()

/** The amount an element printed must be exactly this. */
export const AmountIsSchema = z
  .object({
    kind: z.literal('amount_is'),
    step: StepIndexSchema,
    amount: z.number().finite(),
    tolerance: ToleranceSchema,
  })
  .strict()

/** The page must have ended up at this URL. */
export const UrlIsSchema = z
  .object({
    kind: z.literal('url_is'),
    step: StepIndexSchema,
    url: z.string().min(1),
  })
  .strict()

/**
 * The element the step named must have been on the page.
 *
 * A step that *reads* an element proves it was there when the read succeeded
 * and proves it was not there when the read found nothing. That is the check
 * the spec calls "a required element is visible" — as far as a black-box run
 * can tell, which is not the same thing as "visible to a person".
 */
export const ElementPresentSchema = z
  .object({
    kind: z.literal('element_present'),
    step: StepIndexSchema,
  })
  .strict()

/**
 * A field must have refused an invalid value.
 *
 * **This kind is not in the catalogue yet, and the reason is the action set.**
 * To say that a field refused a value, the runner has to be able to read the
 * field's value afterwards — and `read_text` reads an element's *text*, which
 * for an `<input>` is empty by construction. The permitted actions have no
 * read of a field's value, so this check could not be judged honestly: it
 * would have to infer the value from something that does not carry it.
 *
 * The capability the spec names — *"a required field rejects invalid input"* —
 * is still reachable today, as a check on the message the page shows when it
 * refuses (`text_contains` on the rejection notice). What is missing is the
 * stronger form: *"the field did not take the value"*. That needs a new read,
 * and the permitted action set is a security boundary, so adding one is the
 * project's call and not this module's.
 */

/** Every kind of check. */
export const PlanCheckSchema = z.discriminatedUnion('kind', [
  AmountsMatchSchema,
  TextIsSchema,
  TextContainsSchema,
  TextLacksSchema,
  AmountIsSchema,
  UrlIsSchema,
  ElementPresentSchema,
])

export type PlanCheck = z.infer<typeof PlanCheckSchema>

/** The kinds of check, in the order they are judged. */
export const PLAN_CHECK_KINDS = [
  'amounts_match',
  'text_is',
  'text_contains',
  'text_lacks',
  'amount_is',
  'url_is',
  'element_present',
] as const

export type PlanCheckKind = (typeof PLAN_CHECK_KINDS)[number]

/**
 * Is this check a **rule** or a **value**?
 *
 * A rule is a relation between things the target itself printed or did: the
 * target contradicts itself when it fails. A value is something the plan
 * wrote down: the target differs from an expectation, which may be the
 * target's fault or the plan's.
 *
 * The distinction decides how strong a finding a failure can be, and it is
 * decided here — in the code — rather than in the plan, so that a plan cannot
 * promote its own guess into a confirmed bug.
 */
export function checkStrength(check: PlanCheck): 'rule' | 'value' {
  switch (check.kind) {
    // The page's own numbers have to add up to the page's own total.
    case 'amounts_match':
      return 'rule'
    // Everything else compares what was read with something written down.
    case 'text_is':
    case 'text_contains':
    case 'text_lacks':
    case 'amount_is':
    case 'url_is':
    case 'element_present':
      return 'value'
  }
}

/**
 * A short name for a check, in words a report can quote.
 *
 * The plan's own words are not used here on purpose: a check's text may be
 * long, and the reason a check failed is what a reader needs, not the whole
 * expectation.
 */
export function describeCheck(check: PlanCheck): string {
  switch (check.kind) {
    case 'amounts_match':
      return 'the total equals the sum of the lines above it'
    case 'text_is':
      return 'the text of the element is exactly as expected'
    case 'text_contains':
      return 'the text of the element contains what was expected'
    case 'text_lacks':
      return 'the text of the element does not contain what must not be there'
    case 'amount_is':
      return 'the amount printed is the amount expected'
    case 'url_is':
      return 'the page ended up at the expected URL'
    case 'element_present':
      return 'the element was on the page'
  }
}
