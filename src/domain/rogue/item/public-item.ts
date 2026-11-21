import { z } from 'zod'

import { GAME_WORDS } from '@/domain/arena/vocabulary'
import {
  ConditionSchema,
  evaluateConditions,
  judgeConditionList,
  type Condition,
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
 * The **public face of the items** — everything about an item except the
 * family that drops it (M9-T14, D-073, D-100).
 *
 * ## Why an item has two faces
 *
 * The catalogue of items is **code** (D-098 §3), and one row of it names a
 * **family** — the family of the boss that drops the item. A family's id is
 * the private vocabulary of the fault grammar (D-072 §5): it is the answer to
 * *"which fault is this?"*, and the level's boss is exactly that answer.
 *
 * So the item catalogue is split the way the level is split
 * (`public-level.ts` and `level.ts`):
 *
 * - **this file** — the item's id, its two names, its condition, its effect
 *   and its boundary. A client may import it: it says what the item *does*,
 *   and never which fault it came from.
 * - **`catalogue.ts`** — the family link, and nothing else. No client may
 *   import it.
 *
 * Without the split, a screen that shows a person what they are carrying
 * would ship the family ids to the browser, and the browser is where anybody
 * with devtools can read them. The lint rule (`NO_ROGUE_PRIVATE_IN_UI`)
 * refuses a client that reaches for the private half; this file is what a
 * client is allowed to reach for.
 *
 * ## What is in the public face, and why each part is there
 *
 * - the **name**, in two languages — the game's own rule (a thing is named in
 *   both).
 * - the **condition** — when the item's benefit arrives. It is a rule about
 *   the run's own facts, and it says nothing about the target.
 * - the **effect** — what the item gives. It is inside a boundary that
 *   already exists (D-073 §2), and it does not widen the permitted actions.
 * - the **boundary** — what the item does **not** do, in two languages. This
 *   is the line a reader is shown before approving a run that carries it.
 *
 * The **family** is the only thing missing, and it is missing on purpose.
 */

/**
 * The shape of an item, before anything is judged about it.
 *
 * It is exported **without** the judgement so the private catalogue can build
 * its own shape on top of this one — one shape, two faces, and no second
 * copy of the fields that could disagree.
 */
export const PublicItemObject = z
  .object({
    /** The item's id — the name the browser uses to ask for it (D-073 §3). */
    id: z.string().min(1),
    /** The item's name in English. */
    nameEn: z.string().min(1),
    /** The item's name in Thai. */
    nameTh: z.string().min(1),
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

/** One item, as the public face holds it. */
export const PublicItemSchema = PublicItemObject.superRefine(judgeItemCondition)

/** One item, as the public face holds it. */
export type PublicItem = z.infer<typeof PublicItemSchema>

/**
 * Why a condition list cannot be read, in words.
 *
 * The reasons are named one at a time, because a refusal that does not say
 * *what* is wrong is a shrug.
 */
export function describeProblem(problem: ConditionListProblem): string {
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
 * The judgement every item's condition list goes through.
 *
 * **The condition list is judged when the item is built**, so an item whose
 * condition says two things that cannot both be true cannot be built at all.
 * A catalogue that could hold an item nobody can read would be a catalogue of
 * lies.
 *
 * It is a function rather than an inline block because **two schemas call it**
 * — the public face and the private catalogue — and a judgement that was
 * written twice could be written differently the second time.
 */
export function judgeItemCondition(
  item: { condition: readonly Condition[] },
  ctx: z.RefinementCtx,
): void {
  const problem = judgeConditionList(item.condition)
  if (problem === undefined) return
  ctx.addIssue({
    code: 'custom',
    path: ['condition'],
    message: `the condition cannot be read: ${describeProblem(problem)}`,
  })
}

/**
 * The six items, in their public face.
 *
 * Their conditions are D-073 §4's, in the language of
 * `src/domain/rogue/item/condition.ts`, and their boundaries are the third
 * column of D-073 §2's table.
 */
const RAW_PUBLIC_ITEMS = [
  {
    id: 'accountants-eye',
    nameEn: 'the accountant’s eye',
    nameTh: 'ตาหน้าสมุดนักสืบ',
    condition: [
      { kind: 'findings', op: '===', n: 0 },
      { kind: 'actionsUsed', op: '>=', n: 12 },
    ],
    effect: { kind: 'extraLeads', count: 1 },
    boundary: {
      en: `It gives one more ${GAME_WORDS.clue.en} about where the level is, and it never names the boss’s symptom.`,
      th: `ให้${GAME_WORDS.clue.th}เพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน และไม่บอกอาการของบอสเด็ดขาด`,
    },
  },
  {
    id: 'source-lens',
    nameEn: 'the source lens',
    nameTh: 'แว่นส่องต้นไข',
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
    condition: [{ kind: 'checksPassed', op: '===', n: 0 }],
    effect: { kind: 'freeReverify', count: 1 },
    boundary: {
      en: `It gives one re-verification that does not spend the ${GAME_WORDS.pool.en}, and it does not make a finding fileable that was not.`,
      th: `ให้ตรวจสอบซ้ำได้หนึ่งครั้งโดยไม่ต้องใช้${GAME_WORDS.pool.th} แต่ไม่ทำให้ข้อค้นพบที่ยังตั้งไม่ได้กลายเป็นข้อค้นพบที่ตั้งได้`,
    },
  },
  {
    id: 'purse',
    nameEn: 'the purse',
    nameTh: 'ถุงเงิน',
    condition: [{ kind: 'levelDifficulty', atLeast: 'hard' }],
    effect: { kind: 'extraActions', count: 6 },
    boundary: {
      en: 'It gives six more actions, and that changes a bound, which is the PM’s word to give.',
      th: 'ให้การกระทำเพิ่มหกครั้ง ซึ่งเปลี่ยนขอบเขตของงาน และเป็นเรื่องที่ต้องได้รับการอนุมัติจากผู้บริหาร',
    },
  },
] as const

/** The six items, parsed, in their public face. */
export const PUBLIC_ITEMS: readonly PublicItem[] = RAW_PUBLIC_ITEMS.map((item) =>
  PublicItemSchema.parse(item),
)

/** The item with this id, in its public face, when the catalogue has one. */
export function publicItem(id: string): PublicItem | undefined {
  return PUBLIC_ITEMS.find((entry) => entry.id === id)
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
export function judgeItem(item: PublicItem, facts: RunFacts): ItemOutcome {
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
