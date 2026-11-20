import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { saveChecks, listChecks, listFailedChecks } from '@/db/repositories/checks'
import { countEvidence, listEvidence, saveEvidence } from '@/db/repositories/evidence'
import { findMission, listMissions, saveMission } from '@/db/repositories/missions'
import { countBugReports, findBugReport, saveBugReport } from '@/db/repositories/reports'
import { countRuns, findRun, listRuns, saveRun } from '@/db/repositories/runs'
import { countSteps, listSteps, saveSteps } from '@/db/repositories/steps'
import { localScope } from '@/domain/people/scope'

/**
 * The repositories (M5-T2).
 *
 * Spec §7 names five of them — Mission, TestRun, TestStep, Evidence,
 * BugReport — and the run's checks are the sixth, added by migration v2
 * because the report is built from them.
 *
 * What is proved here is the round trip: what goes in comes back out, the
 * order of the steps is the order they happened in, and the optional fields
 * stay optional instead of turning into empty strings that look like data.
 */

let root = ''
let db: Db

/**
 * The scope these fixtures are read through (M8-T2).
 *
 * **The local operator's.** The rows below are written without a person, so
 * they belong to nobody — and on loopback the rows that belong to nobody are
 * the operator's (D-025).
 */
const scope = localScope('local')

