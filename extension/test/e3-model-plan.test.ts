import { describe, expect, it } from 'vitest'

import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmFailureCode, LlmOutcome, LlmProvider, LlmRequest } from '@/llm/provider'

import type { DiffSummary } from '../src/core/git/diff-reader'
import type { ImpactAnalysis } from '../src/core/impact/radius'
import { judgeDeclaredCommands } from '../src/core/planning/judged-commands'
import { buildModelPlanPrompt, MODEL_PLAN_SYSTEM_PROMPT } from '../src/core/planning/model-prompt'
import { modelPlanToPlan } from '../src/core/planning/model-plan-schema'
import { modelPlanner } from '../src/core/planning/model-planner'
import type { PermittedCommand } from '../src/core/planning/command-policy'
import type { ProjectProfile } from '../src/core/project/detector'
import { aScriptBinding } from './fixtures/script-binding'

/**
 * The prompt and the answer schema (E3-T2).
 *
 * > the model is shown the diff and the project's context; the answer is
 * > **flat** and **strict**; a step with a field its kind does not have is
 * > refused; a missing risk is repaired **upwards**
 *
 * ## The rules this file exists to keep
 *
 * 1. **The model chooses; it does not author.** It names a command by the
 *    project's own id and says why — and everything else (the command, the
 *    binding, the expectation, the strength) comes from the project's own
 *    declarations.
 * 2. **A step with a field its kind does not have is refused.**
 * 3. **A missing risk is repaired upwards** — to the floor the command
 *    carries, never below it.
 * 4. **A risk below the floor is refused**, and so is `destructive`.
 * 5. **The prompt shows the change, the radius and the commands** — and not
 *    the scripted plan, which is the answer.
 *
 * ## Rule 9
 *
 * Each of those is shown failing, in the mutation proof that goes with this
 * task: a stray field accepted, a risk below the floor accepted, a missing
 * risk left missing, a duplicate command accepted, the scripted plan handed
 * to the model, and the complaint not carried into the retry.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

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
    testCommands: [
      declared(),
      declared({
        id: 'npm:lint',
        command: { argv: ['npm', 'run', 'lint'], cwd: ROOT },
        risk: 'read',
        kind: 'check',
        source: 'package.json#scripts.lint',
        binding: aScriptBinding('package.json', 'lint', 'eslint .'),
      }),
      declared({
        id: 'tsc:noemit',
        command: { argv: ['tsc', '--noEmit'], cwd: ROOT },
        risk: 'read',
        kind: 'check',
        source: 'tsconfig.json',
        binding: { kind: 'argv' },
      }),
    ],
    sources: ['package.json', 'tsconfig.json'],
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
    {
      path: 'src/api/orders.ts',
      previousPath: null,
      kind: 'modified',
      additions: 4,
      deletions: 0,
      symbols: [],
    },
  ],
  additions: 16,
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
    {
      path: 'src/api/orders.ts',
      language: 'javascript',
      computed: false,
      radius: [],
      reason: 'the file is not in the working tree, so its imports could not be read',
    },
  ],
  edges: [],
  read: ['src/orders/parse.ts'],
  problems: [],
}

/** What a stub provider answers with. */
type StubOutcome =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly code: LlmFailureCode; readonly reason: string }

/**
 * A provider that answers from a list.
 *
 * **The list is short on purpose**: the planner's own rules — the retry, the
 * complaint, the refusals — are what this file is about, and a real socket
 * would only get in the way of them. The socket is proved on the factory's
 * own tests, where the whole path is the thing under test.
 */
function aProvider(outcomes: readonly StubOutcome[]): {
  readonly provider: LlmProvider
  readonly requests: { readonly system: string; readonly user: string }[]
} {
  const requests: { system: string; user: string }[] = []
  let index = 0

  return {
    requests,
    provider: {
      name: 'stub',
      async complete<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
        requests.push({ system: request.system, user: request.user })
        const outcome = outcomes[Math.min(index, outcomes.length - 1)]
        index += 1
        if (outcome === undefined) {
          return { ok: false, code: 'PROVIDER_ERROR', reason: 'the stub had no answer left' }
        }
        if (!outcome.ok) return outcome
        return {
          ok: true,
          value: outcome.value as T,
          model: 'stub',
          usage: { inputTokens: 1, outputTokens: 1 },
        }
      },
    },
  }
}

/** The commands the policy allowed, for the mapping's context. */
function judged(project: ProjectProfile = aProject()) {
  return judgeDeclaredCommands({ permitted: project.testCommands, workspaceRoot: ROOT })
}

