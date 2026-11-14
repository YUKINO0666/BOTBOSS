import { z } from 'zod'

import type { ActionType } from '@/domain/actions/action-schema'
import { DifficultySchema } from '@/domain/missions/mission'
import { CHECK_NEEDS, PLAN_CHECK_KINDS, type PlanCheckKind } from '@/domain/verification/checks'
import { AppKindNameSchema, hasSurface } from '@/domain/rogue/app-kinds'
import { PageNameSchema } from '@/domain/rogue/app-kind'
import {
  BOOKING_ID,
  BOOKING_SCENARIO_SHAPES,
  type BookingScenarioShape,
} from '@/domain/rogue/apps/booking'
import {
  BOARD_ID,
  BOARD_SCENARIO_SHAPES,
  type BoardScenarioShape,
} from '@/domain/rogue/apps/task-board'
import {
  HELPDESK_ID,
  HELPDESK_SCENARIO_SHAPES,
  type HelpdeskScenarioShape,
} from '@/domain/rogue/apps/helpdesk'
import {
  LEDGER_ID,
  LEDGER_SCENARIO_SHAPES,
  type LedgerScenarioShape,
} from '@/domain/rogue/apps/ledger'
import {
  SHOP_ID,
  SHOP_SCENARIO_SHAPES,
  type ShopScenarioShape,
} from '@/domain/rogue/apps/shop'
import type { FaultBrief } from '@/domain/rogue/level-brief'
import { appOf } from '@/domain/rogue/level-app'
import { diagnosticTokens } from '@/domain/rogue/wording'

/**
 * The **fault grammar** — the vocabulary a boss is written in (D-072 §2).
 *
 * ## What a boss is
 *
 * A boss is a **family** plus a **variant**, drawn from the catalogue below.
 * The catalogue is written down in advance, and every family declares, always
 * and by construction:
 *
 * 1. the property a correct shop **guarantees** — the public face;
 * 2. what the broken shop does — the private face;
 * 3. the **kind of check that judges it**, and the step that kind needs;
 * 4. its area and its difficulty;
 * 5. its variants — a closed list.
 *
 * ## Why "AI invents the bug" is not in here
 *
 * A finding has to come back as a **verdict**, and a verdict comes from a
 * check — one of sixteen kinds, each a deterministic comparison with no model
 * in the loop. The strength of a check is a property of its **kind**, looked
 * up in code (D-041), so a plan cannot promote its own guess into a confirmed
 * bug. A boss that no check can catch produces a run that comes back
 * `inconclusive` — every time — which is the honest answer to "we could not
 * look" and a terrible game.
 *
 * So the model **composes** the boss out of this grammar; it does not invent
 * the fault. A family whose judge cannot answer is not in the catalogue, and a
 * variant whose scenario cannot make the fault visible is not in the family.
 *
 * ## The guarantee that makes this safe is an enumeration, not a promise
 *
 * The grammar is finite, so it can be **counted**. Every instance it can
 * produce is put through the check it declares, against the real shop, with
 * the fault on and with the fault off: **on → the check fails; off → the check
 * passes.** That is rule 9 (D-047's method) applied to a *generator* rather
 * than to a list of hand-written defects — and it is a stronger statement than
 * the seeded defects have today, because today each defect is proved one at a
 * time and a defect nobody thought of is proved not at all.
 *
 * ## Where the answer key lives
 *
 * This module holds the **private** face: the symptom, and the family's id.
 * It is server-side, and two guards keep it there — the public brief is built
 * from six named fields and nothing else, and no client component may import
 * this module or name its vocabulary (see `tests/unit/rogue-fault-grammar.test.ts`).
 *
 * The catalogue does **not** import `demo/defects.mjs`: the arena's source
 * must not be able to read the shop's registry (the guard
 * `the answer key is not reachable from the arena`). So the catalogue states
 * the same facts in its own words, and a unit test compares the two **in both
 * directions** — so neither can drift without the suite going red.
 */

/**
 * What a check has to be able to say about a fault.
 *
 * The kind alone is not enough: `element_present` says *"the element the step
 * named was on the page"*, which is a different statement from *"the element
 * the step named must not have been on the page"* — and there is **no** kind
 * for the second. So a family declares the **sense** it needs as well as the
 * kind, and the table below says which kinds can express which senses. A
 * family whose pair is not in the table is refused by the schema, so a fault
 * that no check can judge cannot be written down.
 *
 * The table is what makes "every boss is judgeable" a property of the
 * catalogue rather than a hope about it.
 */
export const JUDGE_SENSES = [
  'must_be_there',
  'must_say',
  'must_not_say',
  'must_equal',
  'must_add_up',
] as const

export type JudgeSense = (typeof JUDGE_SENSES)[number]

/** Which check kinds can express which sense. Exhaustive by construction. */
export const JUDGE_SENSE_KINDS: Record<JudgeSense, readonly PlanCheckKind[]> = {
  // "The refusal notice has to be on the page" — a fault that makes a
  // required element disappear.
  must_be_there: ['element_present'],
  // "The page has to say this" — a fault that makes a required text vanish.
  must_say: ['text_contains'],
  // "The page must not say this" — a fault that makes a forbidden text appear.
  must_not_say: ['text_lacks'],
  // "This has to be exactly that" — a fault that makes a number or a word
  // wrong.
  must_equal: ['text_is', 'amount_is', 'url_is'],
  // "The total has to be the sum of the lines above it" — the one relation
  // between the target's own numbers, and the only **rule** the price
  // catalogue has (D-041).
  must_add_up: ['amounts_match'],
}

/**
 * The shape of a scenario — what the run does, in terms the level's own
 * numbers can be fitted to.
 *
 * A shape is not a basket. The **level** supplies the products, the prices
 * and the stock (D-072 §3); the shape says what the scenario has to *be* for
 * the fault to show at all. `single-light-item` is one cheap thing in the
 * basket; `threshold-crossing` is a basket that only clears the free-shipping
 * threshold **before** the discount is applied. A level whose catalogue cannot
 * carry the shape is refused when the level is built, not after a run has
 * found nothing.
 *
 * The list is closed for the same reason the pages are: a scenario the app has
 * never been asked to perform is a scenario nobody can prove.
 *
 * The shapes are the **fault** catalogue's, not the app's, so they stay in
 * this module — the private face. But they are **per app** (D-085): a task
 * board has no basket, so it has no `single-light-item` either, and a family
 * may not use a shape its app does not have.
 */
/**
 * The shapes each app performs.
 *
 * The lists are the **apps' own** — a task board has no basket, so it has no
 * `single-light-item` either, and a family may not use a shape its app does
 * not have (D-085). So each app kind holds its own closed list, and this
 * module reads them from there rather than keeping a second list beside them:
 * two lists would drift, and the drift would be a family performing a
 * scenario its app never heard of.
 *
 * The table is what a family's shape is checked against.
 */
const SHAPES_BY_APP: Readonly<Record<string, readonly string[]>> = {
  [SHOP_ID]: SHOP_SCENARIO_SHAPES,
  [BOARD_ID]: BOARD_SCENARIO_SHAPES,
  [BOOKING_ID]: BOOKING_SCENARIO_SHAPES,
  [HELPDESK_ID]: HELPDESK_SCENARIO_SHAPES,
  [LEDGER_ID]: LEDGER_SCENARIO_SHAPES,
}

/**
 * The shape of a scenario — one of the shapes some app performs.
 *
 * The union of the five apps' shapes, so a level that names a shape is naming
 * one the catalogue knows.
 */
export type ScenarioShape =
  | ShopScenarioShape
  | BoardScenarioShape
  | BookingScenarioShape
  | HelpdeskScenarioShape
  | LedgerScenarioShape

/**
 * The shape names, re-exported for the callers that used to read them here.
 *
 * The **lists** moved to the app kinds (M9-T8) — a shape belongs to the app
 * that performs it — and these re-exports keep the old names working for the
 * callers that only want to say "the shop's shapes".
 */
export {
  BOARD_SCENARIO_SHAPES,
  BOOKING_SCENARIO_SHAPES,
  HELPDESK_SCENARIO_SHAPES,
  LEDGER_SCENARIO_SHAPES,
  SHOP_SCENARIO_SHAPES,
}

/** The shape of a scenario's name. */
const ScenarioShapeSchema = z.string().min(1).max(60)

