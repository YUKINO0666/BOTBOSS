import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { reserveCampaignActions } from '@/db/repositories/campaigns'
import { findRun, listTeamRuns } from '@/db/repositories/runs'
import { buildSquadState } from '@/domain/arena/squad-state'
import { judgeShopFree, judgeTeamOrder } from '@/domain/arena/team-order'
import type { ExplorationSuggestion } from '@/domain/exploration/suggestion'
import type { SuggestionSource } from '@/domain/exploration/suggestion-source'
import { localScope } from '@/domain/people/scope'
import { LOCAL_PERSON_ID } from '@/domain/people/account'
import type { TestPlan } from '@/domain/plans/plan'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import {
  ArenaSuggestions,
  clearPendingSuggestions,
  type ExecutePlan,
} from '@/runner/orchestrator/arena-suggestions'
import type { PersistRun } from '@/runner/orchestrator/arena-runs'
import { ArenaRuns, clearPendingPlans } from '@/runner/orchestrator/arena-runs'
import { persistRun } from '@/runner/orchestrator/persist-run'
import {
  actionsInFlight,
  actionsOfRun,
  beginRun,
  clearRuns,
  endRun,
  isRunInFlight,
  missionScope,
  publishAction,
  runInFlight,
} from '@/runner/orchestrator/run-progress'
import { clearRunRecords, recordRun } from '@/runner/orchestrator/run-records'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The squad becomes a team (M7, D-061).
 *
 * The PM's answer was *"2 เอเจนต์ 2 runs ตามลำดับ"* — two agents, two runs, one
 * after the other — and this file is what that means in code:
 *
 * 1. **M7-T1** — a run carries the agent it belongs to, and a check reaches
 *    its agent through its run.
 * 2. **M7-T2** — the second run starts only after the first has finished. The
 *    shop is one world, and two runs at once read each other's writes.
 * 3. **M7-T3** — the panel reads the team: two agents, each with its own
 *    state, and the second never overwrites the first.
 *
 * No browser is launched: the executor is injected, so the seams can be
 * tested on their own.
 */

let root = ''
let db: Db | undefined

/**
 * The scope these fixtures are read through (M8-T2).
 *
 * **The local operator's.** The runs below are written without a person, so
 * their rows belong to nobody — and on loopback the rows that belong to
 * nobody are the operator's (D-025).
 *
 * It is called `personScope` because this file already uses `scope` for the
 * **mission** scope — which shop a run may hold — and the two are different
 * questions.
 */
const personScope = localScope('local')

