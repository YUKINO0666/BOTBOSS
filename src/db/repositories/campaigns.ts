import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import type { PersonScope } from '@/domain/people/scope'
import type { StoredCampaign } from '@/domain/reports/records'

/**
 * The campaign repository (migration v3, D-052).
 *
 * A campaign is **one player's hunt through the shop**: a pool of actions to
 * spend, one shield per raid, and the runs that made up the hunt. The row
 * holds the campaign's own name, its pool and the **ledger** — how much of
 * the pool has been spent and how much has been claimed.
 *
 * ## Why the ledger is stored and the rest is computed
 *
 * Everything a player sees about a campaign — which shields are broken, how
 * many waves it took, what the current raid is — is a fact about the runs, and
 * the campaign's state is **computed** from those rows
 * (`src/domain/campaign/campaign.ts`). If those facts were stored as well,
 * there would be two copies of every number and they would drift.
 *
 * The ledger is the exception, because it is a counter the server moves **at
 * the moment a run is approved**, and a counter that is recomputed from the
 * runs cannot be checked against the pool *before* the next run is allowed to
 * start. The bound is the runner's, not a promise on a panel (D-034).
 *
 * ## Every statement names its person (M8-T2, D-071)
 *
 * The scope is a **required argument** of every read and every update here,
 * and the updates carry it in their `WHERE` clause. That last part is the
 * point: a claim that only checked the campaign's id would let a second
 * person spend a pool they do not own, by naming it. So the claim asks
 * *"this campaign, and it is mine"* in the same statement that claims the
 * actions — the pool's bound and the pool's owner are checked together.
 *
 * ## Two counters, not one
 *
 * - `actions_used` — what **finished** runs spent.
 * - `actions_reserved` — what an **approved but unfinished** run has claimed.
 *
 * The pool is the sum of the two. Without the second counter, two approvals
 * that arrive at the same moment would each see the whole remainder and each
 * would be granted, and the campaign would spend more than it was given. So
 * the claim is made with a **bounded statement**: the same statement that
 * claims the actions is the one that checks the pool, and SQLite decides —
 * one statement, one answer, no window between the check and the claim.
 */

/** Write a campaign's row. */
export function saveCampaign(db: Db, campaign: StoredCampaign): void {
  db.run(
    `INSERT INTO campaigns (
       id, person_id, name, started_at, completed_at, action_budget, actions_used, actions_reserved, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       person_id = excluded.person_id,
       name = excluded.name,
       started_at = excluded.started_at,
       completed_at = excluded.completed_at,
       action_budget = excluded.action_budget,
       actions_used = excluded.actions_used,
       actions_reserved = excluded.actions_reserved,
       status = excluded.status`,
    [
      campaign.id,
      campaign.personId ?? null,
      campaign.name,
      campaign.startedAt,
      campaign.completedAt ?? null,
      campaign.actionBudget,
      campaign.actionsUsed,
      campaign.actionsReserved,
      campaign.status,
    ],
  )
}

/** A campaign, by its id — when it is the scope's own. */
export function findCampaign(db: Db, id: string, scope: PersonScope): StoredCampaign | undefined {
  const where = personPredicate(scope)
  const row = db.get<CampaignRow>(
    `SELECT * FROM campaigns WHERE id = ? AND ${where.sql}`,
    [id, ...where.params],
  )
  return row === undefined ? undefined : toCampaign(row)
}

/** The campaigns, newest first. */
export function listCampaigns(db: Db, scope: PersonScope, limit = 20): StoredCampaign[] {
  const where = personPredicate(scope)
  return db
    .all<CampaignRow>(
      `SELECT * FROM campaigns WHERE ${where.sql} ORDER BY started_at DESC, id DESC LIMIT ?`,
      [...where.params, limit],
    )
    .map(toCampaign)
}

