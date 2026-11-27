import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import type { DiffSummary } from '../src/core/git/diff-reader'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { ImpactAnalysis } from '../src/core/impact/radius'
import type { RiskClass } from '../src/core/planning/command-policy'
import type { PermittedCommand } from '../src/core/planning/command-policy'
import { choosePlanner } from '../src/core/planning/planner-factory'
import type { TestPlan } from '../src/core/planning/plan'
import type { SecretFileReader } from '../src/core/project/env-secrets'
import type { FileReader, ProjectProfile } from '../src/core/project/detector'
import { ceilingFor, prepareJourney } from '../src/core/run/journey'
import { InvalidCeilingError, verifyProject } from '../src/core/run/verification-run'
import { aScriptBinding } from './fixtures/script-binding'
import { closeFakeEndpoints, fakeEndpoint } from './fixtures/fake-endpoint'

/**
 * The no-fallback rule (E3-T7).
 *
 * > the model path that cannot produce a plan **refuses**; it never quietly
 * > produces the scripted plan and calls itself `llm`.
 *
 * ## What this file proves, and why it is not the factory's test
 *
 * The factory's own guards are already proved (E438, E446, E478, E579).
 * **This file proves the rule where it is now used** — the **journey**, which
 * is the one door both the headless entry and the editor's panel come
 * through — and it proves the **structure** that makes the rule possible:
 * only the factory may build a plan at all.
 *
 * So the rules here are:
 *
 * 1. **The journey refuses** when the model path refuses, and it carries the
 *    factory's **own code and reason** — a journey that rewrote them would
 *    be a second vocabulary for the same failure.
 * 2. **The refusal stops everything**: no plan, no steps, nothing run, and
 *    the journey's exit code says *refused*.
 * 3. **The tree holds the rule**: only `planner-factory.ts` imports a
 *    plan-maker — so there is nowhere else for a fallback to hide.
 * 4. **The ceiling is chosen in one place** — the plan's own strongest risk
 *    by default, and the one a person states when they state one.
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

/** The change, as the reader read it. */
const aDiff: DiffSummary = {
  scope: 'working-tree',
  range: null,
  files: [
    {
      path: 'src/orders/parse.ts',
      previousPath: null,
      kind: 'modified',
      additions: 12,
      deletions: 3,
      symbols: ['parseOrder'],
    },
  ],
  additions: 12,
  deletions: 3,
  lines: [],
}

/** The radius, as the analyzer measured it. */
const anImpact: ImpactAnalysis = {
  changed: [
    {
      path: 'src/orders/parse.ts',
      language: 'javascript',
      computed: true,
      radius: [{ path: 'src/checkout/total.ts', via: ['src/orders/parse.ts'] }],
      reason: null,
    },
  ],
  edges: [],
  read: ['src/orders/parse.ts'],
  problems: [],
}

/** How the change is read, for the model path. */
const readChange = async () => ({ diff: aDiff, impact: anImpact })

/** A git that shows no changes. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

/** The project's own files. */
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

/** A reader over the project's own secret files — there are none here. */
const readSecretFile: SecretFileReader = async () => null

/** An environment with a model in it. */
function anEnvironmentWithAModel(baseUrl: string): Record<string, string> {
  return {
    ANTHROPIC_API_KEY: SECRET,
    ANTHROPIC_BASE_URL: baseUrl,
    BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
  }
}

/** An answer the extension cannot use as a plan. */
const anUnusableAnswer = JSON.stringify({
  steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }],
})

afterEach(async () => {
  await closeFakeEndpoints()
})

describe('the journey refuses when the model path refuses', () => {
  it('carries no plan at all', async () => {
    const endpoint = await fakeEndpoint(() => anUnusableAnswer)

    const prepared = await prepareJourney({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile,
    })

    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    // **Nothing else is on it** — a refusal carries a code and a reason, and
    // no steps. A refusal that also carried a plan would be a plan.
    expect(Object.keys(prepared).sort()).toEqual(['code', 'ok', 'reason'])
  })

  it('keeps the factory\'s own code and reason', async () => {
    const endpoint = await fakeEndpoint(() => anUnusableAnswer)

    const prepared = await prepareJourney({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile,
    })

    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    expect(prepared.code).toBe('INVALID_PLAN')
    expect(prepared.reason.length).toBeGreaterThan(0)
    // **The reason is the model's own refusal, in words** — and it never
    // carries the credential.
    expect(prepared.reason).not.toContain(SECRET)

    // **And it is the factory's own words, character for character.** The
    // journey is a door, not a second judge: a journey that rewrote the
    // refusal would be a second vocabulary for the same failure, and two
    // vocabularies drift.
    const chosen = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile,
    })
    expect(chosen.ok).toBe(false)
    if (chosen.ok) return
    expect(prepared.code).toBe(chosen.code)
    expect(prepared.reason).toBe(chosen.reason)
  })

  it('refuses when the change could not be read', async () => {
    const endpoint = await fakeEndpoint(() => anUnusableAnswer)

    const prepared = await prepareJourney({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange: async () => {
        throw new Error('git said no')
      },
      readSecretFile,
    })

    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    expect(prepared.code).toBe('CHANGE_UNREADABLE')
  })

  it('is the scripted plan when no model is configured', async () => {
    const prepared = await prepareJourney({
      project: aProject(),
      workspaceRoot: ROOT,
      env: {},
    })

    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return
    expect(prepared.mode).toBe('scripted')
    expect(prepared.plan.plannerMode).toBe('scripted')
  })
})