afterEach(async () => {
  db?.close()
  db = undefined
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

beforeEach(() => {
  clearPendingPlans()
  clearPendingSuggestions()
  clearRunRecords()
  clearRuns()
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m7-'))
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

/** A run that checked something, so the proposer has evidence to read. */
function runWithACheck(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
  return fakeRun({
    verification: {
      checks: [
        {
          index: 0,
          check: { kind: 'element_present', step: 1 },
          strength: 'value',
          verdict: { verdict: 'fail', reason: 'the page did not say what it should' },
          evidenceCount: 2,
        },
      ],
      outcome: 'finding',
      classification: 'suspected_defect',
      summary: 'one check failed',
    },
    ...overrides,
  })
}

/** An executor that records what it was asked to run. */
function executorFor(): { execute: ExecutePlan; calls: Parameters<ExecutePlan>[0][] } {
  const calls: Parameters<ExecutePlan>[0][] = []
  const execute: ExecutePlan = async (input) => {
    calls.push(input)
    return fakeRun({
      runId: input.runId,
      plannerMode: input.plannerMode,
      budget: input.budget ?? DEFAULT_RUN_BUDGET,
      actionsUsed: input.plan.steps.length,
    })
  }
  return { execute, calls }
}

/** A source that answers with whatever the test wants it to answer with. */
function sourceFor(suggestions: readonly ExplorationSuggestion[]): SuggestionSource {
  return {
    mode: 'scripted',
    suggest: async () => ({ ok: true, mode: 'scripted', suggestions }),
  }
}

/** A suggestion with whatever the test wants changed about it. */
function suggestionWith(overrides: Partial<ExplorationSuggestion> = {}): ExplorationSuggestion {
  return {
    origin: 'explorer',
    title: 'A suggestion',
    why: 'because the run found something worth looking at',
    ambiguous: false,
    steps: [
      { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
      { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
    ],
    checks: [{ kind: 'element_present', step: 1 }],
    ...overrides,
  }
}

/** A run in flight, as the registry is told about it. */
function beginARun(runId: string, missionId = 'm1-price-check'): void {
  beginRun(missionScope(LOCAL_PERSON_ID, missionId), {
    runId,
    missionId,
    startedAt: 1_700_000_000_000,
    steps: [],
    checks: [],
    maxActions: 30,
  })
}

// --- M7-T1: the agent a run belongs to ---------------------------------------

describe('the agent a run belongs to', () => {
  it('writes the agent and the team onto the run’s own row', async () => {
    // Mutation: the two columns being dropped from the row makes this red.
    const database = await aDatabase()

    persistRun({
      db: database,
      run: fakeRun({ runId: 'run-2' }),
      plan,
      agentRole: 'chaos',
      teamId: 'run-1',
    })

    const row = findRun(database, 'run-2', personScope)
    expect(row?.agentRole).toBe('chaos')
    expect(row?.teamId).toBe('run-1')
  })

  it('says nothing about the agent when the run belongs to no team', async () => {
    const database = await aDatabase()

    persistRun({ db: database, run: fakeRun({ runId: 'run-3' }), plan })

    const row = findRun(database, 'run-3', personScope)
    // A row written before there were agents must not be given a guess.
    expect(row?.agentRole).toBeUndefined()
    expect(row?.teamId).toBeUndefined()
  })

  it('lets a check reach its agent through its run', async () => {
    // Mutation: the check losing the link to its run makes this red.
    const database = await aDatabase()

    persistRun({
      db: database,
      run: runWithACheck({ runId: 'run-4' }),
      plan,
      agentRole: 'chaos',
      teamId: 'run-1',
    })

    const checks = listChecks(database, 'run-4')
    expect(checks).toHaveLength(1)
    const agent = findRun(database, checks[0]!.runId, personScope)?.agentRole
    expect(agent).toBe('chaos')
  })

  it('finds the team from either side', async () => {
    // Mutation: the team being read from the wrong column makes this red.
    const database = await aDatabase()

    persistRun({ db: database, run: fakeRun({ runId: 'run-1' }), plan, agentRole: 'explorer' })
    persistRun({
      db: database,
      run: fakeRun({ runId: 'run-2', startedAt: 1_700_000_001_000 }),
      plan,
      agentRole: 'chaos',
      teamId: 'run-1',
    })

    expect(listTeamRuns(database, 'run-1', personScope).map((run) => run.id)).toEqual(['run-1', 'run-2'])
    expect(listTeamRuns(database, 'run-2', personScope).map((run) => run.id)).toEqual(['run-1', 'run-2'])
  })

  it('keeps a run that is in no team a team of one', async () => {
    const database = await aDatabase()

    persistRun({ db: database, run: fakeRun({ runId: 'run-9' }), plan, agentRole: 'explorer' })

    expect(listTeamRuns(database, 'run-9', personScope).map((run) => run.id)).toEqual(['run-9'])
  })
})

// --- M7-T2: the team's two runs, in order ------------------------------------

describe('the order of the team’s runs', () => {
  it('says no when the run it follows is not on the server any more', () => {
    // Mutation: the first refusal being turned into an allowance makes this
    // red — a bound nobody can count is not a bound.
    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: false,
      parentRunning: false,
      anotherInFlight: false,
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('PARENT_UNKNOWN')
  })

  it('says no when the run it follows is still going', () => {
    // Mutation: the second refusal being turned into an allowance makes this
    // red — the team runs one after the other.
    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: true,
      parentRunning: true,
      anotherInFlight: false,
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('PARENT_RUNNING')
  })

  it('says no when another run is in the shop', () => {
    // Mutation: the third refusal being turned into an allowance makes this
    // red — the shop is one world.
    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: true,
      parentRunning: false,
      anotherInFlight: true,
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('A_RUN_IS_IN_FLIGHT')
  })

  it('says yes when the shop is free and the run it follows has finished', () => {
    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: true,
      parentRunning: false,
      anotherInFlight: false,
    })

    expect(verdict.ok).toBe(true)
  })

  it('refuses a run while another is in the shop', () => {
    const verdict = judgeShopFree({ anotherInFlight: true })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('A_RUN_IS_IN_FLIGHT')
  })
})

describe('the first agent’s run', () => {
  it('refuses to start while another run is in the shop', async () => {
    // Mutation: the shop being free to be entered twice makes this red — the
    // demo store is one world, and two runs at once read each other’s writes.
    const { execute, calls } = executorFor()
    const arena = new ArenaRuns({ target: DEMO_TARGET, execute })

    const prepared = await arena.prepare('m1-price-check', personScope)
    if (!prepared.ok) throw new Error('the plan was not prepared')

    // Somebody else is in the shop — on this mission.
    beginARun('run-somebody-else')

    const outcome = await arena.confirm(prepared.prepared.id, 'the tester', personScope)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('A_RUN_IS_IN_FLIGHT')
    // And the browser was never opened.
    expect(calls).toHaveLength(0)
  })
})

describe('the second agent’s run', () => {
  it('refuses to start while the run it follows is still going', async () => {
    // Mutation: the ordering guard being dropped makes this red — two runs
    // in one shop read each other’s writes.
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1', undefined, personScope)
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    // The Explorer is still in the shop.
    beginARun('run-1')

    const outcome = await arena.confirm(id, 'the tester', undefined, personScope)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('PARENT_RUNNING')
  })

  it('refuses to start while another run is in the shop', async () => {
    // Mutation: the shop being free to be entered twice makes this red.
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1', undefined, personScope)
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    // A different run is in the shop — the same mission, another agent.
    beginARun('run-somebody-else')

    const outcome = await arena.confirm(id, 'the tester', undefined, personScope)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('A_RUN_IS_IN_FLIGHT')
  })

  it('refuses to start when the run it follows is not on the server any more', async () => {
    // Mutation: the parent being forgotten making this red — the actions it
    // had left cannot be counted.
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1', undefined, personScope)
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    clearRunRecords()

    const outcome = await arena.confirm(id, 'the tester', undefined, personScope)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('PARENT_UNKNOWN')
  })

  it('belongs to the agent that proposed it, and to the team it follows', async () => {
    // Mutation: the agent or the team being dropped makes this red — the
    // panel would show a run that belongs to nobody.
    const { execute } = executorFor()
    const written: { agentRole?: string; teamId?: string } = {}
    const persist: PersistRun = (_run, _plan, _by, where) => {
      written.agentRole = where?.agentRole
      written.teamId = where?.teamId
      return { saved: true }
    }
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith({ origin: 'chaos' })]),
      persist,
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1', undefined, personScope)
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    const outcome = await arena.confirm(id, 'the tester', undefined, personScope)

    expect(outcome.ok).toBe(true)
    expect(written.agentRole).toBe('chaos')
    expect(written.teamId).toBe('run-1')
    if (!outcome.ok) return
    expect(outcome.run.agentRole).toBe('chaos')
  })

  it('publishes itself while it runs, so the panel can watch it', async () => {
    // Mutation: the follow-up not publishing itself makes this red — the
    // panel would show the first agent's actions under the second's name.
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith({ origin: 'chaos' })]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1', undefined, personScope)
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    const scope = missionScope(LOCAL_PERSON_ID, 'm1-price-check')
    const seen: number[] = []
    const runIds: string[] = []
    const watching = execute
    const spy: ExecutePlan = async (input) => {
      runIds.push(input.runId)
      seen.push(actionsInFlight(scope).length)
      publishAction(input.runId, {
        at: 1,
        action: { type: 'navigate', url: 'http://127.0.0.1:3101/' },
        outcome: {
          status: 'ok',
          result: {
            type: 'navigate',
            finalUrl: 'http://127.0.0.1:3101/',
            hops: ['http://127.0.0.1:3101/'],
          },
        },
      })
      seen.push(actionsInFlight(scope).length)
      return watching(input)
    }
    const live = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute: spy,
      source: sourceFor([suggestionWith({ origin: 'chaos' })]),
    })
    const askedAgain = await live.suggest('run-1', undefined, personScope)
    if (!askedAgain.ok) throw new Error('the suggestion was not prepared')
    const liveId = askedAgain.suggestions[0]?.id ?? ''

    await live.confirm(liveId, 'the tester', undefined, personScope)

    // The panel saw the run's own actions while it was happening.
    expect(seen).toEqual([0, 1])
    // And when it was over, the shop was free again.
    expect(runInFlight(scope)).toBeUndefined()
    // **The run itself** is not in flight either — and that is a different
    // question from the screen's. The team's order asks it by the run's id
    // (`isRunInFlight`), so a finished run that stayed in the registry would
    // refuse the Chaos Tester for ever, with `PARENT_RUNNING`.
    expect(runIds).toHaveLength(1)
    expect(isRunInFlight(runIds[0]!)).toBe(false)
    expect(id).not.toBe('')
  })
})