/** One way of performing a family's fault. */
export const FaultVariantSchema = z
  .object({
    /** The variant's name. Closed list, one per family. */
    id: z.string().min(1).max(60),
    /** What the scenario does, in a sentence. */
    note: z.string().min(1).max(300),
    noteTh: z.string().min(1).max(300),
    /** The shape of the scenario the level's numbers have to carry. */
    shape: ScenarioShapeSchema,
    /**
     * The pages the scenario walks, in the order it first walks them.
     *
     * Each page appears **once**: a route says which pages the run walks
     * and in what order, and the repetition (adding the same thing five times)
     * belongs to the plan, not to the route. The route is also what the run's
     * allowlist is built from (M9-T5), and an allowlist wants a set.
     */
    route: z.array(PageNameSchema).min(1),
  })
  .strict()

export type FaultVariant = z.infer<typeof FaultVariantSchema>

/** How a family is judged: the check kind, and what that kind has to say. */
export const FaultJudgeSchema = z
  .object({
    kind: z.enum(PLAN_CHECK_KINDS),
    sense: z.enum(JUDGE_SENSES),
  })
  .strict()

export type FaultJudge = z.infer<typeof FaultJudgeSchema>

/**
 * One family of faults.
 *
 * The whole family is **private**. The public face is built from six of these
 * fields by `publicBrief()` and nothing else — see `level-brief.ts`.
 */
export const FaultFamilySchema = z
  .object({
    /**
     * The family's id — the shop's own defect id.
     *
     * **Private.** It names the fault, so it never leaves the server: not to
     * the client, not to a model's prompt, not to the plan a person confirms.
     */
    id: z.string().min(1).max(80),
    /** The family's public code — what a model's answer and a record name. */
    code: z.string().min(1).max(40),
    /**
     * The app this family is a fault **of** (D-085).
     *
     * A fault belongs to a project: the shop's faults are the shop's, and a
     * task board's faults are the board's. So the family says which app it
     * belongs to, and everything else about it — the pages it walks, the area
     * it lives in, the scenarios it can perform — is checked against **that**
     * app.
     */
    app: AppKindNameSchema,
    /** Where the fault lives — one of the app's own areas. */
    area: z.string().min(1).max(40),
    difficulty: DifficultySchema,
    /** The boss's **name** — a name, not a description. */
    titleEn: z.string().min(1).max(120),
    titleTh: z.string().min(1).max(120),
    /**
     * The property a correct shop keeps.
     *
     * **Public.** This is the objective the player is set and the promise the
     * plan's check is built from.
     */
    guaranteeEn: z.string().min(1).max(400),
    guaranteeTh: z.string().min(1).max(400),
    /** What the broken shop does. **Private.** */
    symptomEn: z.string().min(1).max(600),
    symptomTh: z.string().min(1).max(600),
    /** The check kind that judges this family, and what it has to say. */
    judge: FaultJudgeSchema,
    /**
     * The pages a run must reach for this family to be judgeable.
     *
     * This is what **every** scenario of the family needs — the pages the
     * judge reads, together with the pages the scenario has to walk for the
     * fault to be visible at all. It is *not* the union of the variants'
     * routes: a variant may walk more (the price family has a variant that
     * opens the promo box), and the rule is that every variant's route
     * **contains** these pages, never fewer.
     *
     * So `needs` is the family's common requirement, and the variants' routes
     * are the scenarios that satisfy it — which is what lets a level's route
     * be checked against the family with `canJudge()`.
     */
    needs: z.array(PageNameSchema),
    /** Whether the family may be a boss at all. */
    offered: z.boolean(),
    /** Why it may not — required when it may not, and refused when it may. */
    notOfferedBecause: z.string().min(1).max(400).optional(),
    /** The closed list of variants. */
    variants: z.array(FaultVariantSchema),
  })
  .strict()
  .superRefine((family, ctx) => {
    if (family.offered && family.notOfferedBecause !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['notOfferedBecause'],
        message: 'a family that is offered does not carry a reason for not being offered',
      })
    }
    if (!family.offered && family.notOfferedBecause === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['notOfferedBecause'],
        message: 'a family that is not offered must say why',
      })
    }

    // **The app.** Everything else about the family — the pages it walks, the
    // area it lives in, the scenarios it performs — belongs to the app it is a
    // fault **of** (D-085). So the app is looked up once here and every one of
    // those is checked against it: a family that walks a page the app does not
    // have, that is filed under an area the app does not have, or that
    // performs a scenario the app has never heard of, is refused.
    //
    // These are the checks that make "the app is a parameter" more than a
    // word: a shop's fault cannot be pasted onto a task board.
    // The app's name was narrowed when the family was parsed, so it is one
    // the catalogue holds — and an app nobody knows was refused there, with
    // the catalogue's own reason.
    const kind = appOf(family.app)
    const shapes = SHAPES_BY_APP[kind.id] ?? []

    if (!kind.areas.includes(family.area)) {
      ctx.addIssue({
        code: 'custom',
        path: ['area'],
        message: `"${family.area}" is not an area the ${kind.id} has`,
      })
    }

    for (const page of family.needs) {
      if (!hasSurface(kind, page)) {
        ctx.addIssue({
          code: 'custom',
          path: ['needs'],
          message: `"${page}" is not a kind of page the ${kind.id} has`,
        })
      }
    }

    for (const variant of family.variants) {
      for (const page of variant.route) {
        if (!hasSurface(kind, page)) {
          ctx.addIssue({
            code: 'custom',
            path: ['variants'],
            message: `the route of "${variant.id}" walks "${page}", which is not a kind of page the ${kind.id} has`,
          })
        }
      }
      if (!shapes.includes(variant.shape)) {
        ctx.addIssue({
          code: 'custom',
          path: ['variants'],
          message: `"${variant.shape}" is not a scenario the ${kind.id} performs`,
        })
      }
    }

    // The judge has to be expressible: a sense no check kind can say is a
    // family no check can judge, which is exactly what this catalogue
    // exists to make impossible.
    const supported = JUDGE_SENSE_KINDS[family.judge.sense]
    if (!supported.includes(family.judge.kind)) {
      ctx.addIssue({
        code: 'custom',
        path: ['judge', 'kind'],
        message: `the check kind "${family.judge.kind}" cannot express "${family.judge.sense}"`,
      })
    }

    // The needs and the routes have to agree: **every** scenario of the
    // family has to reach every page the family needs. A variant that does
    // not is a scenario that could never be judged, and a needed page no
    // variant reaches is a page the family does not really need.
    for (const page of family.needs) {
      if (family.variants.length > 0 && !family.variants.every((variant) => variant.route.includes(page))) {
        ctx.addIssue({
          code: 'custom',
          path: ['needs'],
          message: `the family needs "${page}", which not every variant's route reaches`,
        })
      }
    }

    // A family that is offered has to need something: a family whose judge
    // reads no page could be judged anywhere, and the level's route would
    // say nothing about it.
    if (family.offered && family.needs.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['needs'],
        message: 'an offered family needs at least one page',
      })
    }

    // A route says which pages the run walks, in order; a page that appears
    // twice in one route is a repetition the plan should own.
    for (const variant of family.variants) {
      const seen = new Set<string>()
      for (const page of variant.route) {
        if (seen.has(page)) {
          ctx.addIssue({
            code: 'custom',
            path: ['variants'],
            message: `the route of "${variant.id}" walks "${page}" twice`,
          })
        }
        seen.add(page)
      }
    }

    // A family that is not offered is not a boss at all, so it has no
    // scenarios to perform.
    if (!family.offered && family.variants.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants'],
        message: 'a family that is not offered carries no variants',
      })
    }
  })

export type FaultFamily = z.infer<typeof FaultFamilySchema>

/**
 * The catalogue.
 *
 * Every family states the same fields as the shop's registry, so the two can
 * be compared — and the comparison runs **in both directions** in
 * `tests/unit/rogue-fault-grammar.test.ts`.
 */
