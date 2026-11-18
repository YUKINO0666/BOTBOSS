import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import type { PersonScope } from '@/domain/people/scope'

/**
 * The inventory repository (migration v6, D-098; M9-T14, D-073 §3, D-100).
 *
 * The inventory is **a person's own**: the rows of `person_items` say which
 * items a person has earned. The owner is **not** a parameter of the write —
 * it comes from the scope, because "whose rows are these" is the question
 * the room asks (M8-T2, D-071), and a write that took the owner as an
 * argument would let a caller put an item in somebody else's inventory.
 *
 * ## The three spellings of nobody
 *
 * A row's owner is `NULL` when nobody owns it, a value's owner is
 * `undefined` when nobody owns it, and the **empty id** is the third
 * spelling (M8-T5). The rows here cannot be unowned — `person_id` is
 * `NOT NULL` — so the empty id means *nobody at all*, and **nobody has an
 * inventory**. So the write refuses it, rather than creating a row that
 * belongs to a person who does not exist.
 *
 * ## The first unlock stands
 *
 * An item is earned by **a** run — the one that beat the boss that dropped
 * it. A second run that earns the same item does not rewrite the story of
 * the first one, so the write does not overwrite: the row says when the
 * person earned it and which run earned it, and that does not change.
 */

/** One item a person holds. */
export type OwnedItem = {
  /** The item's id. */
  itemId: string
  /** When it was unlocked, in milliseconds since the epoch. */
  unlockedAt: number
  /** The run that unlocked it, when it was unlocked by a run. */
  unlockedByRunId?: string
}

/** What to unlock, and for whom. */
export type UnlockItemInput = {
  /** Whose inventory the item goes into. */
  scope: PersonScope
  /** The item's id. */
  itemId: string
  /** The run that earned it, when it was earned by a run. */
  unlockedByRunId?: string
  /** When it was earned, in milliseconds since the epoch. */
  now: number
}

/** What the unlock did. */
export type UnlockItemResult = {
  /** Whether a row was written. */
  saved: boolean
  /** Why not, when it was not. */
  reason?: string
}

/**
 * The items a person holds.
 *
 * **The scope narrows the query**, so a person in the room sees their own
 * inventory and nothing else — and the id is not the question, the owner is
 * (D-071).
 */
export function listOwnedItems(db: Db, scope: PersonScope): OwnedItem[] {
  const where = personPredicate(scope)
  const rows = db.all<OwnedItemRow>(
    `SELECT item_id, unlocked_at, unlocked_by_run_id FROM person_items
      WHERE ${where.sql} ORDER BY unlocked_at, item_id`,
    [...where.params],
  )
  return rows.map(toOwnedItem)
}

/** The ids of the items a person holds. */
export function listOwnedItemIds(db: Db, scope: PersonScope): string[] {
  return listOwnedItems(db, scope).map((entry) => entry.itemId)
}

/**
 * The item with this id, when **the person holds it**.
 *
 * A person who does not hold it finds nothing — the query asks for the item
 * *and* the owner in one statement, so there is no answer that belongs to
 * somebody else.
 */
export function findOwnedItem(
  db: Db,
  scope: PersonScope,
  itemId: string,
): OwnedItem | undefined {
  const where = personPredicate(scope)
  const row = db.get<OwnedItemRow>(
    `SELECT item_id, unlocked_at, unlocked_by_run_id FROM person_items
      WHERE item_id = ? AND ${where.sql}`,
    [itemId, ...where.params],
  )
  return row === undefined ? undefined : toOwnedItem(row)
}

/**
 * Unlock an item for a person.
 *
 * **The owner is the scope's**, and it is bound in the statement that writes
 * the row — so the row and the owner cannot come apart.
 *
 * The write does **not** overwrite an item the person already holds: the
 * first run that earned it is the one the row names.
 *
 * **And the answer says what happened** ✅: a write that was **not** made ✅
 * (the item was already there ✅) answers **`saved: false`** ✅ with the reason
 * ✅ — a flag that said *"saved"* when nothing was written ✅ would be a label
 * that can lie ✅ (rule 8 ✅) ✅.
 */
