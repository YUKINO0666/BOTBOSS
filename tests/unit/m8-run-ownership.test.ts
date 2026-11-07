import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { saveMission } from '@/db/repositories/missions'
import { saveRun } from '@/db/repositories/runs'
import { localScope } from '@/domain/people/scope'
import { beginRun, clearRuns, missionScope } from '@/runner/orchestrator/run-progress'
import { scopeOwnsRun } from '@/runner/orchestrator/run-ownership'

/**
 * Whose run is this? (M8-T5, D-071)
 *
 * In the room two people run at the same time, and a run's evidence is the
 * run's own — its picture, its actions, its console. So "is this run mine?"
 * is a question with a real answer, and the answer has to be the **same**
 * answer everywhere it is asked.
 *
 * ## Two authorities, and which one speaks
 *
 * - **The live registry** knows whose run is happening **right now**. The
 *   run's row is written when the run is over, so a picture taken while the
 *   browser is working has no row to be checked against.
 * - **The rows** know whose run **has been**. The row is read through the
 *   caller's own scope, so the question asked is the same question the report
 *   page asks.
 *
 * Each test names the mutation that would turn it red (rule 9).
 */

let root = ''
let db: Db

/** The machine's own operator — on loopback, the machine is the perimeter. */
const local = localScope('local')

/** A person in the room. */
const other = { personId: 'person-b', includesUnowned: false }

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-ownership-'))
  db = openDatabase(path.join(root, 'arena.db'))
  // A person in the room. The migration has already put the machine's own
  // operator in there; a room's person has to be **made**, because a run's
  // row names its owner and the database holds the owner to it.
  db.run(
    `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
     VALUES (?, ?, '', '', 0, 0)`,
    ['person-b', 'person b'],
  )
  // The run's row names the mission it was for, and the database holds it to
  // that name — so the mission has to be there too.
  saveMission(db, {
    id: 'm1-price-check',
    title: 'The price',
    description: 'the shop\u2019s price',
    objective: 'find the price that is wrong',
    targetType: 'web',
    difficulty: 'easy',
    createdAt: 1_700_000_000_000,
  })
  clearRuns()
})

afterEach(async () => {
  db.close()
  clearRuns()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

/** A row for a run that is over. */
function aRunRow(id: string, personId?: string): void {
  saveRun(db, {
    id,
    ...(personId === undefined ? {} : { personId }),
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    actionCount: 3,
    resultSummary: 'nothing was found',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: 7,
    elapsedMs: 1_000,
    confirmedBy: 'the player',
  })
}

/** A run that is happening right now, on a person's screen. */
function aRunInFlight(runId: string, personId: string): void {
  beginRun(missionScope(personId, 'm1-price-check'), {
    runId,
    missionId: 'm1-price-check',
    startedAt: 1_700_000_000_000,
    steps: [],
    checks: [],
    maxActions: 30,
  })
}

describe('the owner of a run that is happening right now', () => {
  it('is the person whose screen it is', async () => {
    // Mutation: the live registry not being asked makes this red — the row
    // is written when the run is over, so a run in flight has no row, and
    // the registry is the only thing that can say whose it is.
    aRunInFlight('run-live', 'person-b')

    expect(await scopeOwnsRun(() => db, 'run-live', other)).toBe(true)
  })

  it('is not anybody else', async () => {
    // Mutation: the live registry's answer being ignored makes this red — a
    // second person would be served the run that is happening in front of the
    // first.
    aRunInFlight('run-live', 'person-b')

    expect(await scopeOwnsRun(() => db, 'run-live', local)).toBe(false)
  })

  it('is the local operator when the run is theirs', async () => {
    // Mutation: the registry's owner being dropped makes this red — the
    // machine's own run would be owned by nobody.
    aRunInFlight('run-live', 'local')

    expect(await scopeOwnsRun(() => db, 'run-live', local)).toBe(true)
  })
})

describe('the owner of a run that is over', () => {
  it('is the person whose row it is', async () => {
    // Mutation: the rows not being asked makes this red — the finished run's
    // picture would be nobody's.
    aRunRow('run-done', 'person-b')

    expect(await scopeOwnsRun(() => db, 'run-done', other)).toBe(true)
  })

  it('is not anybody else', async () => {
    // Mutation: the row's owner being ignored makes this red — the report of
    // one person's run would be readable by the whole room.
    aRunRow('run-done', 'person-b')

    expect(await scopeOwnsRun(() => db, 'run-done', local)).toBe(false)
  })

  it('is the local operator when the row is theirs', async () => {
    // Mutation: the row's owner being dropped makes this red — the machine's
    // own run would be owned by nobody.
    aRunRow('run-done', 'local')

    expect(await scopeOwnsRun(() => db, 'run-done', local)).toBe(true)
  })

  it('is the local operator when the row belongs to nobody', async () => {
    // Mutation: the unowned rows not being the operator's makes this red —
    // the machine is the perimeter on loopback, so the rows written before
    // the room existed were the operator's (M8-T2).
    aRunRow('run-done')

    expect(await scopeOwnsRun(() => db, 'run-done', local)).toBe(true)
  })

  it('is nobody when the run was never here', async () => {
    // Mutation: a run that cannot be found being owned anyway makes this
    // red — a route that served it "just in case" would serve everybody's.
    expect(await scopeOwnsRun(() => db, 'run-nobody', local)).toBe(false)
  })
})