const RAW_FAMILIES = [
  {
    id: 'cart-total-omits-shipping',
    code: 'BOSS-01',
    app: 'shop',
    area: 'pricing',
    difficulty: 'easy',
    titleEn: 'The Missing Postage',
    titleTh: 'ค่าจัดส่งที่หายไป',
    guaranteeEn: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',
    guaranteeTh: 'ยอดรวมต้องเท่ากับยอดรวมสินค้า ลบส่วนลด บวกค่าจัดส่ง แล้วบวกภาษีมูลค่าเพิ่ม',
    symptomEn: 'The shipping line is displayed, but the total ignores it.',
    symptomTh: 'บรรทัดค่าจัดส่งยังแสดงอยู่ แต่ยอดรวมไม่เอาค่าจัดส่งไปคิด',
    judge: { kind: 'amounts_match', sense: 'must_add_up' },
    needs: ['home', 'basket'],
    offered: true,
    variants: [
      {
        id: 'one-light-item',
        note: 'One light item in the basket. The shipping line is charged, so the total has to include it.',
        noteTh: 'สินค้าชิ้นเล็กหนึ่งชิ้นในตะกร้า มีค่าจัดส่ง ยอดรวมจึงต้องรวมไว้ด้วย',
        shape: 'single-light-item',
        route: ['home', 'basket'],
      },
      {
        id: 'one-heavy-item',
        note: 'One heavy item in the basket. The shipping line is charged, so the total has to include it.',
        noteTh: 'สินค้าชิ้นใหญ่หนึ่งชิ้นในตะกร้า มีค่าจัดส่ง ยอดรวมจึงต้องรวมไว้ด้วย',
        shape: 'single-heavy-item',
        route: ['home', 'basket'],
      },
      {
        id: 'one-item-with-promo',
        note: 'One light item with a promo code. The discount does not touch the shipping, so the total still has to include it.',
        noteTh: 'สินค้าชิ้นเล็กหนึ่งชิ้นพร้อมโค้ดส่วนลด ส่วนลดไม่เกี่ยวกับค่าจัดส่ง ยอดรวมจึงยังต้องรวมค่าจัดส่งไว้ด้วย',
        shape: 'single-item-with-promo',
        route: ['home', 'basket', 'promo'],
      },
    ],
  },
  {
    id: 'vat-includes-shipping',
    code: 'BOSS-02',
    app: 'shop',
    area: 'pricing',
    difficulty: 'medium',
    titleEn: 'The Collector',
    titleTh: 'นักเก็บภาษี',
    guaranteeEn: 'VAT is 7% of the goods total. Shipping is charged outside VAT.',
    guaranteeTh: 'ภาษีมูลค่าเพิ่มคิด 7% ของยอดสินค้า ส่วนค่าจัดส่งคิดอยู่นอกภาษี',
    symptomEn: 'VAT is 7% of goods plus shipping, so the tax line is larger than it should be.',
    symptomTh: 'ภาษีมูลค่าเพิ่มคิด 7% ของยอดสินค้ารวมค่าจัดส่ง บรรทัดภาษีจึงใหญกว่าที่ควรเป็น',
    judge: { kind: 'amount_is', sense: 'must_equal' },
    needs: ['home', 'basket'],
    offered: true,
    variants: [
      {
        id: 'one-light-item',
        note: 'One light item. The shipping is charged, so the tax line has to say what it is a share of.',
        noteTh: 'สินค้าชิ้นเล็กหนึ่งชิ้น มีค่าจัดส่ง บรรทัดภาษีจึงต้องบอกได้ว่าคิดจากอะไร',
        shape: 'single-light-item',
        route: ['home', 'basket'],
      },
      {
        id: 'one-heavy-item',
        note: 'One heavy item. The shipping is charged, so the tax line has to say what it is a share of.',
        noteTh: 'สินค้าชิ้นใหญ่หนึ่งชิ้น มีค่าจัดส่ง บรรทัดภาษีจึงต้องบอกได้ว่าคิดจากอะไร',
        shape: 'single-heavy-item',
        route: ['home', 'basket'],
      },
    ],
  },
  {
    id: 'free-shipping-uses-pre-discount-subtotal',
    code: 'BOSS-03',
    app: 'shop',
    area: 'pricing',
    difficulty: 'hard',
    titleEn: 'The Generous Courier',
    titleTh: 'ผู้มีสงฺฺทาน',
    guaranteeEn: 'The free-shipping threshold is checked against the amount actually owed for goods.',
    guaranteeTh: 'เกณฑ์ส่งฟรีต้องเทียบกับยอดที่ต้องจ่ายจริงสำหรับสินค้า',
    symptomEn:
      'The threshold is tested against the pre-discount subtotal, so a discount that drops the goods total below the threshold still gets free shipping.',
    symptomTh:
      'เกณฑ์ถูกเทียบกับยอดก่อนหักส่วนลด ส่วนลดที่ทำให้ยอดสินค้าต่ำกว่าเกณฑ์จึงยังได้ส่งฟรี',
    judge: { kind: 'amount_is', sense: 'must_equal' },
    needs: ['home', 'basket'],
    offered: true,
    variants: [
      {
        id: 'threshold-crossing',
        note: 'A basket that only clears the free-shipping threshold before the discount is applied.',
        noteTh: 'ตะกร้าที่ข้ามเกณฑ์ส่งฟรีได้เฉพาะก่อนหักส่วนลด',
        shape: 'threshold-crossing',
        route: ['home', 'basket', 'promo'],
      },
    ],
  },
  {
    id: 'quantity-zero-keeps-line',
    code: 'BOSS-04',
    app: 'shop',
    area: 'cart',
    difficulty: 'medium',
    titleEn: 'The Empty Place Setting',
    titleTh: 'ที่วางที่ยังไม่เก็บ',
    guaranteeEn: 'Setting a quantity to zero removes the line, or is rejected.',
    guaranteeTh: 'การตั้งจำนวนเป็นศูนย์ต้องทำให้รายการนั้นหายไป หรือถูกปฏิเสธ',
    symptomEn:
      'The line survives at quantity zero, so the basket still carries a ฿50 shipping charge for goods that are worth nothing.',
    symptomTh:
      'รายการยังค้างอยู่ที่จำนวนศูนย์ ตะกร้าจึงยังถูกคิดค่าจัดส่ง ฿50 สำหรับสินค้าที่ไม่มีมูลค่า',
    judge: { kind: 'amount_is', sense: 'must_equal' },
    needs: [],
    offered: false,
    notOfferedBecause:
      'The quantity input carries min="1", so the browser refuses to submit a zero and a run cannot reach the fault through the shop’s own pages (D-023 rule 3). It is reachable over HTTP, but a player following the objective cannot get there.',
    variants: [],
  },
  {
    id: 'checkout-leaves-cart-intact',
    code: 'BOSS-05',
    app: 'shop',
    area: 'checkout',
    difficulty: 'hard',
    titleEn: 'The Second Guest',
    titleTh: 'ลูกค้าคนที่สอง',
    guaranteeEn: 'A placed order empties the cart, so it cannot be submitted twice by accident.',
    guaranteeTh: 'คำสั่งซื้อที่สำเร็จต้องทำให้ตะกร้าว่าง เพื่อไม่ให้ถูกส่งซ้ำโดยไม่ตั้งใจ',
    symptomEn: 'The order is placed and the cart still holds the same items, ready to be charged again.',
    symptomTh: 'คำสั่งซื้อถูกวางแล้ว แต่ตะกร้ายังมีของเดิม พร้อมถูกเรียกเก็บอีกครั้ง',
    judge: { kind: 'amount_is', sense: 'must_equal' },
    needs: ['home', 'account', 'basket', 'checkout', 'orders'],
    offered: true,
    variants: [
      {
        id: 'buy-then-look',
        note: 'Buy what is in the basket, then look at the basket again without adding anything.',
        noteTh: 'ซื้อสินค้าในตะกร้า แล้วดูตะกร้าอีกครั้งโดยไม่เพิ่มอะไร',
        shape: 'buy-then-look',
        route: ['home', 'account', 'basket', 'checkout', 'orders'],
      },
    ],
  },
  {
    id: 'double-submit-creates-two-orders',
    code: 'BOSS-06',
    app: 'shop',
    area: 'checkout',
    difficulty: 'medium',
    titleEn: 'The Echo',
    titleTh: 'เสียงสะท้อน',
    guaranteeEn: 'A repeated submit is rejected or de-duplicated, so one basket yields one order.',
    guaranteeTh: 'การกดส่งซ้ำต้องถูกปฏิเสธหรือถูกรวมเป็นคำเดียว ตะกร้าหนึ่งจึงได้คำสั่งซื้อหนึ่ง',
    symptomEn: 'Each submit creates another order for the same basket.',
    symptomTh: 'ทุกครั้งที่กดส่ง จะมีคำสั่งซื้ออีกคำสั่งจากตะกร้าเดิม',
    judge: { kind: 'amount_is', sense: 'must_equal' },
    needs: [],
    offered: false,
    notOfferedBecause:
      'Two reasons, and both are the fault’s. It masks checkout-leaves-cart-intact (D-022), so the two cannot be told apart; and the property that judges it — one basket yields exactly one order — is a count, and no check kind can express a count.',
    variants: [],
  },
  {
    id: 'search-stale-after-add',
    code: 'BOSS-07',
    app: 'shop',
    area: 'search',
    difficulty: 'medium',
    titleEn: 'The Old Catalogue',
    titleTh: 'แคตตาล็อกเก่า',
    guaranteeEn: 'Search reflects the current catalogue on every request.',
    guaranteeTh: 'ผลการค้นหาต้องสะท้อนแคตตาล็อกปัจจุบันทุกครั้งที่ค้น',
    symptomEn: 'Search results are cached and keep serving the previous result set.',
    symptomTh: 'ผลการค้นหาถูกเก็บไว้ และยังเสิร์ชุดผลลัพธ์เดิมอยู่',
    judge: { kind: 'text_lacks', sense: 'must_not_say' },
    needs: ['account', 'search', 'basket', 'checkout', 'orders'],
    offered: true,
    variants: [
      {
        id: 'sell-out-then-search',
        note: 'Search for a thing, buy every one the shop has, then search for it again.',
        noteTh: 'ค้นหาสินค้าชิ้นหนึ่ง ซื้อจนหมด จากนั้นค้นหาอีกครั้ง',
        shape: 'sell-out-then-search',
        route: ['account', 'search', 'basket', 'checkout', 'orders'],
      },
    ],
  },
  {
    id: 'oversell-ignores-stock',
    code: 'BOSS-08',
    app: 'shop',
    area: 'inventory',
    difficulty: 'medium',
    titleEn: 'The Endless Shelf',
    titleTh: 'ชั้นวางที่ไม่มีวันสิ้นสุด',
    guaranteeEn: 'The cart refuses a quantity above the remaining stock.',
    guaranteeTh: 'ตะกร้าต้องปฏิเสธจำนวนที่เกินกว่าสต็อกที่เหลือ',
    symptomEn: 'The cart accepts it, and stock is driven negative by the resulting order.',
    symptomTh: 'ตะกร้ารับทั้งที่เกินไป สต็อกจึงติดลบจากคำสั่งซื้อที่เกิดขึ้น',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['home', 'basket'],
    offered: true,
    variants: [
      {
        id: 'one-more-than-stock',
        note: 'Ask for one more than the shop says it has, and see whether the shop refuses.',
        noteTh: 'ขอมากกว่าที่ร้านบอกว่ามีหนึ่งชิ้น แล้วดูว่าร้านปฏิเสธหรือไม่',
        shape: 'one-more-than-stock',
        route: ['home', 'basket'],
      },
    ],
  },
  {
    id: 'remove-buttons-share-accessible-name',
    code: 'BOSS-09',
    app: 'shop',
    area: 'a11y',
    difficulty: 'hard',
    titleEn: 'The Nameless Doorman',
    titleTh: 'ยามหน้าที่ไม่มีชื่อ',
    guaranteeEn:
      'Each control is distinguishable — by visible text or an accessible name including the product.',
    guaranteeTh:
      'ปุ่มแต่ละปุ่มต้องแยกออกจากกันได้ ด้วยข้อความที่เห็น หรือชื่อที่โปรแกรมอ่านออกซึ่งระบุสินค้า',
    symptomEn:
      'Every row offers a button labelled only "Remove", so acting by label hits the wrong row. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.',
    symptomTh:
      'ทุกแถวมีปุ่มที่เขียนว่า "Remove" เหมือนกันหมด การกดตามชื่อจึงไปถูกแถว ข้อความบนปุ่มเหมือนเดิมทั้งสองแบบ สิ่งที่หายไปคือชื่อที่โปรแกรมอ่านออก',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['home', 'basket'],
    offered: true,
    variants: [
      {
        id: 'three-different-items',
        note: 'Three different products in the basket, then ask for one of them by the name its control announces.',
        noteTh: 'สินค้าสามชนิดในตะกร้า แล้วขอชิ้นหนึ่งด้วยชื่อที่ปุ่มของมันประกาศ',
        shape: 'three-different-items',
        route: ['home', 'basket'],
      },
    ],
  },
  {
    id: 'signup-accepts-invalid-email',
    code: 'BOSS-10',
    app: 'shop',
    area: 'auth',
    difficulty: 'easy',
    titleEn: 'The Open Gate',
    titleTh: 'ประตูที่เปิดกว้าง',
    guaranteeEn: 'Signup rejects an address that is not a valid email and says why.',
    guaranteeTh: 'การสมัครสมาชิกต้องปฏิเสธที่อยู่อีเมล์ที่ไม่ถูกต้อง และบอกเหตุผล',
    symptomEn: 'Signup succeeds and the account is created anyway.',
    symptomTh: 'การสมัครสำเร็จ และบัญชีถูกสร้างขึ้นมาอยู่ดี',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['home', 'account'],
    offered: true,
    variants: [
      {
        id: 'malformed-address',
        note: 'Sign up with an address that is not an address, and see whether the shop says why.',
        noteTh: 'สมัครด้วยที่อยู่ที่ไม่ใช่อีเมล์ แล้วดูว่าร้านบอกเหตุผลหรือไม่',
        shape: 'malformed-address',
        route: ['home', 'account'],
      },
    ],
  },
  {
    id: 'login-accepts-wrong-password',
    code: 'BOSS-11',
    app: 'shop',
    area: 'auth',
    difficulty: 'easy',
    titleEn: 'The Welcome Mat',
    titleTh: 'พรมต้อนรับ',
    guaranteeEn: 'A wrong password is refused and no session is issued.',
    guaranteeTh: 'รหัสผ่านที่ผิดต้องถูกปฏิเสธ และต้องไม่มีเซสชันถูกออก',
    symptomEn: 'Any password is accepted for a known email address, and the user is signed in.',
    symptomTh: 'รหัสผ่านใด ๆ ก็ผ่านสำหรับอีเมล์ที่มีอยู่ และผู้ใช้ถูกเข้าสู่ระบบ',
    judge: { kind: 'text_lacks', sense: 'must_not_say' },
    needs: ['home', 'account'],
    offered: true,
    variants: [
      {
        id: 'wrong-password',
        note: 'Sign in to an account with a password that is not its password.',
        noteTh: 'เข้าสู่ระบบบัญชีด้วยรหัสผ่านที่ไม่ใช่รหัสผ่านของมัน',
        shape: 'wrong-password',
        route: ['home', 'account'],
      },
    ],
  },
  {
    id: 'duplicate-email-overwrites-account',
    code: 'BOSS-12',
    app: 'shop',
    area: 'auth',
    difficulty: 'medium',
    titleEn: 'The Eraser',
    titleTh: 'ยางลบ',
    guaranteeEn: 'Signup is refused for an address that already has an account, leaving it untouched.',
    guaranteeTh:
      'การสมัครด้วยที่อยู่ที่มีบัญชีอยู่แล้วต้องถูกปฏิเสธ โดยบัญชีเดิมต้องไม่ถูกแก้ไข',
    symptomEn: 'The existing account is replaced, and the original password no longer works.',
    symptomTh: 'บัญชีเดิมถูกแทนที่ รหัสผ่านเดิมจึงใช้ไม่ได้อีกต่อไป',
    judge: { kind: 'text_contains', sense: 'must_say' },
    needs: ['home', 'account'],
    offered: true,
    variants: [
      {
        id: 'same-address-twice',
        note: 'Sign up with an address, then sign up with it again and a different password.',
        noteTh: 'สมัครด้วยที่อยู่หนึ่ง แล้วสมัครด้วยที่อยู่เดิมอีกครั้งแต่รหัสผ่านต่างออกไป',
        shape: 'same-address-twice',
        route: ['home', 'account'],
      },
    ],
  },
  {
    id: 'signup-enumerates-existing-email',
    code: 'BOSS-13',
    app: 'shop',
    area: 'auth',
    difficulty: 'medium',
    titleEn: 'The Oracle',
    titleTh: 'ผู้พยากรณ์',
    guaranteeEn:
      'Signup gives the same answer whether or not the address is taken, so it cannot be used to enumerate accounts.',
    guaranteeTh:
      'การสมัครต้องตอบเหมือนกันไม่ว่าที่อยู่จะมีบัญชีอยู่แล้วหรือไม่ จึงจะใช้นับจำนวนบัญชีไม่ได้',
    symptomEn:
      'A taken address produces a message that names the problem; an unused one produces a different message.',
    symptomTh:
      'ที่อยู่ที่ถูกใช้แล้วได้ข้อความที่บอกปัญหาตรง ๆ ส่วนที่อยู่ที่ยังไม่มีได้ข้อความอีกแบบหนึ่ง',
    judge: { kind: 'text_lacks', sense: 'must_not_say' },
    needs: ['home', 'account'],
    offered: true,
    variants: [
      {
        id: 'known-address',
        note: 'Sign up with an address that already has an account, and with one that has not.',
        noteTh: 'สมัครด้วยที่อยู่ที่มีบัญชีอยู่แล้ว และด้วยที่อยู่ที่ยังไม่มี',
        shape: 'known-address',
        route: ['home', 'account'],
      },
    ],
  },
  {
    id: 'session-survives-logout',
    code: 'BOSS-14',
    app: 'shop',
    area: 'auth',
    difficulty: 'hard',
    titleEn: 'The Ghost',
    titleTh: 'วิญญาณ',
    guaranteeEn: 'Logging out ends the session on the server, so the old cookie value is worthless.',
    guaranteeTh: 'การออกจากระบบต้องยุติเซสชันที่ฝั่งเซิร์ฟเวอร์ ค่าคุกกี้เดิมจึงไม่มีค่าใช้',
    symptomEn: 'Logging out clears the cookie in the browser but leaves the session valid server-side.',
    symptomTh: 'การออกจากระบบล้างคุกกี้ในเบราว์เซอร์ แต่เซสชันยังใช้ได้ที่ฝั่งเซิร์ฟเวอร์',
    judge: { kind: 'amount_is', sense: 'must_equal' },
    needs: [],
    offered: false,
    notOfferedBecause:
      'The symptom is only visible to someone who kept a copy of the cookie and sends it again by hand — and a run may not replay a cookie (D-036). A browser drops the cookie on logout, so the run cannot see what the server still accepts.',
    variants: [],
  },

  // -- The task board (M9-T18, D-094) ----------------------------------------
  //
  // A board is not a shop: it has no pricing, no checkout and no sign-in, so
  // its faults are its own. The families below belong to the app named in
  // each of them, and the schema checks every one of them against **that**
  // app — its pages, its areas and its scenarios — so a shop's fault cannot be
  // pasted onto a board.

  {
    id: 'sprint-total-counts-finished-work',
    code: 'TB-01',
    app: 'task-board',
    area: 'estimates',
    difficulty: 'medium',
    titleEn: 'The Short Sprint',
    titleTh: 'สปรินต์ที่สั้นลง',
    guaranteeEn: "The sprint's total equals the sum of the story points of the tasks it lists.",
    guaranteeTh: 'ยอดรวมของสปรินต์ต้องเท่ากับผลรวมของแต้มของงานทุกงานที่สปรินต์แสดง',
    symptomEn: 'The total adds up only the tasks that are done, so the open work is left out of it.',
    symptomTh: 'ยอดรวมรวมเฉพาะงานที่เสร็จแล้ว งานที่ยังไม่เสร็จจึงไม่ถูกนับ',
    judge: { kind: 'amounts_match', sense: 'must_add_up' },
    needs: ['sprint'],
    offered: true,
    variants: [
      {
        id: 'sprint-with-pending-tasks',
        note: 'A sprint that still holds open work, and a total that leaves that work out.',
        noteTh: 'สปรินต์ที่ยังมีงานที่ไม่เสร็จ และยอดรวมที่ลืมงานนั้นไป',
        shape: 'sprint-with-open-work',
        route: ['board', 'sprint'],
      },
    ],
  },
  {
    id: 'done-filter-shows-open-tasks',
    code: 'TB-02',
    app: 'task-board',
    area: 'filters',
    difficulty: 'medium',
    titleEn: 'The Wide Done',
    titleTh: 'งานที่เสร็จที่กว้างเกินไป',
    guaranteeEn: 'The Done filter lists only the tasks that are done.',
    guaranteeTh: 'ตัวกรองของงานที่เสร็จแล้วต้องแสดงเฉพาะงานที่เสร็จแล้ว',
    symptomEn: 'The filtered list carries the open tasks as well as the done ones.',
    symptomTh: 'รายการที่กรองแล้วยังมีงานที่ยังไม่เสร็จอยู่ด้วย',
    judge: { kind: 'text_lacks', sense: 'must_not_say' },
    needs: ['filter'],
    offered: true,
    variants: [
      {
        id: 'filter-by-status',
        note: 'Filter the board by Done, and ask whether an open task is still on the page.',
        noteTh: 'กรองกระดานตามงานที่เสร็จแล้ว แล้วถามว่างานที่ยังไม่เสร็จยังอยู่บนหน้านั้นหรือไม่',
        shape: 'filter-by-status',
        route: ['board', 'filter'],
      },
    ],
  },
  {
    id: 'move-controls-share-accessible-name',
    code: 'TB-03',
    app: 'task-board',
    area: 'a11y',
    difficulty: 'hard',
    titleEn: 'The Anonymous Mover',
    titleTh: 'ผู้ย้ายงานที่ไม่บอกชื่อ',
    guaranteeEn: "Each card announces the task its move control moves.",
    guaranteeTh: 'แต่ละการ์ดต้องประกาศว่าปุ่มย้ายของมันย้ายงานใด',
    symptomEn:
      'Every card offers a move control labelled only "Move", so acting by name hits the wrong card. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.',
    symptomTh:
      'ทุกการ์ดมีปุ่มย้ายที่ประกาศเพียง "Move" การกดตามชื่อจึงไปถูกการ์ด ข้อความบนปุ่มเหมือนเดิมทั้งสองแบบ สิ่งที่หายไปคือชื่อที่โปรแกรมอ่านออก',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['board'],
    offered: true,
    variants: [
      {
        id: 'two-cards-on-the-board',
        note: 'Two different tasks on the board, then ask for one of them by the name its control announces.',
        noteTh: 'งานสองงานที่ต่างกันบนกระดาน แล้วของานหนึ่งด้วยชื่อที่ปุ่มของมันประกาศ',
        shape: 'two-cards-on-the-board',
        route: ['board'],
      },
    ],
  },
  {
    id: 'sprint-over-capacity-is-not-reported',
    code: 'TB-04',
    app: 'task-board',
    area: 'estimates',
    difficulty: 'easy',
    titleEn: 'The Silent Capacity',
    titleTh: 'ความจุที่ไม่พูด',
    guaranteeEn: 'The board says when a sprint is over its capacity.',
    guaranteeTh: 'กระดานต้องบอกเมื่อสปรินต์นั้นเกินความจุของมัน',
    symptomEn: 'The sprint is over its capacity and the board prints no notice about it.',
    symptomTh: 'สปรินต์นั้นเกินความจุของมัน และกระดานไม่พิมพ์ประกาศใดๆ เกี่ยวกับเรื่องนั้นเลย',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['sprint'],
    offered: true,
    variants: [
      {
        id: 'sprint-over-capacity',
        note: 'A sprint whose tasks are worth more than its capacity, and a board that says nothing.',
        noteTh: 'สปรินต์ที่งานของมันมีค่ามากกว่าความจุ และกระดานที่ไม่พูดอะไรเลย',
        shape: 'sprint-over-capacity',
        route: ['board', 'sprint'],
      },
    ],
  },

  // -- The booking desk (M9-T19) ---------------------------------------------
  //
  // A desk is not a shop and not a board: it has no basket, no sprint and no
  // sign-in, so its faults are its own. The families below belong to the app
  // named in each of them, and the schema checks every one of them against
  // **that** app — its pages, its areas and its scenarios — so a shop's fault
  // cannot be pasted onto a desk.
  //
  // One of the four is a **rule** — BK-01, the day's total against the prices
  // above it — so its failure is a `confirmed_failure`: the desk contradicts
  // **itself**. The other three are values, and a value's failure says
  // `suspected_defect` (D-041, D-045).

  {
    id: 'schedule-total-skips-the-last-booking',
    code: 'BK-01',
    app: 'booking',
    area: 'pricing',
    difficulty: 'medium',
    titleEn: 'The Unfinished Total',
    titleTh: 'ยอดรวมที่ยังไม่สมบูรณ์',
    guaranteeEn: "The day's total equals the sum of the prices of the bookings it lists.",
    guaranteeTh: 'ยอดรวมของวันต้องเท่ากับผลรวมของราคาของการจองทุกรายการที่วันนั้นแสดง',
    symptomEn: 'The total adds up every booking but the last one, so the day is short by one price.',
    symptomTh: 'ยอดรวมรวมทุกการจองยกเว้นรายการสุดท้าย วันจึงขาดไปหนึ่งราคา',
    judge: { kind: 'amounts_match', sense: 'must_add_up' },
    needs: ['schedule'],
    offered: true,
    variants: [
      {
        id: 'day-with-three-bookings',
        note: 'A day that holds three bookings, and a total that leaves the last one out.',
        noteTh: 'วันที่มีการจองสามรายการ และยอดรวมที่ลืมรายการสุดท้ายไป',
        shape: 'day-with-three-bookings',
        route: ['schedule'],
      },
    ],
  },
  {
    id: 'taken-slot-is-still-offered',
    code: 'BK-02',
    app: 'booking',
    area: 'availability',
    difficulty: 'medium',
    titleEn: 'The Returning Slot',
    titleTh: 'ช่วงเวลาที่กลับมา',
    guaranteeEn: 'A service offers only the slots that are still free.',
    guaranteeTh: 'บริการต้องเสนอเฉพาะช่วงเวลาที่ยังว่าง',
    symptomEn:
      'The service page offers the slots that have already been taken as well, so a booking can be made twice for the same time.',
    symptomTh:
      'หน้าของบริการยังเสนอช่วงเวลาที่ถูกจองไปแล้ว จึงจองเวลาเดียวกันได้สองครั้ง',
    judge: { kind: 'text_lacks', sense: 'must_not_say' },
    needs: ['service'],
    offered: true,
    variants: [
      {
        id: 'service-with-a-booked-slot',
        note: 'A service whose slot has been taken, and a page that offers it anyway.',
        noteTh: 'บริการที่มีช่วงเวลาถูกจองไปแล้ว และหน้าที่ยังเสนอเวลานั้นอยู่',
        shape: 'service-with-a-taken-slot',
        route: ['service'],
      },
    ],
  },
  {
    id: 'book-controls-share-accessible-name',
    code: 'BK-03',
    app: 'booking',
    area: 'a11y',
    difficulty: 'hard',
    titleEn: 'The Anonymous Booking',
    titleTh: 'ปุ่มจองที่ไม่บอกชื่อ',
    guaranteeEn: 'Each service announces the service its book control books.',
    guaranteeTh: 'แต่ละบริการต้องประกาศว่าปุ่มจองของมันจองบริการใด',
    symptomEn:
      'Every service offers a control labelled only "Book", so acting by name hits the wrong service. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.',
    symptomTh:
      'ทุกบริการมีปุ่มจองที่ประกาศเพียง "Book" การกดตามชื่อจึงไปถูกบริการ ข้อความบนปุ่มเหมือนเดิมทั้งสองแบบ สิ่งที่หายไปคือชื่อที่โปรแกรมอ่านออก',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['services'],
    offered: true,
    variants: [
      {
        id: 'two-services-on-offer',
        note: 'Two different services on offer, then ask for one of them by the name its control announces.',
        noteTh: 'บริการสองอย่างที่ต่างกัน แล้วขอบริการหนึ่งด้วยชื่อที่ปุ่มของมันประกาศ',
        shape: 'two-services-on-offer',
        route: ['services'],
      },
    ],
  },
  {
    id: 'over-the-limit-day-is-not-reported',
    code: 'BK-04',
    app: 'booking',
    area: 'availability',
    difficulty: 'easy',
    titleEn: 'The Silent Day',
    titleTh: 'วันที่ไม่พูด',
    guaranteeEn: 'The desk says when the day holds more bookings than it takes.',
    guaranteeTh: 'โต๊ะต้องบอกเมื่อวันนั้นมีการจองมากกว่าที่โต๊ะรับได้',
    symptomEn: 'The day is over the desk’s limit and the schedule prints no notice about it.',
    symptomTh: 'วันนั้นเกินจำนวนที่โต๊ะรับได้ และตารางจองไม่พิมพ์ประกาศใดๆ เกี่ยวกับเรื่องนั้นเลย',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['schedule'],
    offered: true,
    variants: [
      {
        id: 'more-bookings-than-it-takes',
        note: 'A day whose bookings are above the limit, and a desk that says nothing.',
        noteTh: 'วันที่มีการจองมากกว่าจำนวนที่โต๊ะรับได้ และโต๊ะที่ไม่พูดอะไรเลย',
        shape: 'day-over-the-limit',
        route: ['schedule'],
      },
    ],
  },

  // -- The helpdesk (M9-T19) -------------------------------------------------
  //
  // A helpdesk is not a shop, not a board and not a booking desk: it has no
  // basket, no sprint and no day of appointments, so its faults are its own.
  // The families below belong to the app named in each of them, and the schema
  // checks every one of them against **that** app — its pages, its areas and
  // its scenarios — so a shop's fault cannot be pasted onto a desk.
  //
  // One of the five is a **rule** — HD-01, the queue's total against the
  // groups above it — so its failure is a `confirmed_failure`: the desk
  // contradicts **itself**. The other four are values, and a value's failure
  // says `suspected_defect` (D-041, D-045).

  {
    id: 'queue-count-misses-the-last-group',
    code: 'HD-01',
    app: 'helpdesk',
    area: 'queue',
    difficulty: 'medium',
    titleEn: 'The Quiet Sum',
    titleTh: 'ยอดรวมที่เงียบ',
    guaranteeEn: "The queue's total count equals the counts of the groups above it.",
    guaranteeTh: 'ยอดรวมของคิวต้องเท่ากับผลรวมของจำนวนในกลุ่มทั้งหมดที่แสดงอยู่เหนือมัน',
    symptomEn:
      'The total leaves the last group out, so the queue is short by the tickets waiting in it.',
    symptomTh: 'ยอดรวมรวมทุกกลุ่มยกเว้นกลุ่มสุดท้าย คิวจึงขาดไปตามจำนวนใบงานที่รออยู่',
    judge: { kind: 'amounts_match', sense: 'must_add_up' },
    needs: ['queue'],
    offered: true,
    variants: [
      {
        id: 'queue-with-three-groups',
        note: 'A queue of three priority groups, and a total that leaves the last of them out.',
        noteTh: 'คิวที่มีกลุ่มความสำคัญสามกลุ่ม และยอดรวมที่ลืมกลุ่มสุดท้ายไป',
        shape: 'queue-with-three-groups',
        route: ['queue'],
      },
    ],
  },
  {
    id: 'a-closed-ticket-is-still-open',
    code: 'HD-02',
    app: 'helpdesk',
    area: 'status',
    difficulty: 'medium',
    titleEn: 'The Stubborn State',
    titleTh: 'สถานะที่ดื้อรั้น',
    guaranteeEn: 'A closed ticket is shown as closed.',
    guaranteeTh: 'ใบงานที่ปิดแล้วต้องแสดงว่าปิดแล้ว',
    symptomEn: 'A closed ticket is shown as if it were still open.',
    symptomTh: 'ใบงานที่ปิดแล้วถูกแสดงเหมือนยังเปิดอยู่',
    judge: { kind: 'text_lacks', sense: 'must_not_say' },
    needs: ['tickets'],
    offered: true,
    variants: [
      {
        id: 'a-closed-ticket-in-the-list',
        note: 'A list of tickets that holds one that was closed, and a state column that calls it open.',
        noteTh: 'รายการใบงานที่มีใบงานซึ่งปิดไปแล้ว และคอลัมน์สถานะที่เรียกมันว่าเปิด',
        shape: 'a-closed-ticket-in-the-list',
        route: ['tickets'],
      },
    ],
  },
  {
    id: 'the-ticket-page-does-not-say-who-handles-it',
    code: 'HD-03',
    app: 'helpdesk',
    area: 'ownership',
    difficulty: 'medium',
    titleEn: 'The Night Shift',
    titleTh: 'กะดึกกลางคืน',
    guaranteeEn: 'The ticket says who is handling it.',
    guaranteeTh: 'ใบงานต้องบอกว่าใครกำลังดูแลอยู่',
    symptomEn: "The ticket does not say who is handling it, so nobody can tell whose it is.",
    symptomTh: 'ใบงานไม่บอกว่าใครกำลังดูแลอยู่ จึงไม่มีใครบอกได้ว่าเป็นของใคร',
    judge: { kind: 'text_contains', sense: 'must_say' },
    needs: ['ticket'],
    offered: true,
    variants: [
      {
        id: 'one-ticket-with-an-assignee',
        note: 'One ticket that has someone handling it, and a page that does not say who.',
        noteTh: 'ใบงานหนึ่งใบที่มีคนดูแลอยู่ และหน้าที่ไม่บอกว่าเป็นใคร',
        shape: 'one-ticket-with-an-assignee',
        route: ['ticket'],
      },
    ],
  },
  {
    id: 'the-report-does-not-say-what-is-waiting',
    code: 'HD-04',
    app: 'helpdesk',
    area: 'reporting',
    difficulty: 'easy',
    titleEn: 'The Wordless Morning',
    titleTh: 'เช้าที่ไม่มีคำ',
    guaranteeEn: 'The report says how many tickets are still waiting.',
    guaranteeTh: 'รายงานต้องบอกว่ามีใบงานกี่ใบที่ยังรออยู่',
    symptomEn: 'The report leaves the waiting line out, so the day reads as if nothing were waiting.',
    symptomTh: 'รายงานตัดบรรทัดของงานที่รออยู่ออก วันจึงดูเหมือนไม่มีอะไรรออยู่',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['report'],
    offered: true,
    variants: [
      {
        id: 'a-report-with-waiting-tickets',
        note: "A day's report for a desk with waiting tickets, and a report that leaves the line out.",
        noteTh: 'รายงานประจำวันของโต๊ะที่ยังมีใบงานรออยู่ และรายงานที่ตัดบรรทัดนั้นออก',
        shape: 'a-day-with-waiting-tickets',
        route: ['report'],
      },
    ],
  },
  {
    id: 'the-queue-does-not-say-when-an-agent-is-over-the-limit',
    code: 'HD-05',
    app: 'helpdesk',
    area: 'queue',
    difficulty: 'easy',
    titleEn: 'The Silent Desk',
    titleTh: 'โต๊ะที่ไม่พูด',
    guaranteeEn: 'The queue says when an agent holds more open tickets than the limit.',
    guaranteeTh: 'คิวต้องบอกเมื่อพนักงานคนใดถือใบงานเปิดมากกว่าขีดจำกัด',
    symptomEn: 'The queue is over the limit and prints no notice about it.',
    symptomTh: 'คิวเกินขีดจำกัด แต่ไม่พิมพ์ประกาศใดๆ เกี่ยวกับเรื่องนี้เลย',
    judge: { kind: 'element_present', sense: 'must_be_there' },
    needs: ['queue'],
    offered: true,
    variants: [
      {
        id: 'an-agent-over-the-limit',
        note: 'A queue whose agent holds more open tickets than the desk takes, and a queue that says nothing.',
        noteTh:
          'คิวที่พนักงานคนหนึ่งถือใบงานเปิดมากกว่าที่โต๊ะรับได้ และคิวที่ไม่พูดอะไรเลย',
        shape: 'an-agent-over-the-limit',
        route: ['queue'],
      },
    ],
  },

  // -- The ledger (M9-T20) ---------------------------------------------------
  //
  // The ledger is the **fifth** app kind and the first that is not a website:
  // it is a **program**, reached through a terminal. So its faults are its
  // own — no basket, no sprint, no day of appointments and no queue of
  // tickets — and every one of them is about what the program **printed**.
  //
  // One of the four is a **rule** — LG-01, the total of a statement against
  // the entries printed above it — so its failure is a `confirmed_failure`:
  // the program contradicts **itself**. The other three are values, and a
  // value's failure says `suspected_defect` (D-041, D-045).
  //
  // All four are judged on the **one** page the ledger has, and that page is
  // reached the way the tester reaches it: a `fill` into the prompt and a
  // `click` on **Run**. The permitted action set is not widened (spec §9 rule
  // 4) — the terminal is a form, not a shell.

  {
    id: 'statement-total-misses-the-last-line',
    code: 'LG-01',
    app: 'ledger',
    area: 'amounts',
    difficulty: 'medium',
    titleEn: 'The Partial Sum',
    titleTh: 'ยอดรวมที่ไม่ครบ',
    guaranteeEn: 'The total of a statement equals the sum of the entries printed above it.',
    guaranteeTh: 'ยอดรวมของรายการต้องเท่ากับผลรวมของรายการทั้งหมดที่แสดงอยู่เหนือมัน',
    symptomEn: 'The total leaves the last entry out, so the statement is short by one line.',
    symptomTh: 'ยอดรวมตัดรายการสุดท้ายออกไป รายการจึงขาดไปหนึ่งบรรทัด',
    judge: { kind: 'amounts_match', sense: 'must_add_up' },
    needs: ['terminal'],
    offered: true,
    variants: [
      {
        id: 'a-statement-with-three-entries',
        note: 'A statement of three entries, and a total that leaves the last of them out.',
        noteTh: 'รายการสามรายการ และยอดรวมที่ลืมรายการสุดท้ายไป',
        shape: 'a-ledger-with-three-transactions',
        route: ['terminal'],
      },
    ],
  },
  {
    id: 'unknown-command-is-not-reported',
    code: 'LG-02',
    app: 'ledger',
    area: 'commands',
    difficulty: 'easy',
    titleEn: 'The Silent Prompt',
    titleTh: 'พรอมต์ที่ไม่พูด',
    guaranteeEn: 'The program says when it does not know a command.',
    guaranteeTh: 'โปรแกรมต้องบอกเมื่อคำสั่งที่พิมพ์มานั้นโปรแกรมไม่รู้จัก',
    symptomEn: 'The program prints nothing for a command it has never heard of, so the tester is told nothing.',
    symptomTh: 'โปรแกรมไม่พิมพ์อะไรเลยสำหรับคำสั่งที่ไม่เคยได้ยิน ผู้ทดสอบจึงไม่ได้รับการแจ้งใดๆ',
    judge: { kind: 'text_contains', sense: 'must_say' },
    needs: ['terminal'],
    offered: true,
    variants: [
      {
        id: 'an-unknown-command',
        note: 'A command the program has never heard of, and an output that says nothing about it.',
        noteTh: 'คำสั่งที่โปรแกรมไม่เคยได้ยิน และผลลัพธ์ที่ไม่พูดอะไรเกี่ยวกับเรื่องนั้นเลย',
        shape: 'a-ledger-asked-an-unknown-command',
        route: ['terminal'],
      },
    ],
  },
  {
    id: 'empty-statement-is-not-reported',
    code: 'LG-03',
    app: 'ledger',
    area: 'filtering',
    difficulty: 'easy',
    titleEn: 'The Silent Filter',
    titleTh: 'ตัวกรองที่ไม่พูด',
    guaranteeEn: 'The program says when a statement has no entries to show.',
    guaranteeTh: 'โปรแกรมต้องบอกเมื่อรายการที่ถามมาไม่มีรายการให้แสดง',
    symptomEn: 'The program prints nothing for a statement with no matching entries, so the tester sees no result.',
    symptomTh: 'โปรแกรมไม่พิมพ์อะไรเลยสำหรับรายการที่ไม่มีรายการที่ตรงกัน ผู้ทดสอบจึงไม่เห็นผลลัพธ์',
    judge: { kind: 'text_contains', sense: 'must_say' },
    needs: ['terminal'],
    offered: true,
    variants: [
      {
        id: 'a-statement-with-no-credits',
        note: 'A statement filtered to the one kind of movement the ledger does not hold, and an output that says nothing.',
        noteTh: 'รายการที่กรองไว้เฉพาะชนิดเดียวที่บัญชีไม่มี และผลลัพธ์ที่ไม่พูดอะไรเลย',
        shape: 'a-ledger-with-no-credits',
        route: ['terminal'],
      },
    ],
  },
  {
    id: 'negative-balance-is-not-warned',
    code: 'LG-04',
    app: 'ledger',
    area: 'reporting',
    difficulty: 'medium',
    titleEn: 'The Quiet Account',
    titleTh: 'บัญชีที่เงียบ',
    guaranteeEn: 'The program warns when the balance is below the minimum.',
    guaranteeTh: 'โปรแกรมต้องเตือนเมื่อยอดคงเหลือต่ำกว่ายอดขั้นต่ำ',
    symptomEn: 'The balance is below the minimum and the program prints no warning about it.',
    symptomTh: 'ยอดคงเหลือต่ำกว่ายอดขั้นต่ำ แต่โปรแกรมไม่พิมพ์คำเตือนเกี่ยวกับเรื่องนี้เลย',
    judge: { kind: 'text_contains', sense: 'must_say' },
    needs: ['terminal'],
    offered: true,
    variants: [
      {
        id: 'a-balance-below-the-minimum',
        note: 'A ledger whose balance sits below the minimum, and an output that does not mention it.',
        noteTh: 'บัญชีที่ยอดคงเหลือต่ำกว่ายอดขั้นต่ำ และผลลัพธ์ที่ไม่พูดถึงเรื่องนั้น',
        shape: 'a-ledger-below-the-minimum',
        route: ['terminal'],
      },
    ],
  },
] as const