describe('the campaign’s pool', () => {
  it('refuses a claim that would overdraw it', async () => {
    // Mutation: the check being dropped from the statement makes this red —
    // two approvals arriving together would both be granted.
    const database = await aDatabase()
    database.run(
      'INSERT INTO campaigns (id, name, started_at, action_budget, actions_used, actions_reserved, status) VALUES (?,?,?,?,?,?,?)',
      ['campaign-1', 'the first hunt', 1, 150, 0, 0, 'active'],
    )

    expect(reserveCampaignActions(database, 'campaign-1', 100, personScope)).toBe(true)
    // 100 are held, and only 50 are left — so 51 cannot be claimed.
    expect(reserveCampaignActions(database, 'campaign-1', 51, personScope)).toBe(false)
    expect(reserveCampaignActions(database, 'campaign-1', 50, personScope)).toBe(true)
  })
})

// --- M7-T3: the panel reads the team -----------------------------------------

describe('the live-run registry', () => {
  it('keeps the first run’s actions when the second run starts', () => {
    // Mutation: the runs being keyed by the screen instead of by their own
    // id makes this red — the second agent would overwrite the first.
    const scope = missionScope(LOCAL_PERSON_ID, 'm1-price-check')
    beginARun('run-1')
    publishAction('run-1', {
      at: 1,
      action: { type: 'navigate', url: 'http://127.0.0.1:3101/' },
      outcome: {
        status: 'ok',
        result: {
          type: 'navigate',
          finalUrl: 'http://127.0.0.1:3101/',
          hops: ['http://127.0.0.1:3101/'],
        },
      },
    })

    beginARun('run-2')
    publishAction('run-2', {
      at: 2,
      action: { type: 'navigate', url: 'http://127.0.0.1:3101/cart' },
      outcome: {
        status: 'ok',
        result: {
          type: 'navigate',
          finalUrl: 'http://127.0.0.1:3101/cart',
          hops: ['http://127.0.0.1:3101/cart'],
        },
      },
    })

    // The screen shows the run that is happening now…
    expect(runInFlight(scope)?.runId).toBe('run-2')
    expect(actionsInFlight(scope)).toHaveLength(1)
    // …and the first run is still there, under its own id, with its own
    // actions — the second run did not overwrite it.
    expect(isRunInFlight('run-1')).toBe(true)
    expect(isRunInFlight('run-2')).toBe(true)
    expect(actionsOfRun('run-1')).toHaveLength(1)
    expect(actionsOfRun('run-2')).toHaveLength(1)
  })

  it('does not take the screen away when an older run ends', () => {
    // Mutation: a run ending taking the screen with it makes this red — the
    // panel would go blank while the second agent was still working.
    const scope = missionScope(LOCAL_PERSON_ID, 'm1-price-check')
    beginARun('run-1')
    beginARun('run-2')

    endRun('run-1')

    expect(runInFlight(scope)?.runId).toBe('run-2')
  })

  it('frees the screen when the run on it is over', () => {
    const scope = missionScope(LOCAL_PERSON_ID, 'm1-price-check')
    beginARun('run-1')
    endRun('run-1')

    expect(runInFlight(scope)).toBeUndefined()
  })
})

