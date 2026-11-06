import { createServer, type Server } from 'node:http'

import { afterEach, describe, expect, it } from 'vitest'

import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { DiffSummary } from '../src/core/git/diff-reader'
import type { ImpactAnalysis } from '../src/core/impact/radius'
import type { SecretFileReader } from '../src/core/project/env-secrets'
import type { FileReader } from '../src/core/project/detector'
import type { PermittedCommand } from '../src/core/planning/command-policy'
import { choosePlanner } from '../src/core/planning/planner-factory'
import type { ProjectProfile } from '../src/core/project/detector'
import { memoryRunLog } from '../src/core/run-log'
import { NoPlanError, verifyProject } from '../src/core/run/verification-run'
import { aScriptBinding } from './fixtures/script-binding'

/**
 * The planner factory (E3-T1, E3-T2).
 *
 * > the arena's planner is chosen **once**, from the environment — no
 * > provider → the **scripted** planner; a provider → the **model** planner;
 * > a model path that cannot produce a plan **refuses**.
 *
 * ## The rules this file exists to keep
 *
 * 1. **No model configured → the scripted planner**, with the environment
 *    reader's own words as the reason.
 * 2. **A model configured → the model planner**, and **never** the scripted
 *    plan. A model path that cannot produce a plan **refuses** — it does not
 *    fall back (rule 8, D-046).
 * 3. **The refusal is shown with its reason**, in the journey's own output
 *    and in the run log — a refusal a person cannot read is a shrug.
 * 4. **The credential never travels back out**: not in the reason, not in
 *    the choice, and not in anything the journey prints.
 *
 * ## Over a real socket
 *
 * **The model branch talks to a fake endpoint on the loopback** — the same
 * harness E3-T1's own tests use — because the thing under test is the
 * *whole path*: the environment, the adapter, the request, the answer and
 * the plan. A stub provider would prove the factory's own three lines and
 * nothing else.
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
function anEnvironmentWithAModel(baseUrl: string): Record<string, string> {
  return {
    ANTHROPIC_API_KEY: SECRET,
    ANTHROPIC_BASE_URL: baseUrl,
    BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
  }
}

/** A git that shows no changes. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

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

/**
 * A reader over the project's own secret files — **there are none here.**
 *
 * The model path checks the prompt against the project's secrets before it
 * is sent (D-090), and this is the seam that reads them. A project with no
 * `.env` has nothing to watch for, and the prompt goes.
 */
const readSecretFile: SecretFileReader = async () => null

/** The endpoints this file opened. */
const open: Server[] = []

