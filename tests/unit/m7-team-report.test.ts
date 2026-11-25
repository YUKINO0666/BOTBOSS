import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { listBugReports } from '@/db/repositories/reports'
import { listRuns } from '@/db/repositories/runs'
import { readTeamReport } from '@/db/read-team'
import { buildCampaignState } from '@/domain/campaign/campaign'
import { localScope } from '@/domain/people/scope'
import type { TestPlan } from '@/domain/plans/plan'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { buildTeamReport } from '@/domain/reports/team-report'
import type { RunReport } from '@/domain/reports/report'
import type { StoredCheck, StoredRun } from '@/domain/reports/records'
import { TEAM_NEXT_STEPS, TEAM_SUMMARIES } from '@/domain/reports/vocabulary'
import { persistRun } from '@/runner/orchestrator/persist-run'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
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
 * The team is a function of the stored rows (M7-T4).
 *
 * M5's rule is that a report may not contain a word nobody wrote down: the
 * title is the target's own words, the severity comes from a table, the
 * confidence is the number the run decided, and every other sentence is
 * looked up by a word the records hold. This file is that rule applied to
 * the **team** — the thing that is more than one run and is not any one of
 * them.
 *
 * The two halves of the promise:
 *
 * - the **builder** takes rows and writes a report, and holds no prose of
 *   its own;
 * - the **reader** builds the team's report the same way the single run's
 *   page does, so a reader with the database open finds the same thing the
 *   page found.
 */

let root = ''
let db: Db | undefined

afterEach(async () => {
  db?.close()
  db = undefined
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

beforeEach(() => {
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m7-report-'))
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
  checks: [{ kind: 'element_present', step: 1 }],
}

/** A run, as the orchestrator would have returned it. */
function fakeRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101',
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    budget: DEFAULT_RUN_BUDGET,
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes: [],
    actionsUsed: 11,
    elapsedMs: 42,
    evidence: {
      plan: { saved: true, path: 'storage/runs/x/plan.json' },
      verification: { saved: true, path: 'storage/runs/x/verification.json' },
      logged: 11,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
    ...overrides,
  }
}

/**
 * A run that found something.
 *
 * The strength decides the classification, and the strength is the check's
 * kind: a **rule** means the target contradicts itself, a **value** means it
 * disagrees with something the test wrote down (D-041, D-045).
 */
function runThatFound(
  runId: string,
  strength: 'rule' | 'value',
  overrides: Partial<OrchestratedRun> = {},
): OrchestratedRun {
  return fakeRun({
    runId,
    startedAt: 1_700_000_000_000 + (runId === 'run-1' ? 0 : 1_000),
    status: 'verifying',
    verification: {
      checks: [
        {
          index: 0,
          check: { kind: 'element_present', step: 1 },
          strength,
          verdict: { verdict: 'fail', reason: 'the page did not say what it should' },
          evidenceCount: 2,
        },
      ],
      outcome: 'finding',
      classification: strength === 'rule' ? 'confirmed_failure' : 'suspected_defect',
      summary: 'one check failed',
    },
    ...overrides,
  })
}

/** A stored run, as the row holds it. */
function storedRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    completedAt: 1_700_000_000_042,
    actionCount: 11,
    resultSummary: 'one check failed',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan finished',
    maxActions: 30,
    elapsedMs: 42,
    ...overrides,
  }
}

/** A stored check, as the row holds it. */
function storedCheck(overrides: Partial<StoredCheck> = {}): StoredCheck {
  return {
    id: 'run-1-check-1',
    runId: 'run-1',
    index: 1,
    kind: 'element_present',
    strength: 'value',
    verdict: 'fail',
    reason: 'the page did not say what it should',
    evidenceCount: 2,
    says: 'the element was on the page',
    ...overrides,
  }
}

/** A run's own report, as the builder writes it. */
function aReport(overrides: Partial<RunReport> = {}): RunReport {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    objective: 'find the wrong total',
    status: 'suspected_defect',
    statusPhrase: 'the run found a suspected defect',
    statusPhraseTh: 'รอบนี้พบข้อบกพร่องที่สงสัย: เป้าหมายไม่ตรงกับสิ่งที่เทสต์เขียนไว้',
    runStatus: 'verifying',
    plannerMode: 'scripted',
    resultSummary: 'one check failed',
    stopReason: 'plan_complete',
    stopDetail: 'the plan finished',
    steps: [],
    checks: [],
    evidence: [],
    nextStep: 'look at it',
    nextStepTh: 'ดูเรื่องนี้',
    startedAt: 1_700_000_000_000,
    completedAt: 1_700_000_000_042,
    elapsedMs: 42,
    actionCount: 11,
    maxActions: 30,
    ...overrides,
  }
}

// --- the builder -------------------------------------------------------------

