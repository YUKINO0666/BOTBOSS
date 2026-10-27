import type { Db } from '@/db/database'
import type { StoredRun } from '@/domain/reports/records'

/**
 * The TestRun repository (spec §7).
 *
 * A run is written **once**, when it finishes — with the outcome it reached.
 * A run that is still going is not a row yet: a row that said "running" and
 * then stopped would be a record of a run that never said anything, and
 * M5-T6 asks for exactly the opposite — an interrupted run leaves the records
 * that were already committed and corrupts none of them.
 *
 * The one exception is a run that was **refused** before it started: the
 * refusal is an outcome, so it is a row like any other, with the reason in
 * `result_summary`. A refused run leaves a trace (D-036).
 */

/** Write a run. */
export function saveRun(db: Db, run: StoredRun): void {
  db.run(
    `INSERT INTO test_runs (
       id, mission_id, campaign_id, parent_run_id, lead_id, target_url, status,
       started_at, completed_at, action_count, result_summary, planner_mode,
       stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       mission_id = excluded.mission_id,
       campaign_id = excluded.campaign_id,
       parent_run_id = excluded.parent_run_id,
       lead_id = excluded.lead_id,
       target_url = excluded.target_url,
       status = excluded.status,
       started_at = excluded.started_at,
       completed_at = excluded.completed_at,
       action_count = excluded.action_count,
       result_summary = excluded.result_summary,
       planner_mode = excluded.planner_mode,
       stop_reason = excluded.stop_reason,
       stop_detail = excluded.stop_detail,
       max_actions = excluded.max_actions,
       elapsed_ms = excluded.elapsed_ms,
       confirmed_by = excluded.confirmed_by`,
    [
      run.id,
      run.missionId ?? null,
      run.campaignId ?? null,
      run.parentRunId ?? null,
      run.leadId ?? null,
      run.targetUrl,
      run.status,
      run.startedAt,
      run.completedAt ?? null,
      run.actionCount,
      run.resultSummary,
      run.plannerMode,
      run.stopReason,
      run.stopDetail,
      run.maxActions,
      run.elapsedMs,
      run.confirmedBy ?? null,
    ],
  )
}

/** A run, by its id. */
export function findRun(db: Db, id: string): StoredRun | undefined {
  const row = db.get<RunRow>('SELECT * FROM test_runs WHERE id = ?', [id])
  return row === undefined ? undefined : toRun(row)
}

/**
 * The runs that follow a given run, oldest first.
 *
 * A hunt is a chain, and every run names the run it follows — so the children
 * of a run are the waves that came after it and the proofs that were made
 * from it. The proof search reads them (`src/domain/campaign/proof.ts`).
 */
export function listChildRuns(db: Db, parentRunId: string): StoredRun[] {
  const rows = db.all<RunRow>(
    'SELECT * FROM test_runs WHERE parent_run_id = ? ORDER BY started_at, id',
    [parentRunId],
  )
  return rows.map(toRun)
}

/** The runs, newest first. */
export function listRuns(db: Db, limit = 50): StoredRun[] {
  return db
    .all<RunRow>('SELECT * FROM test_runs ORDER BY started_at DESC, id DESC LIMIT ?', [limit])
    .map(toRun)
}

/** How many runs are stored. */
export function countRuns(db: Db): number {
  const row = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM test_runs')
  return row?.count ?? 0
}

type RunRow = {
  id: string
  mission_id: string | null
  campaign_id: string | null
  parent_run_id: string | null
  lead_id: string | null
  target_url: string
  status: string
  started_at: number
  completed_at: number | null
  action_count: number
  result_summary: string
  planner_mode: string
  stop_reason: string
  stop_detail: string
  max_actions: number
  elapsed_ms: number
  confirmed_by: string | null
}

function toRun(row: RunRow): StoredRun {
  return {
    id: row.id,
    ...(row.mission_id === null ? {} : { missionId: row.mission_id }),
    ...(row.campaign_id === null ? {} : { campaignId: row.campaign_id }),
    ...(row.parent_run_id === null ? {} : { parentRunId: row.parent_run_id }),
    ...(row.lead_id === null ? {} : { leadId: row.lead_id }),
    targetUrl: row.target_url,
    status: row.status,
    startedAt: row.started_at,
    ...(row.completed_at === null ? {} : { completedAt: row.completed_at }),
    actionCount: row.action_count,
    resultSummary: row.result_summary,
    plannerMode: row.planner_mode,
    stopReason: row.stop_reason,
    stopDetail: row.stop_detail,
    maxActions: row.max_actions,
    elapsedMs: row.elapsed_ms,
    ...(row.confirmed_by === null ? {} : { confirmedBy: row.confirmed_by }),
  }
}
