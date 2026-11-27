import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { digestOf } from '../src/core/planning/gate'
import { runPlan, type StepProgress } from '../src/core/run/plan-runner'
import type { TestPlan, CommandStep, PlannedStep } from '../src/core/planning/plan'
import type { Approval } from '../src/core/planning/gate'
import type { Command } from '../src/core/planning/command-policy'
import type { FileRead, SpawnRunner } from '../src/core/execution/executor'
import type { ProjectProfile } from '../src/core/project/detector'
import {
  AGENT_NAMES,
  AGENT_ORDER,
  AGENT_ROLES,
  RUNNING_AGENT_ROLE,
  isAgentRole,
  teamActivity,
  teamIdFor,
} from '../src/core/team/roles'
import { judgeTeamOrder } from '../src/core/team/order'
import {
  buildTeamProgress,
  durationOf,
  estimateRemaining,
  remainingWords,
} from '../src/core/team/progress'
import { openExtensionDatabase } from '../src/store/database'
import { readRun, writeRun, type StoredRun } from '../src/store/records'
import { panelDocument } from '../src/ui/panel-document'
import { runPanelScript } from './stubs/fake-dom'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The team (E7).
 *
 * > the panel is told how long the person is left waiting, and there is an
 * > animation of what each agent is working on
 *
 * ## The rules this file exists to keep
 *
 * 1. **The four agents, always** — the panel shows the ones that are waiting
 *    as much as the one that is working.
 * 2. **The estimate is an estimate** — before the first step has finished
 *    there is **nothing to measure**, and the answer says that rather than
 *    making a number up.
 * 3. **The bound is a bound** — the timeout times the steps left, and the
 *    words say *at most*.
 * 4. **One agent at a time** — the second agent may not start while a run is
 *    in flight.
 * 5. **The rows keep the team** — and a run that stands alone says so.
 */
const ROOT = '/workspace/project'

/** The project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/**
 * The binding of that script — **computed from the script's own text**, so
 * the re-check at the spawn has something true to compare against.
 */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/** A reader over the fixture project. */
const readFile: FileRead = aReader({ 'package.json': packageJsonWith({ test: TEST_SCRIPT }) })

/** A project, in the shape the runner reads. */
function aProject(): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [
      {
        id: 'npm-test',
        command: { argv: ['npm', 'test'], cwd: ROOT },
        risk: 'write',
        kind: 'test',
        source: 'package.json#scripts.test',
        binding: TEST_BINDING,
      },
    ],
    sources: ['package.json'],
  }
}

/** A command step, in the shape the runner reads. */
function aCommandStep(overrides: Partial<CommandStep> = {}): CommandStep {
  return {
    kind: 'command',
    id: 'step-1',
    command: { argv: ['npm', 'test'], cwd: ROOT },
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
    binding: TEST_BINDING,
    expects: { kind: 'exit_code_and_output', success: 0 },
    strength: 'rule',
    ...overrides,
  }
}

/** A plan. */
function aPlan(steps: readonly PlannedStep[]): TestPlan {
  return {
    plannerMode: 'scripted',
    steps,
    refused: [],
    summary: "the project's own commands, declared in package.json",
  }
}

/** An approval for a command, bound to it. */
function anApproval(command: Command): Approval {
  return {
    digest: digestOf(command),
    name: 'Ploy',
    covers: 'write',
    scriptDigest: TEST_BINDING.digest,
  }
}

describe('the four agents', () => {
  it('names all four, in the order they are shown', () => {
    expect([...AGENT_ROLES]).toEqual(['planner', 'explorer', 'chaos-tester', 'verifier'])
    expect([...AGENT_ORDER]).toEqual([...AGENT_ROLES])
    expect(AGENT_NAMES.planner).toBe('the Planner')
    expect(AGENT_NAMES.explorer).toBe('the Explorer')
    expect(AGENT_NAMES['chaos-tester']).toBe('the Chaos Tester')
    expect(AGENT_NAMES.verifier).toBe('the Verifier')
  })

  it('asks whether a value names an agent, rather than assuming', () => {
    expect(isAgentRole('planner')).toBe(true)
    expect(isAgentRole('chaos-tester')).toBe(true)
    // **A row from a newer build** — the reader asks.
    expect(isAgentRole('archivist')).toBe(false)
    expect(isAgentRole(7)).toBe(false)
  })

  it('shows every agent, and the ones that were never asked are waiting', () => {
    const activity = teamActivity({
      activity: { verifier: { state: 'working', workingOn: 'npm test' } },
    })

    expect(activity.map((agent) => agent.role)).toEqual([...AGENT_ROLES])
    expect(activity.find((agent) => agent.role === 'verifier')?.state).toBe('working')
    expect(activity.find((agent) => agent.role === 'verifier')?.workingOn).toBe('npm test')
    // **The waiting ones are shown too** — a panel that hid them would show a
    // team of one.
    expect(activity.find((agent) => agent.role === 'explorer')?.state).toBe('waiting')
    expect(activity.find((agent) => agent.role === 'explorer')?.workingOn).toBeNull()
  })
})