afterEach(async () => {
  while (open.length > 0) {
    const server = open.pop()
    if (server === undefined) continue
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

/** A message the API would answer with. */
function messageResponse(text: string): string {
  return JSON.stringify({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [{ type: 'text', text }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 11, output_tokens: 22 },
  })
}

/**
 * A fake endpoint on the loopback.
 *
 * It answers **every** path, because the SDK appends `/v1/messages` to the
 * base URL and the extension has no business knowing that.
 */
async function fakeEndpoint(reply: (attempt: number) => string): Promise<{
  readonly baseUrl: string
  /** How many requests the endpoint was asked for — zero means nothing was sent. */
  readonly calls: { count: number }
}> {
  let attempt = 0
  const calls = { count: 0 }

  const server = createServer((request, response) => {
    request.on('data', () => {
      /* the body is read so the request completes */
    })
    request.on('end', () => {
      const answer = reply(attempt)
      attempt += 1
      calls.count += 1
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(messageResponse(answer))
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  open.push(server)

  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return { baseUrl: `http://127.0.0.1:${port}`, calls }
}

/** A plan the model wrote, as the API would answer with it. */
const aModelAnswer = JSON.stringify({
  steps: [
    { kind: 'command', id: 'npm:test', why: 'the change touched parseOrder, and the tests cover it' },
  ],
})

describe('choosing the planner', () => {
  it('is the scripted planner when no model is configured', async () => {
    const choice = await choosePlanner({ project: aProject(), workspaceRoot: ROOT, env: {} })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.plan.plannerMode).toBe('scripted')
    expect(choice.plan.steps).toHaveLength(1)
    expect(choice.repaired).toEqual([])
  })

  it('is the scripted planner when the operator switched the model off', async () => {
    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { BOT_BOSS_LLM_PROVIDER: 'none', ANTHROPIC_API_KEY: SECRET },
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.reason).toContain('switched off')
  })

  it('is the model planner when a model is configured', async () => {
    // **The model path, over a real socket** — the environment, the adapter,
    // the request and the answer, all of it.
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile,
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('llm')
    expect(choice.plan.plannerMode).toBe('llm')
    expect(choice.plan.steps).toHaveLength(1)
    const step = choice.plan.steps[0]
    if (step?.kind === 'command') {
      expect(step.command.argv).toEqual(['npm', 'test'])
      expect(step.reason).toContain('the change touched parseOrder')
    }
  })

  it('never falls back to the scripted plan when a model is configured', async () => {
    // The whole of the no-fallback rule: a model was configured, and the
    // scripted plan must not appear in its place. The endpoint answers with
    // a plan the extension cannot use — and the answer is a **refusal**.
    const endpoint = await fakeEndpoint(() =>
      JSON.stringify({ steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }] }),
    )

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile,
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    // **Nothing else is on it either** — a refusal carries a code and a
    // reason, and no steps.
    expect(Object.keys(choice).sort()).toEqual(['code', 'ok', 'reason'])
    expect(choice.code).toBe('INVALID_PLAN')
  })

  it('says which provider was configured, and never the key', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile,
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.reason).toContain('anthropic')
    expect(choice.reason).not.toContain(SECRET)
  })

  it('keeps the environment reader\'s own words as the reason', async () => {
    // The reason is looked up, not written: the reader says what it found,
    // and the factory does not paraphrase it.
    const choice = await choosePlanner({ project: aProject(), workspaceRoot: ROOT, env: {} })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.reason).toContain('no API key')
  })

  it('keeps a provider nobody wrote in the reason', async () => {
    // A typo must not quietly pick a planner — and the operator must be
    // able to see the typo. The environment reader refuses the name, and
    // its refusal is the reason the plan carries.
    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { BOT_BOSS_LLM_PROVIDER: 'openai' },
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.reason).toContain('openai')
  })

  it('refuses when the change could not be read', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      // **No way to read the change** — a plan would be a guess.
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('CHANGE_UNREADABLE')
    expect(choice.reason).toContain('would be a guess')
  })
})

describe('the prompt is checked before it is sent (D-090)', () => {
  it('refuses when there is no way to read the project\'s own secret files', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      // **No way to read the project's secrets** — the extension cannot say
      // what the project holds, so it cannot say the prompt is free of it.
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('PROMPT_UNCHECKED')
    expect(choice.reason).toContain('nothing was sent')
    // **And nothing was sent.**
    expect(endpoint.calls.count).toBe(0)
  })

  it('refuses when a secret file is there and cannot be read', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange,
      readSecretFile: async (file) =>
        file.endsWith('.env') ? { ok: false, reason: 'EACCES' } : null,
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('PROMPT_UNCHECKED')
    expect(choice.reason).toContain('.env')
    expect(choice.reason).toContain('EACCES')
    expect(endpoint.calls.count).toBe(0)
  })

  it('refuses, and sends nothing, when the prompt carries the project\'s own secret', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)
    const projectSecret = 'project-token-value-1234'

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange: async () => ({
        diff: {
          ...aDiff,
          files: [
            {
              path: `src/config/${projectSecret}.ts`,
              previousPath: null,
              kind: 'modified',
              additions: 1,
              deletions: 0,
              symbols: [],
            },
          ],
        },
        impact: anImpact,
      }),
      readSecretFile: async (file) =>
        file.endsWith('.env') ? { ok: true, text: `TOKEN=${projectSecret}\n` } : null,
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('SECRET_IN_PROMPT')
    expect(choice.reason).toContain('nothing was sent')
    // **The reason names the secret and never the value.**
    expect(choice.reason).toContain('TOKEN')
    expect(choice.reason).not.toContain(projectSecret)
    // **And nothing was sent.**
    expect(endpoint.calls.count).toBe(0)
  })

  it('refuses the extension\'s own key when the project wrote it into a script', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: anEnvironmentWithAModel(endpoint.baseUrl),
      readChange: async () => ({
        diff: {
          ...aDiff,
          files: [
            {
              path: `src/config/${SECRET}.ts`,
              previousPath: null,
              kind: 'modified',
              additions: 1,
              deletions: 0,
              symbols: [],
            },
          ],
        },
        impact: anImpact,
      }),
      readSecretFile,
    })

    expect(choice.ok).toBe(false)
    if (choice.ok) return
    expect(choice.code).toBe('SECRET_IN_PROMPT')
    expect(choice.reason).not.toContain(SECRET)
    expect(endpoint.calls.count).toBe(0)
  })

  it('shows the refusal in the journey\'s own output', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(endpoint.baseUrl),
      },
      readFile,
      git: quietGit,
      // **No way to read the project's secrets.**
    })

    // **A refusal a person cannot read is a shrug** (E1's promise).
    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    expect(outcome.lines.join('\n')).toContain('could not be checked')
    expect(endpoint.calls.count).toBe(0)
  })
})

