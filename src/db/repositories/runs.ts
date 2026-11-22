import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import type { PersonScope } from '@/domain/people/scope'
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
 *
 * ## Every read names its person (M8-T2, D-071)
 *
 * **The scope is a required argument.** Not an optional one, not a default:
 * a call that does not say whose rows it wants does not compile, so a
 * repository read that forgets the scope is a **type error** rather than a
 * leak. And the scope is not a plain id — it carries the answer to *"are the
 * rows from before the room mine too?"*, which is true on loopback and false
 * in the room.
 *
 * So a person in the room cannot read another person's run **even by naming
 * its id**: the id is not the question, the owner is.
 */

/** Write a run. */
export function saveRun(db: Db, run: StoredRun): void {
  db.run(
    `INSERT INTO test_runs (
       id, person_id, mission_id, campaign_id, parent_run_id, lead_id, look_id, agent_role,
       team_id, level_id, item_id, item_effect, item_effect_count,
       objective,
       target_url, status, started_at, completed_at, action_count, result_summary,
       planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       person_id = excluded.person_id,
       mission_id = excluded.mission_id,
       campaign_id = excluded.campaign_id,
       parent_run_id = excluded.parent_run_id,
       lead_id = excluded.lead_id,
       look_id = excluded.look_id,
       agent_role = excluded.agent_role,
       team_id = excluded.team_id,
       level_id = excluded.level_id,
       item_id = excluded.item_id,
       item_effect = excluded.item_effect,
       item_effect_count = excluded.item_effect_count,
       objective = excluded.objective,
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
      run.personId ?? null,
      run.missionId ?? null,
      run.campaignId ?? null,
      run.parentRunId ?? null,
      run.leadId ?? null,
      // **A look is written down apart from a probe** (D-125) - the row names
      // the kind of thing that was bought, and never the other one.
      run.lookId ?? null,
      run.agentRole ?? null,
      run.teamId ?? null,
      run.levelId ?? null,
      run.itemId ?? null,
      run.itemEffect ?? null,
      run.itemEffectCount ?? null,
      // **The objective a person wrote** (M11-T1) — null for every run that
      // was not somebody's own question ✅.
      run.objective ?? null,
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

/** A run, by its id — when it is the scope's own. */
export function findRun(db: Db, id: string, scope: PersonScope): StoredRun | undefined {
  const where = personPredicate(scope)
  const row = db.get<RunRow>(
    `SELECT * FROM test_runs WHERE id = ? AND ${where.sql}`,
    [id, ...where.params],
  )
  return row === undefined ? undefined : toRun(row)
}

/**
 * The runs that follow a given run, oldest first.
 *
 * A hunt is a chain, and every run names the run it follows — so the children
 * of a run are the waves that came after it and the proofs that were made
 * from it. The proof search reads them (`src/domain/campaign/proof.ts`).
 */
export function listChildRuns(db: Db, parentRunId: string, scope: PersonScope): StoredRun[] {
  const where = personPredicate(scope)
  const rows = db.all<RunRow>(
    `SELECT * FROM test_runs WHERE parent_run_id = ? AND ${where.sql} ORDER BY started_at, id`,
    [parentRunId, ...where.params],
  )
  return rows.map(toRun)
}

/** The runs, newest first. */
export function listRuns(db: Db, scope: PersonScope, limit = 50): StoredRun[] {
  const where = personPredicate(scope)
  return db
    .all<RunRow>(
      `SELECT * FROM test_runs WHERE ${where.sql} ORDER BY started_at DESC, id DESC LIMIT ?`,
      [...where.params, limit],
    )
    .map(toRun)
}

/**
 * The runs that match a search, newest first.
 *
 * The search is the reader's own words, and it is matched against the **run's
 * id** and the **run's mission id** — the two things a reader can name
 * without reading a report.
 *
 * ## The scope is in the statement
 *
 * The predicate is the same one every other read in this file uses, and it is
 * applied **before** the search: a search that could reach another person's
 * run would be a search that told a stranger that run exists. The id is not
 * the question, the owner is (M8-T2, D-071).
 *
 * ## The needle is a needle, not a pattern
 *
 * The reader's text is **escaped** before it reaches SQLite's `LIKE`, so `%`
 * and `_` are the characters they typed and not wildcards. A search for `%`
 * therefore finds **nothing** — it does not find everything, which is what a
 * pattern would do, and a search that answers *"everything"* when it cannot
 * answer the question is a search that lies.
 *
 * ## An empty needle is the whole list
 *
 * A reader who has not typed anything is not searching, and the list is the
 * scope's whole list — the same rows `listRuns` returns, in the same order.
 */
export function searchRuns(
  db: Db,
  scope: PersonScope,
  needle: string,
  limit = 50,
): StoredRun[] {
  const where = personPredicate(scope)
  const text = needle.trim()

  if (text === '') {
    return db
      .all<RunRow>(
        `SELECT * FROM test_runs WHERE ${where.sql} ORDER BY started_at DESC, id DESC LIMIT ?`,
        [...where.params, limit],
      )
      .map(toRun)
  }

  const pattern = `%${escapeLike(text)}%`
  return db
    .all<RunRow>(
      `SELECT * FROM test_runs
        WHERE ${where.sql}
          AND (id LIKE ? ESCAPE '\\' OR mission_id LIKE ? ESCAPE '\\')
        ORDER BY started_at DESC, id DESC LIMIT ?`,
      [...where.params, pattern, pattern, limit],
    )
    .map(toRun)
}

/**
 * The reader's text, with the wildcards taken out of it.
 *
 * `LIKE`'s two wildcards are `%` (any run of characters) and `_` (any one
 * character). Both are escaped, and so is the escape character itself — so a
 * needle that ends in a backslash cannot swallow the `ESCAPE` clause that
 * follows it.
 */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`)
}

