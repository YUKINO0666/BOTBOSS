import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db as DbType } from '@/db/database'
import { readRunsList } from '@/db/read-runs'
import { saveChecks } from '@/db/repositories/checks'
import { saveMission } from '@/db/repositories/missions'
import { createPerson } from '@/db/repositories/people'
import { searchRuns, saveRun } from '@/db/repositories/runs'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import type { StoredCheck, StoredRun } from '@/domain/reports/records'

/**
 * The **list of runs** — the page the limitation said was missing
 * (`docs/LIMITATIONS.md` §3.5: *"there is no page that lists every run and no
 * way to search the reports"*).
 *
 * The rows were already there, so this is a read and a page. What this file
 * proves is the three things the limitation's closing line asks for:
 *
 * 1. **the list is per person** — a person sees their own runs and nobody
 *    else's (M8-T2, D-071);
 * 2. **the search finds a run** — by its id and by its mission;
 * 3. **the search is honest** — a search that cannot answer says so, and
 *    does not fall back to showing everything.
 *
 * ## How each test says what breaks it
 *
 * Every test names the line that has to change for it to go red (rule 9). A
 * green suite that cannot go red proves nothing about what it measures.
 *
 * ## The compile-time guard
 *
 * The first test is the one M8-T2 asks for, and it is **the compiler** that
 * holds it: the scope is a required argument, so a read that forgets whose
 * rows it wants does not compile. The `@ts-expect-error` below is the
 * assertion — if the scope ever became optional, the directive would be
 * unused and `npm run typecheck` would fail. The call is never made.
 */

let root = ''
let db: DbType

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-runs-list-'))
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
})