describe('the team the run belongs to', () => {
  it('is derived from the run own id, so the two doors agree', () => {
    // **One rule, in one place** (E6-T1) — the panel and the headless walk
    // the same journey, and a journey that gave them different team names
    // would leave different rows for the same run.
    expect(teamIdFor('run-1')).toBe('team-run-1')
    expect(teamIdFor('run-1')).toBe(teamIdFor('run-1'))
    // **And the run that executes a plan is the Verifier's work.**
    expect(RUNNING_AGENT_ROLE).toBe('verifier')
  })
})

describe('how long the person is left waiting', () => {
  it('says it has nothing to measure before the first step finishes', () => {
    const remaining = estimateRemaining({
      stepsTotal: 3,
      stepsLeft: 3,
      measuredMs: [],
      stepTimeoutMs: 600_000,
    })

    // **No estimate at all** — a run whose first step has not finished has
    // nothing to measure, and a made-up number would be a guess.
    expect(remaining.estimateMs).toBeNull()
    expect(remaining.ceilingMs).toBe(1_800_000)

    const words = remainingWords(remaining)
    expect(words.map((row) => row.value).join(' ')).toContain('nothing to measure')
  })

  it('estimates from the steps that ran, and says "about"', () => {
    const remaining = estimateRemaining({
      stepsTotal: 3,
      stepsLeft: 2,
      measuredMs: [1000, 3000],
      stepTimeoutMs: 600_000,
    })

    // **The average of what was measured, times what is left.**
    expect(remaining.estimateMs).toBe(4000)
    expect(remaining.ceilingMs).toBe(1_200_000)

    const words = remainingWords(remaining)
    const estimate = words.find((row) => row.value.includes('about'))
    expect(estimate?.value).toContain('about')
    expect(estimate?.value).toContain('4 s')
    // **And the bound says "at most"** — it is a bound, not an estimate.
    expect(words.map((row) => row.value).join(' ')).toContain('at most')
  })

  it('writes a duration in the largest unit that fits', () => {
    expect(durationOf(800)).toBe('800 ms')
    expect(durationOf(45_000)).toBe('45 s')
    expect(durationOf(125_000)).toBe('2 min 5 s')
    expect(durationOf(7_200_000)).toBe('2 h')
  })

  it('builds the team the panel is told, and every agent is in it', () => {
    const progress = buildTeamProgress({
      activity: { planner: { state: 'done' } },
      remaining: estimateRemaining({
        stepsTotal: 1,
        stepsLeft: 1,
        measuredMs: [],
        stepTimeoutMs: 600_000,
      }),
    })

    expect(progress.agents.map((agent) => agent.role)).toEqual([...AGENT_ROLES])
    expect(progress.agents.find((agent) => agent.role === 'planner')?.state).toBe('done')
  })
})