/** A good answer: one command, named by the project's own id. */
const aGoodAnswer = {
  steps: [
    { kind: 'command', id: 'npm:test', why: 'the change touched parseOrder, and the tests cover it' },
  ],
}

/**
 * The credentials the prompt must not carry (D-090).
 *
 * **A watcher that finds nothing.** The point of these tests is the
 * planner's own rules, and the scan's own rules are in
 * `e3-prompt-secret-scan.test.ts`; here the scan must simply let a good
 * prompt through.
 */
const WATCHED: readonly WatchedSecret[] = [
  { label: "the model provider's API key", value: 'a-key-that-is-not-in-the-prompt' },
]

/** A key that must never travel out. */
const SECRET = 'sk-ant-extension-test-0123456789abcdef'

describe('the commands, judged once', () => {
  it('keeps the project\'s own id beside the verdict', () => {
    // **The declaration travels with the verdict.** The prompt shows the
    // model's the project's own id, and the mapping looks the command up by
    // that id — so a judgement that dropped the declaration would leave the
    // model choosing by a name nobody could match.
    const judgedHere = judged()

    expect(judgedHere.allowed.map((entry) => entry.declared.id)).toEqual([
      'npm:test',
      'npm:lint',
      'tsc:noemit',
    ])
  })

  it('refuses a command the policy refuses, with the policy\'s reason', () => {
    // **One judgement, three callers.** The scripted plan runs the allowed
    // ones, the prompt shows the allowed ones, and the mapping accepts only
    // the allowed ones — so a command the policy refused must be refused
    // here too, with the policy's own words.
    const project = aProject({
      testCommands: [
        declared(),
        declared({
          id: 'npm:outside',
          command: { argv: ['npm', 'run', 'outside'], cwd: '/etc' },
          source: 'package.json#scripts.outside',
        }),
      ],
    })

    const judgedHere = judgeDeclaredCommands({
      permitted: project.testCommands,
      workspaceRoot: ROOT,
    })

    expect(judgedHere.allowed).toHaveLength(1)
    expect(judgedHere.refused).toHaveLength(1)
    expect(judgedHere.refused[0]?.code).toBe('OUTSIDE_WORKSPACE')
    expect(judgedHere.refused[0]?.reason).toContain('outside the workspace')
  })
})

