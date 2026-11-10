import type { ConditionKind, RunFacts } from '@/domain/rogue/item/condition'
import { effectAvailability, type Effect, type EffectKind, type EffectRefusal } from '@/domain/rogue/item/effect'
import { judgeItem, type PublicItem } from '@/domain/rogue/item/public-item'

/**
 * The item's effect **in a run** — what it gave, and how much of it is left
 * (M9-T15, D-073 §2).
 *
 * ## What this module is for
 *
 * The catalogue says what an item *is* (`public-item.ts`). This module says
 * what an item **does in this run**, and it answers one question at one
 * moment:
 *
 * > May this effect be used **now**, and what is left of it?
 *
 * Everything here is **pure**: it takes the item, the run's facts, the ledger
 * and the moment, and returns a decision. It reads no page, opens no browser
 * and touches no database — so the rules an item obeys can be shown to fail
 * without a browser anywhere near them.
 *
 * ## Three rules the design rests on
 *
 * 1. **The effect is judged before the condition.** The purse's six more
 *    actions are a bound change the PM has not approved, so the refusal does
 *    not depend on the run at all: a run that met the condition perfectly
 *    still did not get the benefit (`effectAvailability`).
 * 2. **The moment is part of the offer.** An item's condition is judged over
 *    the run's facts, and the run has **two** sets of them: the ones it holds
 *    while it runs, and the ones it holds when it is over. `extraLeads` is
 *    offered when the run is over (the run's findings are known) and
 *    `freeSourcePeek` is offered while it runs. An effect offered at the
 *    wrong moment is **refused**, so the end-of-run numbers can never
 *    contaminate a judgement made mid-run, and the mid-run numbers can never
 *    decide what the run found.
 * 3. **The ledger is the only record of what is left.** The item grants a
 *    number of uses; each offer that is granted uses one. The ledger is
 *    carried by the caller, so the item's benefit is counted in one place
 *    rather than in four.
 *
 * ## The kind is checked before everything else
 *
 * An item has **one** effect. So asking for `freeSourcePeek` from an item
 * that grants `extraLeads` is refused — and it is refused **before** the
 * condition is judged, so a question about the wrong effect can never change
 * the answer about the right one.
 */

/**
 * When an effect may be offered.
 *
 * - `during` — while the run is walking its plan.
 * - `after` — when the run is over and the numbers are known.
 */
export type EffectMoment = 'during' | 'after'

/**
 * The moment each effect belongs to.
 *
 * `extraActions` has none: it is refused as a kind, so it never gets a
 * moment (and `effectAvailability` refuses it first).
 */
export const EFFECT_MOMENTS: Readonly<Record<EffectKind, EffectMoment | undefined>> = {
  extraLeads: 'after',
  retryFailedAction: 'during',
  freeSourcePeek: 'during',
  freeReverify: 'after',
  extraActions: undefined,
  forgiveOneInconclusive: 'after',
}

/**
 * The item's effect, and what is left of it.
 *
 * The ledger is **the run's own record** of the item's benefit: the effect
 * that fired, how many uses it granted, and how many have been made. It is
 * what the run writes onto its row, so a report can say what the item did
 * without guessing (D-073 §5).
 */
export type EffectLedger = {
  /** The item that granted it. */
  itemId: string
  /** The effect. */
  effect: Effect
  /** How many uses the effect grants. */
  granted: number
  /** How many uses have been made. */
  used: number
}

/**
 * Why an effect was not offered.
 *
 * The reasons are named one at a time, because a refusal that does not say
 * *what* is wrong is a shrug.
 */
export type EffectRefusalReason =
  /** The run carries no item. */
  | { kind: 'noItem' }
  /** The item's effect is a different kind. */
  | { kind: 'wrongKind'; itemKind: EffectKind; wanted: EffectKind }
  /** The effect was offered at the wrong moment. */
  | { kind: 'wrongMoment'; wanted: EffectKind; moment: EffectMoment }
  /** The item's condition did not hold. */
  | { kind: 'conditionNotMet'; conditionKind: ConditionKind }
  /** The arena will not use this effect (the purse's bound change). */
  | { kind: 'effectRefused'; refusal: EffectRefusal }
  /** The effect has nothing left. */
  | { kind: 'spent'; itemId: string }

