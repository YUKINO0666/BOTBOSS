import { mkdirSync } from 'node:fs'
import path from 'node:path'

import { Db, applyMigrations, currentVersion } from '@/db/database'

import { EXTENSION_MIGRATIONS } from './migrations'

/**
 * The extension's own database (E2-T4).
 *
 * ## A second store, and the machinery is **reused**, not copied
 *
 * The arena opens `storage/arena.db`; the extension opens
 * `storage/extension.db`. **Two products, two files, two migration
 * histories** (D-056) — and a migration in one can never touch the other's
 * tables, because they are different tables in different files.
 *
 * But the **machinery is the arena's**: the `Db` class (the pragmas, the
 * boolean binding, the transaction), the `applyMigrations` runner (the
 * idempotence, the per-migration transaction, the refusal of a destructive
 * migration) and `assertNonDestructive` are all **imported from
 * `src/db/`**, not written a second time.
 *
 * **That is the whole point of D-056.** Two copies of a migration runner is
 * one more place for a bug to live, and the arena's runner has been
 * mutation-tested for four milestones.
 *
 * ## The one thing that is the extension's own
 *
 * **The migration list.** `openDatabase` from the arena applies the arena's
 * migrations, so the extension does **not** use it — it opens the `Db`
 * itself and applies `EXTENSION_MIGRATIONS`. The arena's tables never exist
 * in the extension's file, and the extension's tables never exist in the
 * arena's.
 */

/** Where the extension's database lives, unless the caller says otherwise. */
export const EXTENSION_DATABASE_PATH = 'storage/extension.db'

/**
 * Open the extension's database, and bring it up to date.
 *
 * **The file's directory is created if it does not exist**, so a fresh
 * checkout does not have to be prepared by hand.
 */
export function openExtensionDatabase(
  file: string = path.join(process.cwd(), EXTENSION_DATABASE_PATH),
): Db {
  mkdirSync(path.dirname(file), { recursive: true })
  const db = new Db(file)
  applyMigrations(db, EXTENSION_MIGRATIONS)
  return db
}

/** The version the extension's database is at. */
export function extensionDatabaseVersion(db: Db): number {
  return currentVersion(db)
}

/**
 * The extension's database, for the process.
 *
 * **On `globalThis`**, exactly as the arena's is — so a module reload in the
 * extension host does not leave a WAL file behind each time.
 */
const DATABASE_KEY = '__botBossArenaExtensionDatabase'

/** The process's database. Opened on first use. */
export function extensionDatabase(): Db {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[DATABASE_KEY]
  if (existing instanceof Db) return existing

  const db = openExtensionDatabase()
  holder[DATABASE_KEY] = db
  return db
}

/** Close the process's database. For tests. */
export function closeExtensionDatabase(): void {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[DATABASE_KEY]
  if (existing instanceof Db) {
    existing.close()
    delete holder[DATABASE_KEY]
  }
}
