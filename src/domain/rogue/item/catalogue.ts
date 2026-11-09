import { z } from 'zod'
import {
  ConditionSchema,
  evaluateConditions,
  judgeConditionList,
  type ConditionKind,
  type ConditionListProblem,
  type RunFacts,
} from '@/domain/rogue/item/condition'
import {
  EffectSchema,
  effectAvailability,
  type Effect,
  type EffectRefusal,
} from '@/domain/rogue/item/effect'

/**
 * The **catalogue of items** — the six things a character may carry into a
 * run (M9-T13, D-073 §4).
 *
 * ## What an item is
 *
 * One item is **equipped** for a run, and it is **earned** by beating a boss
 * — by a run that produced a finding which could be filed. The item is
 * dropped by the **family** of the boss that was beaten, so there is **one
 * item per family** and a new boss of the same family drops the same item.
 *
 * **An item does not give a flat bonus.** It gives a benefit **when its
 * condition holds**, and the condition is about the run's own state at that
 * moment. So an item is **a rule the run obeys**, not a number the run is
 * given — and the language of the condition is
 * `src/domain/rogue/item/condition.ts`, the language of the effect is
 * `src/domain/rogue/item/effect.ts`.
 *
 * ## The family each item is dropped by
 *
 * The decision (D-073 §4) names the item's family **by what that family
 * does** — the pricing family, the contract family, the stock family, the
 * auth family, the checkout family, the rounding family — and the grammar
 * (D-072) names its families by the defect they are. So the two are tied
 * together here, name by name:
 *
 * | the item | the family that drops it | the family id |
 * | --- | --- | --- |
 * | the accountant's eye | the pricing family | `cart-total-omits-shipping` |
 * | the source lens | the contract family | `checkout-leaves-cart-intact` |
 * | the second attempt | the stock family | `oversell-ignores-stock` |
 * | the compass | the auth family | `login-accepts-wrong-password` |
 * | the receipt | the checkout family | `double-submit-creates-two-orders` |
 * | the purse | the rounding family | `free-shipping-uses-pre-discount-subtotal` |
 *
 * **Each family drops exactly one item, and no item is dropped twice** —
 * which is what makes `person_items`' key `(person_id, item_id)` mean what
 * the migration says it means.
 *
 * ## The compass's effect, and the gap it closed
 *
 * D-073 §4 gives the compass "one blocked path is opened again — only a path
 * the level already declared", and §2's effect table has **no row** for that
 * sentence. So the effect language was missing one, and the gap is closed
 * here rather than by adding a row the PM did not approve.
 *
 * The effect is **`retryFailedAction(1)`**, and the reason is D-040: a
 * navigation the guard refused is a **failed** action (the code `BLOCKED`),
 * so opening that path again *is* trying a failed action again. The item's
 * own boundary narrows it further — "only a path the level already declared"
 * — which is M9-T5's level allowlist, not a new permission.
 *
 * The alternative was `extraActions`, and it was refused: that is the bound
 * change the PM has not approved, and a bound change must not come in
 * through the back door of an item whose own wording never mentions it.
 *
 * ## One honest cost
 *
 * **The receipt cannot be earned yet.** Its family,
 * `double-submit-creates-two-orders`, is one the grammar does not currently
 * **offer** as a boss: it masks another fault, so the two cannot be told
 * apart, and no check kind can judge a count (D-072's grammar says so in
 * `notOfferedBecause`). The receipt is in the catalogue because the catalogue
 * is the game's, and the level that offers that family is the level's
 * business — but until such a level exists, no run can earn this item, and
 * nothing here pretends otherwise.
 *
 * ## The catalogue is parsed when it is built
 *
 * Every item is parsed against `ItemSchema`, and the schema calls the
 * condition list's judgement — so an item whose condition says two things
 * that cannot both be true **cannot be built at all**. A catalogue that could
 * hold an item nobody can read would be a catalogue of lies.
 */

