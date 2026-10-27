import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

import { assertNonDestructive, MIGRATIONS, type Migration } from './migrations'

/**
 * The database, and the migrations that build it.
 *
 * **This is the only place in the application that touches SQLite** (see
 * CLAUDE.md, "Architecture boundaries"). Everything else — the runner, the
 * repositories, the report page — goes through the functions here, so there is
 * one place where the file is opened, the pragmas are set and the migrations
 * are applied.
 *
 * ## Why the built-in and not a dependency
 *
 * `node:sqlite` ships with Node 22 (the project's floor), so the persistence
 * layer costs **no new dependency** — which is the project's rule: a
 * dependency is added only with the PM's approval, and a dependency is a thing
 * that can carry a vulnerability and a size. The module is still marked
 * experimental by Node 22, so it prints a warning on first use; that warning
 * belongs in the log rather than being hidden.
 *
 * ## Why the migrations run on every open
 *
 * A migration that is applied when the process starts is a migration that
 * cannot be forgotten, and `schema_migrations` makes it **idempotent**: a
 * database that is already at the latest version applies nothing and is
 * unchanged. The versions are applied in order, each inside its own
 * transaction, so a migration that fails leaves the database at the version
 * before it rather than half-way through.
 */

/** Where the database lives, unless the caller says otherwise. */
export const DEFAULT_DATABASE_PATH = 'storage/arena.db'

/** A value SQLite can hold. Booleans are converted to 0 and 1. */
export type SqlValue = string | number | bigint | null | Uint8Array | boolean | undefined

/** A row, as SQLite hands it back. */
export type Row = Record<string, unknown>

/**
 * The database, with the little bit of care SQLite needs.
 *
 * A thin wrapper rather than a bare `DatabaseSync`, because two things are
 * easy to get wrong by hand and painful to get wrong everywhere:
 *
 * - **a boolean is not a value SQLite holds.** Binding one throws, so every
 *   boolean is turned into 0 or 1 here, once.
 * - **`undefined` is not `NULL`.** Binding `undefined` throws too, so it is
 *   turned into `NULL` here, once.
 */
export class Db {
  readonly #db: DatabaseSync
  readonly #path: string

  constructor(file: string) {
    this.#path = file
    this.#db = new DatabaseSync(file)

    // Foreign keys: in SQLite itself they are **off by default**, and a
    // constraint that is not enforced is not a constraint — a run could be
    // deleted while its own steps were still there, and the data would
    // disappear quietly.
    //
    // `node:sqlite` turns them on by default (`enableForeignKeyConstraints`
    // defaults to true), so this line is belt and braces. It stays because the
    // project must not depend on a driver's default for a rule: a future
    // driver, or a future option, must not be able to turn the constraint off
    // by accident. The rule is in the schema too — the `REFERENCES` clauses
    // are what make it a constraint at all.
    this.#db.exec('PRAGMA foreign_keys = ON')
    // Write-ahead logging: a run that is interrupted mid-write leaves the
    // records that were already committed readable and intact (M5-T6).
    this.#db.exec('PRAGMA journal_mode = WAL')
  }

  /** Where the database file is. */
  get file(): string {
    return this.#path
  }

  /** Run one or more statements, with no parameters. */
  exec(sql: string): void {
    this.#db.exec(sql)
  }

  /**
   * Run one statement.
   *
   * The result says how many rows the statement touched. That number is how
   * a **bounded** write reports what it did: the campaign's pool is claimed
   * with `UPDATE … WHERE actions_used + actions_reserved + ? <= action_budget`,
   * and a statement that touched no row is a claim that was refused. The
   * decision is made by SQLite, in one statement, so two claims that arrive
   * at the same moment cannot both be granted.
   */
  run(sql: string, params: readonly SqlValue[] = []): { changes: number } {
    const result = this.#db.prepare(sql).run(...bind(params))
    return { changes: Number(result.changes) }
  }

  /** The first row a statement returns, or `undefined`. */
  get<T extends Row = Row>(sql: string, params: readonly SqlValue[] = []): T | undefined {
    return this.#db.prepare(sql).get(...bind(params)) as T | undefined
  }

