import { itemForFamily } from '@/domain/rogue/item/catalogue'
import { publicItem } from '@/domain/rogue/item/public-item'

/**
 * The **inventory rules** — what a person may carry into a run, and what a
 * beat leaves behind (M9-T14, D-073 §3, D-100).
 *
 * ## What an inventory is
 *
 * The inventory is **a person's own**: the rows of `person_items` say which
 * items a person has earned, and the owner is **never** a parameter of a
 * write — it comes from the scope, because "whose rows are these" is the
 * question the room asks (M8-T2, D-071).
 *
 * ## The three rules D-073 puts on the item
 *
 * 1. **One item is equipped for a run.** The plan carries **one** item id, so
 *    the "one" is the plan's own shape rather than a check somewhere.
 * 2. **The item is the server's.** The browser names the item by its id; the
 *    server looks it up, checks the person owns it, and binds it to the
 *    prepared plan (D-044). A client that sends an item of its own making is
 *    refused — there is no item to send, so there is nothing to look up.
 * 3. **An item is unlocked by a run that filed a finding.** A run that
 *    produced a finding which could be filed beat something, and the item it
 *    earns is the one its boss's family drops.
 *
 * ## Why this module is private
 *
 * The unlock rule needs the **family** — the family of the boss that was
 * beaten — and a family id is the private vocabulary of the fault grammar
 * (D-072 §5). So this module may not be imported by a client; the items'
 * public face (`public-item.ts`) is what a client may reach for.
 */

/** What an equip came to. */
export type EquipOutcome =
  /** The person holds the item, and it may be carried into a run. */
  | { ok: true; itemId: string }
  /** Something stood in the way. */
  | {
      ok: false
      /** Why the item could not be equipped. */
      code: 'UNKNOWN_ITEM' | 'NOT_OWNED'
      /** Why, in words a person may be shown. */
      reason: string
    }

/**
 * May this item be carried into a run?
 *
 * **Two questions, and both must be answered yes.** The catalogue must have
 * an item with that id — an item nobody wrote is not an item, and equipping
 * it would put a name in the plan that means nothing. And the person must
 * **hold** it: the inventory is theirs, and a run may carry only what they
 * have earned.
 *
 * The owned ids are handed in rather than looked up, so this stays **pure** —
 * the caller (the runner) is the one that reads the rows.
 */
export function equipItem(itemId: string, ownedItemIds: readonly string[]): EquipOutcome {
  if (publicItem(itemId) === undefined) {
    return {
      ok: false,
      code: 'UNKNOWN_ITEM',
      reason: `there is no item called "${itemId}", so there is nothing to carry`,
    }
  }

  if (!ownedItemIds.includes(itemId)) {
    return {
      ok: false,
      code: 'NOT_OWNED',
      reason: `you have not earned "${itemId}" yet, so it is not yours to carry`,
    }
  }

  return { ok: true, itemId }
}

/** What a beat left behind. */
export type UnlockFacts = {
  /**
   * The family of the boss that was beaten.
   *
   * **Private**: the family id is the answer to *"which fault is this?"*, and
   * it never leaves the server.
   */
  familyId: string
  /**
   * Whether the run produced a finding that could be filed.
   *
   * A **boolean**, and the item module asks for nothing else — the item
   * module reaches for nothing in the verification layer (D-073 §3's second
   * rule), so what "could be filed" means is answered by the caller, which is
   * the layer that knows.
   */
  filed: boolean
}

/** What an unlock came to. */
export type UnlockOutcome =
  /** The item the beat earned. */
  | { ok: true; itemId: string }
  /** Nothing was earned. */
  | {
      ok: false
      /** Why no item was unlocked. */
      code: 'NOTHING_FILED' | 'NO_ITEM'
      /** Why, in words. */
      reason: string
    }

/**
 * What does this beat earn?
 *
 * **A run that filed nothing earns nothing.** The rule is the PM's (D-073
 * §1): an item is earned by a run that produced a finding which could be
 * filed — a run that found nothing, or found something that cannot be filed,
 * has beaten nothing.
 *
 * Then the **family** decides which item it is: one family, one item, so a
 * second boss of the same family drops the same one.
 */
export function unlockForBeat(facts: UnlockFacts): UnlockOutcome {
  if (!facts.filed) {
    return {
      ok: false,
      code: 'NOTHING_FILED',
      reason: 'the run filed nothing, so it beat nothing and earned nothing',
    }
  }

  const earned = itemForFamily(facts.familyId)
  if (earned === undefined) {
    return {
      ok: false,
      code: 'NO_ITEM',
      reason: `the family this run beat drops no item of its own`,
    }
  }

  return { ok: true, itemId: earned.id }
}
