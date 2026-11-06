import { describe, expect, it } from 'vitest'

import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import type { PermittedCommand } from '../src/core/planning/command-policy'
import { choosePlanner } from '../src/core/planning/planner-factory'
import type { ProjectProfile } from '../src/core/project/detector'
import { memoryRunLog } from '../src/core/run-log'
import { NoPlanError, verifyProject } from '../src/core/run/verification-run'
import { aScriptBinding } from './fixtures/script-binding'

/**
 * The planner factory (E3-T1).
 *
 * > The arena's planner is chosen **once**, from the environment — no
 * > provider → the **scripted** planner; a provider → the **model** planner;
 * > a model path that cannot produce a plan **refuses**.
 *
 * ## The rules this file exists to keep
 *
 * 1. **No model configured → the scripted planner**, with the environment
 *    reader's own words as the reason.
 * 2. **A model configured → a refusal**, and **never** the scripted plan.
 *    The model planner is E3-T2; until it exists, the extension refuses
 *    rather than showing a plan that says `scripted` while a model was
 *    configured (rule 8, D-046).
 * 3. **The refusal is shown with its reason**, in the journey's own output
 *    and in the run log — a refusal a person cannot read is a shrug.
 * 4. **The credential never travels back out**: not in the reason, not in the
 *    choice, and not in anything the journey prints.
 *
 * ## Rule 9
 *
 * Each of those is shown failing: the refusal turned back into the scripted
 * plan, the reason replaced by a word, the reason left unscrubbed, and the
 * journey's exit code turned green.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** A key that must never survive a trip out. */
const SECRET = 'sk-ant-extension-test-0123456789abcdef'

/** A command the project declared. */
function declared(overrides: Partial<PermittedCommand> = {}): PermittedCommand {
  return {
    id: 'npm:test',
    command: { argv: ['npm', 'test'], cwd: ROOT },
    risk: 'write',
    kind: 'test',
    source: 'package.json#scripts.test',
    binding: aScriptBinding('package.json', 'test', 'vitest run'),
    ...overrides,
  }
}

/** A project, in the shape the planner reads. */
function aProject(overrides: Partial<ProjectProfile> = {}): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [declared()],
    sources: ['package.json'],
    ...overrides,
  }
}

/** An environment with a model in it. */
function anEnvironmentWithAModel(): Record<string, string> {
  return { ANTHROPIC_API_KEY: SECRET, BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5' }
}

/** A git that shows no changes. The verify mode does not need git at all. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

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

describe('choosing the planner', () => {
  it('is the scripted planner when no model is configured', () => {
    const choice = choosePlanner({ project: aProject(), workspaceRoot: ROOT, env: {} })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.plan.plannerMode).toBe('scripted')
    expect(choice.plan.steps).toHaveLength(1)
  })

  it('is the scripted planner when the operator switched the model off', () => {
    const choice = choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { BOT_BOSS_LLM_PROVIDER: 'none', ANTHROPIC_API_KEY: SECRET },
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.reason).toContain('switched off')
  })

  it('is a refusal when a model is configured', () => {
    // **The model planner is E3-T2.** Until it exists, the extension says so
    // rather than producing a plan it did not make.
    const choice = choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(),
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('NO_MODEL')
    expect(choice.reason).toContain('not built yet')
  })

  it('never falls back to the scripted plan when a model is configured', () => {
    // The whole of the no-fallback rule: a model was configured, and the
    // scripted plan must not appear in its place.
    const choice = choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(),
    })

    expect('plan' in choice).toBe(false)
    // **Nothing else is on it either** — a refusal carries a code and a
    // reason, and no steps.
    expect(Object.keys(choice).sort()).toEqual(['code', 'ok', 'reason'])
  })

  it('says which provider was configured, and never the key', () => {
    const choice = choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(),
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.reason).toContain('anthropic')
    expect(choice.reason).not.toContain(SECRET)
  })

  it('keeps the environment reader\'s own words as the reason', () => {
    // The reason is looked up, not written: the reader says what it found,
    // and the factory does not paraphrase it.
    const choice = choosePlanner({ project: aProject(), workspaceRoot: ROOT, env: {} })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.reason).toContain('no API key')
  })

  it('keeps a provider nobody wrote in the reason', () => {
    // A typo must not quietly pick a planner — and the operator must be
    // able to see the typo. The environment reader refuses the name, and
    // its refusal is the reason the plan carries.
    const choice = choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { BOT_BOSS_LLM_PROVIDER: 'openai' },
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.reason).toContain('openai')
  })
})

describe('the journey, when a model is configured', () => {
  it('refuses, and shows why', async () => {
    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(),
      },
      readFile,
      git: quietGit,
    })

    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    const text = outcome.lines.join('\n')
    expect(text).toContain('refused:')
    expect(text).toContain('not built yet')
    // **And the key is not on the screen.**
    expect(text).not.toContain(SECRET)
  })

  it('records the refusal with its reason', async () => {
    const log = memoryRunLog()

    await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(),
      },
      readFile,
      git: quietGit,
      log: log.writer,
    })

    const refusal = log.entries.find((entry) => entry.kind === 'refused')
    expect(refusal).toBeDefined()
    expect(refusal?.reason).toContain('not built yet')
    expect(refusal?.reason).not.toContain(SECRET)
  })

  it('runs the scripted plan when no model is configured', async () => {
    const outcome = await runHeadless({
      options: { mode: 'verify', cwd: ROOT, scope: 'working-tree', env: {} },
      readFile,
      git: quietGit,
    })

    // **The journey works exactly as it did in E2** — the same plan, the same
    // steps, the same label.
    const text = outcome.lines.join('\n')
    expect(text).toContain('made by the scripted planner')
    expect(text).toContain('[step-1] npm test')
  })
})

describe('the run refuses a plan that was never chosen', () => {
  it('refuses rather than building one', async () => {
    // **The extension ships JavaScript**, so the type that says the plan is
    // required is not the only guard: a caller that is not a TypeScript
    // caller can leave it out, and what happens then must be a refusal with
    // a reason — not a plan nobody chose.
    await expect(
      verifyProject({
        runId: 'run-without-a-plan',
        project: aProject(),
        workspaceRoot: ROOT,
      } as unknown as Parameters<typeof verifyProject>[0]),
    ).rejects.toThrow(NoPlanError)
  })

  it('says why, in words', async () => {
    await expect(
      verifyProject({
        runId: 'run-without-a-plan',
        project: aProject(),
        workspaceRoot: ROOT,
      } as unknown as Parameters<typeof verifyProject>[0]),
    ).rejects.toThrow(/does not build one/)
  })
})