/**
 * The campaign being hunted, when there is one.
 *
 * The arena hunts one campaign at a time, and the active one is the one whose
 * row says `active`. It is found in the database rather than in a variable, so
 * the hunt survives a restart of the arena — a player who comes back to the
 * page finds the campaign they left, not a new empty one.
 *
 * **One campaign per person.** In the room, two people may each have a hunt,
 * and neither sees the other's.
 */
export function findActiveCampaign(db: Db, scope: PersonScope): StoredCampaign | undefined {
  const where = personPredicate(scope)
  const row = db.get<CampaignRow>(
    `SELECT * FROM campaigns WHERE status = 'active' AND ${where.sql} ORDER BY started_at DESC, id DESC LIMIT 1`,
    [...where.params],
  )
  return row === undefined ? undefined : toCampaign(row)
}

/**
 * Claim actions from the campaign's pool.
 *
 * **The bound is in the statement.** The claim is granted only when the pool
 * has room, and the check and the claim are the same statement — so two
 * approvals that arrive at the same moment cannot both be granted, and
 * neither can be granted by a caller that read the pool a moment earlier.
 *
 * **The owner is in the same statement.** A person who names somebody else's
 * campaign claims nothing: the `WHERE` clause asks for the campaign *and* for
 * its owner, so a claim on another person's pool is refused by SQLite rather
 * than by the caller's good manners.
 *
 * Returns whether the claim was granted.
 */
export function reserveCampaignActions(
  db: Db,
  id: string,
  actions: number,
  scope: PersonScope,
): boolean {
  if (actions <= 0) return true

  const where = personPredicate(scope)
  const result = db.run(
    `UPDATE campaigns
        SET actions_reserved = actions_reserved + ?
      WHERE id = ? AND ${where.sql} AND actions_used + actions_reserved + ? <= action_budget`,
    [actions, id, ...where.params, actions],
  )
  return result.changes > 0
}

/**
 * Settle a claim: what the run spent becomes spent, and the rest is given
 * back.
 *
 * A run that stopped early did not use the whole claim, and the difference
 * goes back into the pool — a claim is a hold, not a charge.
 */
export function settleCampaignActions(
  db: Db,
  id: string,
  reserved: number,
  spent: number,
  scope: PersonScope,
): void {
  const where = personPredicate(scope)
  db.run(
    `UPDATE campaigns
        SET actions_used = actions_used + ?,
            actions_reserved = actions_reserved - ?
      WHERE id = ? AND ${where.sql}`,
    [spent, reserved, id, ...where.params],
  )
}

/**
 * Give a claim back without spending any of it.
 *
 * Used when a run never started: the actions were claimed, and the run did
 * not happen, so the claim is released.
 */
export function releaseCampaignActions(
  db: Db,
  id: string,
  reserved: number,
  scope: PersonScope,
): void {
  const where = personPredicate(scope)
  db.run(
    'UPDATE campaigns SET actions_reserved = actions_reserved - ? WHERE id = ? AND ' + where.sql,
    [reserved, id, ...where.params],
  )
}

/** Mark a campaign finished. */
export function completeCampaign(db: Db, id: string, at: number, scope: PersonScope): void {
  const where = personPredicate(scope)
  db.run(
    'UPDATE campaigns SET status = \'complete\', completed_at = ? WHERE id = ? AND ' + where.sql,
    [at, id, ...where.params],
  )
}

type CampaignRow = {
  id: string
  person_id: string | null
  name: string
  started_at: number
  completed_at: number | null
  action_budget: number
  actions_used: number
  actions_reserved: number
  status: string
}

function toCampaign(row: CampaignRow): StoredCampaign {
  return {
    id: row.id,
    ...(row.person_id === null ? {} : { personId: row.person_id }),
    name: row.name,
    startedAt: row.started_at,
    ...(row.completed_at === null ? {} : { completedAt: row.completed_at }),
    actionBudget: row.action_budget,
    actionsUsed: row.actions_used,
    actionsReserved: row.actions_reserved,
    status: row.status,
  }
}
