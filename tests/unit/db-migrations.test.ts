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

/**
 * One migration, by its version.
 *
 * The list is read by index in a few places, and `noUncheckedIndexedAccess`
 * says an index may be out of range — so a helper that says what it means is
 * better than an assertion the compiler cannot check.
 */
function migration(version: number): Migration {
  const found = MIGRATIONS.find((candidate) => candidate.version === version)
  if (found === undefined) throw new Error(`there is no migration ${version}`)
  return found
}

/**
 * The version the code knows about — the last migration in the list.
 *
 * **Read, not written down** (D-123): a test that said *"6"* would go red
 * every time a migration was added, and a person would learn to change the
 * number without reading what changed. So the number comes from the list —
 * and the list's own shape is asserted in one place, so a migration that was
 * **removed** is still caught.
 */
function latestVersion(): number {
  const last = MIGRATIONS[MIGRATIONS.length - 1]
  if (last === undefined) throw new Error('there are no migrations')
  return last.version
}

async function aDatabase(): Promise<{ db: Db; file: string }> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-db-'))
  const file = path.join(root, 'arena.db')
  return { db: openDatabase(file), file }
}

describe('the migrations', () => {
  it('numbers its migrations from one, without a gap', () => {
    // **One place names the versions** (D-123): everything else reads the
    // list. So a migration that was removed is caught here, and a migration
    // that was added does not make the other tests stale.
    // **And v8** ✅ ✅ — the level's Thai objective ✅ ✅ (LIMITATIONS §3.9 ✅
    // ✅, the PM's word ✅ ✅) — **and v9** ✅ ✅, the objective a person
    // wrote ✅ ✅ (M11-T1 ✅ ✅, the PM's answer ✅ ✅).
    expect(MIGRATIONS.map((candidate) => candidate.version)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it(
    'brings a fresh database to the latest version',
    async () => {
      const { db } = await aDatabase()

      expect(currentVersion(db)).toBe(latestVersion())
      const tables = db
        .all<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .map((row) => row.name)

      expect(tables).toEqual([
        'bug_reports',
        'campaigns',
        'evidence',
        'level_bosses',
        'levels',
        'missions',
        'people',
        'person_items',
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
    'keeps the data when v1 becomes v2, then v3, then v4, then v5, then v6',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-db-'))
      // A database with **no** migrations applied yet — not `openDatabase`,
      // which brings a file up to date before handing it over.
      const db = new Db(path.join(root, 'arena.db'))

      // v1 only: a database the project could have shipped last week.
      applyMigrations(db, [migration(1)])
      expect(currentVersion(db)).toBe(1)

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
      applyMigrations(db, [migration(1), migration(2)])
      expect(currentVersion(db)).toBe(2)

      // And then v3, the campaign, v4, the team, v5, the room, and v6, the game.
      applyMigrations(db)
      expect(currentVersion(db)).toBe(latestVersion())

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

      // And the run that v1 wrote now says it belongs to no campaign, which
      // is true: it was run before the campaign existed.
      const link = db.get<{ campaign_id: string | null; parent_run_id: string | null }>(
        'SELECT campaign_id, parent_run_id FROM test_runs WHERE id = ?',
        ['run-1'],
      )
      expect(link).toEqual({ campaign_id: null, parent_run_id: null })

      // And it says which agent it was and which team it is in — and it says
      // **nothing**, because it was run before there were teams (M7-T1). The
      // migration is additive: it adds the columns, and it does not rewrite
      // the rows that were already there.
      const team = db.get<{ agent_role: string | null; team_id: string | null }>(
        'SELECT agent_role, team_id FROM test_runs WHERE id = ?',
        ['run-1'],
      )
      expect(team).toEqual({ agent_role: null, team_id: null })

      // And it says nothing about a level, an item or an effect — because it
      // was run before the game existed (M9-T6). The migration is additive: it
      // adds the columns, and it does not rewrite the rows that were already
      // there.
      const game = db.get<{
        level_id: string | null
        item_id: string | null
        item_effect: string | null
        item_effect_count: number | null
      }>(
        'SELECT level_id, item_id, item_effect, item_effect_count FROM test_runs WHERE id = ?',
        ['run-1'],
      )
      expect(game).toEqual({
        level_id: null,
        item_id: null,
        item_effect: null,
        item_effect_count: null,
      })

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
      expect(currentVersion(db)).toBe(latestVersion())
      expect(db.all('SELECT id FROM missions')).toHaveLength(1)

      // And opening the same file again is the same story: the migrations are
      // already applied, so nothing runs.
      db.close()
      const reopened = openDatabase(file)
      expect(currentVersion(reopened)).toBe(latestVersion())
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
        // **After the last real migration** ✅ — the runner applies them in
        // order ✅, so a synthetic migration with a version that is already
        // taken would never run ✅ ✅ (and the refusal below would prove
        // nothing ✅ ✅).
        version: latestVersion() + 1,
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
      expect(currentVersion(db)).toBe(latestVersion())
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
        const migration: Migration = {
          version: latestVersion() + 1,
          name: 'x',
          statements: [statement],
        }
        expect(assertNonDestructive(migration), statement).toBe(statement)
      }

      // And a statement that merely mentions a dropped column is not one.
      const safe: Migration = {
        version: latestVersion() + 1,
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
        version: latestVersion() + 1,
        name: 'a migration that cannot run',
        statements: ['CREATE TABLE ok_table (id TEXT)', 'THIS IS NOT SQL'],
      }

      expect(() => applyMigrations(db, [...MIGRATIONS, broken])).toThrow()

      // The failed migration's first statement is not there either: the whole
      // migration is one transaction.
      expect(db.all("SELECT name FROM sqlite_master WHERE name = 'ok_table'")).toHaveLength(0)
      expect(currentVersion(db)).toBe(latestVersion())

      db.close()
    },
    30_000,
  )

  it(
    'gives the campaign its table and the runs their two columns',
    async () => {
      const { db } = await aDatabase()

      const columns = db
        .all<{ name: string }>('PRAGMA table_info(test_runs)')
        .map((row) => row.name)
      expect(columns).toContain('campaign_id')
      expect(columns).toContain('parent_run_id')

      const campaignColumns = db
        .all<{ name: string }>('PRAGMA table_info(campaigns)')
        .map((row) => row.name)
      expect(campaignColumns).toEqual([
        'id',
        'name',
        'started_at',
        'completed_at',
        'action_budget',
        'actions_used',
        'actions_reserved',
        'status',
        'person_id',
      ])

      // And the foreign keys are real: a run may not point at a campaign that
      // was never stored, nor at a parent run that does not exist.
      expect(() =>
        db.run(
          'INSERT INTO test_runs (id, mission_id, campaign_id, parent_run_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [
            'run-1',
            null,
            'campaign-nope',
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
          ],
        ),
      ).toThrow(/FOREIGN KEY/)
      expect(db.all('SELECT id FROM test_runs')).toHaveLength(0)

      // And with the campaign there, the run may point at it.
      db.run(
        'INSERT INTO campaigns (id, name, started_at, completed_at, action_budget, actions_used, status) VALUES (?,?,?,?,?,?,?)',
        ['campaign-1', 'the first hunt', 1, null, 150, 0, 'active'],
      )
      db.run(
        'INSERT INTO test_runs (id, mission_id, campaign_id, parent_run_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          'run-1',
          null,
          'campaign-1',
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
        ],
      )
      expect(db.all('SELECT id FROM test_runs')).toHaveLength(1)

      // And a run may not be taken out from under its own child.
      db.run(
        'INSERT INTO test_runs (id, mission_id, campaign_id, parent_run_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          'run-2',
          null,
          'campaign-1',
          'run-1',
          'http://127.0.0.1:3101/',
          'verifying',
          3,
          4,
          1,
          'a summary',
          'scripted',
          'plan_complete',
          'the plan ran',
          30,
          10,
          'the project',
        ],
      )
      expect(() => db.run('DELETE FROM test_runs WHERE id = ?', ['run-1'])).toThrow()

      db.close()
    },
    30_000,
  )

  it(
    'gives the run its agent and its team (M7-T1)',
    async () => {
      const { db } = await aDatabase()

      // The two columns migration v4 added. **Additive** — the run's own row
      // is not rewritten, so a run written before the team existed says
      // nothing rather than saying something untrue.
      const columns = db
        .all<{ name: string }>('PRAGMA table_info(test_runs)')
        .map((row) => row.name)
      expect(columns).toContain('agent_role')
      expect(columns).toContain('team_id')

      db.run(
        'INSERT INTO test_runs (id, mission_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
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
        ],
      )

      // The Explorer: the run that started the team. It names no team —
      // there was no team when it started, and the row says so.
      db.run('UPDATE test_runs SET agent_role = ? WHERE id = ?', ['explorer', 'run-1'])
      expect(
        db.get<{ agent_role: string | null; team_id: string | null }>(
          'SELECT agent_role, team_id FROM test_runs WHERE id = ?',
          ['run-1'],
        ),
      ).toEqual({ agent_role: 'explorer', team_id: null })

      // The Chaos Tester: the run that follows it, and names the team.
      db.run(
        'INSERT INTO test_runs (id, mission_id, agent_role, team_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          'run-2',
          null,
          'chaos',
          'run-1',
          'http://127.0.0.1:3101/',
          'verifying',
          3,
          4,
          1,
          'a summary',
          'scripted',
          'plan_complete',
          'the plan ran',
          30,
          10,
          'the project',
        ],
      )

      // And the team is found from either side: the root names no team, and
      // the member names the root.
      const team = db.all<{ id: string; agent_role: string | null }>(
        "SELECT id, agent_role FROM test_runs WHERE id = 'run-1' OR team_id = 'run-1' ORDER BY started_at, id",
      )
      expect(team).toEqual([
        { id: 'run-1', agent_role: 'explorer' },
        { id: 'run-2', agent_role: 'chaos' },
      ])

      db.close()
    },
    30_000,
  )

  it(
    'gives the room its people, and the rows that belong to one (M8-T1)',
    async () => {
      const { db } = await aDatabase()

      // The people table, and the local operator the migration creates.
      const operator = db.get<{ id: string; name: string; is_local: number }>(
        'SELECT id, name, is_local FROM people WHERE id = ?',
        ['local'],
      )
      expect(operator).toEqual({ id: 'local', name: 'local', is_local: 1 })

      // And the two columns that say whose rows these are.
      expect(
        db.all<{ name: string }>('PRAGMA table_info(test_runs)').map((row) => row.name),
      ).toContain('person_id')
      expect(
        db.all<{ name: string }>('PRAGMA table_info(campaigns)').map((row) => row.name),
      ).toContain('person_id')

      // **Additive**: a row written before the room existed belongs to nobody
      // rather than being rewritten into somebody.
      db.run(
        'INSERT INTO test_runs (id, mission_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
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
        ],
      )
      expect(
        db.get<{ person_id: string | null }>('SELECT person_id FROM test_runs WHERE id = ?', [
          'run-1',
        ]),
      ).toEqual({ person_id: null })

      // And the foreign key is real: a run may not point at a person who was
      // never stored.
      expect(() =>
        db.run('UPDATE test_runs SET person_id = ? WHERE id = ?', ['nobody', 'run-1']),
      ).toThrow(/FOREIGN KEY/)

      // And with a person there, the run may point at them.
      db.run(
        'INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at) VALUES (?,?,?,?,0,?)',
        ['person-1', 'Ada', 'a-hash', 'a-salt', 1],
      )
      db.run('UPDATE test_runs SET person_id = ? WHERE id = ?', ['person-1', 'run-1'])
      expect(
        db.get<{ person_id: string | null }>('SELECT person_id FROM test_runs WHERE id = ?', [
          'run-1',
        ]),
      ).toEqual({ person_id: 'person-1' })

      db.close()
    },
    30_000,
  )

  it(
    'gives the game its levels, and keeps the boss in a table of its own (M9-T6)',
    async () => {
      const { db } = await aDatabase()

      // The public level's columns. **No column could hold the boss**: the
      // boss is private (D-072 §5), so it lives in a table of its own and a
      // read of the public level cannot take the answer with it — there is
      // nothing there to take. The list is exact, so a column that could hold
      // the family id could not be added without this going red.
      const columns = db
        .all<{ name: string }>('PRAGMA table_info(levels)')
        .map((row) => row.name)
      expect(columns).toEqual([
        'id',
        'person_id',
        'seed',
        'app',
        'archetypes',
        'content',
        'objective',
        'route',
        'brief',
        'author',
        'created_at',
        // **And the Thai objective** ✅ ✅ (migration v8 ✅ ✅) — an **added**
        // column ✅ ✅, so it comes last ✅ ✅. It is **not** a column that
        // could hold the boss ✅ ✅ — the family still lives in its own table
        // ✅ ✅.
        'objective_th',
      ])

      // A level that belongs to nobody belongs to nobody: the owner is
      // nullable, and a row is not rewritten into somebody's.
      db.run(
        'INSERT INTO levels (id, person_id, seed, app, archetypes, content, objective, route, brief, author, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [
          'level-1',
          null,
          'seed-one',
          'shop',
          '["home"]',
          '[{"id":"p-1","name":"Coffee"}]',
          'the amount a customer is asked to pay is the amount the summary describes',
          '["home"]',
          '{"code":"cart-total-omits-shipping","area":"pricing","difficulty":"easy","titleEn":"a total that is not the total","titleTh":"ยอดรวมที่ไม่ใช่ยอดรวม","guaranteeEn":"the total is the sum of the lines above it","guaranteeTh":"ยอดรวมเท่ากับผลบวกของรายการด้านบน"}',
          'procedural',
          1_700_000_000_000,
        ],
      )
      expect(
        db.get<{ person_id: string | null }>('SELECT person_id FROM levels WHERE id = ?', [
          'level-1',
        ]),
      ).toEqual({ person_id: null })

      // And the owner is real: a level may not point at a person who was
      // never stored.
      expect(() =>
        db.run('UPDATE levels SET person_id = ? WHERE id = ?', ['nobody', 'level-1']),
      ).toThrow(/FOREIGN KEY/)

      // And a level has a **seed**: the same seed must draw the same level
      // (D-072 §3), so a level without one is not a level.
      expect(() =>
        db.run(
          'INSERT INTO levels (id, person_id, seed, app, archetypes, content, objective, route, brief, author, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
          [
            'level-no-seed',
            null,
            null,
            'shop',
            '["home"]',
            '[{"id":"p-1","name":"Coffee"}]',
            'the amount a customer is asked to pay is the amount the summary describes',
            '["home"]',
            '{"code":"cart-total-omits-shipping","area":"pricing","difficulty":"easy","titleEn":"a total that is not the total","titleTh":"ยอดรวมที่ไม่ใช่ยอดรวม","guaranteeEn":"the total is the sum of the lines above it","guaranteeTh":"ยอดรวมเท่ากับผลบวกของรายการด้านบน"}',
            'procedural',
            1_700_000_000_000,
          ],
        ),
      ).toThrow(/NOT NULL/i)

      // The boss is a row of its own, keyed by the level.
      expect(
        db.all<{ name: string }>('PRAGMA table_info(level_bosses)').map((row) => row.name),
      ).toEqual(['level_id', 'family_id', 'variant'])

      db.run('INSERT INTO level_bosses (level_id, family_id, variant) VALUES (?,?,?)', [
        'level-1',
        'cart-total-omits-shipping',
        'the shipping line is shown and the total ignores it',
      ])

      // A level has **one** boss.
      expect(() =>
        db.run('INSERT INTO level_bosses (level_id, family_id, variant) VALUES (?,?,?)', [
          'level-1',
          'another-family',
          'another-variant',
        ]),
      ).toThrow(/UNIQUE/i)

      // And a boss belongs to a level that exists.
      expect(() =>
        db.run('INSERT INTO level_bosses (level_id, family_id, variant) VALUES (?,?,?)', [
          'level-nope',
          'another-family',
          'another-variant',
        ]),
      ).toThrow(/FOREIGN KEY/)

      db.close()
    },
    30_000,
  )

  it(
    'gives the person their inventory, and the run the item it carried (M9-T6)',
    async () => {
      const { db } = await aDatabase()

      db.run(
        'INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at) VALUES (?,?,?,?,0,?)',
        ['person-1', 'Ada', 'a-hash', 'a-salt', 1],
      )
      db.run(
        'INSERT INTO test_runs (id, mission_id, target_url, status, started_at, completed_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, confirmed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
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
        ],
      )

      // The inventory: a person's own row, and the run that earned it.
      db.run(
        'INSERT INTO person_items (person_id, item_id, unlocked_by_run_id, unlocked_at) VALUES (?,?,?,?)',
        ['person-1', 'accountants-eye', 'run-1', 1_700_000_000_000],
      )
      expect(
        db.all<{ person_id: string; item_id: string; unlocked_by_run_id: string | null }>(
          'SELECT person_id, item_id, unlocked_by_run_id FROM person_items',
        ),
      ).toEqual([
        { person_id: 'person-1', item_id: 'accountants-eye', unlocked_by_run_id: 'run-1' },
      ])

      // **One** item per family (D-073 §1), so one of each: the same item
      // twice would be the same fact twice.
      expect(() =>
        db.run(
          'INSERT INTO person_items (person_id, item_id, unlocked_by_run_id, unlocked_at) VALUES (?,?,?,?)',
          ['person-1', 'accountants-eye', 'run-1', 1_700_000_001_000],
        ),
      ).toThrow(/UNIQUE/i)

      // The owner is real, and so is the run that earned the item.
      expect(() =>
        db.run(
          'INSERT INTO person_items (person_id, item_id, unlocked_by_run_id, unlocked_at) VALUES (?,?,?,?)',
          ['nobody', 'source-lens', 'run-1', 1_700_000_001_000],
        ),
      ).toThrow(/FOREIGN KEY/)
      expect(() =>
        db.run(
          'INSERT INTO person_items (person_id, item_id, unlocked_by_run_id, unlocked_at) VALUES (?,?,?,?)',
          ['person-1', 'source-lens', 'run-nope', 1_700_000_001_000],
        ),
      ).toThrow(/FOREIGN KEY/)

      // And an inventory row **names an item**: a row that names none says
      // nothing about what the person holds.
      expect(() =>
        db.run(
          'INSERT INTO person_items (person_id, item_id, unlocked_by_run_id, unlocked_at) VALUES (?,?,?,?)',
          ['person-1', null, 'run-1', 1_700_000_002_000],
        ),
      ).toThrow(/NOT NULL/i)

      // **The catalogue of items is code**, so the item's id is plain text and
      // not a foreign key — the same shape as `test_runs.lead_id`. A
      // catalogue in the database would be a second answer to "which items
      // are there".
      const inventoryKeys = db
        .all<{ from: string }>('PRAGMA foreign_key_list(person_items)')
        .map((row) => row.from)
        .sort()
      expect(inventoryKeys).toEqual(['person_id', 'unlocked_by_run_id'])

      // The run's own item: which item it carried, and **what it did**. The
      // effect is recorded when it fires (D-073 §5) — a report that inferred
      // it from the rows afterwards would be a report that guesses.
      db.run(
        'UPDATE test_runs SET item_id = ?, item_effect = ?, item_effect_count = ? WHERE id = ?',
        ['accountants-eye', 'extraLeads', 1, 'run-1'],
      )
      expect(
        db.get<{ item_id: string | null; item_effect: string | null; item_effect_count: number | null }>(
          'SELECT item_id, item_effect, item_effect_count FROM test_runs WHERE id = ?',
          ['run-1'],
        ),
      ).toEqual({ item_id: 'accountants-eye', item_effect: 'extraLeads', item_effect_count: 1 })

      // **A null effect means the item did not fire** — the row says so
      // rather than leaving it to be guessed (D-073 rule 1).
      db.run(
        'UPDATE test_runs SET item_id = ?, item_effect = NULL, item_effect_count = NULL WHERE id = ?',
        ['source-lens', 'run-1'],
      )
      expect(
        db.get<{ item_id: string | null; item_effect: string | null; item_effect_count: number | null }>(
          'SELECT item_id, item_effect, item_effect_count FROM test_runs WHERE id = ?',
          ['run-1'],
        ),
      ).toEqual({ item_id: 'source-lens', item_effect: null, item_effect_count: null })

      // And the run says which level it played — and the level must exist.
      expect(() =>
        db.run('UPDATE test_runs SET level_id = ? WHERE id = ?', ['level-nope', 'run-1']),
      ).toThrow(/FOREIGN KEY/)

      const runKeys = db
        .all<{ from: string }>('PRAGMA foreign_key_list(test_runs)')
        .map((row) => row.from)
      expect(runKeys).toContain('level_id')
      expect(runKeys).not.toContain('item_id')

      db.close()
    },
    30_000,
  )

  it(
    'refuses to delete a run whose steps are still there',    async () => {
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
