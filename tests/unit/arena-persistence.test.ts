import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { readRunReport } from '@/db/read-report'
import { countRuns, findRun, listRuns } from '@/db/repositories/runs'
import { countSteps, listSteps } from '@/db/repositories/steps'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { localScope } from '@/domain/people/scope'
import type { TestPlan } from '@/domain/plans/plan'
import { ArenaRuns } from '@/runner/orchestrator/arena-runs'
import { persistRun } from '@/runner/orchestrator/persist-run'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The arena writing its runs down (M5).
 *
 * M5-T5 asks for one thing: *"a rerun creates a **new** TestRun and leaves
 * the old one intact."* So that is what is proved here — two runs, two
 * records, distinct ids, and the first run's rows exactly as they were.
 *
 * The seam is the arena's `persist` option: the arena does not know about
 * SQLite, and the writer does not know about the arena. The application wires
 * the two together; a test wires the writer to a database of its own.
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
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-arena-persist-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

/**
 * The scope these tests read through (M8-T2).
 *
 * **The local operator's.** The runs here are written by the seam, without a
 * person, so their rows belong to nobody — and the scope that sees a row that
 * belongs to nobody is the one the deployment says those rows belong to. On
 * loopback that is the operator (D-025).
 */
const scope = localScope('local')

const plan: TestPlan = {
  missionId: 'm1-price-check',
  target: DEMO_TARGET,
  steps: [
    { action: { type: 'navigate', url: 'http://127.0.0.1:3101/cart' }, risk: 'read' },
    { action: { type: 'read_text', selector: '#total' }, risk: 'read' },
  ],
  checks: [{ kind: 'text_contains', step: 1, text: '฿' }],
}

const outcomes: ActionOutcome[] = [
  {
    status: 'ok',
    result: {
      type: 'navigate',
      url: 'http://127.0.0.1:3101/cart',
      finalUrl: 'http://127.0.0.1:3101/cart',
      hops: ['http://127.0.0.1:3101/cart'],
    },
  },
  { status: 'ok', result: { type: 'read_text', selector: '#total', text: '823.90' } },
]

