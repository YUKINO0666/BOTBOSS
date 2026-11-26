import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { applyMigrations, currentVersion, Db, openDatabase, type Db as DbType } from '@/db/database'
import { MIGRATIONS, type Migration } from '@/db/migrations'
import { readCampaignCards, readCampaignReport, readCampaignState } from '@/db/read-campaign'
import { readRunReport } from '@/db/read-report'
import {
  completeCampaign,
  findActiveCampaign,
  findCampaign,
  listCampaigns,
  releaseCampaignActions,
  reserveCampaignActions,
  saveCampaign,
  settleCampaignActions,
} from '@/db/repositories/campaigns'
import { saveMission } from '@/db/repositories/missions'
import { listItemsUnlockedByRuns, unlockItem } from '@/db/repositories/items'
import { createPerson } from '@/db/repositories/people'
import { countRuns, findRun, listChildRuns, listRuns, saveRun } from '@/db/repositories/runs'
import { saveChecks } from '@/db/repositories/checks'
import { localScope, scopeOf, type PersonScope } from '@/domain/people/scope'
import type { StoredCampaign, StoredRun } from '@/domain/reports/records'
import {
  clearPendingPlans,
  findPendingPlan,
  storePendingPlan,
  takePendingPlan,
} from '@/runner/orchestrator/pending-plans'
import { clearRunRecords, findRunRecord, recordRun } from '@/runner/orchestrator/run-records'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The rows are scoped (M8-T2, D-071).
 *
 * The plan's own verification for this task is one sentence: *"person B cannot
 * read, count, finish or spend person A's run or campaign."* This file is
 * that sentence, proved four ways, and each test says which line of the
 * implementation has to change for it to go red — the mutation that proves the
 * guard can fail at all (rule 9).
 *
 * ## The shape of the proof
 *
 * **Two people, one database.** Ada and Grace both have rows in the same
 * file, and every assertion about Grace is made **through Grace's scope**.
 * Nothing is proved by the absence of a filter in a place the test does not
 * look at: each read is a call the application itself makes.
 *
 * **The raw SQL is the witness.** When a read is refused, the test asks
 * SQLite directly whether the row is still there. A row that was *deleted* is
 * not a leak that was closed — it is data that was lost — and the two must
 * not be confused.
 *
 * **The id is not the question.** Every "cannot read" test names the other
 * person's row **by its id**. Knowing the id is what an attacker has, so
 * knowing the id must not be enough.
 *
 * ## The two readings of "mine"
 *
 * The scope carries one extra fact: whether the rows that belong to **nobody**
 * — the rows written before the room existed — are yours too. On loopback
 * they are (the machine is the perimeter, D-025); in the room they are not.
 * Both readings are proved here, because the difference between them is the
 * whole of the migration's promise.
 */

let root = ''
let db: DbType

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m8-scope-'))
  db = openDatabase(path.join(root, 'arena.db'))
  // A mission, because a run points at one and the database says the mission
  // has to be there. It belongs to nobody — the catalogue is everybody's.
  saveMission(db, {
    id: 'm1-price-check',
    title: 'The Price is Right',
    description: 'the price mission',
    objective: 'check the total',
    targetType: 'web',
    difficulty: 'easy',
    createdAt: 1_700_000_000_000,
  })
  clearPendingPlans()
  clearRunRecords()
})

