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
 * **v3** adds the **campaign** (D-052): one table for the campaign's own row
 * and its pool, and two columns on `test_runs` — which campaign a run belongs
 * to, and which run it follows. Two columns are added rather than a join
 * table because a run has **one** campaign and **one** parent, and a join
 * table would say that twice and allow a run to have two of each.
 *
 * The campaign's row carries **two** counters, not one: `actions_used` is
 * what finished runs spent, and `actions_reserved` is what an approved run
 * has claimed and not yet spent. The pool is the sum of the two, so a second
 * approval cannot spend what a first one has already claimed — the bound is
 * checked in the same statement that claims it, and two approvals that arrive
 * at the same moment cannot both win (D-034: the budget is hard).
 *
 * `verification_checks.says` is **what the check was about**, in the
 * verifier's own words. It is added here rather than in v2 because v2 has
 * already run in databases in the world, and a migration that has already run
 * is never edited. The card a player proves again has to say what it is
 * proving — a card that said only "check 2 failed" would be a card nobody
 * could choose.
 *
 * `test_runs.lead_id` names **the lead** the run was bought with. It is a
 * plain text column with no foreign key: the leads live in the source, not in
 * the database, so the column records which one was used — which is what lets
 * the arena rebuild that run's plan later and **prove it again** (M4-T7),
 * without keeping the text a plan typed anywhere (D-036).
 *
 * **v4** adds the **team** (D-061, M7): two columns on `test_runs`, and
 * nothing else. `agent_role` says **which agent** the run belongs to — the
 * Explorer or the Chaos Tester — and `team_id` says **which team** it is in,
 * naming the run that started the team.
 *
 * Both are **nullable**, and that is the point: a run written before this
 * migration belongs to no agent and to no team, and a reader must be able to
 * say so rather than guess. The rows are not rewritten — a migration that
 * changed old rows would be a migration that could lose them.
 *
 * `team_id` is **not** `parent_run_id`. The hunt's chain already uses
 * `parent_run_id` for two shapes — a wave that follows a wave, and a
 * re-verification that proves a card again — and the proof search tells them
 * apart by their shape (`src/domain/campaign/proof.ts`). A team's second run
 * is neither, so it gets its own column rather than being mistaken for a
 * proof.
 *
 * **v5** adds the **room** (D-071, M8): the `people` table, and one column on
 * each of the two things a person owns - `test_runs.person_id` and
 * `campaigns.person_id`.
 *
 * The table holds **accounts**, and an account is a name and a **password
 * hash** - never the password. The hash and the salt are two separate columns
 * because the salt is not a secret: it is stored *next to* the hash, and it is
 * what stops two people with the same password from having the same hash.
 *
 * `people.is_local` marks the **built-in operator** of a loopback arena, and the
 * migration creates exactly one such row: `local`. It has **no password** - the
 * hash is the empty string, which no password can ever produce - and it is
 * flagged, so "the local operator cannot be signed in as" is a property of the
 * row rather than a special case in the sign-in route. Its `created_at` is
 * `0`: it was never created, it is the machine.
 *
 * The two `person_id` columns are **nullable**, and that is the point: a run
 * written before this migration belongs to **nobody**, and a reader must be
 * able to say so rather than guess. The rows are not rewritten - a migration
 * that changed old rows would be a migration that could lose them.
 *
 * **v6** adds the **roguelike** (D-072, D-073): the levels, the runs that
 * play them, and the person's own inventory. Three tables and four columns,
 * and every one of them is **additive** - a run written before the game
 * existed says nothing about a level, an item or an effect, and is not
 * rewritten into saying something.
 *
 * ### The level and its boss are two rows
 *
 * A level is **private in one respect only** - the boss it hides (D-072 §5).
 * So the public face gets a table of its own and the boss gets another one,
 * and the public table has **no column** that could hold the family id: a read
 * of the public level cannot take the answer with it, because there is
 * nothing there to take. It is the same split the code has
 * (`public-level.ts` and `level.ts`), kept in the database as well.
 *
 * The boss's row is keyed by the level, so a level has **one** boss and a boss
 * belongs to **one** level.
 *
 * ### The catalogue of items is code, and the table records what happened
 *
 * The six items are the catalogue's, and the catalogue is **pure** - it lives
 * in the source, exactly as the leads do (`test_runs.lead_id`) and exactly as
 * the missions' catalogue does. So the table records **which** item a run
 * carried and **what it did**, and the words for an item live where the item
 * is defined.
 *
 * That is D-073 §5's rule: *"the item's effect has to be **recorded when it
 * fires**, not inferred afterwards from the rows"*. So a run's row says
 * `item_effect` - the effect's name - and `item_effect_count` - how much of
 * it. **A null effect means the item did not fire**, and the report says so
 * (D-073 rule 1). An effect with no count is an effect that has no amount
 * (`forgiveOneInconclusive`).
 *
 * ### The inventory is a person's own
 *
 * `person_items` is the **inventory**: which person holds which item, and
 * which run earned it. Its key is `(person_id, item_id)`, because there is
 * **one item per family** (D-073 §1) - holding the same item twice would be
 * saying the same thing twice. A level may belong to nobody (a row that
 * belongs to nobody belongs to nobody); an inventory row may not, because an
 * inventory row that belongs to nobody belongs to nobody either - and nobody
 * has an inventory.
 *
 * A later migration is **added**, never edited. Editing a migration that has
 * already run means a database in the world has a shape that the file does
 * not describe.
 *
 * **v7** adds **the quick look** (D-125): one column on `test_runs`, and
 * nothing else.
 *
 * `test_runs.lead_id` names **the lead** the run was bought with, and it is
 * a plain text column with no foreign key - the leads live in the source, not
 * in the database. A **look** is a different thing: it claims nothing, it
 * enters no raid, and it is not a lead. So it gets a column of its own,
 * `look_id`, and **a row names one or the other and never both** - a column
 * named `lead_id` holding a look's id would be a label that lies about what
 * was bought.
 *
 * The column is **nullable**, and that is the point: a run written before
 * this migration was bought with a probe, or was not bought at all, and a
 * reader must be able to say so rather than guess. The rows are not rewritten
 * - a migration that changed old rows would be a migration that could lose
 * them.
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
  {
    version: 3,
    name: 'the campaign: its pool, and the chain of runs that made it up',
    statements: [
      `CREATE TABLE IF NOT EXISTS campaigns (
         id               TEXT PRIMARY KEY,
         name             TEXT NOT NULL,
         started_at       INTEGER NOT NULL,
         completed_at     INTEGER,
         action_budget    INTEGER NOT NULL,
         actions_used     INTEGER NOT NULL DEFAULT 0,
         actions_reserved INTEGER NOT NULL DEFAULT 0,
         status           TEXT NOT NULL
       )`,
      `ALTER TABLE test_runs ADD COLUMN campaign_id TEXT REFERENCES campaigns(id)`,
      `ALTER TABLE test_runs ADD COLUMN parent_run_id TEXT REFERENCES test_runs(id)`,
      `ALTER TABLE test_runs ADD COLUMN lead_id TEXT`,
      `ALTER TABLE verification_checks ADD COLUMN says TEXT`,
    ],
  },
  {
    version: 4,
    name: 'the team: which agent a run belongs to, and which team it is in',
    statements: [
      `ALTER TABLE test_runs ADD COLUMN agent_role TEXT`,
      `ALTER TABLE test_runs ADD COLUMN team_id TEXT`,
    ],
  },
  {
    version: 5,
    name: 'the room: an account per person, and the rows that belong to one',
    statements: [
      `CREATE TABLE IF NOT EXISTS people (
         id            TEXT PRIMARY KEY,
         name          TEXT NOT NULL UNIQUE,
         password_hash TEXT NOT NULL,
         password_salt TEXT NOT NULL,
         is_local      INTEGER NOT NULL DEFAULT 0,
         created_at    INTEGER NOT NULL
       )`,
      `INSERT OR IGNORE INTO people (id, name, password_hash, password_salt, is_local, created_at)
         VALUES ('local', 'local', '', '', 1, 0)`,
      `ALTER TABLE test_runs ADD COLUMN person_id TEXT REFERENCES people(id)`,
      `ALTER TABLE campaigns ADD COLUMN person_id TEXT REFERENCES people(id)`,
    ],
  },
  {
    version: 6,
    name: 'the roguelike: the levels, the runs that play them, and the inventory',
    statements: [
      `CREATE TABLE IF NOT EXISTS levels (
         id          TEXT PRIMARY KEY,
         person_id   TEXT REFERENCES people(id),
         seed        TEXT NOT NULL,
         app         TEXT NOT NULL,
         archetypes  TEXT NOT NULL,
         content     TEXT NOT NULL,
         objective   TEXT NOT NULL,
         route       TEXT NOT NULL,
         brief       TEXT NOT NULL,
         author      TEXT NOT NULL,
         created_at  INTEGER NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS level_bosses (
         level_id   TEXT PRIMARY KEY REFERENCES levels(id),
         family_id  TEXT NOT NULL,
         variant    TEXT NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS person_items (
         person_id          TEXT NOT NULL REFERENCES people(id),
         item_id            TEXT NOT NULL,
         unlocked_by_run_id TEXT REFERENCES test_runs(id),
         unlocked_at        INTEGER NOT NULL,
         PRIMARY KEY (person_id, item_id)
       )`,
      `ALTER TABLE test_runs ADD COLUMN level_id TEXT REFERENCES levels(id)`,
      `ALTER TABLE test_runs ADD COLUMN item_id TEXT`,
      `ALTER TABLE test_runs ADD COLUMN item_effect TEXT`,
      `ALTER TABLE test_runs ADD COLUMN item_effect_count INTEGER`,
    ],
  },
  {
    version: 7,
    name: 'the quick look: a run that was a peek, and not a probe',
    statements: [`ALTER TABLE test_runs ADD COLUMN look_id TEXT`],
  },
  {
    version: 8,
    name: 'the level’s objective in Thai — the report reads the row, and the row had only one',
    // **Additive** ✅ — one column, and nothing is dropped ✅. The row that
    // carries a level written **before** this migration has no Thai
    // objective ✅, and the report then shows the English one alone ✅ —
    // which is true ✅, not a hole ✅.
    statements: [`ALTER TABLE levels ADD COLUMN objective_th TEXT`],
  },
  {
    version: 9,
    name: 'the objective a person wrote — the run’s own row keeps the question',
    // **Additive** ✅ — one column, and nothing is dropped ✅. A row written
    // **before** this migration has no objective ✅ — it was a mission run, a
    // level run or a market run ✅ — and the report then says what that run
    // was for ✅ (the mission's own objective ✅, or the level's ✅), which is
    // true ✅.
    //
    // **The objective is a column of its own** ✅ (the PM's answer,
    // 2026-11-22 ✅ ✅): the **mission** column stays empty for an objective
    // run ✅ ✅ — the catalogue does not have this question ✅ ✅ — so a row
    // that named a mission and a row that named an objective cannot be
    // confused ✅ ✅.
    statements: [`ALTER TABLE test_runs ADD COLUMN objective TEXT`],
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