afterEach(async () => {
  db.close()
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

/** A check, as a row. */
function aCheck(runId: string, overrides: Partial<StoredCheck> = {}): StoredCheck {
  return {
    id: `check-${runId}-1`,
    runId,
    index: 1,
    kind: 'amounts_match',
    strength: 'rule',
    verdict: 'fail',
    reason: 'the total did not match the lines above it',
    evidenceCount: 2,
    ...overrides,
  }
}

// --- whose rows -------------------------------------------------------------

describe('whose rows the list holds', () => {
  it('cannot be read without a scope — the scope is a required argument', () => {
    // M8-T2's rule, held by the **compiler**: a read that forgets whose rows
    // it wants does not compile. If the scope ever became optional, the
    // directive below would be unused and `npm run typecheck` would fail.
    //
    // The call is never made — the assertion is the type error itself.
    const callWithoutAScope = (): void => {
      // @ts-expect-error — the scope is required (M8-T2, D-071).
      searchRuns(db)
    }

    expect(callWithoutAScope, 'the guard is a type error, not a runtime one').toBeTypeOf('function')
  })

  it('does not list another person’s runs', () => {
    // Mutation: `searchRuns` dropping the predicate makes this red — the list
    // is what the page shows, and a stranger's run on it is a leak.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRunRow('run-ada', { personId: ada.id })
    saveRunRow('run-grace', { personId: grace.id })

    expect(readRunsList(db, ada.scope).runs.map((run) => run.runId)).toEqual(['run-ada'])
    expect(readRunsList(db, grace.scope).runs.map((run) => run.runId)).toEqual(['run-grace'])
  })

  it('does not find another person’s run by naming its id', () => {
    // The id is not the question, the owner is: knowing the id is what a
    // stranger has, and it must not be enough.
    const ada = aPerson('Ada')
    const grace = aPerson('Grace')

    saveRunRow('run-ada', { personId: ada.id })

    expect(searchRuns(db, grace.scope, 'run-ada')).toEqual([])
    expect(readRunsList(db, grace.scope, 'run-ada').runs).toEqual([])
    // And the row is still there: it was not read, it was not deleted.
    expect(db.get<{ count: number }>('SELECT COUNT(*) AS count FROM test_runs')?.count).toBe(1)
  })
})

// --- the search -------------------------------------------------------------

describe('the search', () => {
  it('finds a run by its id', () => {
    // Mutation: `searchRuns` dropping the id from the `LIKE` makes this red.
    const ada = aPerson('Ada')

    saveRunRow('run-ada-1', { personId: ada.id })
    saveRunRow('run-ada-2', { personId: ada.id })

    expect(searchRuns(db, ada.scope, 'run-ada-1').map((run) => run.id)).toEqual(['run-ada-1'])
    expect(readRunsList(db, ada.scope, 'run-ada-1').runs.map((run) => run.runId)).toEqual([
      'run-ada-1',
    ])
  })

  it('finds the runs of a mission', () => {
    // Mutation: `searchRuns` dropping the mission from the `LIKE` makes this
    // red — a mission is the other thing a reader can name.
    const ada = aPerson('Ada')

    saveRunRow('run-ada-1', { personId: ada.id, missionId: 'm1-price-check' })
    saveRunRow('run-ada-2', { personId: ada.id, missionId: 'm1-price-check' })
    saveRunRow('run-ada-3', { personId: ada.id, missionId: undefined })

    expect(
      searchRuns(db, ada.scope, 'm1-price-check').map((run) => run.id),
    ).toEqual(['run-ada-2', 'run-ada-1'])
  })

  it('finds nothing when nothing matches — and does not fall back to everything', () => {
    // The honest half of a search: a question it cannot answer must not be
    // answered with the whole list.
    //
    // Mutation: `searchRuns` returning the unfiltered list makes this red.
    const ada = aPerson('Ada')

    saveRunRow('run-ada', { personId: ada.id })

    const list = readRunsList(db, ada.scope, 'a-run-that-is-not-here')

    expect(list.runs).toEqual([])
    expect(list.searched, 'the page has to know it was asked a question').toBe(true)
    expect(list.total, 'the page has to be able to say what the search left out').toBe(1)
  })

  it('takes the reader’s text as text, not as a pattern', () => {
    // A search for `%` must not find everything: SQLite's `LIKE` would read
    // it as "any run of characters", and a search that answers *"everything"*
    // when it cannot answer the question is a search that lies.
    //
    // Mutation: `searchRuns` dropping `escapeLike` makes this red.
    const ada = aPerson('Ada')

    saveRunRow('run-ada', { personId: ada.id })

    expect(searchRuns(db, ada.scope, '%')).toEqual([])
    expect(searchRuns(db, ada.scope, '_')).toEqual([])
    // And a real run is still found — the escape did not break the search.
    expect(searchRuns(db, ada.scope, 'run-ada').map((run) => run.id)).toEqual(['run-ada'])
  })

  it('is not a search when nothing was typed', () => {
    // An empty query is the whole list, and the page has to say so: a list
    // that claimed to be a search would be answering a question nobody asked.
    const ada = aPerson('Ada')

    saveRunRow('run-ada', { personId: ada.id })

    const list = readRunsList(db, ada.scope, '   ')

    expect(list.searched).toBe(false)
    expect(list.query).toBe('')
    expect(list.runs.map((run) => run.runId)).toEqual(['run-ada'])
  })
})

// --- the list is a function of the rows --------------------------------------

describe('what the list says about a run', () => {
  it('says what the run found, in the report’s own words', () => {
    // Mutation: `readRunsList` copying the run's own status instead of the
    // report's makes this red — the list and the report must be the same
    // answer, and only the report knows what a check means.
    const ada = aPerson('Ada')

    saveRunRow('run-ada', { personId: ada.id, missionId: 'm1-price-check' })
    saveChecks(db, [aCheck('run-ada')])

    const [item] = readRunsList(db, ada.scope).runs

    expect(item?.status).toBe('confirmed_failure')
    expect(item?.classification).toBe('confirmed_failure')
    expect(item?.strength).toBe('rule')
    expect(item?.findingTitle).toBe('The total did not match the lines above it')
    expect(item?.statusPhrase).toBe(
      'the run found a confirmed failure: the target contradicts itself',
    )
  })

  it('gives a clean run no classification at all', () => {
    // The vocabulary of spec §6 stage 5 is a vocabulary of *failures*: a run
    // that found nothing has none of them, and a list that gave it one would
    // be describing a failure nobody found.
    //
    // Mutation: `readRunsList` defaulting the classification makes this red.
    const ada = aPerson('Ada')

    saveRunRow('run-ada', { personId: ada.id })
    saveChecks(db, [aCheck('run-ada', { verdict: 'pass' })])

    const [item] = readRunsList(db, ada.scope).runs

    expect(item?.status).toBe('passed')
    expect(item?.classification).toBeUndefined()
    expect(item?.findingTitle).toBeUndefined()
  })

  it('calls a value failure a suspicion, and not a confirmed bug', () => {
    // The strength is a property of the check's **kind** (D-041), and the
    // classification follows it: a value is still a suspicion.
    //
    // Mutation: `classifyStoredCheck` being bypassed makes this red.
    const ada = aPerson('Ada')

    saveRunRow('run-ada', { personId: ada.id })
    saveChecks(db, [aCheck('run-ada', { strength: 'value' })])

    const [item] = readRunsList(db, ada.scope).runs

    expect(item?.status).toBe('suspected_defect')
    expect(item?.classification).toBe('suspected_defect')
    expect(item?.strength).toBe('value')
  })
})

// --- the helpers ------------------------------------------------------------

/** Write a run, as a row. */
function saveRunRow(id: string, overrides: Partial<StoredRun> = {}): void {
  saveRun(db, aRun(id, overrides))
}
