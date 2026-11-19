import { describe, expect, it } from 'vitest'

import { core, executor, planner, verifier } from '../src/core/facade'
import { detectProject } from '../src/core/project/detector'
import type { FileReader } from '../src/core/project/detector'
import type { SpawnRunner } from '../src/core/execution/executor'
import type { StoredStep } from '../src/store/records'

/**
 * The core's public surface (E6-T3).
 *
 * > **one typed entry per role** — the Planner, the Verifier and the Executor
 *
 * ## What this file exists to keep
 *
 * 1. **Three roles, three questions** — the Planner plans, the Verifier
 *    judges, the Executor runs. And **only the Executor touches the machine**.
 * 2. **A refusal is an answer** — the Planner and the Executor refuse with a
 *    **named** reason, and a caller outside the editor does not have to catch
 *    an exception to learn that.
 * 3. **The facade delegates** — it holds no logic of its own, so it cannot
 *    drift from the product.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a plan that is not whole, a ceiling nobody can
 * read, a plan that was never given, and a check that never ran.
 */

/** A project with one test command. */
const files: Record<string, string> = {
  '/workspace/project/package.json': JSON.stringify({
    name: 'sample',
    version: '1.0.0',
    scripts: { test: 'vitest run' },
    devDependencies: { vitest: '^1.0.0' },
  }),
}

/** A reader over those files. */
const readFile: FileReader = async (file) => files[file] ?? null

/** A spawner that records what it was asked to run. */
function recordingSpawn() {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return { code: 0, stdout: '1 passed', stderr: '', durationMs: 3 }
  }
  return { calls, spawn }
}

/** The project the roles work on. */
async function aProject() {
  return detectProject({ root: '/workspace/project', readFile })
}

describe('the three roles', () => {
  it('holds one entry per role', () => {
    // **The surface is three entries** — the Planner, the Verifier and the
    // Executor ✅ ✅ — and nothing else ✅ ✅.
    expect(Object.keys(core).sort()).toEqual(['executor', 'planner', 'verifier'])
    expect(core.planner).toBe(planner)
    expect(core.verifier).toBe(verifier)
    expect(core.executor).toBe(executor)
  })

  it('has a Planner that plans, and touches nothing', async () => {
    const project = await aProject()
    const { calls, spawn } = recordingSpawn()

    const answer = await planner.plan({
      project,
      workspaceRoot: '/workspace/project',
      env: {},
    })

    expect(answer.ok).toBe(true)
    if (!answer.ok) return
    expect(answer.mode).toBe('scripted')
    expect(answer.plan.steps.length).toBe(1)
    expect(answer.plan.plannerMode).toBe('scripted')
    // **The Planner spawned nothing** ✅ ✅ — it produces a plan ✅ ✅.
    expect(calls).toHaveLength(0)
    expect(spawn).toBeDefined()
  })

  it('has a Verifier that judges the rows, and touches nothing', async () => {
    const project = await aProject()
    const { calls, spawn } = recordingSpawn()
    const plan = await planner.plan({ project, workspaceRoot: '/workspace/project', env: {} })
    if (!plan.ok) throw new Error('the plan should have been made')

    const answer = await executor.run({
      runId: 'run-facade',
      plan: plan.plan,
      project,
      workspaceRoot: '/workspace/project',
      approve: 'Ploy',
      spawn,
      // **The reader** — so the project's own script can be re-checked at the
      // spawn (E3-T8) ✅ ✅. Without it the script binding cannot be read ✅
      // ✅ and the step is declined ✅ ✅.
      readFile,
    })
    expect(answer.ok).toBe(true)
    if (!answer.ok) return

    const report = verifier.judge({
      run: answer.run,
      steps: answer.steps,
      evidence: answer.evidence,
    })

    // **The report is a function of the rows** ✅ ✅ — so the Verifier's
    // answer and the Executor's answer are the same answer ✅ ✅.
    expect(report.status).toBe(answer.report.status)
    expect(report.steps.length).toBe(answer.steps.length)
    // **And it spawned nothing of its own** ✅ ✅.
    expect(calls).toHaveLength(1)
  })

  it('has an Executor that runs only what was approved', async () => {
    const project = await aProject()
    const { calls, spawn } = recordingSpawn()
    const plan = await planner.plan({ project, workspaceRoot: '/workspace/project', env: {} })
    if (!plan.ok) throw new Error('the plan should have been made')

    // **No name** — so nothing runs ✅ ✅.
    const answer = await executor.run({
      runId: 'run-facade',
      plan: plan.plan,
      project,
      workspaceRoot: '/workspace/project',
      spawn,
    })

    expect(answer.ok).toBe(true)
    if (!answer.ok) return
    expect(calls).toHaveLength(0)
    // **And the step says it was declined** ✅ ✅ — not that it passed ✅ ✅.
    expect(answer.steps[0]?.status).toBe('skipped')
  })
})

