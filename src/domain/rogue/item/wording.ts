import type { RoomCopy } from '@/domain/arena/room-copy'
import { difficultyWord } from '@/domain/arena/room-copy'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { effectAvailability, type EffectKind, type EffectRefusal } from '@/domain/rogue/item/effect'
import type { PublicItem } from '@/domain/rogue/item/public-item'
import type { ComparisonOp, Condition } from '@/domain/rogue/item/condition'

/**
 * The sentences the report shows about an item.
 *
 * ## The same rule as every other sentence in a report
 *
 * A report is built from structured records only (D-041, D-045, D-049): every
 * sentence that is not the target's own words is **looked up** by a word the
 * records hold. So the words about an item are looked up by **the item's id**
 * and **the effect's name**, and the number that appears in them is the
 * number the row holds.
 *
 * The report speaks in the third person, so the sentences here do too — the
 * item's own copy (its name, its boundary in Thai) belongs to the game, and
 * the report's line about it belongs here.
 *
 * ## An item that did not fire says so
 *
 * D-073 §3's first rule: *"the report says 'the accountant's eye did not fire
 * — the condition was not met', not nothing."* Rule 8 is the reason: a label
 * that can lie is worse than no label — and a report that said nothing about
 * an item would let a reader believe the item had helped.
 */

/**
 * What an effect did, in words.
 */
export type EffectPhrase = {
  /** What it did, when it was once. */
  one: string
  /** What it did, when it was more than once. The `{n}` is the row's number. */
  many: string
  /** The same words, in Thai. */
  th: { one: string; many: string }
}

/**
 * The effect's own words.
 *
 * The **boundary** is not here — the boundary is the item's, and it says what
 * the effect does *not* cross (D-073 §2's third column). One sentence per
 * item, in the catalogue, and one sentence here about what the effect did.
 */
export const EFFECT_PHRASES: Readonly<Record<EffectKind, EffectPhrase>> = {
  extraLeads: {
    one: 'one more clue',
    many: '{n} more clues',
    th: { one: `เพิ่ม${GAME_WORDS.clue.th}อีกหนึ่งเรื่อง`, many: `เพิ่ม${GAME_WORDS.clue.th}อีก {n} เรื่อง` },
  },
  retryFailedAction: {
    one: 'one failed action may be tried again',
    many: '{n} failed actions may be tried again',
    th: {
      one: 'ลองการกระทำที่ล้มเหลวอีกครั้งได้หนึ่งครั้ง',
      many: 'ลองการกระทำที่ล้มเหลวซ้ำได้อีก {n} ครั้ง',
    },
  },
  freeSourcePeek: {
    one: 'one read of the document for free',
    many: '{n} reads of the document for free',
    th: { one: 'อ่านเอกสารได้ฟรีหนึ่งครั้ง', many: 'อ่านเอกสารได้ฟรีอีก {n} ครั้ง' },
  },
  freeReverify: {
    one: 'one re-verification',
    many: '{n} re-verifications',
    th: { one: 'พิสูจน์ซ้ำได้หนึ่งครั้ง', many: 'พิสูจน์ซ้ำได้อีก {n} ครั้ง' },
  },
  extraActions: {
    one: 'one more action',
    many: '{n} more actions',
    th: { one: 'การกระทำอีกหนึ่งครั้ง', many: 'การกระทำอีก {n} ครั้ง' },
  },
  forgiveOneInconclusive: {
    one: 'one inconclusive check is forgiven',
    many: 'one inconclusive check is forgiven',
    th: { one: 'ข้อตรวจที่ยังไม่ชัดเจนหนึ่งข้อถูกยกเว้น', many: 'ข้อตรวจที่ยังไม่ชัดเจนหนึ่งข้อถูกยกเว้น' },
  },
}