/**
 * The catalogue, parsed.
 *
 * The parse is the first guard: a family whose judge kind is not in the check
 * catalogue, whose sense no kind can express, whose needs and routes
 * disagree, or whose id is missing, **fails the import** — loudly, at the
 * first test that touches it, rather than in a run against the shop.
 */
export const FAULT_FAMILIES: readonly FaultFamily[] = RAW_FAMILIES.map((family) =>
  FaultFamilySchema.parse(family),
)

/** The family with this id, if the catalogue has one. */
export function faultFamily(id: string): FaultFamily | undefined {
  return FAULT_FAMILIES.find((family) => family.id === id)
}

/** The families that may be a boss. */
export function offeredFamilies(): readonly FaultFamily[] {
  return FAULT_FAMILIES.filter((family) => family.offered)
}

/**
 * One boss: a family and one of its variants.
 *
 * **Private.** It names the family by its id, so it never leaves the server.
 */
export const FaultInstanceSchema = z
  .object({
    familyId: z.string().min(1).max(80),
    variant: z.string().min(1).max(60),
  })
  .strict()

export type FaultInstance = z.infer<typeof FaultInstanceSchema>

export type FaultInstanceParseResult =
  | { ok: true; instance: FaultInstance }
  | { ok: false; reason: string }

/**
 * Parse an instance, and refuse one that names something the grammar does not
 * have.
 *
 * Four things are refused, and each of them is a way a boss could be asked
 * for that the game cannot put on screen:
 *
 * - a family that is not in the catalogue;
 * - a family that is **not offered** — the catalogue says why;
 * - a variant that family does not have;
 * - anything carrying a field besides the two (the schema is `.strict()`).
 */