describe('the refusal stops everything', () => {
  it('the journey says why, exits with the refusal code, and runs nothing', async () => {
    const endpoint = await fakeEndpoint(() => anUnusableAnswer)

    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        approve: 'Ploy',
        env: anEnvironmentWithAModel(endpoint.baseUrl),
      },
      readFile,
      git: quietGit,
      readSecretFile,
    })

    // **The refusal code** — a run that did not happen is not a run that
    // failed, and it is not a run that passed either.
    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)

    const printed = outcome.lines.join('\n')
    expect(printed).toContain('refused:')

    // **Nothing was run, and nothing claims a plan was made.**
    expect(printed).not.toContain('ran:')
    expect(printed).not.toContain('made by the llm planner')
    // **And the report never says the model planned it** — a label that can
    // lie is worse than no label (rule 8).
    expect(printed).not.toContain('`llm`')
  })
})

describe('the tree holds the rule: only the factory may build a plan', () => {
  /** Every source file under `src/`. */
  function sourceFiles(directory: string): string[] {
    const found: string[] = []
    for (const entry of readdirSync(directory)) {
      const full = path.join(directory, entry)
      if (statSync(full).isDirectory()) {
        found.push(...sourceFiles(full))
      } else if (full.endsWith('.ts')) {
        found.push(full)
      }
    }
    return found
  }

  it('no module but the factory imports a plan-maker', () => {
    const root = path.resolve(__dirname, '..', 'src')
    const makers = ['scripted-planner', 'model-planner']
    const offenders: string[] = []

    for (const file of sourceFiles(root)) {
      const text = readFileSync(file, 'utf-8')
      if (file.endsWith(path.join('planning', 'planner-factory.ts'))) continue
      for (const maker of makers) {
        if (text.includes(`from './${maker}'`) || text.includes(`from '../planning/${maker}'`)) {
          offenders.push(`${path.relative(root, file)} imports ${maker}`)
        }
      }
    }

    expect(offenders).toEqual([])
  })
})

describe('the ceiling is chosen in one place', () => {
  /** A plan with the risks this file needs. */
  function aPlan(risks: readonly RiskClass[]): TestPlan {
    return {
      plannerMode: 'scripted',
      steps: risks.map((risk, index) => ({
        kind: 'command' as const,
        id: `step-${index + 1}`,
        command: { argv: ['npm', 'test'], cwd: ROOT },
        risk,
        reason: 'the project declared it',
        label: 'npm test',
        binding: aScriptBinding('package.json', 'test', 'vitest run'),
        expects: { kind: 'exit_code' as const, success: 0 },
        strength: 'rule' as const,
      })),
      refused: [],
      summary: 'the project\'s own commands',
    }
  }

  it('is the plan\'s own strongest risk when nobody states one', () => {
    const chosen = ceilingFor(aPlan(['read', 'write']), undefined)
    expect(chosen.ok).toBe(true)
    if (!chosen.ok) return
    expect(chosen.ceiling).toBe('write')
    // **It was not stated** — and a default that was stated would be a
    // default that could be raised silently.
    expect(chosen.stated).toBe(false)
  })

  it('is the one the person states, when they state one', () => {
    const chosen = ceilingFor(aPlan(['read', 'write']), 'read')
    expect(chosen.ok).toBe(true)
    if (!chosen.ok) return
    expect(chosen.ceiling).toBe('read')
    expect(chosen.stated).toBe(true)
  })

  it('is refused when the stated ceiling is not a risk class', () => {
    const chosen = ceilingFor(aPlan(['read']), 'everything' as RiskClass)
    expect(chosen.ok).toBe(false)
    if (chosen.ok) return
    expect(chosen.reason.length).toBeGreaterThan(0)
  })

  it('is the weakest ceiling for a plan that runs nothing', () => {
    const chosen = ceilingFor(aPlan([]), undefined)
    expect(chosen.ok).toBe(true)
    if (!chosen.ok) return
    expect(chosen.ceiling).toBe('read')
  })

  it('is refused by the runner before anything runs', async () => {
    // **The journey's door is not the only one** — the runner judges the
    // ceiling again, because the extension ships JavaScript and a caller
    // that is not TypeScript can hand it anything. A ceiling that is not a
    // risk class is refused **with its reason**, and nothing runs.
    await expect(
      verifyProject({
        runId: 'run-with-a-nonsense-ceiling',
        project: aProject(),
        workspaceRoot: ROOT,
        approve: 'Ploy',
        covers: 'everything' as RiskClass,
        plan: {
          plannerMode: 'scripted',
          steps: [],
          refused: [],
          summary: 'the project\'s own commands',
        },
      }),
    ).rejects.toThrow(InvalidCeilingError)
  })
})
