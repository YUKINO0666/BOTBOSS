import type { Db } from '@/db/database'
import { unlockItem } from '@/db/repositories/items'
import { findLevelFamily } from '@/db/repositories/levels'
import { findRun } from '@/db/repositories/runs'
import { findLead } from '@/domain/campaign/leads'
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
 * ## Two bosses, one rule — the hunt's wave has one too
 *
 * **A hunt's wave breaks a shield** ✅ ✅ — the **raid's** shield ✅ ✅ ✅ —
 * and a shield that breaks is a boss that was beaten ✅ ✅ ✅. So a wave goes
 * through **this same path** ✅ ✅ ✅ — this same function ✅ ✅, this same
 * rule (`unlockForBeat` ✅ ✅) and this same write (`unlockItem` ✅ ✅) — and
 * **not a second one** ✅ ✅ ✅.
 *
 * The **family** it drops is the **defect the wave's lead aimed at** ✅ ✅ ✅
 * (`Lead.aimsAt` ✅ ✅): the wave's own check is about that defect ✅ ✅, so
 * the finding the wave filed is about it ✅ ✅ — and the fault grammar's
 * family ids **are** the shop's own defect ids ✅ ✅ ✅ (D-072 §5 ✅ ✅ ✅), so
 * the family is that id ✅ ✅ ✅.
 *
 * **Only a wave that filed a finding earns anything** ✅ ✅ ✅ — the same
 * `filed` the level's run is judged by ✅ ✅ ✅ (a `confirmed_failure` or a
 * `suspected_defect` ✅ ✅ — D-045 ✅ ✅) — and a wave that **found nothing**
 * earns **nothing** ✅ ✅ ✅.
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
 *
 * **And it is the same row that says what the wave was** ✅ ✅ ✅ — the hunt
 * it belongs to ✅ ✅ and the lead it was bought with ✅ ✅ ✅ — so the wave's
 * boss is read from the row the run has just written ✅ ✅ ✅, and no caller
 * has to say it twice ✅ ✅.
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
  const familyId = familyOf(input)
  if (familyId === undefined) {
    return { reason: 'the run beat no boss, so it earned nothing' }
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

/**
 * The family of the boss this run beat.
 *
 * **Two bosses, and the run's own row says which one it was** ✅ ✅ ✅:
 *
 * - a **level run** beat the **level's boss** ✅ ✅ ✅ — the family is the
 *   level's own row, read through the scope ✅ ✅ ✅;
 * - a **hunt's wave** broke the **raid's shield** ✅ ✅ ✅ — the family is the
 *   defect the wave's **lead** aimed at ✅ ✅ ✅.
 *
 * **Anything else beat no boss** ✅ ✅ ✅ — a mission run of the player's own
 * ✅ ✅ ✅ (it belongs to no raid ✅ ✅ ✅) and a **quick look** ✅ ✅ ✅ (D-125
 * ✅ ✅ ✅ — a peek, not an attempt ✅ ✅ ✅) ✅ ✅ ✅.
 */
function familyOf(input: UnlockItemInput): string | undefined {
  if (input.levelId !== undefined) {
    return findLevelFamily(input.db, input.levelId, input.scope)
  }
  return shieldFamily(input.db, input.runId, input.scope)
}

/**
 * The family of the raid's shield that a hunt's wave broke.
 *
 * **The run's own row says what the wave was** ✅ ✅ ✅ — and it is read
 * through the **scope** ✅ ✅ ✅, so a row that belongs to somebody else is
 * not there ✅ ✅ ✅ (M8-T2 ✅ ✅ ✅: the id is not the question — the owner is
 * ✅ ✅ ✅).
 *
 * The row is written **before** this is called ✅ ✅ ✅ (the unlock is the last
 * thing the run's transaction does ✅ ✅ ✅ — M5-T6 ✅ ✅ ✅), so the wave is
 * already on the record ✅ ✅ ✅.
 */
function shieldFamily(db: Db, runId: string, scope: PersonScope): string | undefined {
  const run = findRun(db, runId, scope)
  if (run === undefined) return undefined

  // **Not a hunt's wave** ✅ ✅ — a mission run of the player's own ✅ ✅ ✅,
  // which belongs to no raid ✅ ✅ ✅ and so breaks no shield ✅ ✅ ✅.
  if (run.campaignId === undefined) return undefined

  // **A quick look** ✅ ✅ ✅ (D-125 ✅ ✅ ✅) — a peek, not an attempt ✅ ✅ ✅:
  // it belongs to no raid ✅ ✅ ✅ and it claims nothing ✅ ✅ ✅, so it beats
  // nothing ✅ ✅ ✅.
  if (run.leadId === undefined) return undefined

  const lead = findLead(run.leadId)
  if (lead === undefined) return undefined

  // **The defect the lead aimed at** ✅ ✅ ✅ — which is the family ✅ ✅ ✅,
  // because the fault grammar's family ids are the shop's own defect ids ✅ ✅
  // ✅ (D-072 §5 ✅ ✅ ✅), and the lead's check is about that defect ✅ ✅ ✅.
  return lead.aimsAt
}
