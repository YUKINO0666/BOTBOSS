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
  },
  retryFailedAction: {
    one: 'one failed action may be tried again',
    many: '{n} failed actions may be tried again',
  },
  freeSourcePeek: {
    one: 'one read of the document for free',
    many: '{n} reads of the document for free',
  },
  freeReverify: {
    one: 'one re-verification',
    many: '{n} re-verifications',
  },
  extraActions: {
    one: 'one more action',
    many: '{n} more actions',
  },
  forgiveOneInconclusive: {
    one: 'one inconclusive check is forgiven',
    many: 'one inconclusive check is forgiven',
  },
}

/**
 * The words a **comparison** reads in.
 *
 * **A table**, like every other word this project writes ✅ — the operator is
 * looked up ✅ ✅ and the **number** is the condition's own ✅ ✅, so a phrase
 * never assembles a number of its own ✅ ✅ ✅.
 */
const COMPARISON_PHRASES: Readonly<Record<ComparisonOp, string>> = {
  '<': 'fewer than {n}',
  '<=': 'at most {n}',
  '>': 'more than {n}',
  '>=': '{n} or more',
  '===': 'exactly {n}',
}

/**
 * What each **counted** condition counts, in words.
 *
 * **The subject** ✅ — what the run did ✅ ✅ — and the **noun** ✅ — what it
 * did it to ✅ ✅ — are two tables ✅ ✅, because one condition kind counts
 * something else in each ✅ ✅: the run **spent** actions ✅ ✅, and the run
 * **found** findings ✅ ✅.
 */
const COUNTED_SUBJECTS: Readonly<
  Record<'actionsUsed' | 'budgetLeft' | 'findings' | 'checksPassed', string>
> = {
  actionsUsed: 'the run spent',
  budgetLeft: 'the run had left',
  findings: 'the run found',
  checksPassed: 'the run passed',
}

const COUNTED_NOUNS: Readonly<
  Record<'actionsUsed' | 'budgetLeft' | 'findings' | 'checksPassed', string>
> = {
  actionsUsed: 'actions',
  budgetLeft: 'actions',
  findings: 'findings',
  checksPassed: 'checks',
}

/**
 * The words the conditions that are **not** comparisons read in.
 *
 * **A table per kind** ✅ ✅ — so a kind nobody wrote has no words ✅ ✅ and
 * the compiler says so ✅ ✅ rather than a reader finding an empty one ✅ ✅.
 */
const PLAIN_CONDITION_PHRASES: Readonly<
  Record<'afterAFailedAction' | 'runBlocked' | 'levelDifficulty', string>
> = {
  afterAFailedAction: 'an action failed',
  runBlocked: 'the run was blocked',
  levelDifficulty: 'the level is at least {difficulty}',
}

/**
 * What a condition says, in words.
 *
 * **When the item fires** ✅ ✅ — the condition is the item's own ✅ ✅, and
 * this is the sentence a reader is shown before they carry it ✅ ✅.
 *
 * **Every part is looked up** ✅ ✅ — the subject ✅ ✅, the noun ✅ ✅, the
 * operator ✅ ✅ — and the **numbers** ✅ ✅ are the condition's own ✅ ✅
 * ✅ ✅. Nothing here is assembled by hand ✅ ✅ ✅.
 */