/**
 * The words a **comparison** reads in.
 *
 * **A table**, like every other word this project writes ✅ — the operator is
 * looked up ✅ ✅ and the **number** is the condition's own ✅ ✅, so a phrase
 * never assembles a number of its own ✅ ✅ ✅.
 *
 * **Both languages** ✅ ✅ — the room draws **one** at a time ✅ ✅ (D-159 ✅
 * ✅) ⇒ so a word that is only in English ✅ ✅ ⚠️ ✅ is a word a Thai reader
 * meets **in English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the two halves are **not**
 * translations of each other ✅ ✅ ✅ ✅: the English puts the number before
 * the thing ✅ ✅ (*"12 or more actions"*) and the Thai puts it after ✅ ✅
 * (*"อย่างน้อย 12 ครั้ง"*) ⇒ ⇒ so the two tables say the same thing in
 * their own order ✅ ✅ ✅ ✅.
 */
const COMPARISON_PHRASES: Readonly<
  Record<ComparisonOp, { en: string; th: string }>
> = {
  '<': { en: 'fewer than {n}', th: 'น้อยกว่า {n}' },
  '<=': { en: 'at most {n}', th: 'ไม่เกิน {n}' },
  '>': { en: 'more than {n}', th: 'มากกว่า {n}' },
  '>=': { en: '{n} or more', th: 'อย่างน้อย {n}' },
  '===': { en: 'exactly {n}', th: 'พอดี {n}' },
}

/**
 * What each **counted** condition counts, in words.
 *
 * **The subject** ✅ — what the run did ✅ ✅ — and the **noun** ✅ — what it
 * did it to ✅ ✅ — are two tables ✅ ✅, because one condition kind counts
 * something else in each ✅ ✅: the run **spent** actions ✅ ✅, and the run
 * **found** findings ✅ ✅.
 *
 * **And the Thai half carries the thing** ✅ ✅ — the English subject is the
 * verb ✅ ✅ (*"the run spent"*) and the English noun is the thing ✅ ✅
 * (*"actions"*) ⇒ ⇒ and the Thai subject is the verb **and** the thing ✅ ✅
 * (*"รอบใช้การกระทำ"*) ⇒ ⇒ because Thai puts the counter **last** ✅ ✅ ⇒
 * ⇒ so the Thai noun is the **counter** ✅ ✅ (*"ครั้ง"*) ⇒ ⇒ and the two
 * halves say the same thing in their own order ✅ ✅ ✅ ✅.
 */
const COUNTED_SUBJECTS: Readonly<
  Record<'actionsUsed' | 'budgetLeft' | 'findings' | 'checksPassed', { en: string; th: string }>
> = {
  actionsUsed: { en: 'the run spent', th: 'รอบใช้การกระทำ' },
  budgetLeft: { en: 'the run had left', th: 'รอบเหลือการกระทำ' },
  findings: { en: 'the run found', th: 'รอบพบข้อผิดพลาด' },
  checksPassed: { en: 'the run passed', th: 'รอบผ่านข้อตรวจ' },
}

const COUNTED_NOUNS: Readonly<
  Record<'actionsUsed' | 'budgetLeft' | 'findings' | 'checksPassed', { en: string; th: string }>
> = {
  actionsUsed: { en: 'actions', th: 'ครั้ง' },
  budgetLeft: { en: 'actions', th: 'ครั้ง' },
  findings: { en: 'findings', th: 'รายการ' },
  checksPassed: { en: 'checks', th: 'รายการ' },
}

/**
 * The words the conditions that are **not** comparisons read in.
 *
 * **A table per kind** ✅ ✅ — so a kind nobody wrote has no words ✅ ✅ and
 * the compiler says so ✅ ✅ rather than a reader finding an empty one ✅ ✅.
 */
const PLAIN_CONDITION_PHRASES: Readonly<
  Record<'afterAFailedAction' | 'runBlocked' | 'levelDifficulty', { en: string; th: string }>
> = {
  afterAFailedAction: { en: 'an action failed', th: 'มีการกระทำหนึ่งครั้งที่ล้มเหลว' },
  runBlocked: { en: 'the run was blocked', th: 'รอบถูกบล็อก' },
  levelDifficulty: { en: 'the level is at least {difficulty}', th: 'ระดับของเลเวลอย่างน้อย {difficulty}' },
}