export function parseFaultInstance(input: unknown): FaultInstanceParseResult {
  const parsed = FaultInstanceSchema.safeParse(input)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `this is not a fault instance: ${issues}` }
  }

  const family = faultFamily(parsed.data.familyId)
  if (family === undefined) {
    return { ok: false, reason: `there is no fault family called "${parsed.data.familyId}"` }
  }

  if (!family.offered) {
    return {
      ok: false,
      reason: `"${family.id}" is not offered as a boss: ${family.notOfferedBecause ?? 'no reason was given'}`,
    }
  }

  const variant = family.variants.find((candidate) => candidate.id === parsed.data.variant)
  if (variant === undefined) {
    return {
      ok: false,
      reason: `"${family.id}" has no variant called "${parsed.data.variant}"`,
    }
  }

  return { ok: true, instance: parsed.data }
}

/**
 * Every boss the grammar can produce.
 *
 * The number is the point. The grammar is finite, so "every boss the game can
 * make" is a number rather than a hope — and the number can be counted, and
 * every one of them can be proved.
 */
export function enumerateFaultInstances(): readonly FaultInstance[] {
  const instances: FaultInstance[] = []
  for (const family of FAULT_FAMILIES) {
    if (!family.offered) continue
    for (const variant of family.variants) {
      instances.push({ familyId: family.id, variant: variant.id })
    }
  }
  return instances
}