/** What an offer came to. */
export type EffectOffer =
  /** The effect may be used now. The ledger is the run's new one. */
  | { ok: true; effect: Effect; ledger: EffectLedger }
  /** It may not. */
  | { ok: false; reason: EffectRefusalReason }

/**
 * May this effect be used now?
 *
 * The order of the questions is the order of the rules:
 *
 * 1. **Is there an item?** No item, no effect.
 * 2. **Is this the item's effect?** An item grants one effect, so an offer
 *    for another kind is refused before anything is judged.
 * 3. **Will the arena use this effect at all?** The purse's bound change is
 *    refused as a kind, and the refusal does not depend on the run.
 * 4. **Is this the right moment?** An effect is offered when the run's facts
 *    can answer its condition, and not before.
 * 5. **Has anything been used already?** If the ledger is open, the offer
 *    takes one of what is left — or refuses when nothing is left.
 * 6. **Does the condition hold?** Only now, with the run's facts, is the
 *    item judged.
 */
export function offerEffect(input: {
  /** The item the run carries, when it carries one. */
  item: PublicItem | undefined
  /** The run's facts, from the moment being offered. */
  facts: RunFacts
  /** The run's ledger, when an effect has already been granted. */
  ledger: EffectLedger | undefined
  /** The effect being asked for. */
  kind: EffectKind
  /** The moment it is being asked for. */
  moment: EffectMoment
}): EffectOffer {
  const item = input.item
  if (item === undefined) {
    return { ok: false, reason: { kind: 'noItem' } }
  }

  if (item.effect.kind !== input.kind) {
    return {
      ok: false,
      reason: { kind: 'wrongKind', itemKind: item.effect.kind, wanted: input.kind },
    }
  }

  const availability = effectAvailability(item.effect)
  if (!availability.available) {
    return { ok: false, reason: { kind: 'effectRefused', refusal: availability.refusal } }
  }

  const moment = EFFECT_MOMENTS[input.kind]
  if (moment === undefined || moment !== input.moment) {
    return {
      ok: false,
      reason: { kind: 'wrongMoment', wanted: input.kind, moment: input.moment },
    }
  }

  const ledger = input.ledger
  if (ledger !== undefined) {
    if (ledger.used >= ledger.granted) {
      return { ok: false, reason: { kind: 'spent', itemId: ledger.itemId } }
    }
    return {
      ok: true,
      effect: ledger.effect,
      ledger: { ...ledger, used: ledger.used + 1 },
    }
  }

  const outcome = judgeItem(item, input.facts)
  if (!outcome.fired) {
    return {
      ok: false,
      reason:
        outcome.reason.kind === 'effectRefused'
          ? { kind: 'effectRefused', refusal: outcome.reason.refusal }
          : { kind: 'conditionNotMet', conditionKind: outcome.reason.conditionKind },
    }
  }

  const granted = 'count' in outcome.effect ? outcome.effect.count : 1
  return {
    ok: true,
    effect: outcome.effect,
    ledger: { itemId: item.id, effect: outcome.effect, granted, used: 1 },
  }
}

/**
 * What an item's effect did, in the run's own words.
 *
 * **The count is what happened, not what the catalogue promised** (D-073 §5):
 * a run that used one of the source lens's reads records one read, and a run
 * that used none records nothing at all.
 */
export type ItemEffectRecord = {
  /** The effect's kind. */
  kind: EffectKind
  /** How much of it happened. */
  count: number
}

/**
 * The record of an item's effect, from the ledger.
 *
 * Absent when the item never fired — and the report then says so, rather
 * than saying nothing (D-073 §3's first rule).
 */
export function effectRecord(ledger: EffectLedger | undefined): ItemEffectRecord | undefined {
  if (ledger === undefined) return undefined
  return { kind: ledger.effect.kind, count: ledger.used }
}
