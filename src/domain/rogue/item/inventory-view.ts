import type { RoomCopy } from '@/domain/arena/room-copy'
import { publicItem } from '@/domain/rogue/item/public-item'
import { conditionPhrases, itemGives, unknownHeldItemSentence } from '@/domain/rogue/item/wording'

/**
 * The **inventory's view** — what a person holds, in words (M9-T29).
 *
 * ## What this is
 *
 * The **screen of its own** ✅ ✅ that the limitation said was missing ✅ ✅:
 * *"a person can read **what a run won** ✅ but cannot **browse** what they
 * hold** ✅ ✅" ✅ ✅ (D-115 ✅ ✅).
 *
 * It is a **view** ✅ — of the rows ✅ ✅ — and never a second answer ✅ ✅:
 * the same **public face** ✅ ✅ the approval view ✅ ✅ and the report ✅ ✅
 * use ✅ ✅ ✅ — so an item cannot be described one way on the screen and
 * another way in the plan ✅ ✅ ✅.
 *
 * ## The facts are looked up
 *
 * The panel shows **fields** ✅ ✅ — when the item fires ✅ ✅, what it gives
 * ✅ ✅, what it does **not** do ✅ ✅ — and every one of them is **looked up**
 * ✅ ✅ ✅: the condition's phrase ✅ ✅, the effect's phrase ✅ ✅ ✅ and the
 * catalogue's boundary ✅ ✅ ✅ ✅. The panel's own **labels** ✅ ✅ say what
 * kind of thing each is ✅ ✅ ✅ — and they say nothing about the item ✅ ✅
 * ✅ ✅.
 *
 * ## What it does not carry
 *
 * - **The family that drops the item** ✅ ✅ — the answer to *"which fault is
 *   this?"* ✅ ✅ — and the catalogue's private half is not imported here ✅
 *   ✅ ✅ (D-072 §5 ✅ ✅).
 * - **A player's notes** ✅ ✅ — the board lives in the browser ✅ ✅ (D-052 ✅
 *   ✅) ✅ ✅.
 * - **The text a plan types** ✅ ✅ — it was never written down ✅ ✅ (D-036 ✅
 *   ✅) ✅ ✅.
 *
 * ## An item this build does not know
 *
 * It is **shown by its id** ✅ ✅ — the same rule the report follows ✅ ✅:
 * a reader that hid history would be a reader that lies ✅ ✅ ✅. The view
 * says the one thing it knows ✅ ✅ and nothing it does not ✅ ✅ ✅.
 *
 * Pure: rows in, words out.
 */

/**
 * One item a person holds — **the plain shape** ✅ ✅.
 *
 * The domain takes **data** ✅ ✅, not rows ✅ ✅ — so this module has no
 * dependency on the database ✅ ✅ and no way to read one ✅ ✅ ✅.
 */
export type OwnedItemFact = {
  /** The item's id. */
  itemId: string
  /** When it was earned, in milliseconds since the epoch. */
  unlockedAt: number
  /** The run that earned it, when it was earned by a run. */
  unlockedByRunId?: string
}

/** One item, as the screen shows it. */
export type InventoryItemView = {
  /** The item's id — the name the browser uses to ask for it. */
  id: string
  /**
   * The item's name — **in both languages** ✅ ✅.
   *
   * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a name
   * that is only English ✅ ✅ ⚠️ ✅ is a name a Thai reader meets **in
   * English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the catalogue already holds both ✅ ✅.
   */
  name: RoomCopy
  /** When it fires — the condition, in words, in both languages. */
  when: RoomCopy
  /**
   * What it gives — or, when the arena will not use that effect, why.
   *
   * **Absent** ✅ ✅ for an item this build does not know ✅ ✅: the arena has
   * no catalogue entry for it ✅ ✅, so it has no effect to describe ✅ ✅ ✅
   * (a line that said *"nothing"* would be a claim ✅ ✅ ❌).
   */
  gives?: RoomCopy
  /**
   * What it does **not** do.
   *
   * **Absent** ✅ ✅ for an item this build does not know ✅ ✅ — the boundary
   * belongs to the catalogue's entry ✅ ✅ ✅.
   */
  boundary?: RoomCopy
  /** When the person earned it. */
  earnedAt: string
  /** The run that earned it, when a run did. */
  earnedByRunId?: string
}

/**
 * What a person holds, as the screen shows it.
 *
 * **The order is the order they earned them** ✅ ✅ — the rows come that way
 * ✅ ✅ and the screen keeps it ✅ ✅ ✅.
 *
 * **An item this build does not know** ✅ ✅ is shown **by its id** ✅ ✅ — not
 * hidden ✅ ✅ ✅ — and the one sentence about it says what the arena knows
 * ✅ ✅ ✅.
 */
export function describeInventory(owned: readonly OwnedItemFact[]): InventoryItemView[] {
  return owned.map((entry) => {
    const known = publicItem(entry.itemId)
    if (known === undefined) {
      return {
        id: entry.itemId,
        name: { en: entry.itemId, th: entry.itemId },
        when: unknownHeldItemSentence(entry.itemId),
        earnedAt: new Date(entry.unlockedAt).toISOString(),
        ...(entry.unlockedByRunId === undefined ? {} : { earnedByRunId: entry.unlockedByRunId }),
      }
    }

    return {
      id: known.id,
      // **The name is the catalogue's own** ✅ ✅ — in **both** languages ✅ ✅
      // ⇒ and the room draws the one the reader is reading ✅ ✅ (D-159 ✅ ✅).
      name: { en: known.nameEn, th: known.nameTh },
      // **The condition is the item's own** ✅ ✅ — and the sentence is looked
      // up ✅ ✅ ✅. **Every** condition ✅ ✅ — an item with two conditions ✅
      // ✅ fires on both ✅ ✅ ✅.
      when: conditionPhrases(known.condition),
      // **What it gives** ✅ ✅ — and the refusal ✅ ✅, when the arena will
      // not use that effect ✅ ✅ ✅.
      gives: itemGives(known),
      // **The boundary** ✅ ✅ — what it does *not* do ✅ ✅ ✅.
      boundary: known.boundary,
      earnedAt: new Date(entry.unlockedAt).toISOString(),
      ...(entry.unlockedByRunId === undefined ? {} : { earnedByRunId: entry.unlockedByRunId }),
    }
  })
}
