import type { Db } from '@/db/database'
import { unlockItem } from '@/db/repositories/items'
import { findLevelFamily } from '@/db/repositories/levels'
import { unlockForBeat } from '@/domain/rogue/item/inventory'
import type { PersonScope } from '@/domain/people/scope'

/**
 * What a run earned (M9-T14, D-073 §3, D-100).
 *
 * ## The rule, in one line
 *
 * **A run that filed a finding earns the item its boss's family drops.**
 *
 * The chain is four links, and each is a row:
 *
 * 1. the run's row says which **level** it played (`test_runs.level_id`);
 * 2. the level's boss says which **family** it hid (`level_bosses.family_id`);
 * 3. the **family** names the item (`itemForFamily`) — one family, one item;
 * 4. the item goes into the person's inventory (`person_items`).
 *
 * **The family never leaves the server.** It is the private vocabulary of the
 * fault grammar (D-072 §5): the answer to *"which fault is this?"*. So the
 * join that reads it happens here, on the server, and what reaches the
 * inventory is an **item id** — a name the browser may hold.
 *
 * ## Why this is not the item module's business
 *
 * The rule itself is pure and lives in `src/domain/rogue/item/inventory.ts`,
 * where it may be proved without a database. This module is the part that
 * needs one: it reads the rows and writes the inventory.
 *
 * ## Why the run's row comes first
 *
 * `person_items.unlocked_by_run_id` is a **foreign key** to `test_runs(id)`:
 * the inventory says *which run* earned the item, so the run has to exist
 * before the row that names it. The unlock therefore runs **inside the same
 * transaction** as the run's own row (M5-T6) — after it, and never after the
 * transaction has closed.
 */
export type UnlockItemInput = {
  /** Where the rows are. */
  db: Db
  /** Whose inventory the item would go into. */
  scope: PersonScope
  /** The run that earned it. */
  runId: string
  /**
   * The level the run played.
   *
   * Absent means the run was not a level run — a mission run, or a run the
   * arena made before the roguelike existed. Such a run has no boss, so it
   * beats nothing and earns nothing.
   */
  levelId?: string
  /**
   * Whether the run filed a finding.
   *
   * **A boolean, and the answer is the caller's.** The item module may not
   * reach into the verification layer (D-073 §3's second rule), so *"could
   * this be filed?"* is answered where the classification lives — the runner.
   */
  filed: boolean
  /** The clock. */
  now: number
}

/** What the unlock did. */
export type UnlockItemResult = {
  /** The item that was unlocked, when one was. */
  itemId?: string
  /** Why nothing was unlocked, when nothing was. */
  reason?: string
}

/**
 * Unlock what a run earned.
 *
 * **The function never throws.** A run that has already happened must not be
 * lost because its reward could not be written — the writer answers with what
 * it did, and the run is still reported.
 */
export function unlockItemForRun(input: UnlockItemInput): UnlockItemResult {
  if (input.levelId === undefined) {
    return { reason: 'the run played no level, so it beat no boss and earned nothing' }
  }

  const familyId = findLevelFamily(input.db, input.levelId, input.scope)
  if (familyId === undefined) {
    return { reason: 'the level this run played names no boss, so it drops no item' }
  }

  const outcome = unlockForBeat({ familyId, filed: input.filed })
  if (!outcome.ok) {
    return { reason: outcome.reason }
  }

  const written = unlockItem(input.db, {
    scope: input.scope,
    itemId: outcome.itemId,
    unlockedByRunId: input.runId,
    now: input.now,
  })

  if (!written.saved) {
    return {
      ...(written.reason === undefined ? {} : { reason: written.reason }),
    }
  }

  return { itemId: outcome.itemId }
}
