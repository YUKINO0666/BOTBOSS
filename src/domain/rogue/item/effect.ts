import { z } from 'zod'

/**
 * The **effect language** — what an item's benefit *is* (M9-T13, D-073 §2).
 *
 * ## What an effect is
 *
 * An effect is a **thing the run may do that it could not do before**, and
 * every effect here stays **inside a boundary that already exists**. That is
 * the whole of the design: the item does not widen the permitted action set
 * (D-035), does not make a finding fileable that was not (D-041), and does
 * not refund what has been spent.
 *
 * | the effect | what it does | the boundary it does **not** cross |
 * | --- | --- | --- |
 * | `extraLeads(n)` | n more clues about where the level is | it never names the boss's symptom |
 * | `retryFailedAction(n)` | n failed actions may be tried again | it does not refund a spent action |
 * | `freeSourcePeek(n)` | n reads of the document without paying an action | `read_source` is already a permitted action (D-035) |
 * | `freeReverify(n)` | n re-verifications without spending the pool | it does not make a finding fileable that was not |
 * | `extraActions(n)` | n more actions in the run | **this changes a bound** and needs the PM's word |
 * | `forgiveOneInconclusive` | one inconclusive check is forgiven | it does **not** turn a check into a pass |
 *
 * ## One effect is refused, and it is refused as a **kind**
 *
 * `extraActions` raises the run's action budget, and the budget is a hard
 * limit the runner enforces (`src/domain/runs/budget.ts`). So it is not a
 * bound the arena may change on its own: **the PM has not given that word**
 * (2026-11-09 — *"ยังไม่อนุมัติ — เก็บไว้แต่เปิดใช้ไม่ได้"*, not approved yet: keep it,
 * but it cannot be used).
 *
 * The refusal is on the **kind**, not on the one item that happens to use it.
 * A refusal on the item would leave the same effect one word away from
 * being used by the next item — and a bound change is a bound change however
 * it is spelled.
 *
 * The item that carries it stays in the catalogue. An item is a thing a
 * person may hold; what the arena will not do is **use** it, and a catalogue
 * that hid the item would say the item does not exist rather than saying it
 * exists and cannot be used yet.
 */

/** The effects the language has. */
export const EFFECT_KINDS = [
  'extraLeads',
  'retryFailedAction',
  'freeSourcePeek',
  'freeReverify',
  'extraActions',
  'forgiveOneInconclusive',
] as const

/** The effects the language has. */
export type EffectKind = (typeof EFFECT_KINDS)[number]

/** An effect that comes in an amount. */
const counted = (
  kind: 'extraLeads' | 'retryFailedAction' | 'freeSourcePeek' | 'freeReverify' | 'extraActions',
) =>
  z
    .object({
      kind: z.literal(kind),
      count: z.number().int().positive(),
    })
    .strict()

/**
 * One effect.
 *
 * **An effect with no count is an effect that has no amount**
 * (`forgiveOneInconclusive` — one check is forgiven, and there is nothing to
 * count). Every other effect carries a count, and the count is **positive**:
 * an effect of zero would be an effect that does nothing, which is the same
 * lie as a condition that always holds.
 */
export const EffectSchema = z.discriminatedUnion('kind', [
  counted('extraLeads'),
  counted('retryFailedAction'),
  counted('freeSourcePeek'),
  counted('freeReverify'),
  counted('extraActions'),
  z.object({ kind: z.literal('forgiveOneInconclusive') }).strict(),
])

/** One effect. */
export type Effect = z.infer<typeof EffectSchema>

/** Why an effect is refused. */
export type EffectRefusal = {
  /** The one reason the language refuses an effect. */
  kind: 'boundChangeNeedsApproval'
  /** The effect that was refused. */
  effectKind: EffectKind
}

/** Whether an effect may be used. */
export type EffectAvailability =
  | { available: true }
  | { available: false; refusal: EffectRefusal }

/**
 * The effects the arena will not use.
 *
 * The PM's word has not been given for a bound change, so `extraActions` is
 * refused **as a kind** — and the refusal is a fact about the effect, not
 * about the item that carries it.
 */
const REFUSED_EFFECTS: Readonly<Record<string, EffectRefusal>> = {
  extraActions: { kind: 'boundChangeNeedsApproval', effectKind: 'extraActions' },
}

/**
 * May this effect be used?
 *
 * The only answer that is ever "no" is the one the PM has not approved.
 */
export function effectAvailability(effect: Effect): EffectAvailability {
  const refusal = REFUSED_EFFECTS[effect.kind]
  return refusal === undefined ? { available: true } : { available: false, refusal }
}