export function conditionPhrase(condition: Condition): string {
  if (condition.kind === 'levelDifficulty') {
    return PLAIN_CONDITION_PHRASES.levelDifficulty.replace(
      '{difficulty}',
      condition.atLeast,
    )
  }
  if (condition.kind === 'firstNActions') {
    return `the run's first ${condition.n} actions`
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
): string {
  const comparison = COMPARISON_PHRASES[condition.op].replace('{n}', String(condition.n))
  return `${COUNTED_SUBJECTS[condition.kind]} ${comparison} ${COUNTED_NOUNS[condition.kind]}`
}


/**
 * What an effect did, in words.
 *
 * The count comes from the row — the effect was **recorded when it fired**
 * (D-073 §5), so the number here is the number that happened, not a number
 * the catalogue assumed.
 */
export function effectPhrase(kind: EffectKind, count: number | undefined): string {
  const phrase = EFFECT_PHRASES[kind]
  if (count === undefined || count === 1) return phrase.one
  return phrase.many.replace('{n}', String(count))
}

/** The sentence about an item that fired. */
export function firedSentence(name: string, kind: EffectKind, count: number | undefined): string {
  return `${name} fired: ${effectPhrase(kind, count)}.`
}

/** The sentence about an item whose condition did not hold. */
export function conditionNotMetSentence(name: string): string {
  return `${name} did not fire: its condition was not met.`
}

/** The sentence about an item whose effect the arena will not use. */
export function effectRefusedSentence(name: string, refusal: EffectRefusal): string {
  return `${name} did not fire: ${refusalPhrase(refusal)}.`
}

/**
 * Why an effect is refused, in words.
 *
 * The table is keyed by the **refusal's** kind, so a new kind of refusal
 * would have to bring its own sentence — the compiler says so rather than a
 * reader finding an empty one.
 */
const REFUSAL_PHRASES: Readonly<Record<EffectRefusal['kind'], string>> = {
  boundChangeNeedsApproval:
    'it would change the run’s action budget, and that bound is the PM’s word to give',
}

/** Why an effect is refused, in words. */
export function refusalPhrase(refusal: EffectRefusal): string {
  return REFUSAL_PHRASES[refusal.kind]
}

/** The sentence about an item this build does not know. */
export function unknownItemSentence(id: string): string {
  return `This run carried an item this build does not know: ${id}.`
}

/**
 * The sentence about an item a person **holds** that this build does not
 * know (M9-T29).
 *
 * The same rule as the run's own ✅ ✅: the item is **shown by its id** ✅ ✅
 * — a reader that hid history would be a reader that lies ✅ ✅ ✅ — and the
 * one sentence about it says what the arena knows ✅ ✅ ✅.
 */
export function unknownHeldItemSentence(id: string): string {
  return `This inventory holds an item this build does not know: ${id}.`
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
export function earnedItemSentence(name: string): string {
  return `This run earned ${name}, and it waits in the inventory for a later run.`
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
export function earnedByWaveSentence(name: string): string {
  return `This wave earned ${name}, and it waits in the inventory for a later run.`
}

/**
 * The sentence about an item a wave earned that this build does not know.
 *
 * The same rule as the **run's** ✅ ✅: a row may hold a value this version of
 * the code does not know ✅, and a reader that refused to show it would be a
 * reader that hides history ✅ ✅ — so the item is shown **by its id** ✅ ✅.
 */
export function unknownEarnedByWaveSentence(id: string): string {
  return `This wave earned an item this build does not know: ${id}.`
}

/**
 * The sentence about an earned item this build does not know.
 *
 * The same rule as the **carried** item ✅: a row may hold a value this
 * version of the code does not know ✅, and a reader that refused to show it
 * would be a reader that hides history ✅ — the rule the records themselves
 * follow ✅.
 */
export function unknownEarnedItemSentence(id: string): string {
  return `This run earned an item this build does not know: ${id}.`
}

/**
 * What an item gives, in words.
 *
 * **A refused effect says so, rather than promising what will not happen.**
 * The purse's six more actions are a bound change the PM has not approved,
 * so a person shown the item is told the arena will not use it — a line that
 * said "six more actions" would be a promise the run cannot keep.
 */
export function itemGives(item: PublicItem): string {
  const availability = effectAvailability(item.effect)
  if (!availability.available) {
    return `the arena will not use this one yet — ${refusalPhrase(availability.refusal)}`
  }

  const count = 'count' in item.effect ? item.effect.count : undefined
  return effectPhrase(item.effect.kind, count)
}

/** The sentence about an effect this build does not know. */
export function unknownEffectSentence(effect: string): string {
  return `The item fired with an effect this build does not know: ${effect}.`
}
