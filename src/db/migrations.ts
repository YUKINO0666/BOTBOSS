/**
 * The database's own history.
 *
 * Spec §7 asks for *"a small local database"* and for *"database migrations or
 * a documented schema initialization process"*, and the implementation plan
 * (M5-T1) asks for **versioned migrations that are never destructive**. So the
 * schema is a list of numbered migrations, each applied exactly once, each
 * recorded in `schema_migrations` — and **a migration that would destroy data
 * is refused before it runs**.
 *
 * ## Why "never destructive" is a rule and not a promise
 *
 * A migration that drops a column takes the data with it, and the schema file
 * is the only record of what was there. So the rule is checked in code:
 * `assertNonDestructive` reads every statement of a migration and refuses the
 * ones that would throw data away — `DROP TABLE`, `DROP COLUMN`, `DROP INDEX`,
 * `DELETE FROM`, `TRUNCATE`.
 *
 * The refusal happens when the migration is **applied**, not when it is
 * written, so a migration that was added by mistake cannot be run by accident
 * and cannot be run by somebody who did not read the rule.
 *
 * ## Why the list is here and not in the code that opens the database
 *
 * The migrations are **pure data**: this file has no SQLite import and no I/O,
 * so it can be read, checked and unit-tested without a database. The runner —
 * the part that talks to SQLite — lives in `src/db/database.ts`.
 */

/** One numbered step of the schema's history. */
export type Migration = {
  /** The version this migration brings the database to. */
  version: number
  /** What the migration does, in one line. For the log and for the table. */
  name: string
  /** The statements, in order. They run inside one transaction. */
  statements: readonly string[]
}

/**
 * The migrations, in order.
 *
 * **v1** is the data model of spec §7: Mission, TestRun, TestStep, Evidence
 * and BugReport, and nothing else.
 *
 * **v2** adds the table the **report** is built from: the run's checks and
 * what came of them. It is added rather than folded into v1 on purpose — a
 * migration that only adds a table cannot lose anything, and that is the
 * shape the v1→v2 test proves.
 *
 * A later migration is **added**, never edited. Editing a migration that has
 * already run means a database in the world has a shape that the file does
 * not describe.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'the data model of spec §7',
    statements: [
      `CREATE TABLE IF NOT EXISTS missions (
         id            TEXT PRIMARY KEY,
         title         TEXT NOT NULL,
         description   TEXT NOT NULL,
         objective     TEXT NOT NULL,
         target_type   TEXT NOT NULL,
         difficulty    TEXT NOT NULL,
         created_at    INTEGER NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS test_runs (
         id             TEXT PRIMARY KEY,
         mission_id     TEXT REFERENCES missions(id),
         target_url     TEXT NOT NULL,
         status         TEXT NOT NULL,
         started_at     INTEGER NOT NULL,
         completed_at   INTEGER,
         action_count   INTEGER NOT NULL DEFAULT 0,
         result_summary TEXT NOT NULL,
         planner_mode   TEXT NOT NULL,
         stop_reason    TEXT NOT NULL,
         stop_detail    TEXT NOT NULL,
         max_actions    INTEGER NOT NULL,
         elapsed_ms     INTEGER NOT NULL,
         confirmed_by   TEXT
       )`,
      `CREATE TABLE IF NOT EXISTS test_steps (
         id                   TEXT PRIMARY KEY,
         run_id               TEXT NOT NULL REFERENCES test_runs(id),
         sequence             INTEGER NOT NULL,
         agent_role           TEXT NOT NULL,
         action_type          TEXT NOT NULL,
         sanitized_action_input TEXT NOT NULL,
         status               TEXT NOT NULL,
         expected_outcome     TEXT,
         actual_outcome       TEXT,
         error_message        TEXT,
         duration_ms          INTEGER
       )`,
      `CREATE TABLE IF NOT EXISTS evidence (
         id            TEXT PRIMARY KEY,
         run_id        TEXT NOT NULL REFERENCES test_runs(id),
         step_id       TEXT REFERENCES test_steps(id),
         type          TEXT NOT NULL,
         relative_path TEXT NOT NULL,
         description   TEXT NOT NULL,
         created_at    INTEGER NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS bug_reports (
         id                 TEXT PRIMARY KEY,
         run_id             TEXT NOT NULL REFERENCES test_runs(id),
         title              TEXT NOT NULL,
         description        TEXT NOT NULL,
         severity           TEXT NOT NULL,
         confidence         REAL NOT NULL,
         verification_status TEXT NOT NULL,
         reproduction_steps TEXT NOT NULL,
         expected_behavior  TEXT NOT NULL,
         actual_behavior    TEXT NOT NULL,
         evidence_ids       TEXT NOT NULL,
         created_at         INTEGER NOT NULL
       )`,
    ],
  },
  {
    version: 2,
    name: 'the checks a run made, and what came of them',
    statements: [
      `CREATE TABLE IF NOT EXISTS verification_checks (
         id            TEXT PRIMARY KEY,
         run_id        TEXT NOT NULL REFERENCES test_runs(id),
         check_index   INTEGER NOT NULL,
         kind          TEXT NOT NULL,
         strength      TEXT NOT NULL,
         verdict       TEXT NOT NULL,
         reason        TEXT NOT NULL,
         evidence_count INTEGER NOT NULL
       )`,
    ],
  },
]

/**
 * The statements that would throw data away.
 *
 * Matched case-insensitively, with the word boundary on both sides, so
 * `DROP TABLE` is found and a column called `dropped_at` is not.
 */
const DESTRUCTIVE = [
  /\bDROP\s+TABLE\b/i,
  /\bDROP\s+COLUMN\b/i,
  /\bDROP\s+INDEX\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bTRUNCATE\b/i,
]

/**
 * Refuse a migration that would destroy data.
 *
 * Returns the statement that was refused, or `undefined` when the migration
 * is safe. It is called by the runner on every migration, every time — a
 * migration that was written before the rule existed is caught the first time
 * it is opened, not the first time somebody remembers the rule.
 */
export function assertNonDestructive(migration: Migration): string | undefined {
  for (const statement of migration.statements) {
    for (const pattern of DESTRUCTIVE) {
      if (pattern.test(statement)) {
        return statement
      }
    }
  }
  return undefined
}