describe('the squad reads the team', () => {
  it('gives each agent its own card', () => {
    // Mutation: the cards describing one run instead of the team makes this
    // red — the panel would show the Chaos Tester's work as the Explorer's.
    //
    // The top-level facts are the **latest** agent's, the way the page hands
    // them over (`src/app/arena/[missionId]/arena-regions.tsx`).
    const cards = buildSquadState({
      phase: 'done',
      actionsUsed: 3,
      checks: [{ verdict: 'pass' }],
      agents: [
        {
          role: 'explorer',
          phase: 'done',
          runs: 1,
          actionsUsed: 12,
          checks: [{ verdict: 'fail' }],
          classification: 'confirmed_failure',
        },
        {
          role: 'chaos',
          phase: 'done',
          runs: 1,
          actionsUsed: 3,
          checks: [{ verdict: 'pass' }],
        },
      ],
    })

    const explorer = cards.find((card) => card.key === 'explorer')
    const chaos = cards.find((card) => card.key === 'chaos')
    const verifier = cards.find((card) => card.key === 'verifier')

    expect(explorer?.words).toBe('Performed 12 actions in the browser')
    expect(explorer?.status).toBe('done')
    expect(chaos?.words).toBe('Tried 3 actions against the seams the Explorer found')
    expect(chaos?.status).toBe('done')
    // The Verifier judged the team's checks, and says whose finding it was.
    expect(verifier?.words).toContain('Judged 2 checks from 2 agents')
    expect(verifier?.words).toContain('1 failed')
    expect(verifier?.words).toContain('the Explorer is a confirmed_failure')
  })

  it('says the Chaos Tester is waiting when it has not run', () => {
    const cards = buildSquadState({
      phase: 'done',
      agents: [
        {
          role: 'explorer',
          phase: 'done',
          runs: 1,
          actionsUsed: 12,
          checks: [{ verdict: 'pass' }],
        },
      ],
    })

    const chaos = cards.find((card) => card.key === 'chaos')
    expect(chaos?.status).toBe('idle')
    expect(chaos?.words).toContain('Waiting for the Explorer to finish')
  })

  it('says how many runs an agent made', () => {
    const cards = buildSquadState({
      phase: 'done',
      agents: [
        {
          role: 'explorer',
          phase: 'done',
          runs: 2,
          actionsUsed: 42,
          checks: [{ verdict: 'pass' }, { verdict: 'pass' }],
        },
      ],
    })

    const explorer = cards.find((card) => card.key === 'explorer')
    expect(explorer?.words).toBe('Performed 42 actions in the browser, across 2 runs')
  })

  it('keeps the single-run wording when there is one agent', () => {
    // The card must not change its shape for a lone run: the words a reader
    // has already learned are still the true ones.
    const cards = buildSquadState({
      phase: 'done',
      actionsUsed: 12,
      checks: [{ verdict: 'fail' }],
      classification: 'confirmed_failure',
      agents: [
        {
          role: 'explorer',
          phase: 'done',
          runs: 1,
          actionsUsed: 12,
          checks: [{ verdict: 'fail' }],
          classification: 'confirmed_failure',
        },
      ],
    })

    const verifier = cards.find((card) => card.key === 'verifier')
    expect(verifier?.words).toBe(
      'Judged 1 check — 1 failed, and the run is a confirmed_failure',
    )
  })
})