/** One item, as the catalogue holds it. */
export const ItemSchema = z
  .object({
    /** The item's id — the name the browser uses to ask for it (D-073 §3). */
    id: z.string().min(1),
    /** The item's name in English. */
    nameEn: z.string().min(1),
    /** The item's name in Thai. */
    nameTh: z.string().min(1),
    /** The family of the boss that drops this item. */
    familyId: z.string().min(1),
    /** When the item's benefit arrives. */
    condition: z.array(ConditionSchema).min(1),
    /** What the item gives. */
    effect: EffectSchema,
    /** What the item does **not** do — the boundary it stays inside. */
    boundary: z
      .object({
        en: z.string().min(1),
        th: z.string().min(1),
      })
      .strict(),
  })
  .strict()
  .superRefine((item, ctx) => {
    const problem = judgeConditionList(item.condition)
    if (problem === undefined) return
    ctx.addIssue({
      code: 'custom',
      path: ['condition'],
      message: `the condition cannot be read: ${describeProblem(problem)}`,
    })
  })

/** One item, as the catalogue holds it. */
export type Item = z.infer<typeof ItemSchema>

/** Why a condition list cannot be read, in words. */
function describeProblem(problem: ConditionListProblem): string {
  switch (problem.kind) {
    case 'empty':
      return 'a condition list with nothing in it is not a condition'
    case 'duplicateKind':
      return `two conditions of the kind ${problem.conditionKind} cannot both hold`
    case 'twoSpellings':
      return 'the opening and the count are one fact in two spellings'
    case 'trivial':
      return problem.triviality === 'always'
        ? `the condition ${problem.conditionKind} always holds, so it says nothing`
        : `the condition ${problem.conditionKind} can never hold, so the item could never fire`
  }
}

/**
 * The six items.
 *
 * Their conditions are D-073 §4's, in the language of
 * `src/domain/rogue/item/condition.ts`.
 */
const RAW_ITEMS = [
  {
    id: 'accountants-eye',
    nameEn: 'the accountant’s eye',
    nameTh: 'ตาหน้าสมุดนักสืบ',
    familyId: 'cart-total-omits-shipping',
    condition: [
      { kind: 'findings', op: '===', n: 0 },
      { kind: 'actionsUsed', op: '>=', n: 12 },
    ],
    effect: { kind: 'extraLeads', count: 1 },
    boundary: {
      en: 'It gives one more lead about where the level is, and it never names the boss’s symptom.',
      th: 'ให้เบาะแสเพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน และไม่บอกอาการของบอสเด็ดขาด',
    },
  },
  {
    id: 'source-lens',
    nameEn: 'the source lens',
    nameTh: 'แว่นส่องต้นไข',
    familyId: 'checkout-leaves-cart-intact',
    condition: [{ kind: 'actionsUsed', op: '<', n: 5 }],
    effect: { kind: 'freeSourcePeek', count: 1 },
    boundary: {
      en: 'It gives one read of the document for free, and reading the document is already a permitted action.',
      th: 'ให้อ่านต้นทางของหน้าเว็บได้ฟรีหนึ่งครั้ง และการอ่านต้นทางนั้นเป็นการกระทำที่อนุญาตอยู่แล้ว',
    },
  },
  {
    id: 'second-attempt',
    nameEn: 'the second attempt',
    nameTh: 'สำรองเท้า',
    familyId: 'oversell-ignores-stock',
    condition: [{ kind: 'afterAFailedAction' }],
    effect: { kind: 'retryFailedAction', count: 1 },
    boundary: {
      en: 'It lets one failed action be tried again, and it does not refund an action that was spent.',
      th: 'ให้ลองการกระทำที่ล้มเหลวซ้ำได้หนึ่งครั้ง แต่ไม่คืนค่าการกระทำที่ใช้ไปแล้ว',
    },
  },
  {
    id: 'compass',
    nameEn: 'the compass',
    nameTh: 'เข็มทิศ',
    familyId: 'login-accepts-wrong-password',
    condition: [{ kind: 'runBlocked' }],
    effect: { kind: 'retryFailedAction', count: 1 },
    boundary: {
      en: 'It lets one blocked path be opened again, and only a path the level already declared.',
      th: 'ให้เปิดทางที่ถูกบล็อกอีกครั้งหนึ่งครั้ง และเฉพาะทางที่ระดับนี้ประกาศไว้เท่านั้น',
    },
  },
  {
    id: 'receipt',
    nameEn: 'the receipt',
    nameTh: 'ผ้าใบเชื่อ',
    familyId: 'double-submit-creates-two-orders',
    condition: [{ kind: 'checksPassed', op: '===', n: 0 }],
    effect: { kind: 'freeReverify', count: 1 },
    boundary: {
      en: 'It gives one re-verification that does not spend the pool, and it does not make a finding fileable that was not.',
      th: 'ให้ตรวจสอบซ้ำได้หนึ่งครั้งโดยไม่ต้องใช้โควตา แต่ไม่ทำให้ข้อสรุปที่ยังตั้งไม่ได้กลายเป็นข้อสรุปที่ตั้งได้',
    },
  },
  {
    id: 'purse',
    nameEn: 'the purse',
    nameTh: 'ถุงเงิน',
    familyId: 'free-shipping-uses-pre-discount-subtotal',
    condition: [{ kind: 'levelDifficulty', atLeast: 'hard' }],
    effect: { kind: 'extraActions', count: 6 },
    boundary: {
      en: 'It gives six more actions, and that changes a bound, which is the PM’s word to give.',
      th: 'ให้การกระทำเพิ่มหกครั้ง ซึ่งเปลี่ยนขอบเขตของงาน และเป็นเรื่องที่ต้องได้รับการอนุมัติจากผู้บริหาร',
    },
  },
] as const