afterEach(async () => {
  db.close()
  clearPendingPlans()
  clearRunRecords()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

// --- the fixtures -----------------------------------------------------------

/** A person, and the scope that is theirs. */
function aPerson(name: string): { id: string; scope: PersonScope } {
  const created = createPerson(db, name, 'a-password-of-eight')
  if (!created.ok) throw new Error(`the room would not take the account ${name}: ${created.detail}`)
  return { id: created.person.id, scope: scopeOf(created.person) }
}

/** A run, as a row. */
function aRun(id: string, overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id,
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    actionCount: 3,
    resultSummary: 'nothing was found',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: 30,
    elapsedMs: 1_000,
    ...overrides,
  }
}

/** A hunt, as a row. */
function aCampaign(id: string, overrides: Partial<StoredCampaign> = {}): StoredCampaign {
  return {
    id,
    name: 'the first hunt',
    startedAt: 1_700_000_000_000,
    actionBudget: 150,
    actionsUsed: 0,
    actionsReserved: 0,
    status: 'active',
    ...overrides,
  }
}

/** The campaign's own numbers, read with raw SQL. */
function poolOf(id: string): { actions_used: number; actions_reserved: number; status: string } {
  const row = db.get<{ actions_used: number; actions_reserved: number; status: string }>(
    'SELECT actions_used, actions_reserved, status FROM campaigns WHERE id = ?',
    [id],
  )
  if (row === undefined) throw new Error(`the campaign ${id} is not in the table`)
  return row
}

/** How many runs the table really holds. The witness for "nothing was lost". */
function rowsInTheTable(): number {
  return db.get<{ count: number }>('SELECT COUNT(*) AS count FROM test_runs')?.count ?? 0
}

/**
 * A run, as the process-wide store holds it.
 *
 * The store holds **values** and not rows, so its owner is a string and not a
 * foreign key — and the empty string is one of its spellings of "nobody"
 * (M8-T5).
 */
function aRecordedRun(runId: string): OrchestratedRun {
  return {
    runId,
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101/',
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    actionsUsed: 3,
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan ran to the end' },
    outcomes: [],
    evidence: {
      plan: { saved: false },
      verification: { saved: false },
      logged: 0,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
    elapsedMs: 1_000,
  } as unknown as OrchestratedRun
}

// --- the runs ---------------------------------------------------------------

describe('a person’s runs', () => {
  it('cannot be read by another person, even by naming the id', () => {
    // Mutation: `findRun` dropping the predicate makes this red — the id
    // would be enough to read anybody's run.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-ada', { personId: ada.id }))

    expect(findRun(db, 'run-ada', ada.scope)?.id).toBe('run-ada')
    expect(findRun(db, 'run-ada', grace.scope)).toBeUndefined()

    // And the row is **still there**: it was not read, it was not deleted.
    expect(rowsInTheTable()).toBe(1)
  })

  it('cannot be read as a report by another person', () => {
    // Mutation: `readRunReport` dropping the predicate makes this red — the
    // report is the page, and the page is what a person reads.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-ada', { personId: ada.id, missionId: 'm1-price-check' }))

    expect(readRunReport(db, 'run-ada', ada.scope)?.runId).toBe('run-ada')
    expect(readRunReport(db, 'run-ada', grace.scope)).toBeUndefined()
  })

  it('are not counted in another person’s count', () => {
    // Mutation: `countRuns` dropping the predicate makes this red — the count
    // is on the panel, and a stranger's runs must not be in it.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-ada', { personId: ada.id }))
    saveRun(db, aRun('run-grace', { personId: grace.id }))

    expect(countRuns(db, ada.scope)).toBe(1)
    expect(countRuns(db, grace.scope)).toBe(1)
    expect(rowsInTheTable()).toBe(2)
  })

  it('are not listed in another person’s list', () => {
    // Mutation: `listRuns` dropping the predicate makes this red — the list
    // is what the page shows.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-ada', { personId: ada.id }))
    saveRun(db, aRun('run-grace', { personId: grace.id }))

    expect(listRuns(db, ada.scope).map((run) => run.id)).toEqual(['run-ada'])
    expect(listRuns(db, grace.scope).map((run) => run.id)).toEqual(['run-grace'])
  })

  it('are not followed into another person’s waves', () => {
    // Mutation: `listChildRuns` dropping the predicate makes this red — the
    // waves that follow a run are its own chain, and a person cannot walk
    // into somebody else's chain by naming its root.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-ada', { personId: ada.id }))
    saveRun(db, aRun('run-ada-2', { personId: ada.id, parentRunId: 'run-ada' }))
    saveRun(db, aRun('run-grace', { personId: grace.id }))
    saveRun(db, aRun('run-grace-2', { personId: grace.id, parentRunId: 'run-grace' }))

    expect(listChildRuns(db, 'run-ada', ada.scope).map((run) => run.id)).toEqual(['run-ada-2'])
    expect(listChildRuns(db, 'run-grace', grace.scope).map((run) => run.id)).toEqual(['run-grace-2'])

    // And the other way round: naming the root is not enough.
    expect(listChildRuns(db, 'run-grace', ada.scope)).toEqual([])
    expect(listChildRuns(db, 'run-ada', grace.scope)).toEqual([])
  })
})

// --- the hunt ---------------------------------------------------------------

describe('a person’s hunt', () => {
  it('cannot be read by another person, even by naming the id', () => {
    // Mutation: `findCampaign` dropping the predicate makes this red.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))

    expect(findCampaign(db, 'campaign-ada', ada.scope)?.id).toBe('campaign-ada')
    expect(findCampaign(db, 'campaign-ada', grace.scope)).toBeUndefined()
    expect(listCampaigns(db, grace.scope)).toEqual([])
    expect(findActiveCampaign(db, grace.scope)).toBeUndefined()
  })

  it('cannot be read as a report by another person', () => {
    // Mutation: `readCampaignReport` dropping the predicate makes this red.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))

    expect(readCampaignReport(db, 'campaign-ada', ada.scope)?.name).toBe('the first hunt')
    expect(readCampaignReport(db, 'campaign-ada', grace.scope)).toBeUndefined()
  })

  it('does not show another person’s runs or cards', () => {
    // Mutation: `runsOfCampaign` or `readCampaignCards` dropping the
    // predicate makes this red — a hunt is a chain of runs, and a stranger's
    // run inside your hunt would put their findings on your board.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))
    saveRun(
      db,
      aRun('run-ada', {
        personId: ada.id,
        campaignId: 'campaign-ada',
        missionId: 'm1-price-check',
      }),
    )
    saveChecks(db, [
      {
        id: 'check-1',
        runId: 'run-ada',
        index: 1,
        kind: 'amounts_match',
        strength: 'rule',
        verdict: 'fail',
        reason: 'the total did not match the lines above it',
        evidenceCount: 2,
      },
    ])

    expect(readCampaignState(db, 'campaign-ada', ada.scope)?.waves.map((wave) => wave.runId)).toEqual(
      ['run-ada'],
    )
    expect(readCampaignCards(db, 'campaign-ada', ada.scope)).toHaveLength(1)

    expect(readCampaignState(db, 'campaign-ada', grace.scope)).toBeUndefined()
    expect(readCampaignCards(db, 'campaign-ada', grace.scope)).toEqual([])
  })

  it('does not show a stranger the items its waves earned', () => {
    // Mutation: `listItemsUnlockedByRuns` dropping the predicate makes this
    // red — the item rows are **a person's own** ✅ ✅ (M8-T2 ✅ ✅), and the
    // hunt's report reads them through the caller's scope ✅ ✅ ✅.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))
    saveRun(
      db,
      aRun('run-ada', {
        personId: ada.id,
        campaignId: 'campaign-ada',
        missionId: 'm1-price-check',
      }),
    )
    unlockItem(db, {
      scope: ada.scope,
      itemId: 'compass',
      unlockedByRunId: 'run-ada',
      now: 1_700_000_000_000,
    })

    // **Ada's own** ✅ ✅ — the wave earned it ✅ ✅ and the report names it ✅
    // ✅ ✅.
    expect(listItemsUnlockedByRuns(db, ada.scope, ['run-ada'])).toHaveLength(1)
    expect(readCampaignReport(db, 'campaign-ada', ada.scope)?.earned).toEqual([
      {
        runId: 'run-ada',
        itemId: 'compass',
        name: 'the compass',
        // **And the item's Thai name** ✅ ✅ — the item's **own** ✅ ✅ ⇒
        // looked up ✅ ✅ ⇒ never written here ✅ ✅ ✅ ✅.
        nameTh: 'เข็มทิศ',
        // **The sentence and the boundary are looked up** ✅ ✅ — the hunt's
        // own words ✅ ✅ and the item's own boundary ✅ ✅ — so a reader sees
        // what the wave earned and what the item will not do ✅ ✅ ✅.
        sentence:
          {
            en: 'This wave earned the compass, and it waits in the inventory for a later run.',
            th: 'คลื่นนี้ได้รับเข็มทิศ และมันรออยู่ในของที่คุณมี สำหรับรอบถัดไป',
          },
        boundary:
          'It lets one blocked path be opened again, and only a path the level already declared.',
      },
    ])

    // **Grace's** ✅ ✅ — and the row is not hers ✅ ✅ ✅, so the read finds
    // nothing ✅ ✅ ✅ even though she names the run ✅ ✅ ✅.
    expect(listItemsUnlockedByRuns(db, grace.scope, ['run-ada'])).toEqual([])
  })

  it('does not show a run that crossed into somebody else’s hunt', () => {
    // The second line of defence, and the one the first line cannot do: the
    // campaign is Ada's, so `findCampaign` says yes — but the **run** inside
    // it is Grace's. A row that names another person's hunt is not part of
    // this hunt's chain, however it got there.
    //
    // Mutation: `runsOfCampaign` dropping the predicate makes this red.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))
    saveRun(
      db,
      aRun('run-grace', {
        personId: grace.id,
        campaignId: 'campaign-ada',
        missionId: 'm1-price-check',
      }),
    )

    expect(readCampaignState(db, 'campaign-ada', ada.scope)?.waves).toEqual([])
    // And the row is still there — it was not read, it was not deleted.
    expect(rowsInTheTable()).toBe(1)
  })

  it('cannot be spent by another person', () => {
    // Mutation: `reserveCampaignActions` dropping the owner from the `WHERE`
    // makes this red — and this is the one that costs something: the pool is
    // the hunt's whole allowance.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))

    expect(reserveCampaignActions(db, 'campaign-ada', 100, ada.scope)).toBe(true)
    expect(reserveCampaignActions(db, 'campaign-ada', 1, grace.scope)).toBe(false)

    // And the stranger's claim did not move the ledger.
    expect(poolOf('campaign-ada').actions_reserved).toBe(100)
  })

  it('cannot be settled or released by another person', () => {
    // Mutation: `settleCampaignActions` or `releaseCampaignActions` dropping
    // the owner from the `WHERE` makes this red — a stranger could spend the
    // hunt's own bookkeeping.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))
    reserveCampaignActions(db, 'campaign-ada', 30, ada.scope)

    settleCampaignActions(db, 'campaign-ada', 30, 10, grace.scope)
    releaseCampaignActions(db, 'campaign-ada', 30, grace.scope)

    const pool = poolOf('campaign-ada')
    expect(pool.actions_used).toBe(0)
    expect(pool.actions_reserved).toBe(30)
  })

  it('cannot be finished by another person', () => {
    // Mutation: `completeCampaign` dropping the owner from the `WHERE` makes
    // this red — a stranger could close the hunt and take the next one.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))

    completeCampaign(db, 'campaign-ada', 1_700_000_100_000, grace.scope)

    expect(poolOf('campaign-ada').status).toBe('active')
    expect(findActiveCampaign(db, ada.scope)?.id).toBe('campaign-ada')

    // And the owner may finish their own hunt.
    completeCampaign(db, 'campaign-ada', 1_700_000_100_000, ada.scope)
    expect(poolOf('campaign-ada').status).toBe('complete')
  })

  it('is one hunt per person: two people may hunt at the same time', () => {
    // The other half of the rule: scoping must not make the second person's
    // hunt impossible. Two hunts, two pools, and neither sees the other's.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveCampaign(db, aCampaign('campaign-ada', { personId: ada.id }))
    saveCampaign(db, aCampaign('campaign-grace', { personId: grace.id }))

    expect(findActiveCampaign(db, ada.scope)?.id).toBe('campaign-ada')
    expect(findActiveCampaign(db, grace.scope)?.id).toBe('campaign-grace')

    // And each spends their own.
    expect(reserveCampaignActions(db, 'campaign-ada', 40, ada.scope)).toBe(true)
    expect(reserveCampaignActions(db, 'campaign-grace', 40, grace.scope)).toBe(true)
    expect(poolOf('campaign-ada').actions_reserved).toBe(40)
    expect(poolOf('campaign-grace').actions_reserved).toBe(40)
  })
})

// --- the rows from before the room ------------------------------------------

describe('the rows written before the room existed', () => {
  it('belong to nobody, and nobody in the room may read them', () => {
    // Mutation: `personPredicate` always including the unowned rows makes
    // this red — every row from before the room would be on show.
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-from-before'))
    saveCampaign(db, aCampaign('campaign-from-before'))

    expect(findRun(db, 'run-from-before', grace.scope)).toBeUndefined()
    expect(findCampaign(db, 'campaign-from-before', grace.scope)).toBeUndefined()
    expect(countRuns(db, grace.scope)).toBe(0)
  })

  it('belong to the operator on loopback, because the machine is the perimeter', () => {
    // D-025: on loopback there was only ever one operator, so the rows from
    // before the room existed were that operator's rows. The operator's scope
    // says so — and the room's does not.
    const operator = localScope('local')
    const grace = aPerson('Grace')

    saveRun(db, aRun('run-from-before'))
    saveCampaign(db, aCampaign('campaign-from-before'))

    expect(findRun(db, 'run-from-before', operator)?.id).toBe('run-from-before')
    expect(findCampaign(db, 'campaign-from-before', operator)?.id).toBe('campaign-from-before')
    expect(findRun(db, 'run-from-before', grace.scope)).toBeUndefined()
  })
})

// --- the stores that are not rows -------------------------------------------

describe('the stores that are not rows', () => {
  it('will not hand one person another person’s prepared plan', () => {
    // Mutation: `takePendingPlan` dropping the ownership check makes this
    // red — a plan approved by somebody else would be run by a stranger.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    storePendingPlan({
      id: 'plan-ada',
      ownerId: ada.id,
      missionId: 'm1-price-check',
      plan: {
        missionId: 'm1-price-check',
        target: DEMO_TARGET,
        steps: [],
        checks: [],
      },
      plannerMode: 'scripted',
      digest: 'a-digest',
      preparedAt: 1_700_000_000_000,
      source: 'mission',
    })

    expect(findPendingPlan('plan-ada', 1_700_000_000_000, grace.scope)).toBeUndefined()
    expect(takePendingPlan('plan-ada', grace.scope)).toBeUndefined()

    // And the stranger's attempt did not take it away: the owner may still
    // approve it.
    expect(takePendingPlan('plan-ada', ada.scope)?.id).toBe('plan-ada')
  })

  it('will not hand one person another person’s run record', () => {
    // Mutation: `findRunRecord` dropping the ownership check makes this red.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    recordRun(aRecordedRun('run-ada'), 1_700_000_000_000, ada.id)

    expect(findRunRecord('run-ada', 1_700_000_000_000, grace.scope)).toBeUndefined()
    expect(findRunRecord('run-ada', 1_700_000_000_000, ada.scope)?.runId).toBe('run-ada')
  })
})

