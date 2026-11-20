import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { findRun, saveRun } from '@/db/repositories/runs'
import { localScope } from '@/domain/people/scope'
import type { TestPlan } from '@/domain/plans/plan'
import type { StoredRun } from '@/domain/reports/records'
import { persistRun } from '@/runner/orchestrator/persist-run'
import { summariseRun } from '@/runner/orchestrator/arena-runs'
import { DEMO_TARGET } from '@/runner/target/target-url'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'

/**
 * The bound, as the **writer** carries it out (D-143).
 *
 * The judgement is pure and the disk-side is proved in
 * `tests/unit/retention-prune.test.ts`. What is proved **here** is the thing
 * that makes the bound true in the running arena: **a run that is written
 * triggers the prune.** A bound that only holds when somebody remembers to
 * call it is not a bound.
 */

let root = ''
let db: Db | undefined

afterEach(async () => {
  db?.close()
  db = undefined
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-retention-writer-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

const plan: TestPlan = {
  missionId: 'm1-price-check',
  target: DEMO_TARGET,
  steps: [{ action: { type: 'navigate', url: 'http://127.0.0.1:3101/cart' }, risk: 'read' }],
  checks: [
    {
      kind: 'text_contains',
      step: 1,
      needle: 'Subtotal',
    },
  ],
}

const run: OrchestratedRun = {
  runId: 'run-newest',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101',
  startedAt: 1_700_000_000_000,
  plannerMode: 'scripted',
  budget: { maxActions: 30, maxDurationMs: 120_000 },
  status: 'verifying',
  stop: { reason: 'plan_complete', detail: 'the plan finished' },
  outcomes: [
    { status: 'ok', result: { type: 'navigate', url: 'http://127.0.0.1:3101/cart', finalUrl: 'http://127.0.0.1:3101/cart', hops: ['http://127.0.0.1:3101/cart'] } },
  ],
  actionsUsed: 1,
  elapsedMs: 100,
  gate: { ok: true, readOnly: true, risk: { read: 1, write: 0, destructive: 0 }, stateChangingSteps: [] },
  verification: undefined,
  evidence: {
    plan: { saved: false },
    verification: { saved: false },
    logged: 0,
    refused: 0,
    items: [],
  },
  cleanup: { failures: [] },
}

/** An old run's row, for the person whose bound is about to be reached. */
function anOldRun(index: number): StoredRun {
  return {
    id: `old-run-${index}`,
    personId: 'local',
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'completed',
    startedAt: 1_000 + index,
    completedAt: 1_100 + index,
    actionCount: 1,
    resultSummary: 'the run finished',
    plannerMode: 'scripted',
    stopReason: 'finished',
    stopDetail: 'the plan finished',
    maxActions: 30,
    elapsedMs: 100,
  }
}

describe('the writer and the bound', () => {
  it('prunes the runs beyond the bound when a run is written', async () => {
    const database = await aDatabase()
    // The bound is 200 runs, so the person is one run short of it.
    for (let index = 0; index < 200; index += 1) saveRun(database, anOldRun(index))

    const result = persistRun({ db: database, run, plan, personId: 'local' })

    expect(result.saved).toBe(true)
    // **The prune happened** — and the answer says what it did.
    expect(result.retention?.pruned).toBe(1)
    // The oldest run is gone; the run that was just written is not.
    expect(findRun(database, 'old-run-0', localScope('local'))).toBeUndefined()
    expect(findRun(database, 'run-newest', localScope('local'))).toBeDefined()
    // And the bound holds: 200 runs, no more.
    expect(
      database.get<{ count: number }>("SELECT COUNT(*) AS count FROM test_runs WHERE person_id = 'local'")
        ?.count,
    ).toBe(200)
  })

  it('does not reach into another person’s rows', async () => {
    const database = await aDatabase()
    database.run(
      `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
       VALUES ('other', 'other', '', '', 0, 0)`,
    )
    for (let index = 0; index < 200; index += 1) {
      saveRun(database, { ...anOldRun(index), id: `other-run-${index}`, personId: 'other' })
      // The person who writes also has a full bucket of their own — so the
      // prune has something to take, and the question is **whose**.
      saveRun(database, anOldRun(index))
    }

    const result = persistRun({ db: database, run, plan, personId: 'local' })

    expect(result.retention?.pruned).toBe(1)
    // **Not one of the other person's runs is touched** (M8-T2).
    expect(
      database.get<{ count: number }>("SELECT COUNT(*) AS count FROM test_runs WHERE person_id = 'other'")
        ?.count,
    ).toBe(200)
  })

  it('carries the bound to the reader, in the run’s summary', () => {
    // Mutation: the summary dropping the bound makes this red — a prune that
    // could not run must reach the reader, or the bound is a thing nobody
    // hears about.
    const summary = summariseRun(run, { saved: true, retention: { pruned: 3 } })

    expect(summary.retention?.pruned).toBe(3)
  })
})
