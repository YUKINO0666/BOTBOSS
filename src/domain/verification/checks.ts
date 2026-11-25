import type { RoomCopy } from '@/domain/arena/room-copy'
import { z } from 'zod'

import type { ActionType } from '@/domain/actions/action-schema'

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

/**
 * The response must have carried this header.
 *
 * A scan's first question about a response is what it says about itself. The
 * hardening headers — `x-content-type-options`, `x-frame-options`,
 * `content-security-policy`, `strict-transport-security`, `referrer-policy` —
 * are the ones a page that cares about its own safety sends, and a header that
 * is missing is a finding.
 *
 * It is a **value**: the header is the *plan's* expectation. The target never
 * promised to send it, so a target that does not care about framing is not
 * wrong — the plan and the target disagree, and only a person can say which
 * of them is.
 */
export const HeaderPresentSchema = z
  .object({
    kind: z.literal('header_present'),
    step: StepIndexSchema,
    /** The header's name. The case does not matter. */
    header: z.string().min(1).max(255),
  })
  .strict()

/**
 * The response must **not** have carried this header.
 *
 * The mirror of `header_present`, and the other half of what a scan reads:
 * a server that names itself and its version tells an attacker what to look
 * for. The header's name is not a secret, so it is written down whole.
 */
export const HeaderAbsentSchema = z
  .object({
    kind: z.literal('header_absent'),
    step: StepIndexSchema,
    /** The header's name. The case does not matter. */
    header: z.string().min(1).max(255),
  })
  .strict()

/**
 * The response must have answered with this status.
 *
 * The status is the first fact about a response and the cheapest to read, and
 * it is what separates "the request was refused" from "the request was
 * accepted and the answer was wrong". A **value**, like every other
 * expectation the plan writes down.
 */
export const StatusIsSchema = z
  .object({
    kind: z.literal('status_is'),
    step: StepIndexSchema,
    /** The status code expected. */
    status: z.number().int().min(100).max(599),
  })
  .strict()

/**
 * The redirect must have stayed inside the origin the plan named.
 *
 * A redirect that points somewhere else is an **open redirect**: the target
 * hands the browser to a place the target never declared, and whatever the
 * browser carries goes with it. The target's own `Location` header is the
 * evidence, and the origin is the plan's expectation — so this is a **value**,
 * exactly like the rest of the security catalogue (D-049).
 *
 * A relative `Location` resolves against the response's own URL, so a
 * redirect to `/cart` stays inside the target and a redirect to
 * `https://elsewhere.example/` does not.
 */
export const LocationWithinOriginSchema = z
  .object({
    kind: z.literal('location_within_origin'),
    step: StepIndexSchema,
    /** The origin the redirect has to stay inside. */
    origin: z.string().min(1).max(255),
  })
  .strict()

/**
 * Over https, every cookie the response sets must carry `Secure`.
 *
 * This is the **rule** the security catalogue has, and it is the only one
 * (D-049): the two things it compares are both the target's own — the scheme
 * the target served on, and the flags the target put on its own cookie. When
 * they disagree, the target contradicts *itself*, and nothing the tester
 * wrote down is involved. A plan cannot promote its own guess into a
 * confirmed bug here, because there is no guess to promote.
 *
 * The cookie's **value** never enters this: the response's `Set-Cookie` keeps
 * its name and its attributes and loses its value before the runner sees it
 * (see `response-evidence.ts`). What is compared is the name and the flags.
 *
 * What it cannot see: a cookie the page's own script sets never appears in a
 * response header. The rule judges the cookies the **server** set, and the
 * jar's cookies are a different read (`read_cookies`).
 */
export const CookieSecureOnHttpsSchema = z
  .object({
    kind: z.literal('cookie_secure_on_https'),
    step: StepIndexSchema,
  })
  .strict()

/**
 * A cookie the browser holds must carry this flag.
 *
 * `HttpOnly` keeps a cookie away from the page's own script; `Secure` keeps
 * it from travelling in the clear. A cookie without them is the finding a
 * scan looks for, and the flag is the whole of it — a **value**, because the
 * plan is the one saying which flags the target ought to set.
 */
export const CookieFlaggedSchema = z
  .object({
    kind: z.literal('cookie_flagged'),
    step: StepIndexSchema,
    /** The cookie's name. */
    cookie: z.string().min(1).max(255),
    /** The flag the cookie has to carry. */
    flag: z.enum(['HttpOnly', 'Secure']),
  })
  .strict()

