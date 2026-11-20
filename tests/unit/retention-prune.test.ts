import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { saveChecks } from '@/db/repositories/checks'
import { saveEvidence } from '@/db/repositories/evidence'
import { unlockItem } from '@/db/repositories/items'
import { pruneRunsBeyondRetention } from '@/db/repositories/retention'
import { saveBugReport } from '@/db/repositories/reports'
import { findRun, saveRun } from '@/db/repositories/runs'
import { saveSteps } from '@/db/repositories/steps'
import { localScope } from '@/domain/people/scope'
import type { StoredBugReport, StoredRun } from '@/domain/reports/records'

/**
 * The bound, carried out on the disk (D-143).
 *
 * ## What this file holds
 *
 * The **enforcement**, and the rules that keep it honest:
 *
 * 1. **Only the owner's rows go.** One person's activity never deletes
 *    another person's rows (M8-T2) — the owner is in the statement, not in
 *    the caller's good intentions.
 * 2. **A run takes its own rows with it.** Its steps, its checks, its report
 *    and its evidence index — the foreign keys say so.
 * 3. **Nothing is left pointing at a run that is gone.** The hunt's page
 *    prints the name of the run a wave follows, so a link to a run that is no
 *    longer stored would be a dead link on the screen.
 * 4. **Two things are protected.** A team's root — so a team's report is
 *    never half a team — and a run an item was unlocked by — so the
 *    inventory keeps saying which run earned it.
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
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-retention-'))
  db = openDatabase(path.join(root, 'arena.db'))
  // A second person, so the tests can ask what happens to somebody else's
  // rows (the room has more than one person, D-071).
  db.run(
    `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
     VALUES ('other', 'other', '', '', 0, 0)`,
  )
  return db
}

/** A run's row. */
function aRun(id: string, over: Partial<StoredRun> = {}): StoredRun {
  return {
    id,
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'completed',
    startedAt: 1_000,
    completedAt: 1_100,
    actionCount: 1,
    resultSummary: 'the run finished',
    plannerMode: 'scripted',
    stopReason: 'finished',
    stopDetail: 'the plan finished',
    maxActions: 30,
    elapsedMs: 100,
    ...over,
  }
}

/** A run's own rows: a step, a check, a report and an evidence index. */
function aRunWithRows(personId: string | undefined, index: number): void {
  if (db === undefined) throw new Error('the database is not open')
  const runId = `run-${index}`
  saveRun(
    db,
    aRun(runId, {
      ...(personId === undefined ? {} : { personId }),
      startedAt: 1_000 + index,
    }),
  )
  saveSteps(db, [
    {
      id: `${runId}-step-1`,
      runId,
      sequence: 1,
      agentRole: 'runner',
      actionType: 'navigate',
      sanitizedActionInput: '{}',
      status: 'ok',
    },
  ])
  saveChecks(db, [
    {
      id: `${runId}-check-1`,
      runId,
      index: 1,
      kind: 'text_contains',
      strength: 'value',
      verdict: 'pass',
      reason: 'the page said it',
      evidenceCount: 1,
    },
  ])
  saveEvidence(db, [
    {
      id: `${runId}-evidence-1`,
      runId,
      // **The evidence points at the step** — so the order the two are
      // removed in is a fact, not a detail (the foreign key says so).
      stepId: `${runId}-step-1`,
      type: 'screenshot',
      relativePath: `${runId}/shot.png`,
      description: 'a screenshot',
      createdAt: 1_000 + index,
    },
  ])
  const report: StoredBugReport = {
    id: `report-${runId}`,
    runId,
    title: 'the run found something',
    description: 'what it found',
    severity: 'low',
    confidence: 0.5,
    verificationStatus: 'confirmed',
    reproductionSteps: ['the plan'],
    expectedBehavior: 'the page would say it',
    actualBehavior: 'the page said it',
    evidenceIds: [`${runId}-evidence-1`],
    createdAt: 1_000 + index,
  }
  saveBugReport(db, report)
}