describe('the prompt', () => {
  const prompt = buildModelPlanPrompt({
    diff: aDiff,
    impact: anImpact,
    project: aProject(),
    commands: judged().allowed,
  })

  it('shows the change, file by file', () => {
    expect(prompt.user).toContain('src/orders/parse.ts')
    expect(prompt.user).toContain('modified, +12 -3')
    expect(prompt.user).toContain('declarations among the changed lines: parseOrder')
    // **And a file with no declaration among its changed lines says so** —
    // an empty list is not the same as a list nobody looked for.
    expect(prompt.user).toContain('declarations among the changed lines: (none seen among the changed lines)')
  })

  it('shows the radius, and says when it was not computed', () => {
    expect(prompt.user).toContain('src/checkout/total.ts')
    expect(prompt.user).toContain('the radius was not computed')
    expect(prompt.user).toContain('the file is not in the working tree')
  })

  it('shows the project\'s own commands, with their ids and their risk', () => {
    expect(prompt.user).toContain('npm:test')
    expect(prompt.user).toContain('"npm test"')
    // **The floor the model is shown is the floor the mapping enforces** —
    // `npm run lint` is declared `read`, but an npm script may do anything,
    // so the policy's floor is `write`.
    expect(prompt.user).toContain('npm:lint')
    expect(prompt.user).toContain('risk: write')
    expect(prompt.user).toContain('tsc:noemit')
    expect(prompt.user).toContain('risk: read')
  })

  it('does not hand over the scripted plan', () => {
    // The scripted plan is the answer: it runs every command that is
    // allowed. A model handed the answer is not looking for anything.
    expect(prompt.user).not.toContain('the project declared it in')
    expect(prompt.user).not.toContain('a model chose among')
  })

  it('keeps the rules in the system prompt and the facts in the user prompt', () => {
    expect(prompt.system).toBe(MODEL_PLAN_SYSTEM_PROMPT)
    expect(prompt.system).toContain('THE RULES')
    expect(prompt.user).not.toContain('THE RULES')
  })

  it('carries the complaint when there is one', () => {
    const withComplaint = buildModelPlanPrompt({
      diff: aDiff,
      impact: anImpact,
      project: aProject(),
      commands: judged().allowed,
      complaint: 'step 0 names a command the project did not declare',
    })

    expect(withComplaint.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(withComplaint.user).toContain('step 0 names a command the project did not declare')
  })

  it('announces a cut instead of hiding it', () => {
    const manyFiles = {
      ...aDiff,
      files: Array.from({ length: 2_000 }, (_, index) => ({
        path: `src/file-${index}.ts`,
        previousPath: null,
        kind: 'modified' as const,
        additions: 1,
        deletions: 0,
        symbols: [`thing${index}`],
      })),
    }

    const cut = buildModelPlanPrompt({
      diff: manyFiles,
      impact: anImpact,
      project: aProject(),
      commands: judged().allowed,
    })

    expect(cut.user).toContain('[... cut here:')
    // **And the commands are still there** — a cut that removed them would
    // leave the model with nothing it may choose.
    expect(cut.user).toContain('npm:test')
  })
})

describe('the answer, turned into a plan', () => {
  it('is the plan the model asked for', () => {
    const mapping = modelPlanToPlan(aGoodAnswer, { project: aProject(), judged: judged() })

    expect(mapping.ok).toBe(true)
    if (!mapping.ok) return
    expect(mapping.plan.plannerMode).toBe('llm')
    expect(mapping.plan.steps).toHaveLength(1)
    const step = mapping.plan.steps[0]
    expect(step?.kind).toBe('command')
    expect(step?.id).toBe('step-1')
    // **The command comes from the project's own declaration**, not from
    // the model — the model named an id, not an argv.
    if (step?.kind === 'command') {
      expect(step.command.argv).toEqual(['npm', 'test'])
      expect(step.reason).toBe('the change touched parseOrder, and the tests cover it')
      expect(step.risk).toBe('write')
      expect(step.strength).toBe('rule')
    }
  })

  it('repairs a missing risk upwards, and says so', () => {
    const mapping = modelPlanToPlan(aGoodAnswer, { project: aProject(), judged: judged() })

    expect(mapping.ok).toBe(true)
    if (!mapping.ok) return
    expect(mapping.repaired).toHaveLength(1)
    expect(mapping.repaired[0]).toContain('had no risk class')
    expect(mapping.repaired[0]).toContain('"write"')
  })

  it('refuses a risk below the floor', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:test', why: 'because', risk: 'read' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('but the model calls it "read"')
  })

  it('refuses a destructive risk', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:test', why: 'because', risk: 'destructive' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('only a person can authorise')
  })

  it('refuses a step with a field its kind does not have', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:test', why: 'because', after: 'npm:test' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('"after"')
    expect(mapping.reason).toContain('which a command step does not have')
  })

  it('refuses an artefact step that carries a risk', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'artefact', after: 'npm:test', why: 'because', risk: 'read' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('which an artefact step does not have')
  })

  it('refuses a command the project did not declare', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('the project did not declare a command with that id')
  })

  it('refuses a command step that names nothing', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', why: 'because' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('names no command')
  })

  it('refuses the same command twice', () => {
    const mapping = modelPlanToPlan(
      {
        steps: [
          { kind: 'command', id: 'npm:test', why: 'first' },
          { kind: 'command', id: 'npm:test', why: 'again' },
        ],
      },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('runs the same command twice')
  })

  it('refuses a step with no reason', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:test', why: '   ' }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('has no reason')
  })

  it('refuses an answer with no steps', () => {
    const mapping = modelPlanToPlan({ steps: [] }, { project: aProject(), judged: judged() })

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('named no command to run')
  })

  it('refuses an answer that is not the shape', () => {
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:test', why: 'because', argv: ['rm', '-rf'] }] },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('the answer is not a plan')
  })

  it('refuses an answer that carries something else', () => {
    // **The answer's own shape is strict at the top too** — a plan with a
    // field of its own is not a plan the extension knows how to read.
    const mapping = modelPlanToPlan(
      { steps: [{ kind: 'command', id: 'npm:test', why: 'because' }], plan: 'run everything' },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('the answer is not a plan')
  })

  it('refuses an artefact step whose command asked for no artefact', () => {
    const mapping = modelPlanToPlan(
      {
        steps: [
          { kind: 'command', id: 'npm:test', why: 'because' },
          { kind: 'artefact', after: 'npm:test', why: 'and the report too' },
        ],
      },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('asked for no artefact')
  })

  it('refuses an artefact step that follows nothing', () => {
    const mapping = modelPlanToPlan(
      {
        steps: [
          { kind: 'command', id: 'npm:test', why: 'because' },
          { kind: 'artefact', after: 'npm:lint', why: 'and the report too' },
        ],
      },
      { project: aProject(), judged: judged() },
    )

    expect(mapping.ok).toBe(false)
    if (mapping.ok) return
    expect(mapping.reason).toContain('no earlier step in this plan runs it')
  })

  it('accepts an artefact step when the command asked for one', () => {
    const project = aProject({
      testCommands: [
        declared({
          id: 'vitest:coverage',
          command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
        }),
      ],
    })

    const mapping = modelPlanToPlan(
      {
        steps: [
          { kind: 'command', id: 'vitest:coverage', why: 'the change touched the coverage' },
          { kind: 'artefact', after: 'vitest:coverage', why: 'and the report the command asked for' },
        ],
      },
      { project, judged: judgeDeclaredCommands({ permitted: project.testCommands, workspaceRoot: ROOT }) },
    )

    expect(mapping.ok).toBe(true)
    if (!mapping.ok) return
    expect(mapping.plan.steps).toHaveLength(2)
    const artefact = mapping.plan.steps[1]
    expect(artefact?.kind).toBe('artefact')
    if (artefact?.kind === 'artefact') {
      // **The artefact is the command's own** — the model named the command,
      // and the extension worked out what that command asked for.
      expect(artefact.artefact.kind).toBe('coverage')
      expect(artefact.after).toBe('step-1')
      expect(artefact.strength).toBe('value')
    }
  })
})