describe('the team report builder', () => {
  it('counts the runs, the checks and the failures from the rows', () => {
    // Mutation: the counts being dropped makes this red — the panel would
    // describe a team it knows nothing about.
    const team = buildTeamReport({
      runs: [storedRun(), storedRun({ id: 'run-2', teamId: 'run-1', agentRole: 'chaos' })],
      reports: [aReport(), aReport({ runId: 'run-2', status: 'passed' })],
      checks: [
        storedCheck(),
        storedCheck({ id: 'run-2-check-1', runId: 'run-2', verdict: 'pass' }),
      ],
    })

    expect(team.runs).toBe(2)
    expect(team.checks).toBe(2)
    expect(team.failed).toBe(1)
    // The failed check was a value with evidence behind it, so it is a
    // finding a report may be about.
    expect(team.findings).toBe(1)
  })

  it('counts a failure with nothing behind it as no finding', () => {
    // Mutation: the findings being counted without the classification makes
    // this red — the team would claim a finding nothing established.
    const team = buildTeamReport({
      runs: [storedRun()],
      reports: [aReport({ status: 'inconclusive' })],
      checks: [storedCheck({ evidenceCount: 0 })],
    })

    expect(team.failed).toBe(1)
    expect(team.findings).toBe(0)
  })

  it('names the agents that took part, in the order the roles are named', () => {
    const team = buildTeamReport({
      runs: [storedRun({ agentRole: 'explorer' }), storedRun({ id: 'run-2', teamId: 'run-1', agentRole: 'chaos' })],
      reports: [aReport(), aReport({ runId: 'run-2' })],
      checks: [],
    })

    expect(team.agents).toEqual(['explorer', 'chaos'])
    expect(team.members.map((member) => member.agentName)).toEqual(['Explorer', 'Chaos Tester'])
  })

  it('shows an agent it does not know as the row holds it', () => {
    // Mutation: an unknown agent being guessed at makes this red — a report
    // that called it the Explorer would be claiming something the rows do
    // not say.
    const team = buildTeamReport({
      runs: [storedRun({ agentRole: 'something-new' })],
      reports: [aReport()],
      checks: [],
    })

    expect(team.agents).toEqual([])
    expect(team.members[0]?.agentName).toBe('something-new')
  })

  it('takes its outcome from its strongest member', () => {
    // Mutation: the strongest member being ignored makes this red — the
    // team would say it passed while one of its runs found a confirmed
    // failure.
    const team = buildTeamReport({
      runs: [storedRun(), storedRun({ id: 'run-2', teamId: 'run-1' })],
      reports: [
        aReport({ status: 'suspected_defect' }),
        aReport({ runId: 'run-2', status: 'confirmed_failure' }),
      ],
      checks: [],
    })

    expect(team.status).toBe('confirmed_failure')
    expect(team.summary).toBe(TEAM_SUMMARIES.confirmed_failure.en)
    // **And the Thai is there too** ✅ ✅ — the room draws **one** language at
    // a time ✅ ✅ (D-159 ✅ ✅) ⇒ and the two halves must say the **same**
    // thing ✅ ✅ ⇒ so the Thai is checked too ✅ ✅.
    expect(team.summaryTh).toBe(TEAM_SUMMARIES.confirmed_failure.th)
  })

  it('says a team that found nothing passed', () => {
    const team = buildTeamReport({
      runs: [storedRun()],
      reports: [aReport({ status: 'passed' })],
      checks: [],
    })

    expect(team.status).toBe('passed')
    expect(team.summary).toBe(TEAM_SUMMARIES.passed.en)
    expect(team.summaryTh).toBe(TEAM_SUMMARIES.passed.th)
  })

  it('writes no sentence of its own', () => {
    // Mutation: a free-text sentence in the builder makes this red — the
    // whole point is that every sentence is looked up by a word the rows
    // hold.
    const statuses = ['confirmed_failure', 'suspected_defect', 'passed', 'inconclusive'] as const
    for (const status of statuses) {
      const team = buildTeamReport({
        runs: [storedRun()],
        reports: [aReport({ status })],
        checks: [],
      })
      expect(team.summary).toBe(TEAM_SUMMARIES[status].en)
      expect(team.summaryTh).toBe(TEAM_SUMMARIES[status].th)
      expect(team.nextStep).toBe(TEAM_NEXT_STEPS[status].en)
      expect(team.nextStepTh).toBe(TEAM_NEXT_STEPS[status].th)
    }
  })

  it('names the agent that found the team’s finding, and the run', () => {
    // Mutation: the agent being dropped makes this red — a team has two
    // agents and the reader has to know which one found it.
    const team = buildTeamReport({
      runs: [storedRun(), storedRun({ id: 'run-2', teamId: 'run-1', agentRole: 'chaos' })],
      reports: [
        aReport({ status: 'passed' }),
        aReport({
          runId: 'run-2',
          status: 'confirmed_failure',
          finding: {
            title: 'The page did not say what it should',
            description: 'the page did not say what it should.',
            descriptionTh: 'the page did not say what it should. นี่คือกฎ: ความสัมพันธ์ระหว่างข้อมูลของเป้าหมายเอง ความล้มเหลวจึงแปลว่าเป้าหมายขัดแย้งกับตัวเอง และหลักฐานก็มาจากเป้าหมายเอง',
            severity: 'high',
            confidence: 1,
            verificationStatus: 'verified',
            classification: 'confirmed_failure',
            strength: 'rule',
            checkId: 'run-2-check-1',
            checkKind: 'element_present',
            expectedBehavior: 'the element was on the page',
            expectedBehaviorTh: 'องค์ประกอบนั้นอยู่บนหน้านี้',
            actualBehavior: 'the page did not say what it should',
          },
        }),
      ],
      checks: [],
    })

    expect(team.finding?.agentName).toBe('Chaos Tester')
    expect(team.finding?.runId).toBe('run-2')
    // And the finding is the run's own finding, word for word.
    expect(team.finding?.finding.title).toBe('The page did not say what it should')
  })

  it('leaves out a run whose report cannot be read', () => {
    // Mutation: a run without a report being counted makes this red — the
    // team would claim a run nobody can look at.
    const team = buildTeamReport({
      runs: [storedRun(), storedRun({ id: 'run-2', teamId: 'run-1' })],
      reports: [aReport()],
      checks: [],
    })

    expect(team.runs).toBe(1)
    expect(team.members.map((member) => member.runId)).toEqual(['run-1'])
  })
})