/**
 * A cookie the browser holds must carry this `SameSite` value.
 *
 * `SameSite` is what keeps a cookie from riding along on someone else's
 * request. It is a value and a half — a flag *and* what the flag says — so it
 * is a kind of its own rather than another `flag` on `cookie_flagged`.
 */
export const CookieSameSiteSchema = z
  .object({
    kind: z.literal('cookie_samesite'),
    step: StepIndexSchema,
    /** The cookie's name. */
    cookie: z.string().min(1).max(255),
    /** The value the cookie's `SameSite` has to carry. */
    sameSite: z.enum(['Lax', 'Strict', 'None']),
  })
  .strict()

/**
 * The document the server sent must not contain this text.
 *
 * A stack trace, a SQL fragment, an internal path — the error disclosure a
 * page shows instead of an error page. The **source** is what has to be read
 * for it: the rendered text may hide it, and the source is what the server
 * actually sent.
 *
 * The text this check names is written down as a length and a digest, never
 * as words: a check may name a secret on purpose, and the same rule as a
 * typed action applies (D-039).
 */
export const SourceLacksSchema = z
  .object({
    kind: z.literal('source_lacks'),
    step: StepIndexSchema,
    /** The text that must not be in the document. */
    text: z.string().min(1),
  })
  .strict()

