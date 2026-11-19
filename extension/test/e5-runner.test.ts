import { describe, expect, it } from 'vitest'

import type { SpawnRunner } from '../src/core/execution/executor'
import { digestOf, type Approval } from '../src/core/planning/gate'
import type { CommandStep, PlannedStep, TestPlan } from '../src/core/planning/plan'
import type { ProjectProfile } from '../src/core/project/detector'
import { buildRunReport } from '../src/core/reports/build-report'
import { runPlan } from '../src/core/run/plan-runner'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The runner and the rows it writes (E5-T1).
 *
 * > **The code of the refusal is kept** — and the discovery rides on the
 * > run's own row.
 *
 * ## The rules this file exists to keep
 *
 * 1. **A command nobody approved says so in its code** — `NO_APPROVAL` — so
 *    the report can tell it from a command the extension refused on purpose.
 * 2. **The executor's own code is kept, unchanged** — the reader with the
 *    database open sees the same word the executor said.
 * 3. **An artefact check whose command did not run says so** — `OWNER_NOT_RUN`
 *    — and not "it was declined", which would read as somebody's choice.
 * 4. **The discovery rides on the run's row** — so the report read back from
 *    the database says what was not read.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a row that drops the code, a row that invents
 * one, and a run whose row leaves the discovery off.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** The text of the project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/** The binding of that script — what a person is shown and approves. */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/** A reader over the fixture project. */
const readFile = aReader({ 'package.json': packageJsonWith({ test: TEST_SCRIPT }) })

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
        source: 'package.json#test',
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
    reason: 'the project declared it in package.json#test',
    label: 'npm test',
    binding: TEST_BINDING,
    expects: { kind: 'exit_code_and_output', success: 0 },
    strength: 'rule',
    ...overrides,
  }
}

/** An artefact step, in the shape the runner reads. */
function anArtefactStep(overrides: Partial<PlannedStep> = {}): PlannedStep {
  return {
    kind: 'artefact',
    id: 'step-2',
    after: 'step-1',
    artefact: { kind: 'coverage', relativePath: 'coverage' },
    reason: 'the command asked for it with --coverage',
    label: 'coverage',
    expects: { kind: 'exit_code', success: 0 },
    strength: 'value',
    ...overrides,
  } as PlannedStep
}

/** A plan, in the shape the runner reads. */
function aPlan(steps: readonly PlannedStep[]): TestPlan {
  return {
    plannerMode: 'scripted',
    steps,
    refused: [],
    summary: "the project's own commands, declared in package.json, in 2 steps",
  }
}

/** An approval for the one command. */
function anApproval(): Approval {
  return {
    digest: digestOf({ argv: ['npm', 'test'], cwd: ROOT }),
    name: 'Ploy',
    covers: 'write',
    scriptDigest: TEST_BINDING.digest,
  }
}

/** A spawn that never runs anything. */
const neverSpawn: SpawnRunner = async () => ({
  code: 0,
  stdout: '5 tests passed',
  stderr: '',
  durationMs: 5,
})

describe('the row keeps the code of the refusal', () => {
  it('says that nobody approved the command', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      // **No approval at all** — the consent boundary, and the code that
      // says so.
      approvals: new Map(),
      spawn: neverSpawn,
      readFile,
    })

    expect(result.steps[0]?.status).toBe('skipped')
    expect(result.steps[0]?.refusalCode).toBe('NO_APPROVAL')
  })

  it('says that the approval did not hold', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      // **An approval for another command** — the executor refuses it, and
      // the executor's own code is kept.
      approvals: new Map([
        [
          'step-1',
          {
            digest: digestOf({ argv: ['npm', 'run', 'build'], cwd: ROOT }),
            name: 'Ploy',
            covers: 'write',
            scriptDigest: TEST_BINDING.digest,
          },
        ],
      ]),
      spawn: neverSpawn,
      readFile,
    })

    expect(result.steps[0]?.status).toBe('skipped')
    expect(result.steps[0]?.refusalCode).toBe('NOT_APPROVED')
  })

  it('says that the command this check belongs to did not run', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep(), anArtefactStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      // **The command was not approved** — so the artefact check that
      // belongs to it never ran, and its own code says which.
      approvals: new Map(),
      spawn: neverSpawn,
      readFile,
    })

    expect(result.steps[1]?.status).toBe('skipped')
    expect(result.steps[1]?.refusalCode).toBe('OWNER_NOT_RUN')
  })

  it('has no code on a step that ran', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([['step-1', anApproval()]]),
      spawn: neverSpawn,
      readFile,
    })

    expect(result.steps[0]?.status).toBe('passed')
    // **No code** — a row with a code is a row whose command did not run.
    expect(result.steps[0]?.refusalCode).toBeUndefined()
  })
})

describe('the run\'s row keeps the discovery', () => {
  it('carries the facts, not a sentence', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([['step-1', anApproval()]]),
      spawn: neverSpawn,
      readFile,
      discovery: { tests: ['src/orders.test.ts'], complete: false, unknown: false },
    })

    expect(result.run.discovery?.tests).toEqual(['src/orders.test.ts'])
    expect(result.run.discovery?.complete).toBe(false)
  })

  it('has no discovery when there was none', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([['step-1', anApproval()]]),
      spawn: neverSpawn,
      readFile,
    })

    // **Absence is not "the discovery found nothing"** — it is the
    // difference between *nothing was looked for* and *what was looked for
    // is empty*.
    expect(result.run.discovery).toBeUndefined()
  })
})

describe('the rows build the limitations', () => {
  it('says that a command nobody approved was not approved', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map(),
      spawn: neverSpawn,
      readFile,
    })

    const report = buildRunReport({
      run: result.run,
      steps: result.steps,
      evidence: result.evidence,
    })

    expect(report.limitations[0]?.kind).toBe('not_approved')
    expect(report.limitationCounts.not_approved).toBe(1)
  })

  it('says that the discovery was not read in full', async () => {
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([aCommandStep()]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([['step-1', anApproval()]]),
      spawn: neverSpawn,
      readFile,
      discovery: { tests: [], complete: false, unknown: false },
    })

    const report = buildRunReport({
      run: result.run,
      steps: result.steps,
      evidence: result.evidence,
    })

    expect(report.limitations.map((entry) => entry.kind)).toContain('not_read')
  })
})