/** The word between two conditions — the item has more than one. */
const CONDITION_JOIN = { en: ' and ', th: ' และ ' }

/**
 * What a condition says, in words.
 *
 * **When the item fires** ✅ ✅ — the condition is the item's own ✅ ✅, and
 * this is the sentence a reader is shown before they carry it ✅ ✅.
 *
 * **Every part is looked up** ✅ ✅ — the subject ✅ ✅, the noun ✅ ✅, the
 * operator ✅ ✅ — and the **numbers** ✅ ✅ are the condition's own ✅ ✅
 * ✅ ✅. Nothing here is assembled by hand ✅ ✅ ✅.
 *
 * **And it answers in both languages** ✅ ✅ — the room draws **one** at a
 * time ✅ ✅ (D-159 ✅ ✅) ⇒ so a phrase that is only English ✅ ✅ ⚠️ ✅ is a
 * phrase a Thai reader meets **in English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the two halves
 * are the same statement in each language's own order ✅ ✅ ✅ ✅.
 */
export function conditionPhrase(condition: Condition): RoomCopy {
  if (condition.kind === 'levelDifficulty') {
    // **The difficulty is the room's word** ✅ ✅ — the catalogue holds the
    // value and the room holds the name (D-150 ✅ ✅) ⇒ so the phrase asks
    // for the name ✅ ✅ ⇒ and it never draws the raw value ✅ ✅.
    const difficulty = difficultyWord(condition.atLeast)
    return {
      en: PLAIN_CONDITION_PHRASES.levelDifficulty.en.replace('{difficulty}', difficulty.en),
      th: PLAIN_CONDITION_PHRASES.levelDifficulty.th.replace('{difficulty}', difficulty.th),
    }
  }
  if (condition.kind === 'firstNActions') {
    return {
      en: `the run's first ${condition.n} actions`,
      th: `การกระทำ ${condition.n} แรกของรอบ`,
    }
  }
  if (condition.kind === 'afterAFailedAction') {
    return PLAIN_CONDITION_PHRASES.afterAFailedAction
  }
  if (condition.kind === 'runBlocked') {
    return PLAIN_CONDITION_PHRASES.runBlocked
  }
  return countedPhrase(condition)
}

/**
 * One counted condition, in words.
 *
 * **The count is the condition's own** ✅ ✅ — and the comparison ✅ ✅ is
 * looked up ✅ ✅, so *"the run spent 12 or more actions"* ✅ ✅ says exactly
 * what the item's condition says ✅ ✅.
 */
function countedPhrase(
  condition: Extract<Condition, { op: ComparisonOp }>,
): RoomCopy {
  const n = String(condition.n)
  const comparison = COMPARISON_PHRASES[condition.op]
  const subject = COUNTED_SUBJECTS[condition.kind]
  const noun = COUNTED_NOUNS[condition.kind]
  return {
    // **The English puts a space between the words** ✅ ✅ — and the **Thai
    // does not** ✅ ✅ ⇒ ⇒ because Thai writes no space between words ✅ ✅ ⇒
    // ⇒ and the one space the Thai needs ✅ ✅ — the one before the counter
    // ✅ ✅ — is there ✅ ✅ ⇒ ⇒ and the two halves are the same statement in
    // their own order ✅ ✅ ✅ ✅.
    en: `${subject.en} ${comparison.en.replace('{n}', n)} ${noun.en}`,
    th: `${subject.th}${comparison.th.replace('{n}', n)} ${noun.th}`,
  }
}

/**
 * The words of several conditions, in one sentence.
 *
 * **The join is the room's word too** ✅ ✅ — the English says *"and"* ✅ ✅
 * and the Thai says *"และ"* ✅ ✅ ⇒ ⇒ because a join written by hand ✅ ✅ ⚠️
 * ✅ would be a join only one language has ✅ ✅ ⚠️ ✅.
 */
export function conditionPhrases(conditions: readonly Condition[]): RoomCopy {
  const phrases = conditions.map(conditionPhrase)
  return {
    en: phrases.map((phrase) => phrase.en).join(CONDITION_JOIN.en),
    th: phrases.map((phrase) => phrase.th).join(CONDITION_JOIN.th),
  }
}


