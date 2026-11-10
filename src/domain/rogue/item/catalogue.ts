import { z } from 'zod'

import {
  judgeItemCondition,
  PUBLIC_ITEMS,
  PublicItemObject,
} from '@/domain/rogue/item/public-item'

/**
 * The **private face of the catalogue** — the family each item is dropped by
 * (M9-T14, D-073 §4, D-100).
 *
 * ## What is private here, and why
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
 * A family id is the **private vocabulary** of the fault grammar (D-072 §5):
 * it is the answer to *"which fault is this?"*. So this module may not be
 * imported by a client — the lint rule (`NO_ROGUE_PRIVATE_IN_UI`) refuses
 * that, and the items' own public face (`public-item.ts`) is what a client
 * may reach for.
 *
 * ## The compass's effect, and the gap it closed
 *
 * D-073 §4 gives the compass "one blocked path is opened again — only a path
 * the level already declared", and §2's effect table has **no row** for that
 * sentence. So the effect language was missing one, and the gap is closed in
 * the public face rather than by adding a row the PM did not approve.
 *
 * The effect is **`retryFailedAction(1)`**, and the reason is D-040: a
 * navigation the guard refused is a **failed** action (the code `BLOCKED`),
 * so opening that path again *is* trying a failed action again. The item's
 * own boundary narrows it further — "only a path the level already declared"
 * — which is M9-T5's level allowlist, not a new permission.
 *
 * The alternative was `extraActions`, and it was refused: that is the bound
 * change the PM has not approved, and a bound change must not come in through
 * the back door of an item whose own wording never mentions it.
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
 */

/**
 * The family that drops each item.
 *
 * **The private half of the catalogue** — the only place in the item module
 * where a family id is written down.
 */
const FAMILY_BY_ITEM: Readonly<Record<string, string>> = {
  'accountants-eye': 'cart-total-omits-shipping',
  'source-lens': 'checkout-leaves-cart-intact',
  'second-attempt': 'oversell-ignores-stock',
  compass: 'login-accepts-wrong-password',
  receipt: 'double-submit-creates-two-orders',
  purse: 'free-shipping-uses-pre-discount-subtotal',
}

/**
 * One item, as the catalogue holds it: the public face and the family.
 *
 * The shape is the public one **extended**, not copied — so the two faces
 * cannot disagree about what an item is, and a field added to the public face
 * reaches the catalogue too.
 */
export const ItemSchema = PublicItemObject.extend({
  /** The family of the boss that drops this item. */
  familyId: z.string().min(1),
})
  .strict()
  .superRefine(judgeItemCondition)

/** One item, as the catalogue holds it. */
export type Item = z.infer<typeof ItemSchema>

/**
 * The six items, with the family that drops each one.
 *
 * The catalogue is **parsed when it is built**, and the parse is what calls
 * the condition list's judgement — so an item whose condition says two
 * things that cannot both be true **cannot be built at all**. A catalogue
 * that could hold an item nobody can read would be a catalogue of lies.
 *
 * The family map is read here too, and an item with **no family** is a hole
 * in the catalogue — so the build fails loudly rather than the item quietly
 * being earnable by nothing.
 */
export const ITEMS: readonly Item[] = PUBLIC_ITEMS.map((entry) => {
  const familyId = FAMILY_BY_ITEM[entry.id]
  if (familyId === undefined) {
    throw new Error(`the item "${entry.id}" has no family, so the catalogue cannot say what drops it`)
  }
  return ItemSchema.parse({ ...entry, familyId })
})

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