/** The six items, parsed. */
export const ITEMS: readonly Item[] = RAW_ITEMS.map((item) => ItemSchema.parse(item))

/** The item with this id, if the catalogue has one. */
export function item(id: string): Item | undefined {
  return ITEMS.find((entry) => entry.id === id)
}

/**
 * The item this family drops, if the catalogue has one.
 *
 * **One family, one item** — so a boss of this family drops this item, and a
 * second boss of the same family drops the same one.
 */
export function itemForFamily(familyId: string): Item | undefined {
  return ITEMS.find((entry) => entry.familyId === familyId)
}

/** Why an item did not fire. */
export type NotFiredReason =
  /** The item's condition did not hold. */
  | { kind: 'conditionNotMet'; conditionKind: ConditionKind }
  /** The item's effect is one the arena will not use. */
  | { kind: 'effectRefused'; refusal: EffectRefusal }

/** How an item behaved. */
export type ItemOutcome =
  /** The condition held and the effect may be used. */
  | { fired: true; itemId: string; effect: Effect }
  /** Something stood in the way. */
  | { fired: false; itemId: string; reason: NotFiredReason }

/**
 * Judge an item against a run's facts.
 *
 * **The effect is judged first.** An effect the arena will not use — the
 * purse's six more actions — is a refusal that does not depend on the run at
 * all, so a run that met the condition perfectly still did not get the
 * benefit, and the reason has to be the refusal rather than the condition.
 *
 * Then the condition: every condition in the list must hold, and the first
 * that does not is the one reported.
 */
export function judgeItem(item: Item, facts: RunFacts): ItemOutcome {
  const availability = effectAvailability(item.effect)
  if (!availability.available) {
    return {
      fired: false,
      itemId: item.id,
      reason: { kind: 'effectRefused', refusal: availability.refusal },
    }
  }

  const outcome = evaluateConditions(item.condition, facts)
  if (!outcome.holds) {
    return {
      fired: false,
      itemId: item.id,
      reason: { kind: 'conditionNotMet', conditionKind: outcome.conditionKind },
    }
  }

  return { fired: true, itemId: item.id, effect: item.effect }
}
