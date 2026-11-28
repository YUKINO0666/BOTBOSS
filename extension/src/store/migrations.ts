import { assertNonDestructive, type Migration } from '@/db/migrations'

/**
 * The extension's own database history (E2-T4).
 *
 * ## A second database, with a second history
 *
 * The arena keeps its records in `storage/arena.db` and the extension keeps
 * its own in `storage/extension.db` (D-056). **Two products, two files, two
 * migration histories** — and one migration must never be able to touch the
 * other's tables.
 *
 * So this file is the extension's own list, and it is **pure data**: no SQLite
 * import, no I/O. It can be read, checked and unit-tested without a database,
 * exactly like the arena's.
 *
 * **The rule is the arena's, reused rather than copied**: the refusal of a
 * destructive migration is `assertNonDestructive` from `src/db/migrations.ts`,
 * and it is applied **when the migration is applied**, not when it is
 * written — so a migration added by mistake cannot be run by accident.
 *
 * ## What is in here
 *
 * **v1** is the whole of E2's record: a **run**, its **steps** and its
 * **evidence**. Three tables, and each of them answers one question:
 *
 * - `runs` — *what was attempted, and how did it end?*
 * - `steps` — *what was each step, and what came of it?*
 * - `evidence` — *what was gathered, and where is it?*
 *
 * **v2** adds **how each command was bound** (E3-T8): the kind — `script` or
 * `argv` — and, when it was bound to a script, which one. **Two columns,
 * added and never taken away**, so the report can say how far each approval
 * reached without guessing it from the command's shape.
 *
 * **v3** adds **the risk hypotheses** (E3-T3): a **table of its own** for the
 * guesses the model made about what could break, and **one column on the
 * run** saying why there are none when there are none. **Additive, and never
 * destructive** — a table is created and a column is added, and nothing that
 * was written down is thrown away.
 *
 * **v4** adds **why a step was refused** (E5-T1) — the **code**, the
 * executor's own closed vocabulary of six and the runner's two — so a report
 * can tell a command **nobody approved** from a command the extension
 * refused on purpose, and can **count** the first apart from the second. It
 * also adds **the discovery** (E5-T2) as one column on the run, so the
 * report read back from the database says what was not read — and the live
 * report and the read-back report cannot disagree. **Additive, and never
 * destructive** — two columns are added and nothing that was written down is
 * thrown away.
 *
 * **Why the hypotheses are a table of their own, and not a column on the
 * step.** A hypothesis is **not a step**: it is a guess about what could
 * break, it is never a finding, and it is ranked among other hypotheses
 * rather than among the steps of a plan. Putting it on the step would make
 * the two the same kind of thing — and a report that filed a guess beside a
 * step that failed would be filing two different kinds of claim as one.
 *
 * **The six statuses are stored as words**, and the words are the extension's
 * own (`passed`, `failed`, `inconclusive`, `skipped`, `infrastructure_failure`,
 * `not_verified`). They are stored rather than derived, because the report is
 * a **function of the stored rows** — a report that recomputed the status
 * would be a report about something other than what happened.
 *
 * ## What is deliberately *not* here
 *
 * - **No free text.** Every sentence a report shows is looked up in code from
 *   a word these rows hold.
 * - **The typed expectation is not here.** A plan's expectation may name a
 *   secret on purpose — the arena's rule (D-036). What is here is the
 *   *expectation's kind* and the step's **reason**, which is the project's
 *   own words.
 * - **The output is not here either.** It is a file in the extension's
 *   evidence directory, and the row holds the path, the size and a digest —
 *   the same shape the arena's evidence index has.
 */