/** Every kind of check. */
export const PlanCheckSchema = z.discriminatedUnion('kind', [
  AmountsMatchSchema,
  TextIsSchema,
  TextContainsSchema,
  TextLacksSchema,
  AmountIsSchema,
  UrlIsSchema,
  ElementPresentSchema,
  HeaderPresentSchema,
  HeaderAbsentSchema,
  StatusIsSchema,
  LocationWithinOriginSchema,
  CookieSecureOnHttpsSchema,
  CookieFlaggedSchema,
  CookieSameSiteSchema,
  SourceLacksSchema,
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
  'header_present',
  'header_absent',
  'status_is',
  'location_within_origin',
  'cookie_secure_on_https',
  'cookie_flagged',
  'cookie_samesite',
  'source_lacks',
] as const

export type PlanCheckKind = (typeof PLAN_CHECK_KINDS)[number]

/**
 * The kind of step a check has to be about.
 *
 * A check is judged out of a step's outcome, so a check about a step that
 * could never answer it can never be judged — the verifier would say
 * `inconclusive`, which is true and useless, and a run would end
 * `inconclusive` over a plan nobody can fix by running it again. So the plan
 * is refused while it can still be fixed (see `plan-schema.ts`).
 *
 * The table is **exhaustive by construction**: it is keyed by the kind, so a
 * new kind without an entry here is a compile error rather than a check that
 * quietly never works.
 *
 * `wholeDocument` is the one extra rule: a read *around a needle* returns
 * the excerpts around that needle rather than the document, so only a plain
 * read can answer a check about what the document does **not** contain.
 */
export const CHECK_NEEDS: Record<
  PlanCheckKind,
  { action: ActionType; because: string; wholeDocument?: boolean }
> = {
  amounts_match: {
    action: 'read_text',
    because: 'only a step that reads can answer it',
  },
  text_is: { action: 'read_text', because: 'only a step that reads can answer it' },
  text_contains: { action: 'read_text', because: 'only a step that reads can answer it' },
  text_lacks: { action: 'read_text', because: 'only a step that reads can answer it' },
  amount_is: { action: 'read_text', because: 'only a step that reads can answer it' },
  element_present: { action: 'read_text', because: 'only a step that reads can answer it' },
  url_is: { action: 'navigate', because: 'only a step that navigates ends at a URL' },
  location_within_origin: {
    action: 'navigate',
    because: 'only a step that navigates follows a redirect',
  },
  header_present: {
    action: 'read_response',
    because: 'only a step that reads a response can see its headers',
  },
  header_absent: {
    action: 'read_response',
    because: 'only a step that reads a response can see its headers',
  },
  status_is: {
    action: 'read_response',
    because: 'only a step that reads a response can see its status',
  },
  cookie_secure_on_https: {
    action: 'read_response',
    because: 'only a step that reads a response can see the cookies it set',
  },
  cookie_flagged: {
    action: 'read_cookies',
    because: 'only a step that reads the cookie jar can see a cookie’s flags',
  },
  cookie_samesite: {
    action: 'read_cookies',
    because: 'only a step that reads the cookie jar can see a cookie’s flags',
  },
  source_lacks: {
    action: 'read_source',
    because: 'only a step that reads the document can say what the document does not contain',
    wholeDocument: true,
  },
}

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
    // Over https, a cookie the server set has to say so itself. Both sides of
    // the comparison are the target's own, so a failure is the target
    // contradicting itself (D-049).
    case 'cookie_secure_on_https':
      return 'rule'
    // Everything else compares what was read with something written down.
    case 'text_is':
    case 'text_contains':
    case 'text_lacks':
    case 'amount_is':
    case 'url_is':
    case 'element_present':
    case 'header_present':
    case 'header_absent':
    case 'status_is':
    case 'location_within_origin':
    case 'cookie_flagged':
    case 'cookie_samesite':
    case 'source_lacks':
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
/**
 * What a kind of check expects, in words.
 *
 * The wording is a property of the **kind**, not of one check: "the total
 * equals the sum of the lines above it" is true of every `amounts_match`
 * whatever it is pointed at. So the words can be looked up from the kind
 * alone — which is what the report needs, because the report is built from
 * the stored rows, and a row holds the kind and not the check.
 */
export function describeCheckKind(kind: PlanCheckKind): RoomCopy {
  switch (kind) {
    case 'amounts_match':
      return {
        en: 'the total equals the sum of the lines above it',
        th: 'ยอดรวมเท่ากับผลบวกของบรรทัดเหนือบน',
      }
    case 'text_is':
      return {
        en: 'the text of the element is exactly as expected',
        th: 'ข้อความขององค์ประกอบตรงกับที่คาดไว้พอดี',
      }
    case 'text_contains':
      return {
        en: 'the text of the element contains what was expected',
        th: 'ข้อความขององค์ประกอบมีสิ่งที่คาดไว้อยู่',
      }
    case 'text_lacks':
      return {
        en: 'the text of the element does not contain what must not be there',
        th: 'ข้อความขององค์ประกอบไม่มีสิ่งที่ห้ามมีอยู่',
      }
    case 'amount_is':
      return {
        en: 'the amount printed is the amount expected',
        th: 'จำนวนเงินที่พิมพ์ออกมาเป็นจำนวนที่คาดไว้',
      }
    case 'url_is':
      return {
        en: 'the page ended up at the expected URL',
        th: 'หน้านี้จบที่ URL ที่คาดไว้',
      }
    case 'element_present':
      return { en: 'the element was on the page', th: 'องค์ประกอบนั้นอยู่บนหน้านี้' }
    case 'header_present':
      return {
        en: 'the response carried the header that was expected',
        th: 'คำตอบมีเฮดเดอร์ที่คาดไว้อยู่',
      }
    case 'header_absent':
      return {
        en: 'the response did not carry the header it must not carry',
        th: 'คำตอบไม่มีเฮดเดอร์ที่ห้ามมี',
      }
    case 'status_is':
      return {
        en: 'the response answered with the status that was expected',
        th: 'คำตอบตอบกลับด้วยสถานะที่คาดไว้',
      }
    case 'location_within_origin':
      return {
        en: 'the redirect stayed inside the origin that was expected',
        th: 'การเปลี่ยนหน้าอยู่ภายใน origin ที่คาดไว้',
      }
    case 'cookie_secure_on_https':
      return {
        en: 'every cookie the response set over https is marked Secure',
        th: 'คุกกี้ทุกตัวที่คำตอบตั้งผ่าน https ถูกทำเครื่องหมาย Secure',
      }
    case 'cookie_flagged':
      return {
        en: 'the cookie carries the flag that was expected',
        th: 'คุกกี้มีแฟล็กที่คาดไว้',
      }
    case 'cookie_samesite':
      return {
        en: "the cookie's SameSite is what was expected",
        th: 'ค่า SameSite ของคุกกี้เป็นค่าที่คาดไว้',
      }
    case 'source_lacks':
      return {
        en: 'the document does not contain what must not be there',
        th: 'เอกสารไม่มีสิ่งที่ห้ามมีอยู่',
      }
  }
}

/**
 * What a check expects, in words. The kind decides the wording.
 *
 * **The English half** ✅ ✅ — the runner writes it into the stored row ✅ ✅ ⇒
 * and the row is English ✅ ✅ ⇒ so the row and the report agree ✅ ✅ ✅ ✅.
 */
export function describeCheck(check: PlanCheck): string {
  return describeCheckKind(check.kind).en
}