afterEach(async () => {
  db?.close()
  db = undefined as unknown as Db
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-repo-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

const mission = {
  id: 'm1-price-check',
  title: 'The Price is Right',
  description: 'the price mission',
  objective: 'check whether the total shown is the total paid',
  targetType: 'demo',
  difficulty: 'easy',
  createdAt: 1_700_000_000_000,
}

const run = {
  id: 'run-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verifying',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 7,
  resultSummary: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran to the end',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the project',
}

describe('the repositories', () => {
  it(
    'writes a mission and reads it back',
    async () => {
      await aDatabase()
      saveMission(db, mission)

      expect(findMission(db, 'm1-price-check')).toEqual(mission)
      expect(listMissions(db)).toHaveLength(1)
      expect(findMission(db, 'm1-nothing')).toBeUndefined()
    },
    30_000,
  )

  it(
    'writes a run and reads it back',
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)

      expect(findRun(db, 'run-1', scope)).toEqual(run)
      expect(countRuns(db, scope)).toBe(1)
      expect(listRuns(db, scope)[0]?.id).toBe('run-1')
    },
    30_000,
  )

  it(
    'keeps a run without a mission honest',
    async () => {
      await aDatabase()
      // A plan that was refused before it said what it was for.
      saveRun(db, { ...run, missionId: undefined, confirmedBy: undefined })

      const stored = findRun(db, 'run-1', scope)
      expect(stored?.missionId).toBeUndefined()
      expect(stored?.confirmedBy).toBeUndefined()
      // Absent, not an empty string — an empty string would look like a name.
      expect(stored && 'missionId' in stored).toBe(false)
    },
    30_000,
  )

  it(
    'keeps the steps in the order they happened',
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)
      saveSteps(db, [
        {
          id: 'step-3',
          runId: 'run-1',
          sequence: 3,
          agentRole: 'runner',
          actionType: 'read_text',
          sanitizedActionInput: '{"type":"read_text","selector":"#total"}',
          status: 'ok',
          actualOutcome: '823.90',
          durationMs: 12,
        },
        {
          id: 'step-1',
          runId: 'run-1',
          sequence: 1,
          agentRole: 'runner',
          actionType: 'navigate',
          sanitizedActionInput: '{"type":"navigate","url":"http://127.0.0.1:3101/cart"}',
          status: 'ok',
          actualOutcome: 'http://127.0.0.1:3101/cart',
          durationMs: 40,
        },
      ])

      const steps = listSteps(db, 'run-1')
      expect(steps.map((step) => step.sequence)).toEqual([1, 3])
      expect(steps[0]?.actionType).toBe('navigate')
      expect(countSteps(db, 'run-1')).toBe(2)
    },
    30_000,
  )

  it(
    "keeps a step's own text out of the row",
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)
      saveSteps(db, [
        {
          id: 'step-1',
          runId: 'run-1',
          sequence: 1,
          agentRole: 'runner',
          actionType: 'fill',
          // The shape of a step that typed something: a length and a digest.
          sanitizedActionInput: '{"type":"fill","selector":"#password","text":{"length":18,"fingerprint":"a1b2c3d4e5f60718"}}',
          status: 'ok',
        },
      ])

      const step = listSteps(db, 'run-1')[0]
      expect(step?.sanitizedActionInput).toContain('a1b2c3d4e5f60718')
      expect(step?.sanitizedActionInput).not.toContain('the-password')
    },
    30_000,
  )

  it(
    'writes the checks a run made',
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)
      saveChecks(db, [
        {
          id: 'check-1',
          runId: 'run-1',
          index: 1,
          kind: 'amounts_match',
          strength: 'rule',
          verdict: 'fail',
          reason: 'the total was ฿823.90 but the lines above it add up to ฿873.90',
          evidenceCount: 2,
        },
        {
          id: 'check-2',
          runId: 'run-1',
          index: 2,
          kind: 'text_is',
          strength: 'value',
          verdict: 'pass',
          reason: 'the cart page said what the plan expected',
          evidenceCount: 1,
        },
      ])

      const checks = listChecks(db, 'run-1')
      expect(checks.map((check) => check.index)).toEqual([1, 2])
      expect(checks[0]?.strength).toBe('rule')
      expect(listFailedChecks(db, 'run-1').map((check) => check.id)).toEqual(['check-1'])
    },
    30_000,
  )

  it(
    "writes the evidence's index, with the path as it is relative",
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)
      saveSteps(db, [
        {
          id: 'step-1',
          runId: 'run-1',
          sequence: 1,
          agentRole: 'runner',
          actionType: 'navigate',
          sanitizedActionInput: '{"type":"navigate"}',
          status: 'ok',
        },
      ])
      saveEvidence(db, [
        {
          id: 'ev-1',
          runId: 'run-1',
          stepId: 'step-1',
          type: 'screenshot',
          relativePath: 'runs/run-1/screenshots/cart.png',
          description: 'the cart page as the run saw it',
          createdAt: 1_700_000_000_500,
        },
      ])

      const evidence = listEvidence(db, 'run-1', scope)
      expect(evidence).toHaveLength(1)
      expect(evidence[0]?.relativePath).toBe('runs/run-1/screenshots/cart.png')
      expect(evidence[0]?.stepId).toBe('step-1')
      expect(countEvidence(db, 'run-1')).toBe(1)
    },
    30_000,
  )

  it(
    'writes a bug report and reads its lists back',
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)
      saveEvidence(db, [
        {
          id: 'ev-1',
          runId: 'run-1',
          type: 'screenshot',
          relativePath: 'runs/run-1/screenshots/cart.png',
          description: 'the cart page as the run saw it',
          createdAt: 1_700_000_000_500,
        },
      ])
      saveBugReport(db, {
        id: 'report-1',
        runId: 'run-1',
        title: 'the total is not the sum of the lines above it',
        description: 'the page contradicts its own arithmetic',
        severity: 'high',
        confidence: 1,
        verificationStatus: 'verified',
        reproductionSteps: ['open the cart', 'compare the total with the lines'],
        expectedBehavior: 'the total is the sum of the lines',
        actualBehavior: 'the total is ฿50 short',
        evidenceIds: ['ev-1'],
        createdAt: 1_700_000_001_000,
      })

      const report = findBugReport(db, 'run-1')
      expect(report?.reproductionSteps).toEqual([
        'open the cart',
        'compare the total with the lines',
      ])
      expect(report?.evidenceIds).toEqual(['ev-1'])
      expect(report?.severity).toBe('high')
      expect(countBugReports(db)).toBe(1)
    },
    30_000,
  )

  it(
    'has no report for a run that found nothing',
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, { ...run, resultSummary: 'nothing was found' })

      // The vocabulary of spec §6 stage 5 is a vocabulary of failures, and a
      // clean run has none of them: there is no report row, and the run's own
      // row says what happened.
      expect(findBugReport(db, 'run-1')).toBeUndefined()
      expect(countBugReports(db)).toBe(0)
      expect(findRun(db, 'run-1', scope)?.resultSummary).toBe('nothing was found')
    },
    30_000,
  )

  it(
    'refuses a run whose mission is not stored',
    async () => {
      await aDatabase()

      // A run points at a mission, and the database says the mission has to
      // be there: the report reads the mission as it was when the run
      // happened, so a run cannot point at a mission that was never written.
      expect(() => saveRun(db, run)).toThrow(/FOREIGN KEY/)
      expect(countRuns(db, scope)).toBe(0)

      // With the mission stored, the same run is accepted.
      saveMission(db, mission)
      saveRun(db, run)
      expect(countRuns(db, scope)).toBe(1)
    },
    30_000,
  )

  it(
    'updates a row rather than leaving a second one',
    async () => {
      await aDatabase()
      saveMission(db, mission)
      saveRun(db, run)
      saveRun(db, { ...run, status: 'inconclusive', resultSummary: 'a different summary' })

      expect(countRuns(db, scope)).toBe(1)
      expect(findRun(db, 'run-1', scope)?.status).toBe('inconclusive')
      expect(findRun(db, 'run-1', scope)?.resultSummary).toBe('a different summary')
    },
    30_000,
  )

  it(
    'binds a boolean and an absent value the way SQLite holds them',
    async () => {
      // Two things SQLite does not hold and throws on: a boolean, and
      // `undefined`. The database turns the first into 0 or 1 and the second
      // into NULL, once, in one place — so a caller cannot get it wrong.
      await aDatabase()
      db.exec('CREATE TABLE flags (id TEXT PRIMARY KEY, flag_on INTEGER, flag_off INTEGER, absent INTEGER)')

      db.run('INSERT INTO flags (id, flag_on, flag_off, absent) VALUES (?, ?, ?, ?)', [
        'f-1',
        true,
        false,
        undefined,
      ])

      const row = db.get<{ flag_on: number; flag_off: number; absent: number | null }>(
        'SELECT flag_on, flag_off, absent FROM flags WHERE id = ?',
        ['f-1'],
      )
      expect(row?.flag_on).toBe(1)
      expect(row?.flag_off).toBe(0)
      // Absent, not zero and not an empty string — a missing value and a
      // value of zero are different facts.
      expect(row?.absent).toBeNull()
    },
    30_000,
  )
})