describe('the model planner', () => {
  it('asks, and turns the answer into a plan', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => ({ diff: aDiff, impact: anImpact }),
      secrets: WATCHED,
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.plan.plannerMode).toBe('llm')
    expect(stub.requests).toHaveLength(1)
  })

  it('asks once more, with the complaint, when the answer is not a plan', async () => {
    const stub = aProvider([
      { ok: true, value: { steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }] } },
      { ok: true, value: aGoodAnswer },
    ])

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => ({ diff: aDiff, impact: anImpact }),
      secrets: WATCHED,
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(stub.requests).toHaveLength(2)
    // **The second request carries the complaint** — a model told what was
    // wrong fixes it; a model told "no" tries the same thing again.
    expect(stub.requests[1]?.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(stub.requests[1]?.user).toContain('the project did not declare a command with that id')
  })

  it('refuses, and does not ask again, when the model could not be asked', async () => {
    const stub = aProvider([
      { ok: false, code: 'AUTH', reason: 'the key was refused' },
      { ok: true, value: aGoodAnswer },
    ])

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => ({ diff: aDiff, impact: anImpact }),
      secrets: WATCHED,
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toContain('the key was refused')
    // **One attempt.** A refused key is not the model's fault, and asking
    // again would only make the person wait longer.
    expect(stub.requests).toHaveLength(1)
  })

  it('refuses when the change could not be read', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => {
        throw new Error('git said no')
      },
      secrets: WATCHED,
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('CHANGE_UNREADABLE')
    expect(outcome.reason).toContain('git said no')
    // **And it never asked** — there was nothing to ask about.
    expect(stub.requests).toHaveLength(0)
  })

  it('refuses when the project declared nothing the extension may run', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])
    const project = aProject({ testCommands: [] })

    const planner = modelPlanner({
      provider: stub.provider,
      project,
      workspaceRoot: ROOT,
      readChange: async () => ({ diff: aDiff, impact: anImpact }),
      secrets: WATCHED,
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toContain('nothing for a model to choose from')
  })
})

describe('the model planner, and the prompt it is about to send (D-090)', () => {
  it('refuses, and sends nothing, when the prompt carries a credential', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])
    // **The credential is in the change's own shape** — a file named after
    // it. This is the real shape of the risk: the prompt is built out of the
    // project's own words.
    const diff: DiffSummary = {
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
    }

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => ({ diff, impact: anImpact }),
      secrets: [{ label: "the model provider's API key", value: SECRET }],
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('SECRET_IN_PROMPT')
    expect(outcome.reason).toContain('nothing was sent')
    // **The reason names the secret and never the value.**
    expect(outcome.reason).toContain("the model provider's API key")
    expect(outcome.reason).not.toContain(SECRET)
    // **And nothing was sent.**
    expect(stub.requests).toHaveLength(0)
  })

  it('refuses, and sends nothing, when there is nothing to watch for', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => ({ diff: aDiff, impact: anImpact }),
      secrets: [],
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('PROMPT_UNCHECKED')
    expect(outcome.reason).toContain('could not be checked')
    expect(stub.requests).toHaveLength(0)
  })

  it('sends the prompt when the credential is not in it', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const planner = modelPlanner({
      provider: stub.provider,
      project: aProject(),
      workspaceRoot: ROOT,
      readChange: async () => ({ diff: aDiff, impact: anImpact }),
      secrets: [{ label: "the model provider's API key", value: SECRET }],
    })

    const outcome = await planner.plan()

    expect(outcome.ok).toBe(true)
    expect(stub.requests).toHaveLength(1)
  })
})