// --- the empty owner --------------------------------------------------------

describe('the empty owner', () => {
  it('is nobody — and the two layers agree about it', () => {
    // Mutation: `scopeOwns` treating the empty id as a **real** owner id makes
    // this red — the process-wide stores would then disagree with the rows.
    // The SQL says the unowned rows are the operator's on loopback (the
    // machine is the perimeter, D-025); the store would say the operator owns
    // them not. One layer would serve the run and the other would refuse it.
    //
    // And the other way round: `scopeOwns` saying the empty id belongs to
    // **everybody** makes this red too — in the room a run that belongs to
    // nobody would become everybody's.
    const operator = localScope('local')
    const grace = aPerson('Grace')

    recordRun(aRecordedRun('run-empty'), 1_700_000_000_000, '')

    // The operator owns the rows that belong to nobody — in the rows and in
    // the stores, the same way.
    expect(findRunRecord('run-empty', 1_700_000_000_000, operator)?.runId).toBe('run-empty')
    // And a person in the room does not: nobody's run is nobody's.
    expect(findRunRecord('run-empty', 1_700_000_000_000, grace.scope)).toBeUndefined()
  })
})

// --- the migration ----------------------------------------------------------

describe('the migration that brought the room', () => {
  /** One migration, by its version. */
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

  function migration(version: number): Migration {
    const found = MIGRATIONS.find((candidate) => candidate.version === version)
    if (found === undefined) throw new Error(`there is no migration ${version}`)
    return found
  }

  it('keeps every row, and leaves the old ones to nobody', () => {
    // A database at v1 — the shape the project could have shipped last week.
    const file = path.join(root, 'old.db')
    const old = new Db(file)
    applyMigrations(old, [migration(1)])

    old.run(
      'INSERT INTO missions (id, title, description, objective, target_type, difficulty, created_at) VALUES (?,?,?,?,?,?,?)',
      ['m1-price-check', 'The Price is Right', 'the price mission', 'check the total', 'demo', 'easy', 1],
    )
    old.run(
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

    // v2, v3, v4 and then v5 — the room — and then v6, the game.
    applyMigrations(old, [migration(1), migration(2)])
    applyMigrations(old, [migration(1), migration(2), migration(3)])
    applyMigrations(old)
    expect(currentVersion(old)).toBe(latestVersion())

    // The row is still there, with every value it had.
    const run = old.get<{ result_summary: string; action_count: number; person_id: string | null }>(
      'SELECT result_summary, action_count, person_id FROM test_runs WHERE id = ?',
      ['run-1'],
    )
    expect(run).toEqual({
      result_summary: 'the total did not match the lines above it',
      action_count: 7,
      // **Nobody.** The migration adds the column; it does not rewrite the rows
      // that were already there.
      person_id: null,
    })
    expect(old.all('SELECT id FROM missions')).toHaveLength(1)

    // And the local operator the migration creates is there, with no password.
    const operator = old.get<{ id: string; password_hash: string; is_local: number }>(
      'SELECT id, password_hash, is_local FROM people WHERE id = ?',
      ['local'],
    )
    expect(operator).toEqual({ id: 'local', password_hash: '', is_local: 1 })

    old.close()
  })

  it('changes nothing when it is run again', () => {
    // The idempotence the plan asks for: opening the database a second time
    // applies nothing, and the row that belonged to nobody still belongs to
    // nobody.
    const file = path.join(root, 'again.db')
    const first = openDatabase(file)
    first.run(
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
    const before = first.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations')
    first.close()

    const second = openDatabase(file)
    applyMigrations(second)
    applyMigrations(second)
    const after = second.get<{ count: number }>('SELECT COUNT(*) AS count FROM schema_migrations')

    expect(after?.count).toBe(before?.count)
    expect(currentVersion(second)).toBe(latestVersion())
    expect(second.all('SELECT id FROM test_runs')).toHaveLength(1)
    expect(
      second.get<{ person_id: string | null }>('SELECT person_id FROM test_runs WHERE id = ?', [
        'run-1',
      ]),
    ).toEqual({ person_id: null })

    second.close()
  })
})
