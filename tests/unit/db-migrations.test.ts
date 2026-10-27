import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { applyMigrations, currentVersion, Db, openDatabase } from '@/db/database'
import { assertNonDestructive, MIGRATIONS, type Migration } from '@/db/migrations'

/**
 * The database and its migrations (M5-T1).
 *
 * The plan's own verification for this task is two sentences: *"Migration
 * test: v1→v2 preserves data; re-running is idempotent"*. Both are proved
 * here, against a real SQLite file on a real disk — not a mock, because the
 * thing being tested is what SQLite does with a transaction.
 *
 * The third thing proved here is the rule the plan puts in the task's title:
 * **never destructive**. A migration that would throw data away is refused
 * before it runs, and the refusal is a guard that can fail — the test breaks
 * the guard on purpose and says so.
 */

let root = ''

afterEach(async () => {
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<{ db: Db; file: string }> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-db-'))
  const file = path.join(root, 'arena.db')
  return { db: openDatabase(file), file }
}

describe('the migrations', () => {
  it(
    'brings a fresh database to the latest version',
    async () => {
      const { db } = await aDatabase()

      expect(currentVersion(db)).toBe(2)
      const tables = db
        .all<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .map((row) => row.name)

      expect(tables).toEqual([
        'bug_reports',
        'evidence',
        'missions',
        'schema_migrations',
        'test_runs',
        'test_steps',
        'verification_checks',
      ])

      db.close()
    },
    30_000,
  )

  it(
    'keeps the data when v1 becomes v2',
    async () => {
      const { db } = await aDatabase()

      // Back to v1: a database the project could have shipped last week.
      db.exec('DROP TABLE verification_checks')
      db.run('DELETE FROM schema_migrations WHERE version = ?', [2])

      // The data a run left behind, written in v1.
      db.run('INSERT INTO missions (id, title, description, objective, target_type, difficulty, created_at) VALUES (?,?,?,?,?,?,?)', [
        'm1-price-check',
        'The Price is Right',
        'the price mission',
        'check the total',
        'demo',
        'easy',
        1_700_000_000_000,
      ])
      db.run(
        'INSERT INTO test_runs (id, mission_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          'run-1',
          'm1-price-check',
          'http://127.0.0.1:3101/cart',
          'verifying',
          1_700_000_000_000,
          1_700_000_001_000,
          7,
          'the total did not match the lines above it',
          'scripted',
          'plan_complete',
          'the plan ran to the end',
          30,
          1_000,
          'the project',
        ],
      )

      // Now v2 arrives.
      applyMigrations(db)

      expect(currentVersion(db)).toBe(2)
      // The rows are still there, byte for byte.
      const run = db.get<{ id: string; result_summary: string; action_count: number }>(
        'SELECT id, result_summary, action_count FROM test_runs WHERE id = ?',
        ['run-1'],
      )
      expect(run).toEqual({
        id: 'run-1',
        result_summary: 'the total did not match the lines above it',
        action_count: 7,
      })
      expect(db.all('SELECT id FROM missions')).toHaveLength(1)

      db.close()
    },
    30_000,
  )

  it(
    'changes nothing when it is run again',
    async () => {
      const { db, file } = await aDatabase()

      db.run('INSERT INTO missions (id, title, description, objective, target_type, difficulty, created_at) VALUES (?,?,?,?,?,?,?)', [
        'm1-price-check',
        'The Price is Right',
        'the price mission',
        'check the total',
        'demo',
        'easy',
        1_700_000_000_000,
      ])

      const before = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations')
      applyMigrations(db)
      applyMigrations(db)
      const after = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations')

      expect(after?.count).toBe(before?.count)
      expect(currentVersion(db)).toBe(2)
      expect(db.all('SELECT id FROM missions')).toHaveLength(1)

      // And opening the same file again is the same story: the migrations are
      // already applied, so nothing runs.
      db.close()
      const reopened = openDatabase(file)
      expect(currentVersion(reopened)).toBe(2)
      expect(reopened.all('SELECT id FROM missions')).toHaveLength(1)
      reopened.close()
    },
    30_000,
  )

  it(
    'refuses a migration that would destroy data',
    async () => {
      const { db } = await aDatabase()

      const destructive: Migration = {
        version: 3,
        name: 'a migration that throws the data away',
        statements: ['DROP TABLE bug_reports'],
      }

      // The guard finds it on its own.
      expect(assertNonDestructive(destructive)).toBe('DROP TABLE bug_reports')

      // And the runner refuses to apply it — before it runs, so the data is
      // still there afterwards.
      expect(() => applyMigrations(db, [...MIGRATIONS, destructive])).toThrow(
        /would destroy data/,
      )
      expect(currentVersion(db)).toBe(2)
      expect(
        db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE name = 'bug_reports'"),
      ).toHaveLength(1)

      db.close()
    },
    30_000,
  )

  it(
    'finds a destructive statement however it is written',
    async () => {
      const cases = [
        'DROP TABLE missions',
        'drop table missions',
        'ALTER TABLE missions DROP COLUMN objective',
        'DELETE FROM test_runs',
        'TRUNCATE TABLE evidence',
      ]
      for (const statement of cases) {
        const migration: Migration = { version: 9, name: 'x', statements: [statement] }
        expect(assertNonDestructive(migration), statement).toBe(statement)
      }

      // And a statement that merely mentions a dropped column is not one.
      const safe: Migration = {
        version: 9,
        name: 'x',
        statements: ['CREATE TABLE t (dropped_at INTEGER)'],
      }
      expect(assertNonDestructive(safe)).toBeUndefined()
    },
    30_000,
  )

  it(
    'leaves the database where it was when a migration fails',
    async () => {
      const { db } = await aDatabase()

      const broken: Migration = {
        version: 3,
        name: 'a migration that cannot run',
        statements: ['CREATE TABLE ok_table (id TEXT)', 'THIS IS NOT SQL'],
      }

      expect(() => applyMigrations(db, [...MIGRATIONS, broken])).toThrow()

      // The failed migration's first statement is not there either: the whole
      // migration is one transaction.
      expect(db.all("SELECT name FROM sqlite_master WHERE name = 'ok_table'")).toHaveLength(0)
      expect(currentVersion(db)).toBe(2)

      db.close()
    },
    30_000,
  )

  it(
    'refuses to delete a run whose steps are still there',
    async () => {
      const { db } = await aDatabase()

      db.run('INSERT INTO test_runs (id, mission_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
        'run-1',
        null,
        'http://127.0.0.1:3101/',
        'verifying',
        1,
        2,
        1,
        'a summary',
        'scripted',
        'plan_complete',
        'the plan ran',
        30,
        10,
        'the project',
      ])
      db.run(
        'INSERT INTO test_steps (id, run_id, sequence, agent_role, action_type, sanitized_action_input, status, expected_outcome, actual_outcome, error_message, duration_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        ['step-1', 'run-1', 1, 'runner', 'navigate', '{"type":"navigate"}', 'ok', null, 'the page', null, 5],
      )

      // The foreign key is enforced, so the run cannot be taken out from under
      // its own steps.
      expect(() => db.run('DELETE FROM test_runs WHERE id = ?', ['run-1'])).toThrow()
      expect(db.all('SELECT id FROM test_runs')).toHaveLength(1)

      db.close()
    },
    30_000,
  )
})