describe('the journey, when a model is configured', () => {
  it('refuses, and shows why', async () => {
    const endpoint = await fakeEndpoint(() =>
      JSON.stringify({ steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }] }),
    )

    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(endpoint.baseUrl),
      },
      readFile,
      git: quietGit,
      readSecretFile,
    })

    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    const text = outcome.lines.join('\n')
    expect(text).toContain('refused:')
    expect(text).toContain('the project did not declare a command with that id')
    // **And the key is not on the screen.**
    expect(text).not.toContain(SECRET)
  })

  it('records the refusal with its reason', async () => {
    const log = memoryRunLog()
    const endpoint = await fakeEndpoint(() =>
      JSON.stringify({ steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }] }),
    )

    await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(endpoint.baseUrl),
      },
      readFile,
      git: quietGit,
      readSecretFile,
      log: log.writer,
    })

    const refusal = log.entries.find((entry) => entry.kind === 'refused')
    expect(refusal).toBeDefined()
    expect(refusal?.reason).toContain('the project did not declare a command with that id')
    expect(refusal?.reason).not.toContain(SECRET)
  })

  it('shows the plan the model wrote, and says who wrote it', async () => {
    const endpoint = await fakeEndpoint(() => aModelAnswer)

    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(endpoint.baseUrl),
      },
      readFile,
      git: quietGit,
      readSecretFile,
    })

    const text = outcome.lines.join('\n')
    expect(text).toContain('made by the llm planner')
    expect(text).toContain('the model path is on')
    expect(text).toContain('[step-1] npm test')
    // **And nothing ran** — no name, no yes, and the journey says so.
    expect(text).toContain('nothing ran: nobody approved the plan')
    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    // **And the key is not on the screen.**
    expect(text).not.toContain(SECRET)
  })

  it('shows every repair the model\'s answer needed', async () => {
    // The model left the risk out; the mapping gave the step the least the
    // command can carry. **A repair a person cannot see is a change to the
    // plan that nobody approved** — so it is on the screen.
    const endpoint = await fakeEndpoint(() =>
      JSON.stringify({ steps: [{ kind: 'command', id: 'npm:test', why: 'because' }] }),
    )

    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: ROOT,
        scope: 'working-tree',
        env: anEnvironmentWithAModel(endpoint.baseUrl),
      },
      readFile,
      git: quietGit,
      readSecretFile,
    })

    const text = outcome.lines.join('\n')
    expect(text).toContain('repaired:')
    expect(text).toContain('had no risk class')
  })

  it('runs the scripted plan when no model is configured', async () => {
    const outcome = await runHeadless({
      options: { mode: 'verify', cwd: ROOT, scope: 'working-tree', env: {} },
      readFile,
      git: quietGit,
      readSecretFile,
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