/**
 * The team a run is in, oldest first (D-061, M7).
 *
 * The team is **the run that started it** plus the runs that name it. So the
 * query is the root and its members, and the root is the run whose id the
 * members carry in `team_id`.
 *
 * A run that is in no team is its own team of one — the reader shows one
 * agent's work and does not pretend there was a team.
 *
 * **The scope applies to the whole query**, not only to the root: a team is
 * one person's team, and a member that belongs to somebody else is not in it.
 */
export function listTeamRuns(db: Db, runId: string, scope: PersonScope): StoredRun[] {
  const row = db.get<{ team_id: string | null }>(
    'SELECT team_id FROM test_runs WHERE id = ?',
    [runId],
  )
  const root = row?.team_id ?? runId

  const where = personPredicate(scope)
  const rows = db.all<RunRow>(
    `SELECT * FROM test_runs WHERE (id = ? OR team_id = ?) AND ${where.sql} ORDER BY started_at, id`,
    [root, root, ...where.params],
  )
  return rows.map(toRun)
}

/** How many runs are stored — the scope's own. */
export function countRuns(db: Db, scope: PersonScope): number {
  const where = personPredicate(scope)
  const row = db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM test_runs WHERE ${where.sql}`,
    [...where.params],
  )
  return row?.count ?? 0
}

/**
 * A row of `test_runs`, as the database hands it over.
 *
 * **Exported, and used by every reader of a run.** There was a second copy of
 * this shape in `src/db/read-campaign.ts`, and it was **thinner**: it did not
 * carry `person_id`, `agent_role`, `team_id`, `level_id`, `item_id`,
 * `item_effect` or `item_effect_count`. A second mapper is a second answer to
 * *"what does a run's row say?"*, and the two answers drifted — the hunt read
 * its runs through the thinner one, so a run's item never reached the hunt.
 * One shape, one mapper, one answer.
 */
export type RunRow = {
  id: string
  person_id: string | null
  mission_id: string | null
  campaign_id: string | null
  parent_run_id: string | null
  lead_id: string | null
  /** The quick look the run was bought with (D-125). Null when it was not. */
  look_id: string | null
  agent_role: string | null
  team_id: string | null
  /** The level the run played. Null when it played no level. */
  level_id: string | null
  /** The item the run carried (M9-T13, D-073). Null when it carried none. */
  item_id: string | null
  /** The effect that fired, and how much of it. Null means the item did not fire. */
  item_effect: string | null
  item_effect_count: number | null
  /**
   * The objective a person wrote (M11-T1).
   *
   * Null for every run that was not somebody's own question ✅ — a mission
   * run ✅, a level run ✅, a market run ✅. The **mission** column stays
   * empty for an objective run ✅ ✅, so the two cannot be confused ✅ ✅.
   */
  objective: string | null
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

/**
 * A row of `test_runs`, as the arena reads it.
 *
 * **One mapper for the whole application** — see `RunRow` above for why there
 * is not a second one.
 */
export function toRun(row: RunRow): StoredRun {
  return {
    id: row.id,
    ...(row.person_id === null ? {} : { personId: row.person_id }),
    ...(row.mission_id === null ? {} : { missionId: row.mission_id }),
    ...(row.campaign_id === null ? {} : { campaignId: row.campaign_id }),
    ...(row.parent_run_id === null ? {} : { parentRunId: row.parent_run_id }),
    ...(row.lead_id === null ? {} : { leadId: row.lead_id }),
    ...(row.look_id === null ? {} : { lookId: row.look_id }),
    ...(row.agent_role === null ? {} : { agentRole: row.agent_role }),
    ...(row.team_id === null ? {} : { teamId: row.team_id }),
    ...(row.level_id === null ? {} : { levelId: row.level_id }),
    ...(row.item_id === null ? {} : { itemId: row.item_id }),
    ...(row.item_effect === null ? {} : { itemEffect: row.item_effect }),
    ...(row.objective === null ? {} : { objective: row.objective }),
    ...(row.item_effect_count === null ? {} : { itemEffectCount: row.item_effect_count }),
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