// --- the reader --------------------------------------------------------------

describe('reading the team back', () => {
  it('finds the same team the page finds', async () => {
    // Mutation: the team being read from the wrong column makes this red —
    // the page would show one agent's work as the other's.
    const database = await aDatabase()

    persistRun({
      db: database,
      run: runThatFound('run-1', 'rule'),
      plan,
      agentRole: 'explorer',
    })
    persistRun({
      db: database,
      run: runThatFound('run-2', 'value'),
      plan,
      agentRole: 'chaos',
      teamId: 'run-1',
    })

    // Read from either side of the team.
    const fromRoot = readTeamReport(database, 'run-1', scope)
    const fromMember = readTeamReport(database, 'run-2', scope)

    expect(fromRoot?.members.map((member) => member.runId)).toEqual(['run-1', 'run-2'])
    expect(fromMember?.members.map((member) => member.runId)).toEqual(['run-1', 'run-2'])
    expect(fromRoot?.status).toBe('confirmed_failure')
    expect(fromRoot?.agents).toEqual(['explorer', 'chaos'])
    expect(fromRoot?.checks).toBe(2)
    expect(fromRoot?.findings).toBe(2)
  })

  it('says nothing for a run that is not there', async () => {
    const database = await aDatabase()

    expect(readTeamReport(database, 'run-nope', scope)).toBeUndefined()
  })

  it('counts a lone run as a team of one', async () => {
    const database = await aDatabase()

    persistRun({ db: database, run: runThatFound('run-1', 'rule'), plan, agentRole: 'explorer' })

    const team = readTeamReport(database, 'run-1', scope)
    expect(team?.runs).toBe(1)
    expect(team?.members).toHaveLength(1)
  })
})

// --- the campaign merge ------------------------------------------------------

describe('the campaign counts the team’s runs', () => {
  it('counts both of the team’s runs, and both of their findings', async () => {
    // Mutation: the campaign ignoring a team member makes this red — the
    // hunt would count half of what the team did.
    const database = await aDatabase()

    database.run(
      'INSERT INTO campaigns (id, name, started_at, action_budget, actions_used, actions_reserved, status) VALUES (?,?,?,?,?,?,?)',
      ['campaign-1', 'the first hunt', 1, 150, 0, 0, 'active'],
    )

    persistRun({
      db: database,
      run: runThatFound('run-1', 'rule'),
      plan,
      agentRole: 'explorer',
      campaignId: 'campaign-1',
    })
    persistRun({
      db: database,
      run: runThatFound('run-2', 'value'),
      plan,
      agentRole: 'chaos',
      teamId: 'run-1',
      campaignId: 'campaign-1',
    })

    const state = buildCampaignState({
      campaign: {
        id: 'campaign-1',
        name: 'the first hunt',
        startedAt: 1,
        actionBudget: 150,
        actionsUsed: 0,
        actionsReserved: 0,
        status: 'active',
      },
      runs: listRuns(database, scope),
      checks: listChecks(database, 'run-1').concat(listChecks(database, 'run-2')),
      reports: listBugReports(database),
    })

    expect(state.waves).toHaveLength(2)
    expect(state.findings).toBe(2)
    expect(state.reports).toBe(2)
  })
})