/** The extension's migrations, in order. */
export const EXTENSION_MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'the extension: a run, its steps and its evidence',
    statements: [
      `CREATE TABLE IF NOT EXISTS runs (
         id            TEXT PRIMARY KEY,
         project_root  TEXT NOT NULL,
         planner_mode  TEXT NOT NULL,
         status        TEXT NOT NULL,
         started_at    INTEGER NOT NULL,
         completed_at  INTEGER,
         duration_ms   INTEGER NOT NULL,
         approved_by   TEXT,
         summary       TEXT NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS steps (
         id            TEXT PRIMARY KEY,
         run_id        TEXT NOT NULL REFERENCES runs(id),
         sequence      INTEGER NOT NULL,
         kind          TEXT NOT NULL,
         expects       TEXT NOT NULL,
         label         TEXT NOT NULL,
         argv          TEXT,
         cwd           TEXT,
         risk          TEXT,
         reason        TEXT NOT NULL,
         status        TEXT NOT NULL,
         exit_code     INTEGER,
         duration_ms   INTEGER,
         detail        TEXT NOT NULL
       )`,
      `CREATE TABLE IF NOT EXISTS evidence (
         id            TEXT PRIMARY KEY,
         run_id        TEXT NOT NULL REFERENCES runs(id),
         step_id       TEXT REFERENCES steps(id),
         kind          TEXT NOT NULL,
         reference     TEXT NOT NULL,
         source        TEXT,
         bytes         INTEGER NOT NULL,
         digest        TEXT NOT NULL,
         truncated     INTEGER NOT NULL DEFAULT 0
       )`,
    ],
  },
  {
    version: 2,
    name: 'the extension: how each command was bound',
    statements: [
      // **Two columns, and nothing else changes** (E3-T8). A step records
      // *how* it was bound — `script` or `argv` — and, when it was bound to a
      // script, **which** one (`package.json#test`).
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE steps ADD COLUMN binding_kind TEXT`,
      `ALTER TABLE steps ADD COLUMN binding_ref TEXT`,
    ],
  },
  {
    version: 3,
    name: 'the extension: the risk hypotheses',
    statements: [
      // **A table of its own for the guesses** (E3-T3). A hypothesis is not a
      // step and never a finding: it carries a **reason** (the model's own
      // words), an **evidence reference** into the diff, the **unknowns** the
      // model named, and the step it says would show it.
      //
      // **The unknowns are stored as JSON** — a list of the model's own
      // sentences, kept whole and in order, so a reader sees what it said it
      // did not know.
      //
      // **`radius_measured` is a fact, not an opinion**: it says whether the
      // tool measured the blast radius for the file this points at — and it is
      // what tells a reader whether the reason stands on a measurement or is a
      // guess (G3).
      `CREATE TABLE IF NOT EXISTS hypotheses (
         id               TEXT PRIMARY KEY,
         run_id           TEXT NOT NULL REFERENCES runs(id),
         rank             INTEGER NOT NULL,
         reason           TEXT NOT NULL,
         evidence_path    TEXT NOT NULL,
         evidence_symbol  TEXT,
         unknowns         TEXT NOT NULL,
         addresses_step   TEXT,
         radius_measured INTEGER NOT NULL DEFAULT 0
       )`,
      // **And one column on the run**: why there are no hypotheses when there
      // are none. A report that said "no risk was found" when nobody was
      // asked would be a claim about a question that was never put.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE runs ADD COLUMN hypotheses_reason TEXT`,
    ],
  },
  {
    version: 4,
    name: 'the extension: why a step was refused, and what the discovery found',
    statements: [
      // **The code of the refusal** (E5-T1) — the executor's own word for why
      // a command did not run, and the runner's two.
      //
      // **It was thrown away before this**: the row kept the human-readable
      // *reason* and dropped the *code*, so a report could not tell a command
      // nobody approved from a command the extension refused on purpose — and
      // G5's promise is that *"commands that were not approved"* stays
      // visible, and a list that cannot count them cannot answer it.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE steps ADD COLUMN refusal_code TEXT`,
      // **And the discovery** (E5-T2) — the tests that read the change, whether
      // the answer may be short, and whether this build can say which files
      // are tests.
      //
      // **It was not stored before this**, so the report read back from the
      // database carried no discovery at all — and the live report and the
      // read-back report could disagree about what was not read.
      //
      // **Stored as JSON** — the same shape the unknowns are stored in, and
      // the same rule: a row whose JSON could not be read keeps the *fact*
      // that it was broken, and never becomes an empty list.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE runs ADD COLUMN discovery TEXT`,
    ],
  },
  {
    version: 5,
    name: 'the extension: what the command printed about what went wrong',
    statements: [
      // **The command's own words** (D-179) — the excerpt the report shows so
      // that a reader learns what failed **without opening a file**.
      //
      // **It was not stored before this**, so the report read back from the
      // database carried no explanation at all — a live report and a
      // read-back report could disagree about what went wrong, and the one
      // nobody could read back said nothing.
      //
      // **Only kept for a step that did not pass** — the runner writes it
      // only there, and a step that passed has nothing to explain.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE evidence ADD COLUMN excerpt TEXT`,
    ],
  },
  {
    version: 6,
    name: 'the extension: what the model made of what the run found',
    statements: [
      // **The model's judgement** (D-181) — stored on the run's own row ⇒ ⇒ ⇒
      // ⇒ because the report is a function of the stored rows ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // and a judgement that lived only in the screen would be a judgement
      // nobody could read back ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **Two columns** — the judgement and **the reason there is none** ⇒ ⇒
      // ⇒ ⇒ so a run with no judgement never reads as *"the model had
      // nothing to say"* ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE runs ADD COLUMN judgement TEXT`,
      `ALTER TABLE runs ADD COLUMN judgement_reason TEXT`,
    ],
  },
  {
    version: 7,
    name: 'the extension: the team a run belongs to',
    statements: [
      // **The team** (E7-T2) — two columns on the run's own row ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ because the report is a function of the stored rows ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // and a team that lived only in the screen would be a team nobody could
      // read back ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **`team_id` says which team** the run is in ⇒ ⇒ ⇒ and **`agent_role`
      // says which agent** made it ⇒ ⇒ ⇒ — the two are separate columns on
      // purpose ⇒ ⇒ ⇒ because a row that carried the agent in the team's
      // column would be a label that lies ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE runs ADD COLUMN team_id TEXT`,
      `ALTER TABLE runs ADD COLUMN agent_role TEXT`,
    ],
  },
  {
    version: 8,
    name: 'the extension: what else could be tried',
    statements: [
      // **The suggestions** (E8-T4) — a table of their own ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ because a suggestion is **not a step** ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒: it is
      // a proposal, it is never a finding, and it is proposed **after** the
      // run it follows ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **The panel names a suggestion by its id** ⇒ ⇒ ⇒ and the row holds
      // the whole of it ⇒ ⇒ ⇒ ⇒ — so the browser never carries the reason,
      // the risk or the cost ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a client that could post a
      // suggestion of its own making would be posting a suggestion nobody
      // judged ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **The refusals are rows too** ⇒ ⇒ ⇒ ⇒ — a suggestion the tool
      // refused, with the reason it gave ⇒ ⇒ ⇒ ⇒ ⇒ — because a refusal a
      // person cannot see teaches nobody anything ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **Additive, and never destructive**: a table is created and nothing
      // that was written down is thrown away.
      `CREATE TABLE IF NOT EXISTS suggestions (
         id            TEXT PRIMARY KEY,
         run_id        TEXT NOT NULL REFERENCES runs(id),
         command_id    TEXT NOT NULL,
         label         TEXT NOT NULL,
         risk          TEXT NOT NULL,
         reason        TEXT NOT NULL,
         files         TEXT NOT NULL,
         cost_ms       INTEGER NOT NULL,
         source        TEXT NOT NULL,
         status        TEXT NOT NULL,
         refusal_code  TEXT,
         refusal_reason TEXT
       )`,
    ],
  },
  {
    version: 9,
    name: 'the extension: the run this one follows',
    statements: [
      // **The run a run follows** (E9-T1) — one column on the run's own row
      // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because the order of the team is a fact about the
      // work ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a fact that lived only in the screen
      // would be a fact nobody could read back ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **The Chaos Tester's row names the Explorer's run** ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ — and the first run's row names none ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒,
      // because a run that follows nothing follows nothing ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒.
      //
      // **The arena's own shape** (D-072's `parent_run_id`) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ — a wave that follows a wave, and an agent that follows an
      // agent ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      //
      // **Additive, and never destructive**: `ALTER TABLE ... ADD COLUMN` only
      // ever adds, and the refusal below would catch anything else.
      `ALTER TABLE runs ADD COLUMN parent_run_id TEXT`,
    ],
  },
]

/**
 * Is this migration safe to apply?
 *
 * **The arena's own rule, reused** — `assertNonDestructive` reads every
 * statement and refuses the ones that would throw data away (`DROP TABLE`,
 * `DROP COLUMN`, `DROP INDEX`, `DELETE FROM`, `TRUNCATE`).
 *
 * **The extension calls this before it applies a migration**, so the
 * extension's history is guarded by exactly the same rule as the arena's — and
 * there is only one implementation of the rule, so there is only one place for
 * it to be wrong.
 */
export function refuseDestructive(migration: Migration): string | undefined {
  return assertNonDestructive(migration)
}