/** Whether a family can be judged, and what would judge it. */
export type Judgeability =
  | { ok: true; kind: PlanCheckKind; action: ActionType }
  | { ok: false; reason: string }

/**
 * Can this family be judged along this route?
 *
 * Two questions, and both have to be yes:
 *
 * 1. **Can the check be said at all?** The judge's kind has to be one that
 *    can express the judge's sense — the schema already refuses a family
 *    whose pair is impossible, and this is the same table read at runtime.
 * 2. **Can the route reach the pages the judge needs?** A family that is
 *    judged on the basket cannot be judged along a route that never reaches
 *    the basket, and the refusal says which page is missing rather than
 *    failing later, in a run, with a check that could not be answered.
 */
export function canJudge(family: FaultFamily, route: readonly string[]): Judgeability {
  const supported = JUDGE_SENSE_KINDS[family.judge.sense]
  if (!supported.includes(family.judge.kind)) {
    return {
      ok: false,
      reason: `the check kind "${family.judge.kind}" cannot express "${family.judge.sense}"`,
    }
  }

  const missing = family.needs.filter((need) => !route.includes(need))
  if (missing.length > 0) {
    return {
      ok: false,
      reason: `the route does not reach ${missing.join(', ')}, which "${family.id}" needs`,
    }
  }

  return { ok: true, kind: family.judge.kind, action: CHECK_NEEDS[family.judge.kind].action }
}