/** How many rows of a kind the database holds. */
function count(table: string, column: string, value: string): number {
  if (db === undefined) throw new Error('the database is not open')
  return db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table} WHERE ${column} = ?`, [
    value,
  ])?.count ?? 0
}

describe('the bound, on the disk', () => {
  it('removes the runs beyond the bound, and their own rows with them', async () => {
    const database = await aDatabase()
    for (let index = 0; index < 5; index += 1) aRunWithRows('local', index)

    const outcome = pruneRunsBeyondRetention(database, { personId: 'local' }, 3)

    expect(outcome.pruned).toBe(2)
    // The two oldest are gone — and everything that belonged to them.
    expect(findRun(database, 'run-0', localScope('local'))).toBeUndefined()
    expect(findRun(database, 'run-1', localScope('local'))).toBeUndefined()
    expect(findRun(database, 'run-4', localScope('local'))).toBeDefined()
    expect(count('test_steps', 'run_id', 'run-0')).toBe(0)
    expect(count('verification_checks', 'run_id', 'run-0')).toBe(0)
    expect(count('evidence', 'run_id', 'run-0')).toBe(0)
    expect(count('bug_reports', 'run_id', 'run-0')).toBe(0)
    // **And the rows of a run that is kept are untouched** — the prune is not
    // a clean-up that takes the neighbours with it.
    expect(count('test_steps', 'run_id', 'run-4')).toBe(1)
    expect(count('bug_reports', 'run_id', 'run-4')).toBe(1)
  })

  it('leaves another person’s rows alone', async () => {
    const database = await aDatabase()
    for (let index = 0; index < 5; index += 1) aRunWithRows('local', index)
    for (let index = 0; index < 5; index += 1) {
      saveRun(database, aRun(`other-run-${index}`, { personId: 'other', startedAt: 1_000 + index }))
    }

    const outcome = pruneRunsBeyondRetention(database, { personId: 'local' }, 3)

    expect(outcome.pruned).toBe(2)
    // **Not one of the other person's runs is touched** (M8-T2).
    expect(count('test_runs', 'person_id', 'other')).toBe(5)
  })

  it('clears the link a kept run holds to a pruned one', async () => {
    const database = await aDatabase()
    for (let index = 0; index < 3; index += 1) {
      saveRun(
        database,
        aRun(`run-${index}`, {
          personId: 'local',
          startedAt: 1_000 + index,
          ...(index === 0 ? {} : { parentRunId: `run-${index - 1}` }),
        }),
      )
    }

    // The oldest goes; the run that followed it must not be left naming it.
    pruneRunsBeyondRetention(database, { personId: 'local' }, 2)

    const kept = findRun(database, 'run-1', localScope('local'))
    expect(kept).toBeDefined()
    // **The link is cleared, not left dangling** — the hunt's page prints the
    // name of the run a wave follows, and a name of a run that is gone is a
    // dead link.
    expect(kept?.parentRunId).toBeUndefined()
  })

  it('protects the root of a team, so a team is never half a team', async () => {
    const database = await aDatabase()
    // The root is the oldest run; the member is newer and names it.
    saveRun(database, aRun('root', { personId: 'local', startedAt: 1_000 }))
    saveRun(
      database,
      aRun('member', { personId: 'local', startedAt: 2_000, teamId: 'root', agentRole: 'chaos' }),
    )

    const outcome = pruneRunsBeyondRetention(database, { personId: 'local' }, 1)

    // The bound would have taken the root — but a team whose root is gone is
    // half a team, so the root stays.
    expect(outcome.pruned).toBe(0)
    expect(findRun(database, 'root', localScope('local'))).toBeDefined()
  })

  it('protects a run an item was unlocked by', async () => {
    const database = await aDatabase()
    saveRun(database, aRun('earner', { personId: 'local', startedAt: 1_000 }))
    saveRun(database, aRun('newer', { personId: 'local', startedAt: 2_000 }))
    unlockItem(database, {
      scope: { personId: 'local', includesUnowned: false },
      itemId: 'item-one',
      unlockedByRunId: 'earner',
      now: 2_000,
    })

    const outcome = pruneRunsBeyondRetention(database, { personId: 'local' }, 1)

    // The item's row names the run that earned it, so that run stays.
    expect(outcome.pruned).toBe(0)
    expect(findRun(database, 'earner', localScope('local'))).toBeDefined()
  })

  it('keeps the rows that belong to nobody in a bucket of their own', async () => {
    const database = await aDatabase()
    for (let index = 0; index < 5; index += 1) aRunWithRows(undefined, index)
    for (let index = 0; index < 5; index += 1) {
      saveRun(database, aRun(`local-run-${index}`, { personId: 'local', startedAt: 1_000 + index }))
    }

    // A person's own prune does not reach into the rows that belong to
    // nobody (M8-T5: `NULL`, `undefined` and the empty id are one thing).
    const outcome = pruneRunsBeyondRetention(database, { personId: 'local' }, 3)

    expect(outcome.pruned).toBe(2)
    expect(count('test_runs', 'person_id', 'local')).toBe(3)
    // The unowned rows are still there.
    expect(database.get<{ count: number }>('SELECT COUNT(*) AS count FROM test_runs WHERE person_id IS NULL')?.count).toBe(5)
  })

  it('refuses a bound that is not a bound, and prunes nothing', async () => {
    const database = await aDatabase()
    for (let index = 0; index < 5; index += 1) aRunWithRows('local', index)

    const outcome = pruneRunsBeyondRetention(database, { personId: 'local' }, 0)

    expect(outcome.pruned).toBe(0)
    expect(outcome.reason).toBe('the bound must keep at least one run')
    expect(count('test_runs', 'person_id', 'local')).toBe(5)
  })
})