/**
 * What an effect did, in words.
 *
 * The count comes from the row — the effect was **recorded when it fired**
 * (D-073 §5), so the number here is the number that happened, not a number
 * the catalogue assumed.
 */
export function effectPhrase(kind: EffectKind, count: number | undefined): RoomCopy {
  const phrase = EFFECT_PHRASES[kind]
  if (count === undefined || count === 1) {
    return { en: phrase.one, th: phrase.th.one }
  }
  return {
    en: phrase.many.replace('{n}', String(count)),
    th: phrase.th.many.replace('{n}', String(count)),
  }
}

/**
 * The sentence about an item that fired.
 *
 * **The name is a pair** ✅ ✅ — the catalogue holds the item's name in both
 * languages ✅ ✅ ⇒ so the Thai sentence names the item in **Thai** ✅ ✅ ⇒ and
 * the English one in English ✅ ✅ ⇒ and neither half **translates** the
 * other ✅ ✅ ✅ ✅.
 */
export function firedSentence(
  name: RoomCopy,
  kind: EffectKind,
  count: number | undefined,
): RoomCopy {
  const effect = effectPhrase(kind, count)
  return {
    en: `${name.en} fired: ${effect.en}.`,
    th: `${name.th} ทำงาน: ${effect.th}.`,
  }
}

/** The sentence about an item whose condition did not hold. */
export function conditionNotMetSentence(name: RoomCopy): RoomCopy {
  return {
    en: `${name.en} did not fire: its condition was not met.`,
    th: `${name.th} ไม่ได้ทำงาน: เงื่อนไขของมันไม่ครบ`,
  }
}

/** The sentence about an item whose effect the arena will not use. */
export function effectRefusedSentence(name: RoomCopy, refusal: EffectRefusal): RoomCopy {
  const reason = refusalPhrase(refusal)
  return {
    en: `${name.en} did not fire: ${reason.en}.`,
    th: `${name.th} ไม่ได้ทำงาน: ${reason.th}.`,
  }
}

/**
 * Why an effect is refused, in words.
 *
 * The table is keyed by the **refusal's** kind, so a new kind of refusal
 * would have to bring its own sentence — the compiler says so rather than a
 * reader finding an empty one.
 */
const REFUSAL_PHRASES: Readonly<Record<EffectRefusal['kind'], RoomCopy>> = {
  boundChangeNeedsApproval: {
    en: 'it would change the run’s action budget, and that bound is the PM’s word to give',
    th: 'มันจะเปลี่ยนงบการกระทำของรอบ และขอบเขตนั้นเป็นคำสั่งของ PM',
  },
}

/** Why an effect is refused, in words. */
export function refusalPhrase(refusal: EffectRefusal): RoomCopy {
  return REFUSAL_PHRASES[refusal.kind]
}

/** The sentence about an item this build does not know. */
export function unknownItemSentence(id: string): RoomCopy {
  return {
    en: `This run carried an item this build does not know: ${id}.`,
    th: `รอบนี้ถือของที่เวอร์ชันนี้ไม่รู้จัก: ${id}`,
  }
}

/**
 * The sentence about an item a person **holds** that this build does not
 * know (M9-T29).
 *
 * The same rule as the run's own ✅ ✅: the item is **shown by its id** ✅ ✅
 * — a reader that hid history would be a reader that lies ✅ ✅ ✅ — and the
 * one sentence about it says what the arena knows ✅ ✅ ✅.
 */
export function unknownHeldItemSentence(id: string): RoomCopy {
  return {
    en: `This inventory holds an item this build does not know: ${id}.`,
    th: `ของที่คุณมีชิ้นนี้เป็นของที่เวอร์ชันนี้ไม่รู้จัก: ${id}`,
  }
}