describe('a refusal is an answer', () => {
  it('refuses a plan that was never given', async () => {
    const project = await aProject()

    const answer = await executor.run({
      runId: 'run-facade',
      plan: undefined as never,
      project,
      workspaceRoot: '/workspace/project',
      approve: 'Ploy',
    })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.code).toBe('NO_PLAN')
    expect(answer.reason).toContain('no plan was given')
  })

  it('refuses a ceiling nobody can read', async () => {
    const project = await aProject()
    const plan = await planner.plan({ project, workspaceRoot: '/workspace/project', env: {} })
    if (!plan.ok) throw new Error('the plan should have been made')

    const answer = await executor.run({
      runId: 'run-facade',
      plan: plan.plan,
      project,
      workspaceRoot: '/workspace/project',
      approve: 'Ploy',
      covers: 'catastrophic' as never,
    })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.code).toBe('INVALID_CEILING')
    expect(answer.reason).toContain('not a risk class')
  })

  it('refuses a plan that is not whole, and names it', async () => {
    const project = await aProject()
    const plan = await planner.plan({ project, workspaceRoot: '/workspace/project', env: {} })
    if (!plan.ok) throw new Error('the plan should have been made')

    // **A field a plan does not have** — so the plan is not whole ✅ ✅, and
    // the runner refuses it rather than tidying it up ✅ ✅ (D-043 ✅).
    const broken = {
      ...plan.plan,
      somethingElse: 'a field a plan does not have',
    }

    const answer = await executor.run({
      runId: 'run-facade',
      plan: broken as never,
      project,
      workspaceRoot: '/workspace/project',
      approve: 'Ploy',
    })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    expect(answer.code).toBe('NOT_WHOLE')
    expect(answer.reason).toBeTruthy()
  })

  it('refuses a plan the model path could not make, with the factory\'s own code', async () => {
    // **The model path refuses rather than falling back** ✅ ✅ (rule 8,
    // D-046) ✅ ✅ — and the code is the factory's ✅ ✅, not the facade's ✅ ✅.
    const project = await aProject()

    const answer = await planner.plan({
      project,
      workspaceRoot: '/workspace/project',
      env: { BOT_BOSS_LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-ant-not-a-key' },
      readChange: async () => {
        throw new Error('the change could not be read')
      },
    })

    expect(answer.ok).toBe(false)
    if (answer.ok) return
    // **The code is one of the factory's own** ✅ ✅ — the facade did not
    // invent one ✅ ✅.
    expect([
      'NO_MODEL',
      'INVALID_PLAN',
      'CHANGE_UNREADABLE',
      'SECRET_IN_PROMPT',
      'PROMPT_UNCHECKED',
    ]).toContain(answer.code)
    expect(answer.reason).toBeTruthy()
  })
})

describe('a check that never ran', () => {
  it('reads Not Verified, never Passed', async () => {
    // **The Verifier's own rule** ✅ ✅ — a check that never ran is not a
    // pass ✅ ✅, and the report is where that is said ✅ ✅.
    const step: StoredStep = {
      id: 'step-1',
      runId: 'run-facade',
      sequence: 1,
      kind: 'command',
      expects: 'exit_code_and_output',
      label: 'npm test',
      cwd: '/workspace/project',
      risk: 'write',
      reason: 'the project declared it in package.json#scripts.test',
      status: 'not_verified',
      detail: 'the step was never run: the plan stopped before this step',
    }

    const report = verifier.judge({
      run: {
        id: 'run-facade',
        projectRoot: '/workspace/project',
        plannerMode: 'scripted',
        status: 'skipped',
        startedAt: 1000,
        durationMs: 0,
        summary: "the project's own commands, declared in package.json, in 1 steps",
      },
      steps: [step],
      evidence: [],
    })

    expect(report.counts.not_verified).toBe(1)
    expect(report.counts.passed).toBe(0)
  })
})
