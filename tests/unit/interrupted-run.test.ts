import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { countRuns, findRun } from '@/db/repositories/runs'
import { localScope } from '@/domain/people/scope'
import { persistRun } from '@/runner/orchestrator/persist-run'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import type { TestPlan } from '@/domain/plans/plan'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The scope the rows are read through (M8-T2).
 *
 * **The local operator's.** The runs below are written without a person, so
 * their rows belong to nobody — and on loopback those rows are the operator's
 * (D-025).
 */
const scope = localScope('local')

/**
 * A run that is killed half-way through (M5-T6).
 *
 * The unit test beside this one proves the *transaction* rolls back when a
 * write fails. This one proves the harder thing: **a process that is killed**
 * — no cleanup, no rollback, no chance to tidy up — leaves the records that
 * were already committed intact, and leaves nothing half-written behind.
 *
 * So the child process below is killed with `SIGKILL` while it sits inside an
 * open transaction with a row written but not committed. That is the worst
 * case a database can be put in, and the recovery is SQLite's own: the
 * write-ahead log is replayed on the next open, and the transaction that never
 * committed is discarded.
 *
 * The child does not import the project — it writes raw SQL with
 * `node:sqlite`, so the test measures the **database's** guarantee and not
 * the project's code.
 */

let root = ''
let db: Db | undefined

afterEach(async () => {
  db?.close()
  db = undefined
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

const plan: TestPlan = {
  missionId: 'm1-price-check',
  target: DEMO_TARGET,
  steps: [{ action: { type: 'read_text', selector: '#total' }, risk: 'read' }],
  checks: [],
}

function aRun(runId: string): OrchestratedRun {
  return {
    runId,
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101',
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes: [],
    actionsUsed: 0,
    elapsedMs: 5,
    evidence: {
      plan: { saved: true, path: `storage/runs/${runId}/plan.json` },
      verification: { saved: true, path: `storage/runs/${runId}/verification.json` },
      logged: 0,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
  }
}

describe('a run that is killed half-way through', () => {
  it('leaves the earlier records intact and writes nothing of its own', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-killed-'))
    const file = path.join(root, 'arena.db')

    // A run that finished, and was committed.
    const first = openDatabase(file)
    persistRun({ db: first, run: aRun('run-before'), plan, confirmedBy: 'the tester' })
    first.close()

    // A run that starts, writes, and is killed before it commits.
    const child = await startAKilledWriter(file)

    // The database is opened again, the way a server restart opens it.
    db = openDatabase(file)

    // The run that finished is still there, exactly as it was — not merely
    // present, but with the values it was written with.
    expect(countRuns(db, scope)).toBe(1)
    expect(findRun(db, 'run-before', scope)).toBeDefined()
    expect(findRun(db, 'run-before', scope)?.resultSummary).toBe('the plan finished')
    expect(findRun(db, 'run-before', scope)?.status).toBe('verifying')
    expect(findRun(db, 'run-before', scope)?.confirmedBy).toBe('the tester')

    // And the run that was killed left nothing behind: not a run row, and not
    // a half-written one either.
    expect(findRun(db, 'run-killed', scope)).toBeUndefined()

    // The database is still usable, which is the other half of the promise:
    // a later run can be written into it.
    persistRun({ db: db, run: aRun('run-after'), plan, confirmedBy: 'the tester' })
    expect(countRuns(db, scope)).toBe(2)
    expect(findRun(db, 'run-after', scope)).toBeDefined()

    await child
  }, 30_000)

  it('lets a reader read while a writer writes — the reason for WAL', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-wal-'))
    const file = path.join(root, 'arena.db')

    const reader = openDatabase(file)
    // A reader that is *still reading*: the transaction is open and the read
    // lock is held, exactly as it is while the report page holds a run's
    // records.
    reader.exec('BEGIN')
    reader.all('SELECT id FROM test_runs')

    // A second connection — the writer.
    const writer = openDatabase(file)
    let wrote = true
    try {
      writer.run('INSERT INTO test_runs (id, target_url, status, started_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
        'run-written',
        'http://127.0.0.1:3101',
        'running',
        1,
        0,
        '',
        'scripted',
        'plan_complete',
        '',
        30,
        0,
      ])
    } catch {
      wrote = false
    }
    reader.exec('ROLLBACK')
    writer.close()
    reader.close()

    // In the default rollback-journal mode a reader's lock stops a writer
    // dead — the write fails with "database is locked". In WAL mode it does
    // not, and that is the whole reason the pragma is there: a run writing
    // its records must not stop the arena reading them, and a run that is
    // killed mid-write must not take the readable records with it.
    expect(wrote).toBe(true)
  })
})

/**
 * Start a child process that writes a row and then waits to be killed.
 *
 * It prints `WROTE` once the row is inside the transaction, so the parent
 * knows the kill lands in the middle of the write rather than before it.
 */
async function startAKilledWriter(file: string): Promise<Promise<void>> {
  const script = path.join(root, 'killed-writer.mjs')
  await writeFile(
    script,
    `import { DatabaseSync } from 'node:sqlite'
const file = process.argv[2]
const db = new DatabaseSync(file)
db.exec('PRAGMA foreign_keys = ON')
db.exec('PRAGMA journal_mode = WAL')
db.exec('BEGIN')
db.prepare(
  'INSERT INTO test_runs (id, target_url, status, started_at, action_count, result_summary, planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
).run('run-killed', 'http://127.0.0.1:3101', 'running', 1, 0, '', 'scripted', 'plan_complete', '', 30, 0)
process.stdout.write('WROTE\\n')
setTimeout(() => {}, 120000)
`,
    'utf8',
  )

  const child = spawn(process.execPath, [script, file], { stdio: ['ignore', 'pipe', 'pipe'] })

  return new Promise<void>((resolve, reject) => {
    let killed = false

    child.stdout.on('data', (chunk: Buffer) => {
      if (!killed && chunk.toString('utf8').includes('WROTE')) {
        killed = true
        // SIGKILL: no signal handler, no cleanup, no rollback. The process
        // simply stops existing with the transaction open.
        child.kill('SIGKILL')
      }
    })

    child.on('error', reject)
    child.on('exit', () => {
      if (!killed) {
        reject(new Error('the child never wrote its row'))
        return
      }
      resolve()
    })
  })
}
