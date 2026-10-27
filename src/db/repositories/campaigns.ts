import type { Db } from '@/db/database'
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
       id, name, started_at, completed_at, action_budget, actions_used, actions_reserved, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       started_at = excluded.started_at,
       completed_at = excluded.completed_at,
       action_budget = excluded.action_budget,
       actions_used = excluded.actions_used,
       actions_reserved = excluded.actions_reserved,
       status = excluded.status`,
    [
      campaign.id,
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

/** A campaign, by its id. */
export function findCampaign(db: Db, id: string): StoredCampaign | undefined {
  const row = db.get<CampaignRow>('SELECT * FROM campaigns WHERE id = ?', [id])
  return row === undefined ? undefined : toCampaign(row)
}

/** The campaigns, newest first. */
export function listCampaigns(db: Db, limit = 20): StoredCampaign[] {
  return db
    .all<CampaignRow>('SELECT * FROM campaigns ORDER BY started_at DESC, id DESC LIMIT ?', [limit])
    .map(toCampaign)
}

/**
 * The campaign being hunted, when there is one.
 *
 * The arena hunts one campaign at a time, and the active one is the one whose
 * row says `active`. It is found in the database rather than in a variable, so
 * the hunt survives a restart of the arena — a player who comes back to the
 * page finds the campaign they left, not a new empty one.
 */
export function findActiveCampaign(db: Db): StoredCampaign | undefined {
  const row = db.get<CampaignRow>(
    "SELECT * FROM campaigns WHERE status = 'active' ORDER BY started_at DESC, id DESC LIMIT 1",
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
 * Returns whether the claim was granted.
 */
export function reserveCampaignActions(db: Db, id: string, actions: number): boolean {
  if (actions <= 0) return true

  const result = db.run(
    `UPDATE campaigns
        SET actions_reserved = actions_reserved + ?
      WHERE id = ? AND actions_used + actions_reserved + ? <= action_budget`,
    [actions, id, actions],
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
export function settleCampaignActions(db: Db, id: string, reserved: number, spent: number): void {
  db.run(
    `UPDATE campaigns
        SET actions_used = actions_used + ?,
            actions_reserved = actions_reserved - ?
      WHERE id = ?`,
    [spent, reserved, id],
  )
}

/**
 * Give a claim back without spending any of it.
 *
 * Used when a run never started: the actions were claimed, and the run did
 * not happen, so the claim is released.
 */
export function releaseCampaignActions(db: Db, id: string, reserved: number): void {
  db.run(
    'UPDATE campaigns SET actions_reserved = actions_reserved - ? WHERE id = ?',
    [reserved, id],
  )
}

/** Mark a campaign finished. */
export function completeCampaign(db: Db, id: string, at: number): void {
  db.run(
    `UPDATE campaigns SET status = 'complete', completed_at = ? WHERE id = ?`,
    [at, id],
  )
}

type CampaignRow = {
  id: string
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
    name: row.name,
    startedAt: row.started_at,
    ...(row.completed_at === null ? {} : { completedAt: row.completed_at }),
    actionBudget: row.action_budget,
    actionsUsed: row.actions_used,
    actionsReserved: row.actions_reserved,
    status: row.status,
  }
}