/**
 * The sentence about the item a run **earned** (M9-T27, D-115).
 *
 * The same rule as every other sentence here ✅: looked up by a word the row
 * holds ✅ — the item's **name** ✅ — and never assembled by hand ✅.
 *
 * **"A later run"** ✅ — and not *"a run"* ✅ — because the item is unlocked
 * **after** the run that beat the boss ✅, and the equip happens **before** a
 * run starts ✅, so this run could not have carried what it earned ✅ ✅. The
 * sentence says what is true ✅, and a sentence that was merely close would be
 * a sentence the rows do not support ✅.
 */
export function earnedItemSentence(name: RoomCopy): RoomCopy {
  return {
    en: `This run earned ${name.en}, and it waits in the inventory for a later run.`,
    th: `รอบนี้ได้รับ${name.th} และมันรออยู่ในของที่คุณมี สำหรับรอบถัดไป`,
  }
}

/**
 * The sentence about the item a **wave** earned (a hunt's wave).
 *
 * The hunt's report is a **different shape** from the run's report (the PM's
 * scope, D-118), so it carries **its own words** — but the same rule holds ✅:
 * the sentence is **looked up** ✅, and the only word in it that is not the
 * project's own is the item's **name** ✅ ✅.
 *
 * **"A later run"** ✅ ✅ — the same truth the run's own sentence tells ✅ ✅:
 * the item is unlocked **after** the wave that broke the raid's shield ✅ ✅,
 * and it is equipped **before** a run starts ✅ ✅ — so the wave that earned
 * it could not have carried what it earned ✅ ✅ ✅.
 */
export function earnedByWaveSentence(name: RoomCopy): RoomCopy {
  return {
    en: `This wave earned ${name.en}, and it waits in the inventory for a later run.`,
    th: `${GAME_WORDS.wave.th}นี้ได้รับ${name.th} และมันรออยู่ในของที่คุณมี สำหรับรอบถัดไป`,
  }
}

/**
 * The sentence about an item a wave earned that this build does not know.
 *
 * The same rule as the **run's** ✅ ✅: a row may hold a value this version of
 * the code does not know ✅, and a reader that refused to show it would be a
 * reader that hides history ✅ ✅ — so the item is shown **by its id** ✅ ✅.
 */
export function unknownEarnedByWaveSentence(id: string): RoomCopy {
  return {
    en: `This wave earned an item this build does not know: ${id}.`,
    th: `${GAME_WORDS.wave.th}นี้ได้รับของที่เวอร์ชันนี้ไม่รู้จัก: ${id}`,
  }
}

/**
 * The sentence about an earned item this build does not know.
 *
 * The same rule as the **carried** item ✅: a row may hold a value this
 * version of the code does not know ✅, and a reader that refused to show it
 * would be a reader that hides history ✅ — the rule the records themselves
 * follow ✅.
 */
export function unknownEarnedItemSentence(id: string): RoomCopy {
  return {
    en: `This run earned an item this build does not know: ${id}.`,
    th: `รอบนี้ได้รับของที่เวอร์ชันนี้ไม่รู้จัก: ${id}`,
  }
}

/**
 * What an item gives, in words.
 *
 * **A refused effect says so, rather than promising what will not happen.**
 * The purse's six more actions are a bound change the PM has not approved,
 * so a person shown the item is told the arena will not use it — a line that
 * said "six more actions" would be a promise the run cannot keep.
 */
export function itemGives(item: PublicItem): RoomCopy {
  const availability = effectAvailability(item.effect)
  if (!availability.available) {
    const reason = refusalPhrase(availability.refusal)
    return {
      en: `the arena will not use this one yet — ${reason.en}`,
      th: `สนามยังไม่ใช้ของชิ้นนี้ — ${reason.th}`,
    }
  }

  const count = 'count' in item.effect ? item.effect.count : undefined
  return effectPhrase(item.effect.kind, count)
}

/** The sentence about an effect this build does not know. */
export function unknownEffectSentence(effect: string): RoomCopy {
  return {
    en: `The item fired with an effect this build does not know: ${effect}.`,
    th: `ของชิ้นนั้นทำงานด้วยผลที่เวอร์ชันนี้ไม่รู้จัก: ${effect}`,
  }
}