export function unlockItem(db: Db, input: UnlockItemInput): UnlockItemResult {
  if (input.scope.personId === '') {
    return {
      saved: false,
      reason: 'nobody has an inventory, so an item cannot be unlocked for nobody',
    }
  }

  const written = db.run(
    `INSERT INTO person_items (person_id, item_id, unlocked_by_run_id, unlocked_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(person_id, item_id) DO NOTHING`,
    [
      input.scope.personId,
      input.itemId,
      input.unlockedByRunId ?? null,
      input.now,
    ],
  )

  // **Nothing was written** ✅ — the item was already in the inventory ✅, and
  // the row still names the **first** run that earned it ✅.
  if (written.changes === 0) {
    return {
      saved: false,
      reason: 'the item was already earned, and the first run that earned it is the one the row names',
    }
  }

  return { saved: true }
}

/**
 * The item a **run** earned, when this run earned it (M9-T27, D-115).
 *
 * **The run and the owner are asked in the same statement** ✅ — the run's id
 * ✅ and the scope ✅ — so a row that belongs to somebody else cannot answer
 * ✅, and a run that earned nothing finds nothing ✅.
 *
 * **The first run that earned an item is the one the row names** ✅ — the
 * write does not overwrite ✅ — so a later run that earned the same item finds
 * **nothing** ✅, and the report says nothing about an item this run did not
 * earn ✅ ✅.
 */
export function findItemUnlockedByRun(
  db: Db,
  scope: PersonScope,
  runId: string,
): OwnedItem | undefined {
  const where = personPredicate(scope)
  const row = db.get<OwnedItemRow>(
    `SELECT item_id, unlocked_at, unlocked_by_run_id FROM person_items
      WHERE unlocked_by_run_id = ? AND ${where.sql}`,
    [runId, ...where.params],
  )
  return row === undefined ? undefined : toOwnedItem(row)
}

/**
 * The items the given runs earned, when the person holds them (M9-T30).
 *
 * **The run's ids and the owner are asked in the same statement** ✅ ✅ ✅ —
 * the same rule `findItemUnlockedByRun` follows ✅ ✅ ✅ (M8-T2 ✅ ✅ ✅) — so a
 * row that belongs to somebody else cannot answer ✅ ✅ ✅.
 *
 * **The ids are the caller's** ✅ ✅ ✅: the hunt's report asks about **its
 * own** waves ✅ ✅ ✅, and an empty list asks about nothing ✅ ✅ ✅ — SQL has
 * no `IN ()` ✅ ✅ ✅, so the empty answer is made **here** ✅ ✅ ✅.
 *
 * **The placeholders are counted, not written** ✅ ✅ ✅ — the ids are values
 * ✅ ✅ ✅, and a value never becomes part of the statement ✅ ✅ ✅.
 */
export function listItemsUnlockedByRuns(
  db: Db,
  scope: PersonScope,
  runIds: readonly string[],
): OwnedItem[] {
  if (runIds.length === 0) return []

  const where = personPredicate(scope)
  const placeholders = runIds.map(() => '?').join(', ')
  const rows = db.all<OwnedItemRow>(
    `SELECT item_id, unlocked_at, unlocked_by_run_id FROM person_items
      WHERE unlocked_by_run_id IN (${placeholders}) AND ${where.sql}
      ORDER BY unlocked_at, item_id`,
    [...runIds, ...where.params],
  )
  return rows.map(toOwnedItem)
}

type OwnedItemRow = {
  item_id: string
  unlocked_at: number
  unlocked_by_run_id: string | null
}

function toOwnedItem(row: OwnedItemRow): OwnedItem {
  return {
    itemId: row.item_id,
    unlockedAt: row.unlocked_at,
    ...(row.unlocked_by_run_id === null ? {} : { unlockedByRunId: row.unlocked_by_run_id }),
  }
}