  /** Every row a statement returns. */
  all<T extends Row = Row>(sql: string, params: readonly SqlValue[] = []): T[] {
    return this.#db.prepare(sql).all(...bind(params)) as T[]
  }

  /**
   * Run a function inside a transaction.
   *
   * The whole function is one unit: if it throws, nothing it did is kept. That
   * is what makes an interrupted run harmless — a run that died half-way
   * leaves the rows it had already written, and leaves nothing half-written.
   */
  transaction<T>(fn: () => T): T {
    this.#db.exec('BEGIN')
    try {
      const result = fn()
      this.#db.exec('COMMIT')
      return result
    } catch (error) {
      this.#db.exec('ROLLBACK')
      throw error
    }
  }

  /** Close the database. */
  close(): void {
    this.#db.close()
  }
}

/** The values, as SQLite can hold them. */
function bind(params: readonly SqlValue[]): (string | number | bigint | null | Uint8Array)[] {
  return params.map((value) => {
    if (value === undefined) return null
    if (typeof value === 'boolean') return value ? 1 : 0
    return value
  })
}

/**
 * Apply the migrations that have not been applied yet.
 *
 * Each migration runs in its own transaction and is recorded in
 * `schema_migrations`, so:
 *
 * - opening a database that is already current applies **nothing**;
 * - a migration that fails leaves the database at the version before it;
 * - a migration that would **destroy** data is refused before it runs.
 *
 * The list can be given, so the v1→v2 test can apply v1 on its own and then
 * let the real list finish the job.
 */
export function applyMigrations(
  db: Db,
  migrations: readonly Migration[] = MIGRATIONS,
  now: () => number = Date.now,
): number {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
            version    INTEGER PRIMARY KEY,
            name       TEXT NOT NULL,
            applied_at INTEGER NOT NULL
          )`)

  const applied = new Set(
    db.all<{ version: number }>('SELECT version FROM schema_migrations').map((row) => row.version),
  )

  const ordered = [...migrations].sort((a, b) => a.version - b.version)
  for (const migration of ordered) {
    if (applied.has(migration.version)) continue

    const destructive = assertNonDestructive(migration)
    if (destructive !== undefined) {
      throw new Error(
        `migration ${migration.version} (${migration.name}) would destroy data, and a migration here never does: ${destructive.trim()}`,
      )
    }

    db.transaction(() => {
      for (const statement of migration.statements) {
        db.exec(statement)
      }
      db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
        migration.version,
        migration.name,
        now(),
      ])
    })
  }

  return currentVersion(db)
}

/** The version the database is at. */
export function currentVersion(db: Db): number {
  const row = db.get<{ version: number }>('SELECT MAX(version) AS version FROM schema_migrations')
  return row?.version ?? 0
}

/**
 * Open a database, and bring it up to date.
 *
 * The file's directory is created if it does not exist, so a fresh checkout
 * does not have to be prepared by hand before the arena can run.
 */
export function openDatabase(file: string = path.join(process.cwd(), DEFAULT_DATABASE_PATH)): Db {
  mkdirSync(path.dirname(file), { recursive: true })
  const db = new Db(file)
  applyMigrations(db)
  return db
}

/**
 * The arena's database, for the process.
 *
 * On `globalThis`, so it survives a module reload — the dev server reloads a
 * route module when its source changes, and a database that was closed and
 * reopened on every reload would leave a WAL file behind each time.
 */
const DATABASE_KEY = '__botBossArenaDatabase'

/** The process's database. Opened on first use. */
export function arenaDatabase(): Db {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[DATABASE_KEY]
  if (existing instanceof Db) return existing

  const db = openDatabase()
  holder[DATABASE_KEY] = db
  return db
}

/** Close the process's database. For tests. */
export function closeArenaDatabase(): void {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[DATABASE_KEY]
  if (existing instanceof Db) {
    existing.close()
    delete holder[DATABASE_KEY]
  }
}