describe('the arena writing its runs down', () => {
  it('writes a run down when it finishes, and says that it did', async () => {
    const database = await aDatabase()
    let ids = 0

    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      runId: () => `run-${++ids}`,
      execute: async (input) => ({
        runId: input.runId,
        missionId: input.plan.missionId,
        targetUrl: input.plan.target.origin,
        startedAt: 1_700_000_000_000,
        plannerMode: input.plannerMode,
        budget: input.budget ?? { maxActions: 30, maxDurationMs: 120_000 },
        status: 'verifying',
        stop: { reason: 'plan_complete', detail: 'the plan finished' },
        outcomes,
        actionsUsed: outcomes.length,
        elapsedMs: 10,
        evidence: {
          plan: { saved: true, path: 'storage/runs/x/plan.json' },
          verification: { saved: true, path: 'storage/runs/x/verification.json' },
          logged: outcomes.length,
          refused: 0,
          items: [],
        },
        cleanup: { failures: [] },
      }),
      persist: (run, ranPlan, by) => {
        const result = persistRun({ db: database, run, plan: ranPlan, confirmedBy: by })
        return {
          saved: result.saved,
          ...(result.reason === undefined ? {} : { reason: result.reason }),
        }
      },
    })

    const prepared = await arena.prepare('m1-price-check')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await arena.confirm(prepared.prepared.id, 'the tester')
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return

    expect(confirmed.run.persisted).toEqual({ saved: true })
    expect(countRuns(database, scope)).toBe(1)
    expect(findRun(database, 'run-1', scope)?.confirmedBy).toBe('the tester')
  })

  it('gives a rerun a new run and leaves the old one intact (M5-T5)', async () => {
    const database = await aDatabase()
    let ids = 0

    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      runId: () => `run-${++ids}`,
      execute: async (input) => ({
        runId: input.runId,
        missionId: input.plan.missionId,
        targetUrl: input.plan.target.origin,
        startedAt: 1_700_000_000_000 + ids * 1_000,
        plannerMode: input.plannerMode,
        budget: input.budget ?? { maxActions: 30, maxDurationMs: 120_000 },
        status: 'verifying',
        stop: { reason: 'plan_complete', detail: 'the plan finished' },
        outcomes,
        actionsUsed: outcomes.length,
        elapsedMs: 10,
        evidence: {
          plan: { saved: true, path: 'storage/runs/x/plan.json' },
          verification: { saved: true, path: 'storage/runs/x/verification.json' },
          logged: outcomes.length,
          refused: 0,
          items: [],
        },
        cleanup: { failures: [] },
      }),
      persist: (run, ranPlan, by) => {
        const result = persistRun({ db: database, run, plan: ranPlan, confirmedBy: by })
        return {
          saved: result.saved,
          ...(result.reason === undefined ? {} : { reason: result.reason }),
        }
      },
    })

    const prepared = await arena.prepare('m1-price-check')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const first = await arena.confirm(prepared.prepared.id, 'the tester')
    expect(first.ok).toBe(true)

    // The first run's rows, as they were.
    const firstSteps = listSteps(database, 'run-1')
    const firstRun = findRun(database, 'run-1', scope)

    // The rerun: the same plan, approved again, and a run of its own.
    const second = await arena.confirm(prepared.prepared.id, 'the tester')
    expect(second.ok).toBe(true)
    if (!second.ok) return

    // Two runs, two records, distinct ids.
    expect(second.run.runId).not.toBe('run-1')
    expect(countRuns(database, scope)).toBe(2)
    const runs = listRuns(database, scope)
    expect(runs.map((run) => run.id).sort()).toEqual(['run-1', 'run-2'])

    // And the old one is exactly as it was.
    expect(findRun(database, 'run-1', scope)).toEqual(firstRun)
    expect(listSteps(database, 'run-1')).toEqual(firstSteps)
    expect(countSteps(database, 'run-1')).toBe(2)
    expect(countSteps(database, 'run-2')).toBe(2)
  })

  it('reads back the report it wrote, word for word', async () => {
    // The page is not given the run's objects: it is given the rows. So the
    // report a reader sees is the report the rows say — and a reader with
    // the database open finds the same thing.
    const database = await aDatabase()

    const written = persistRun({
      db: database,
      run: {
        runId: 'run-1',
        missionId: 'm1-price-check',
        targetUrl: 'http://127.0.0.1:3101',
        startedAt: 1_700_000_000_000,
        plannerMode: 'scripted',
        budget: { maxActions: 30, maxDurationMs: 120_000 },
        status: 'verifying',
        stop: { reason: 'plan_complete', detail: 'the plan finished' },
        outcomes,
        actionsUsed: 2,
        elapsedMs: 10,
        verification: {
          checks: [
            {
              index: 0,
              check: plan.checks[0]!,
              strength: 'value',
              verdict: { verdict: 'fail', reason: 'the total did not say what the plan expected' },
              evidenceCount: 1,
            },
          ],
          outcome: 'finding',
          classification: 'suspected_defect',
          summary: 'one check failed',
        },
        evidence: {
          plan: { saved: true, path: 'storage/runs/x/plan.json' },
          verification: { saved: true, path: 'storage/runs/x/verification.json' },
          logged: 2,
          refused: 0,
          items: [],
        },
        cleanup: { failures: [] },
      },
      plan,
      confirmedBy: 'the tester',
    })

    const read = readRunReport(database, 'run-1', scope)
    expect(read).toBeDefined()
    expect(read?.finding?.title).toBe(written.report.finding?.title)
    expect(read?.finding?.description).toBe(written.report.finding?.description)
    expect(read?.finding?.severity).toBe(written.report.finding?.severity)
    expect(read?.finding?.confidence).toBe(written.report.finding?.confidence)
    expect(read?.finding?.verificationStatus).toBe(written.report.finding?.verificationStatus)
    expect(read?.finding?.expectedBehavior).toBe(written.report.finding?.expectedBehavior)
    expect(read?.finding?.actualBehavior).toBe(written.report.finding?.actualBehavior)
    expect(read?.objective).toBe(written.report.objective)
    expect(read?.nextStep).toBe(written.report.nextStep)
    expect(read?.steps.map((step) => step.action)).toEqual(
      written.report.steps.map((step) => step.action),
    )
  })

  it('has no report for a run that was never written down', async () => {
    const database = await aDatabase()

    expect(readRunReport(database, 'run-nobody-wrote', scope)).toBeUndefined()
  })

  it('says so when the records could not be written', async () => {
    // A write that fails must not look like a write that worked. The run has
    // already happened, so the result it holds must not be lost with the
    // records — and the reader has to be told that the records are missing.
    await aDatabase()

    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      runId: () => 'run-1',
      execute: async (input) => ({
        runId: input.runId,
        missionId: input.plan.missionId,
        targetUrl: input.plan.target.origin,
        startedAt: 1_700_000_000_000,
        plannerMode: input.plannerMode,
        budget: input.budget ?? { maxActions: 30, maxDurationMs: 120_000 },
        status: 'verifying',
        stop: { reason: 'plan_complete', detail: 'the plan finished' },
        outcomes,
        actionsUsed: outcomes.length,
        elapsedMs: 10,
        evidence: {
          plan: { saved: true, path: 'storage/runs/x/plan.json' },
          verification: { saved: true, path: 'storage/runs/x/verification.json' },
          logged: outcomes.length,
          refused: 0,
          items: [],
        },
        cleanup: { failures: [] },
      }),
      persist: () => ({ saved: false, reason: 'the records could not be written: the disk is full' }),
    })

    const prepared = await arena.prepare('m1-price-check')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await arena.confirm(prepared.prepared.id, 'the tester')
    expect(confirmed.ok).toBe(true)
    if (!confirmed.ok) return

    // The reader is told, in words, that nothing was written down.
    expect(confirmed.run.persisted).toEqual({
      saved: false,
      reason: 'the records could not be written: the disk is full',
    })
    // And the run itself is not lost — it still says what it did.
    expect(confirmed.run.status).toBe('verifying')
    expect(confirmed.run.stopReason).toBe('plan_complete')
    expect(confirmed.run.actionsUsed).toBe(outcomes.length)
  })

  it('gives every run its own name, even two in the same moment', async () => {
    // The second run of M5-T5 must not overwrite the first's records, and the
    // name is the only thing that keeps them apart. The clock is frozen here,
    // so the two runs start in the same millisecond — the case where a name
    // made of nothing but the time would collide.
    const database = await aDatabase()
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      now: () => 1_700_000_000_000,
      execute: async (input) => ({
        runId: input.runId,
        missionId: input.plan.missionId,
        targetUrl: input.plan.target.origin,
        startedAt: 1_700_000_000_000,
        plannerMode: input.plannerMode,
        budget: input.budget ?? { maxActions: 30, maxDurationMs: 120_000 },
        status: 'verifying',
        stop: { reason: 'plan_complete', detail: 'the plan finished' },
        outcomes,
        actionsUsed: outcomes.length,
        elapsedMs: 10,
        evidence: {
          plan: { saved: true, path: 'storage/runs/x/plan.json' },
          verification: { saved: true, path: 'storage/runs/x/verification.json' },
          logged: outcomes.length,
          refused: 0,
          items: [],
        },
        cleanup: { failures: [] },
      }),
      persist: (run, ranPlan, by) => {
        const result = persistRun({ db: database, run, plan: ranPlan, confirmedBy: by })
        return {
          saved: result.saved,
          ...(result.reason === undefined ? {} : { reason: result.reason }),
        }
      },
    })

    const prepared = await arena.prepare('m1-price-check')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const first = await arena.confirm(prepared.prepared.id, 'the tester')
    const second = await arena.confirm(prepared.prepared.id, 'the tester')
    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    if (!first.ok || !second.ok) return

    // Two names, two records, and the first run's rows are still its own.
    expect(second.run.runId).not.toBe(first.run.runId)
    expect(countRuns(database, scope)).toBe(2)
  })
})