describe('one agent at a time', () => {
  it('refuses a second agent while a run is in flight', () => {
    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: true,
      parentRunning: false,
      anotherInFlight: true,
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('A_RUN_IS_IN_FLIGHT')
    expect(verdict.reason).toContain('working tree')
  })

  it('refuses while the run it follows is still going', () => {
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

  it('refuses when the run it follows is not in the records any more', () => {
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

  it('lets the next agent go when nothing is in flight', () => {
    expect(
      judgeTeamOrder({
        parentRunId: 'run-1',
        parentKnown: true,
        parentRunning: false,
        anotherInFlight: false,
      }),
    ).toEqual({ ok: true })
  })
})

describe('the run tells the panel what it is doing', () => {
  it('says so before each step, with the steps left and the steps measured', async () => {
    const seen: StepProgress[] = []
    const step = aCommandStep()
    const spawn: SpawnRunner = async () => ({
      code: 0,
      stdout: '',
      stderr: '',
      durationMs: 1500,
    })

    await runPlan({
      runId: 'run-1',
      plan: aPlan([step, aCommandStep({ id: 'step-2', label: 'npm run lint' })]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([
        ['step-1', anApproval(step.command)],
        ['step-2', anApproval(step.command)],
      ]),
      spawn,
      readFile,
      onProgress: (progress) => {
        seen.push(progress)
      },
    })

    // **Once per step, and before the step runs** — the person sees the step
    // *starting*, not only after it finished.
    expect(seen.map((progress) => progress.step.label)).toEqual(['npm test', 'npm run lint'])
    expect(seen[0]?.stepsLeft).toBe(2)
    expect(seen[1]?.stepsLeft).toBe(1)
    expect(seen[0]?.stepsTotal).toBe(2)
    // **And the first step has measured nothing yet.**
    expect(seen[0]?.measuredMs).toEqual([])
    // **The second call carries what the first step measured.**
    expect(seen[1]?.measuredMs).toEqual([1500])
  })
})

describe('the rows keep the team', () => {
  let directory = ''

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-e7-team-'))
  })

  afterEach(async () => {
    if (directory !== '') await rm(directory, { recursive: true, force: true })
  })

  it('reads the team back, and a run that stands alone says so', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const base: StoredRun = {
      id: 'run-1',
      projectRoot: ROOT,
      plannerMode: 'scripted',
      status: 'passed',
      startedAt: 1000,
      completedAt: 1500,
      durationMs: 500,
      approvedBy: 'Ploy',
      summary: "the project's own commands",
    }

    writeRun(db, { ...base, id: 'run-1', teamId: 'team-1', agentRole: 'explorer' })
    writeRun(db, { ...base, id: 'run-2' })

    const withTeam = readRun(db, 'run-1')
    expect(withTeam?.teamId).toBe('team-1')
    expect(withTeam?.agentRole).toBe('explorer')

    // **A run that stands alone carries no team** — and a column that
    // carried a made-up id would be a label that lies.
    const alone = readRun(db, 'run-2')
    expect(alone?.teamId).toBeUndefined()
    expect(alone?.agentRole).toBeUndefined()
  })

  it('keeps both of the team own runs, and groups them', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const base: StoredRun = {
      id: 'run-1',
      projectRoot: ROOT,
      plannerMode: 'scripted',
      status: 'passed',
      startedAt: 1000,
      completedAt: 1500,
      durationMs: 500,
      approvedBy: 'Ploy',
      summary: "the project's own commands",
    }

    // **Two agents, one team** — the second agent's run does not overwrite the
    // first's, and a reader can see they were one team.
    writeRun(db, { ...base, id: 'run-1', teamId: 'team-1', agentRole: 'verifier' })
    writeRun(db, { ...base, id: 'run-2', teamId: 'team-1', agentRole: 'explorer' })

    expect(readRun(db, 'run-1')?.agentRole).toBe('verifier')
    expect(readRun(db, 'run-2')?.agentRole).toBe('explorer')
    expect(readRun(db, 'run-2')?.teamId).toBe('team-1')
  })
})

describe('the panel shows the team and the time', () => {
  it('draws the team and the time left when the run is in flight', () => {
    // **The panel's own script is run** against the fake DOM ✅ ✅ — and
    // **what it draws is read** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because a guard that
    // reads the source while the subject has moved into the browser
    // **cannot go red** (rule 10 ✅ ✅).
    const panel = runPanelScript()

    panel.onMessage({
      type: 'running',
      runId: 'run-1',
      ceiling: 'write',
      steps: [{ label: 'npm test', risk: 'write' }],
      agents: [
        { role: 'the Planner', state: 'done', statePhrase: 'finished', workingOn: null },
        {
          role: 'the Explorer',
          state: 'waiting',
          statePhrase: 'waiting to be asked',
          workingOn: null,
        },
        {
          role: 'the Chaos Tester',
          state: 'waiting',
          statePhrase: 'waiting to be asked',
          workingOn: null,
        },
        {
          role: 'the Verifier',
          state: 'working',
          statePhrase: 'working',
          workingOn: 'npm test',
        },
      ],
      timeLeft: [
        { label: '1 of 1 steps left', value: 'at most 10 min' },
        { label: 'The time left', value: 'about 4 s left' },
      ],
    })

    const shown = panel.text()

    // **The team** — all four of them ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the ones that
    // are waiting as much as the one that is working ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(shown).toContain('The team')
    expect(shown).toContain('the Planner')
    expect(shown).toContain('the Explorer')
    expect(shown).toContain('the Chaos Tester')
    expect(shown).toContain('the Verifier')
    expect(shown).toContain('waiting to be asked')
    // **And what the working agent is working on** ✅ ✅ — the step's own
    // label ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(shown).toContain('npm test')
    // **And the time** ✅ ✅ — the estimate says *about* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and
    // the bound says *at most* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(shown).toContain('The time left')
    expect(shown).toContain('about 4 s left')
    expect(shown).toContain('at most 10 min')
  })

  it('reads the fields it renders, not a heading that happens to be there', () => {
    const document = panelDocument()

    // **The call and the fields it reads** — and not the heading's phrase
    // alone, because a heading that is in the source's own comment would be
    // green whatever the panel showed.
    expect(document).toContain("section(root, 'The team')")
    expect(document).toContain("section(root, 'The time left')")
    expect(document).toContain('message.agents')
    expect(document).toContain('message.timeLeft')
    expect(document).toContain('agent.statePhrase')
    expect(document).toContain('agent.workingOn')
  })

  it('has the animation the working agent wears', () => {
    const document = panelDocument()

    // **The mark turns** — an animation is not a sentence, and the panel
    // writes no sentence of its own.
    expect(document).toContain('@keyframes bba-turn')
    expect(document).toContain('ul.team li.working .mark')
    expect(document).toContain('animation: bba-turn')
  })
})