/**
 * The family's **public face** — the only thing about it that may leave the
 * server.
 *
 * Six fields, named one by one. The family is not spread and trimmed: the
 * fields that are allowed are the fields that are written down here, so a
 * field added to the family next year cannot leak by accident — it would have
 * to be added here first, and the brief's schema is `.strict()`.
 */
export function publicBrief(family: FaultFamily): FaultBrief {
  return {
    code: family.code,
    area: family.area,
    difficulty: family.difficulty,
    titleEn: family.titleEn,
    titleTh: family.titleTh,
    guaranteeEn: family.guaranteeEn,
    guaranteeTh: family.guaranteeTh,
  }
}

/**
 * The **diagnosis** of a family — the words that *are* the fault.
 *
 * A family has two faces (D-072 §5): the **promise** is public and the
 * **symptom** is private. A text that spends the symptom's words is telling
 * the reader what is broken, so the words that only the symptom uses are
 * called the diagnosis, and both rules that keep the answer private — the
 * level's own objective rule and the prompt's guard — are held to the same
 * set. One definition, so the two cannot drift apart.
 *
 * ## What is already public, and so is not the diagnosis
 *
 * Two things are read as **already said**, and neither of them is a hint:
 *
 * 1. **The promise.** The objective is written as the promise, and the
 *    objective may restate it — so the promise's words are not the diagnosis.
 * 2. **The app's own vocabulary** — its kinds of page and its areas. A page
 *    is named "account" and a symptom may say "the account is created
 *    anyway"; the word is the same but it names a **thing that exists** in
 *    the app whether the app is broken or not, and the player can read it on
 *    the page. Naming a page is not saying what is broken.
 *
 * Everything else the family says in public — its **name**, its **scenario
 * names** — is prose, and prose may not spend the diagnosis. That is why
 * "The Unreported Limit" would be refused as a boss's name: the name would be
 * the answer, and the player would never have to look.
 */
export function diagnosisWords(family: FaultFamily): ReadonlySet<string> {
  const app = appOf(family.app)
  const already = [family.guaranteeEn, ...app.surfaces, ...app.areas].join(' ')
  return diagnosticTokens(family.symptomEn, already)
}
