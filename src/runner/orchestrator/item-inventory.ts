import { arenaDatabase } from '@/db/database'
import { listOwnedItemIds } from '@/db/repositories/items'
import { equipItem } from '@/domain/rogue/item/inventory'
import type { ResolveEquip } from '@/runner/orchestrator/arena-runs'

/**
 * The arena's inventory — what a person may carry into a run (M9-T14).
 *
 * One place, so the arena's runs and the game's own runs are equipped the
 * same way: the same rows, the same scope, the same rule.
 *
 * **The rows are read with the caller's own scope**, so a person in the room
 * can only ever be offered the items **they** hold — the second question the
 * equip rule asks ("do you hold it?") is answered by the database, with the
 * owner in the same statement that asks for the item (D-071).
 *
 * The database is the arena's, and it is on the server: the browser names the
 * item by its id and never reads the inventory itself.
 */
export function equipFromInventory(): ResolveEquip {
  return ({ scope, itemId }) => {
    const owned = listOwnedItemIds(arenaDatabase(), scope)
    return equipItem(itemId, owned)
  }
}
