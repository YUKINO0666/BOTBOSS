import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { Db, openDatabase, type SqlValue } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { listEvidence } from '@/db/repositories/evidence'
import { findMission } from '@/db/repositories/missions'
import { countBugReports, findBugReport } from '@/db/repositories/reports'
import { countRuns, findRun, listRuns } from '@/db/repositories/runs'
import { countSteps, listSteps } from '@/db/repositories/steps'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { localScope } from '@/domain/people/scope'
import type { TestPlan } from '@/domain/plans/plan'
import type { VerificationReport } from '@/domain/verification/verifier'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { persistRun } from '@/runner/orchestrator/persist-run'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The scope these fixtures are read through (M8-T2).
 *
 * **The local operator's.** The runs below are written without a person, so
 * their rows belong to nobody — and on loopback the rows that belong to
 * nobody are the operator's (D-025).
 */
const scope = localScope('local')

/**
 * Writing a run down (M5).
 *
 * The report is the thing a reader takes away, so what is proved here is that
 * the report is **a function of the stored rows**: every word in it can be
 * walked back to a row, and nothing in it was written by anything that did
 * not run the test.
 *
 * Three things are proved:
 *
 * 1. **The rows and the report agree.** The report is built from the rows,
 *    not from the run's objects, so the reader can check the report against
 *    the database.
 * 2. **A run that found nothing gets no report row.** The vocabulary of
 *    spec §6 stage 5 is a vocabulary of failures, and a clean run has none.
 * 3. **Nothing is written down twice, and nothing is left half-written.** The
 *    text a plan typed never reaches the database, and a write that dies
 *    half-way leaves the records that were already there intact (M5-T6).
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
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-persist-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

const plan: TestPlan = {
  missionId: 'm1-price-check',
  target: DEMO_TARGET,
  steps: [
    { action: { type: 'navigate', url: 'http://127.0.0.1:3101/cart' }, risk: 'read' },
    { action: { type: 'read_text', selector: '#total' }, risk: 'read' },
  ],
  checks: [
    {
      kind: 'amounts_match',
      terms: [{ step: 1, sign: 1 }],
      total: 1,
      tolerance: 0.01,
    },
  ],
}

const readOutcomes: ActionOutcome[] = [
  { status: 'ok', result: { type: 'navigate', url: 'http://127.0.0.1:3101/cart', finalUrl: 'http://127.0.0.1:3101/cart', hops: ['http://127.0.0.1:3101/cart'] } },
  { status: 'ok', result: { type: 'read_text', selector: '#total', text: '823.90' } },
]

const failedCheck: VerificationReport = {
  checks: [
    {
      index: 0,
      check: plan.checks[0]!,
      strength: 'rule',
      verdict: { verdict: 'fail', reason: 'the total 823.90 does not equal the lines above it' },
      evidenceCount: 2,
    },
  ],
  outcome: 'finding',
  classification: 'confirmed_failure',
  summary: 'one check failed',
}

const passedCheck: VerificationReport = {
  checks: [
    {
      index: 0,
      check: plan.checks[0]!,
      strength: 'rule',
      verdict: { verdict: 'pass', reason: 'the total equals the lines above it' },
      evidenceCount: 2,
    },
  ],
  outcome: 'no_finding',
  summary: 'every check passed',
}

function aRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101',
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes: readOutcomes,
    actionsUsed: 2,
    elapsedMs: 1_234,
    gate: {
      ok: true,
      readOnly: true,
      risk: { read: 2, write: 0, destructive: 0 },
      stateChangingSteps: [],
    },
    verification: failedCheck,
    evidence: {
      plan: { saved: true, path: 'storage/runs/run-1/plan.json' },
      verification: { saved: true, path: 'storage/runs/run-1/verification.json' },
      logged: 2,
      refused: 0,
      items: [
        {
          runId: 'run-1',
          kind: 'action-log',
          path: 'runs/run-1/actions.jsonl',
          bytes: 512,
          createdAt: 1_700_000_000_500,
        },
      ],
    },
    cleanup: { failures: [] },
    ...overrides,
  }
}

describe('writing a run down', () => {
  it('writes the mission, the run, the steps, the checks and the evidence', async () => {
    const database = await aDatabase()

    const result = persistRun({ db: database, run: aRun(), plan, confirmedBy: 'the tester' })

    expect(result.saved).toBe(true)
    expect(result.counts).toEqual({ steps: 2, checks: 1, evidence: 1, reports: 1 })

    const mission = findMission(database, 'm1-price-check')
    expect(mission?.objective).toContain('Add two products to the cart')

    const run = findRun(database, 'run-1', scope)
    expect(run?.targetUrl).toBe('http://127.0.0.1:3101')
    expect(run?.startedAt).toBe(1_700_000_000_000)
    expect(run?.completedAt).toBe(1_700_000_001_234)
    expect(run?.resultSummary).toBe('one check failed')
    expect(run?.plannerMode).toBe('scripted')
    expect(run?.confirmedBy).toBe('the tester')

    expect(countSteps(database, 'run-1')).toBe(2)
    expect(listChecks(database, 'run-1')).toHaveLength(1)
    expect(listEvidence(database, 'run-1', scope)).toHaveLength(1)
  })

  it('builds the report from the rows it wrote', async () => {
    // The point of the whole module: the report is a function of the stored
    // rows. So the report says exactly what the rows say — the same reason,
    // the same steps, the same evidence — and a reader can check it.
    const database = await aDatabase()

    const result = persistRun({ db: database, run: aRun(), plan, confirmedBy: 'the tester' })

    const stored = listChecks(database, 'run-1')[0]!
    expect(result.report.finding?.actualBehavior).toBe(stored.reason)
    expect(result.report.finding?.title).toBe(
      'The total 823.90 does not equal the lines above it',
    )
    expect(result.report.steps).toHaveLength(listSteps(database, 'run-1').length)
    expect(result.report.evidence).toHaveLength(listEvidence(database, 'run-1', scope).length)
    expect(result.report.evidence[0]?.relativePath).toBe('runs/run-1/actions.jsonl')
    expect(result.report.objective).toBe(findMission(database, 'm1-price-check')?.objective)
  })

  it('writes a report row whose steps are the run’s own steps', async () => {
    const database = await aDatabase()

    persistRun({ db: database, run: aRun(), plan, confirmedBy: 'the tester' })

    const report = findBugReport(database, 'run-1')
    expect(report).toBeDefined()
    expect(report?.reproductionSteps).toHaveLength(2)
    expect(report?.reproductionSteps[0]).toContain('1. ')
    expect(report?.severity).toBe('high')
    expect(report?.verificationStatus).toBe('verified')
    expect(report?.confidence).toBe(1)
  })

  it('gives a run that found nothing no report row at all', async () => {
    // The vocabulary of spec §6 stage 5 is a vocabulary of failures. A clean
    // run has none of them, so there is no report to write — the run's own
    // row is what says the run was clean.
    const database = await aDatabase()

    const result = persistRun({
      db: database,
      run: aRun({ verification: passedCheck, status: 'completed' }),
      plan,
      confirmedBy: 'the tester',
    })

    expect(result.saved).toBe(true)
    expect(result.counts.reports).toBe(0)
    expect(countBugReports(database)).toBe(0)
    expect(findRun(database, 'run-1', scope)).toBeDefined()
    expect(result.report.status).toBe('passed')
  })

  it('never writes down the text a plan typed', async () => {
    // D-036: the text a plan types into a login form is a password. It is
    // kept as a length and a digest, and the database must not hold it.
    const database = await aDatabase()
    const secret = 'hunter2-the-password'

    const secretPlan: TestPlan = {
      ...plan,
      steps: [
        { action: { type: 'fill', selector: '#password', text: secret }, risk: 'write', why: 'sign in' },
      ],
    }

    persistRun({
      db: database,
      run: aRun({
        outcomes: [
          { status: 'ok', result: { type: 'fill', selector: '#password', text: secret } },
        ],
        actionsUsed: 1,
      }),
      plan: secretPlan,
      confirmedBy: 'the tester',
    })

    const stored = listSteps(database, 'run-1')[0]!
    expect(stored.sanitizedActionInput).not.toContain(secret)
    expect(stored.sanitizedActionInput).toContain('typed')

    // And neither does the file on disk. Every file in the database's
    // directory is read — the database itself, its write-ahead log and its
    // shared-memory file — because a secret that is only out of the main file
    // and still in the log is still a secret on the disk.
    for (const name of await readdir(root)) {
      const bytes = await readFile(path.join(root, name))
      expect(bytes.toString('utf8')).not.toContain(secret)
    }
  })

  it('writes nothing at all when the write dies half-way through', async () => {
    // M5-T6: an interrupted run must not corrupt what was already saved.
    // The database is given a subclass that fails on the third write, so the
    // run row and the first step are written and then the machine dies.
    const database = await aDatabase()
    const failing = new FailingDb(database.file)

    const result = persistRun({ db: failing, run: aRun(), plan, confirmedBy: 'the tester' })

    expect(result.saved).toBe(false)
    expect(result.reason).toContain('the records could not be written')
    expect(result.counts).toEqual({ steps: 0, checks: 0, evidence: 0, reports: 0 })

    // Nothing survived: the transaction rolled back, so there is no run row
    // and no half-written report beside it.
    expect(countRuns(failing, scope)).toBe(0)
    expect(countSteps(failing, 'run-1')).toBe(0)
    expect(countBugReports(failing)).toBe(0)
  })

  it('keeps the records it already had when a later run dies', async () => {
    // The same guarantee, seen from the other side: a run that dies must not
    // take the runs that finished before it with it.
    const database = await aDatabase()
    persistRun({ db: database, run: aRun(), plan, confirmedBy: 'the tester' })

    const failing = new FailingDb(database.file)
    const result = persistRun({
      db: failing,
      run: aRun({ runId: 'run-2' }),
      plan,
      confirmedBy: 'the tester',
    })

    expect(result.saved).toBe(false)
    expect(countRuns(failing, scope)).toBe(1)
    expect(findRun(failing, 'run-1', scope)).toBeDefined()
    expect(findRun(failing, 'run-2', scope)).toBeUndefined()
  })

  it('leaves the records readable when the database is opened again', async () => {
    // The database is closed and opened again, the way a server restart does
    // it: what was committed is still there.
    const database = await aDatabase()
    persistRun({ db: database, run: aRun(), plan, confirmedBy: 'the tester' })
    database.close()

    const reopened = openDatabase(path.join(root, 'arena.db'))
    db = reopened

    expect(listRuns(reopened, scope)).toHaveLength(1)
    expect(findRun(reopened, 'run-1', scope)?.resultSummary).toBe('one check failed')
    expect(findBugReport(reopened, 'run-1')?.title).toBe(
      'The total 823.90 does not equal the lines above it',
    )
  })

  it('writes no row for a step the run never reached', async () => {
    // Rule 7: do not invent evidence. A plan step that was never performed
    // did not happen, and a row for it would say it did — and a reader
    // following the reproduction steps would look for a page the run never
    // loaded.
    const database = await aDatabase()
    const longerPlan: TestPlan = {
      ...plan,
      steps: [
        ...plan.steps,
        { action: { type: 'read_text', selector: '#shipping' }, risk: 'read' },
      ],
    }

    // The run performed two actions; the plan declared three.
    const result = persistRun({
      db: database,
      run: aRun(),
      plan: longerPlan,
      confirmedBy: 'the tester',
    })

    expect(result.counts.steps).toBe(2)
    const steps = listSteps(database, 'run-1')
    expect(steps).toHaveLength(2)
    expect(steps.map((step) => step.sequence)).toEqual([1, 2])
    expect(steps.map((step) => step.actionType)).toEqual(['navigate', 'read_text'])
  })
})

/**
 * A database that fails on its third write.
 *
 * The interruption M5-T6 is about is a machine that stops in the middle of
 * writing. A subclass of the real database is the closest a unit test can get
 * to that without killing a process: everything above it is the real thing —
 * the real transaction, the real rollback, the real file.
 */
class FailingDb extends Db {
  #writes = 0

  override run(sql: string, params: readonly SqlValue[] = []): { changes: number } {
    this.#writes += 1
    if (this.#writes === 3) {
      throw new Error('the machine stopped in the middle of the write')
    }
    return super.run(sql, params)
  }
}
