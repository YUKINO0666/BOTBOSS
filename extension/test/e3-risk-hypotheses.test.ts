import { createServer, type Server } from 'node:http'

import { afterEach, describe, expect, it } from 'vitest'

import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmFailureCode, LlmOutcome, LlmProvider, LlmRequest } from '@/llm/provider'

import type { DiffSummary } from '../src/core/git/diff-reader'
import type { ImpactAnalysis } from '../src/core/impact/radius'
import type { PermittedCommand } from '../src/core/planning/command-policy'
import {
  buildModelHypothesisPrompt,
  MAX_HYPOTHESIS_PROMPT_CHARS,
  MODEL_HYPOTHESIS_SYSTEM_PROMPT,
} from '../src/core/planning/model-hypothesis-prompt'
import {
  modelHypothesesToHypotheses,
  radiusWasMeasured,
} from '../src/core/planning/model-hypothesis-schema'
import { modelHypothesisPlanner } from '../src/core/planning/model-hypothesis-planner'
import { choosePlanner } from '../src/core/planning/planner-factory'
import type { ProjectProfile } from '../src/core/project/detector'
import type { SecretFileReader } from '../src/core/project/env-secrets'
import { buildRunReport } from '../src/core/reports/build-report'
import { toJson, toMarkdown } from '../src/core/reports/export'
import { hypothesisRows } from '../src/core/run/hypothesis-rows'
import type { TestPlan } from '../src/core/planning/plan'
import { openExtensionDatabase } from '../src/store/database'
import {
  readHypotheses,
  readRun,
  writeRunRecords,
  type StoredHypothesis,
  type StoredRun,
} from '../src/store/records'
import { aScriptBinding } from './fixtures/script-binding'

/**
 * The risk hypotheses (E3-T3).
 *
 * > a reason, an evidence reference into the diff, and an explicit list of
 * > unknowns — **and a hypothesis is never a finding**
 *
 * ## The rules this file exists to keep
 *
 * 1. **The evidence reference points into the diff.** A file that did not
 *    change, or a declaration that was not among its changed lines, is
 *    refused.
 * 2. **The unknowns may not hide what the radius could not say.** Where the
 *    radius was not measured, the hypothesis must name what it does not know
 *    — **and an empty list is refused** (the PM's rule).
 * 3. **An empty list of hypotheses is refused.** The tool does not report that
 *    nothing is wrong.
 * 4. **A hypothesis is never a finding.** It has no status, no severity and
 *    no classification, and the report's finding still comes only from the
 *    steps.
 * 5. **The prompt is scanned before it is sent** (D-090) — a credential in it
 *    means **nothing was sent**.
 * 6. **Two asks, in order**: the plan first, the hypotheses second, and the
 *    change is read **once**.
 *
 * ## Rule 9
 *
 * Each of those is shown failing, in the mutation proof that goes with this
 * task: a stray field accepted, an empty list accepted, a path outside the
 * diff accepted, the unknowns rule dropped, the prompt's scan skipped, the
 * retry not carried, and a hypothesis turned into a finding.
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

/**
 * The radius, as the analyzer measured it.
 *
 * **One file measured and one not** — the second file's imports could not be
 * read, so the ground under a hypothesis about it was never measured.
 */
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
  problems: ['src/api/orders.ts — the imports could not be read'],
}

/** The plan the model wrote — the hypotheses may point at one of its steps. */
const aPlan: TestPlan = {
  plannerMode: 'llm',
  steps: [
    {
      kind: 'command',
      id: 'step-1',
      command: { argv: ['npm', 'test'], cwd: ROOT },
      risk: 'write',
      reason: 'the change touched parseOrder, and the tests cover it',
      label: 'npm test',
      binding: aScriptBinding('package.json', 'test', 'vitest run'),
      expects: { kind: 'exit_code_and_output', success: 0 },
      strength: 'rule',
    },
  ],
  refused: [],
  summary: 'the project’s own commands, declared in package.json, in 1 step',
}

/** What a stub provider answers with. */
type StubOutcome =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly code: LlmFailureCode; readonly reason: string }

/**
 * A provider that answers from a list.
 *
 * **It records what it was asked** — that is how the tests show that
 * nothing was sent, and how they show the complaint arriving in the second
 * ask.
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

/**
 * The credentials the prompt must not carry (D-090).
 *
 * **A watcher that finds nothing** — the scan's own rules are in
 * `e3-prompt-secret-scan.test.ts`; here the scan must let a good prompt
 * through, and stop a bad one.
 */
const WATCHED: readonly WatchedSecret[] = [
  { label: "the model provider's API key", value: 'a-key-that-is-not-in-the-prompt' },
]

/** A key that must never travel out. */
const SECRET = 'sk-ant-extension-test-0123456789abcdef'

/** How the change is read. */
const readChange = async () => ({ diff: aDiff, impact: anImpact })

/** A good answer: one hypothesis about the file whose radius was measured. */
const aGoodAnswer = {
  hypotheses: [
    {
      reason: 'parseOrder decides the total, and checkout/total.ts imports it',
      evidence: { path: 'src/orders/parse.ts', symbol: 'parseOrder' },
      unknowns: [],
      addresses: 'step-1',
    },
  ],
}

/** The mapping's context. */
const context = { diff: aDiff, impact: anImpact, plan: aPlan }

// ---------------------------------------------------------------------------
// 1. The answer's shape
// ---------------------------------------------------------------------------

describe('the answer is turned into hypotheses', () => {
  it('takes a good answer', () => {
    const mapped = modelHypothesesToHypotheses(aGoodAnswer, context)

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.hypotheses).toHaveLength(1)
    const hypothesis = mapped.hypotheses[0]
    expect(hypothesis?.rank).toBe(1)
    expect(hypothesis?.reason).toContain('parseOrder')
    expect(hypothesis?.evidencePath).toBe('src/orders/parse.ts')
    expect(hypothesis?.evidenceSymbol).toBe('parseOrder')
    expect(hypothesis?.unknowns).toEqual([])
    expect(hypothesis?.addressesStepId).toBe('step-1')
    expect(hypothesis?.radiusMeasured).toBe(true)
  })

  it('refuses an answer with a field the shape does not have', () => {
    // **The shape is strict.** A field the extension does not know is a
    // refusal, not something quietly dropped — a dropped field could be the
    // one that carried the meaning.
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/orders/parse.ts' },
            unknowns: [],
            severity: 'critical',
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('not a set of risk hypotheses')
  })

  it('refuses an empty list of hypotheses', () => {
    // **The PM's rule.** The tool does not report that nothing is wrong —
    // and a list with nothing in it is not a list.
    const mapped = modelHypothesesToHypotheses({ hypotheses: [] }, context)

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('named no risk hypothesis')
    expect(mapped.reason).toContain('does not report that nothing is wrong')
  })

  it('refuses a hypothesis with no reason', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          { reason: '   ', evidence: { path: 'src/orders/parse.ts' }, unknowns: [] },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('has no reason')
  })

  it('refuses a hypothesis that points at a file that did not change', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/checkout/total.ts' },
            unknowns: [],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('that file did not change')
  })

  it('refuses a hypothesis that points at a declaration that did not change', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/orders/parse.ts', symbol: 'someOtherFunction' },
            unknowns: [],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('not among the changed lines')
  })

  it('refuses a blank unknown', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/orders/parse.ts' },
            unknowns: ['  '],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('lists an unknown with nothing in it')
  })

  it('refuses a hypothesis that hides what the radius could not say', () => {
    // **The ground under the reason was never measured** — and the
    // hypothesis claims to know everything. That is the one thing a
    // hypothesis may not do.
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/api/orders.ts' },
            unknowns: [],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('the blast radius was not measured')
    expect(mapped.reason).toContain('must say what it does not know')
  })

  it('takes a hypothesis about an unmeasured file when it says what it does not know', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/api/orders.ts' },
            unknowns: ['the imports of this file could not be read'],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.hypotheses[0]?.radiusMeasured).toBe(false)
    expect(mapped.hypotheses[0]?.unknowns).toEqual([
      'the imports of this file could not be read',
    ])
  })

  it('refuses a hypothesis that points at a step the plan does not have', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'because',
            evidence: { path: 'src/orders/parse.ts' },
            unknowns: [],
            addresses: 'step-99',
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('the plan has no such step')
  })

  it('refuses two hypotheses about the same place', () => {
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'first',
            evidence: { path: 'src/orders/parse.ts', symbol: 'parseOrder' },
            unknowns: [],
          },
          {
            reason: 'second',
            evidence: { path: 'src/orders/parse.ts', symbol: 'parseOrder' },
            unknowns: [],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('the same place as an earlier one')
  })

  it('keeps the model\'s order as the rank', () => {
    // **The rank is the model's own order**, counted from one — so a rank is
    // never a number the model invented.
    const mapped = modelHypothesesToHypotheses(
      {
        hypotheses: [
          {
            reason: 'the most dangerous first',
            evidence: { path: 'src/orders/parse.ts' },
            unknowns: [],
          },
          {
            reason: 'and then this one',
            evidence: { path: 'src/api/orders.ts' },
            unknowns: ['the imports could not be read'],
          },
        ],
      },
      context,
    )

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.hypotheses.map((hypothesis) => hypothesis.rank)).toEqual([1, 2])
    expect(mapped.hypotheses[0]?.reason).toContain('most dangerous')
  })

  it('says whether the radius was measured for a file', () => {
    expect(radiusWasMeasured(anImpact, 'src/orders/parse.ts')).toBe(true)
    expect(radiusWasMeasured(anImpact, 'src/api/orders.ts')).toBe(false)
    // **A file the analysis never heard of was not measured** — and that is
    // the honest answer.
    expect(radiusWasMeasured(anImpact, 'src/never/seen.ts')).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// 2. The prompt
// ---------------------------------------------------------------------------

describe('the prompt', () => {
  const prompt = buildModelHypothesisPrompt({
    diff: aDiff,
    impact: anImpact,
    project: aProject(),
    plan: aPlan,
  })

  it('keeps the rules in the system prompt and the facts in the user prompt', () => {
    expect(prompt.system).toBe(MODEL_HYPOTHESIS_SYSTEM_PROMPT)
    expect(prompt.system).toContain('THE RULES')
    expect(prompt.user).not.toContain('THE RULES')
  })

  it('shows the files a hypothesis may point at, with their declarations', () => {
    expect(prompt.user).toContain('THE FILES A HYPOTHESIS MAY POINT AT')
    expect(prompt.user).toContain('src/orders/parse.ts — parseOrder')
    // **And a file with no declaration among its changed lines says so** —
    // an empty list is not the same as a list nobody looked for.
    expect(prompt.user).toContain('(no declaration seen among the changed lines)')
  })

  it('shows the plan\'s steps, so a hypothesis may name one', () => {
    expect(prompt.user).toContain('THE PLAN THAT WILL RUN')
    expect(prompt.user).toContain('step-1 — npm test')
  })

  it('shows the radius, and what it could not say', () => {
    expect(prompt.user).toContain('src/checkout/total.ts')
    expect(prompt.user).toContain('the radius was not computed')
    expect(prompt.user).toContain('WHAT THE RADIUS COULD NOT SAY')
  })

  it('carries the complaint when there is one', () => {
    const withComplaint = buildModelHypothesisPrompt({
      diff: aDiff,
      impact: anImpact,
      project: aProject(),
      plan: aPlan,
      complaint: 'hypothesis 1 points at a file that did not change',
    })

    expect(withComplaint.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(withComplaint.user).toContain('points at a file that did not change')
  })

  it('announces a cut, and never cuts the list of files', () => {
    const manyFiles = {
      ...aDiff,
      files: Array.from({ length: 3_000 }, (_, index) => ({
        path: `src/file-${index}.ts`,
        previousPath: null,
        kind: 'modified' as const,
        additions: 1,
        deletions: 0,
        symbols: [`thing${index}`],
      })),
    }

    const cut = buildModelHypothesisPrompt({
      diff: manyFiles,
      impact: anImpact,
      project: aProject(),
      plan: aPlan,
    })

    expect(cut.user).toContain('cut here')
    // **The list of files is never cut** — a cut that removed it would leave
    // the model with nothing it is allowed to say.
    expect(cut.user).toContain('src/file-2999.ts')
    expect(cut.user.length).toBeGreaterThan(MAX_HYPOTHESIS_PROMPT_CHARS)
  })
})

// ---------------------------------------------------------------------------
// 3. The ask
// ---------------------------------------------------------------------------

describe('the ask', () => {
  it('refuses and sends nothing when the prompt would carry a credential', async () => {
    // **D-090.** The prompt is looked for one line above the request — and a
    // prompt that would carry a credential is **not sent at all**.
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange,
      plan: aPlan,
      secrets: [{ label: "the model provider's API key", value: 'src/orders/parse.ts' }],
    }).hypotheses()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('SECRET_IN_PROMPT')
    expect(outcome.reason).toContain('nothing was sent')
    // **And nothing was sent** — the provider was never called.
    expect(stub.requests).toHaveLength(0)
  })

  it('refuses and sends nothing when there is nothing to watch for', async () => {
    // **A scan that could not be done must never say "nothing was found"**
    // (D-050).
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange,
      plan: aPlan,
      secrets: [{ label: 'a two-letter secret', value: 'ab' }],
    }).hypotheses()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('PROMPT_UNCHECKED')
    expect(stub.requests).toHaveLength(0)
  })

  it('takes a good answer', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange,
      plan: aPlan,
      secrets: WATCHED,
    }).hypotheses()

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.hypotheses).toHaveLength(1)
    expect(stub.requests).toHaveLength(1)
  })

  it('asks once more when the answer arrived and was unusable', async () => {
    // **One retry, and only for that.** The complaint goes into the second
    // prompt, so the model can see what was refused.
    const stub = aProvider([
      { ok: true, value: { hypotheses: [] } },
      { ok: true, value: aGoodAnswer },
    ])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange,
      plan: aPlan,
      secrets: WATCHED,
    }).hypotheses()

    expect(outcome.ok).toBe(true)
    expect(stub.requests).toHaveLength(2)
    expect(stub.requests[1]?.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(stub.requests[1]?.user).toContain('named no risk hypothesis')
  })

  it('does not ask again when the model could not answer at all', async () => {
    // **A timeout, a rate limit or a refused key is not the model's fault** —
    // asking again would only make the person wait longer.
    const stub = aProvider([{ ok: false, code: 'RATE_LIMITED', reason: 'too many requests' }])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange,
      plan: aPlan,
      secrets: WATCHED,
    }).hypotheses()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(stub.requests).toHaveLength(1)
  })

  it('refuses an answer that is not a set of hypotheses', async () => {
    const stub = aProvider([{ ok: true, value: { hypotheses: 'many' } }])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange,
      plan: aPlan,
      secrets: WATCHED,
    }).hypotheses()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_HYPOTHESES')
  })

  it('refuses when the change could not be read', async () => {
    const stub = aProvider([{ ok: true, value: aGoodAnswer }])

    const outcome = await modelHypothesisPlanner({
      provider: stub.provider,
      project: aProject(),
      readChange: async () => {
        throw new Error('git said no')
      },
      plan: aPlan,
      secrets: WATCHED,
    }).hypotheses()

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('CHANGE_UNREADABLE')
    expect(outcome.reason).toContain('git said no')
    expect(stub.requests).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// 4. The two asks
// ---------------------------------------------------------------------------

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
 * **It records what it was sent**, so the tests can show the order of the
 * two asks — the plan first, the hypotheses second.
 */
async function fakeEndpoint(reply: (attempt: number) => string): Promise<{
  readonly baseUrl: string
  readonly calls: { count: number; bodies: string[] }
}> {
  let attempt = 0
  const calls = { count: 0, bodies: [] as string[] }

  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8')
    })
    request.on('end', () => {
      const answer = reply(attempt)
      attempt += 1
      calls.count += 1
      calls.bodies.push(body)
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

/** A key that must never survive a trip out. */
const AN_ENVIRONMENT: Record<string, string> = {
  ANTHROPIC_API_KEY: SECRET,
  BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
}

/** A reader over a project with no secret files. */
const readSecretFile: SecretFileReader = async () => null

/** The plan the model would answer with. */
const aModelPlan = JSON.stringify({
  steps: [
    { kind: 'command', id: 'npm:test', why: 'the change touched parseOrder, and the tests cover it' },
  ],
})

describe('the two asks', () => {
  it('asks the plan first and the hypotheses second', async () => {
    const endpoint = await fakeEndpoint((attempt) =>
      attempt === 0 ? aModelPlan : JSON.stringify(aGoodAnswer),
    )

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { ...AN_ENVIRONMENT, ANTHROPIC_BASE_URL: endpoint.baseUrl },
      readChange,
      readSecretFile,
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('llm')
    expect(choice.hypotheses.ok).toBe(true)
    if (!choice.hypotheses.ok) return
    expect(choice.hypotheses.hypotheses).toHaveLength(1)
    expect(choice.hypotheses.hypotheses[0]?.evidencePath).toBe('src/orders/parse.ts')

    // **Two requests, and the first is the plan's** — the plan has to exist
    // before a hypothesis may name one of its steps.
    expect(endpoint.calls.count).toBe(2)
    expect(endpoint.calls.bodies[0]).toContain('npm:test')
    expect(endpoint.calls.bodies[1]).toContain('THE FILES A HYPOTHESIS MAY POINT AT')
  })

  it('reads the change once for both asks', async () => {
    // **Git is not free, and a working tree can move.** Two readings would
    // be two answers to one question.
    let reads = 0
    const endpoint = await fakeEndpoint((attempt) =>
      attempt === 0 ? aModelPlan : JSON.stringify(aGoodAnswer),
    )

    await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { ...AN_ENVIRONMENT, ANTHROPIC_BASE_URL: endpoint.baseUrl },
      readChange: async () => {
        reads += 1
        return { diff: aDiff, impact: anImpact }
      },
      readSecretFile,
    })

    expect(reads).toBe(1)
  })

  it('gives the scripted path no hypotheses, and a reason', async () => {
    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: {},
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.hypotheses.ok).toBe(false)
    if (choice.hypotheses.ok) return
    expect(choice.hypotheses.code).toBe('NO_MODEL')
    expect(choice.hypotheses.reason).toContain("the model's own words")
  })

  it('does not fail the plan when the hypotheses refuse', async () => {
    // **The plan is the thing that runs.** A refused second ask leaves the
    // plan alone — and the report says why there are no hypotheses.
    const endpoint = await fakeEndpoint((attempt) =>
      attempt === 0 ? aModelPlan : JSON.stringify({ hypotheses: [] }),
    )

    const choice = await choosePlanner({
      project: aProject(),
      workspaceRoot: ROOT,
      env: { ...AN_ENVIRONMENT, ANTHROPIC_BASE_URL: endpoint.baseUrl },
      readChange,
      readSecretFile,
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.plan.steps).toHaveLength(1)
    expect(choice.hypotheses.ok).toBe(false)
    if (choice.hypotheses.ok) return
    expect(choice.hypotheses.code).toBe('INVALID_HYPOTHESES')
  })
})

// ---------------------------------------------------------------------------
// 5. The rows
// ---------------------------------------------------------------------------

/** A run, in the shape that is stored. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: ROOT,
    plannerMode: 'llm',
    status: 'passed',
    startedAt: 1000,
    completedAt: 1500,
    durationMs: 500,
    approvedBy: 'Ploy',
    summary: 'the project’s own commands, declared in package.json, in 1 step',
    ...overrides,
  }
}

describe('the hypotheses are stored', () => {
  it('writes them and reads them back', () => {
    const db = openExtensionDatabase(':memory:')
    const rows: StoredHypothesis[] = hypothesisRows('run-1', [
      {
        rank: 1,
        reason: 'parseOrder decides the total',
        evidencePath: 'src/orders/parse.ts',
        evidenceSymbol: 'parseOrder',
        unknowns: ['the fixtures were not read'],
        addressesStepId: 'step-1',
        radiusMeasured: true,
      },
    ])

    writeRunRecords(db, { run: aRun(), steps: [], evidence: [], hypotheses: rows })

    const read = readHypotheses(db, 'run-1')
    expect(read).toHaveLength(1)
    expect(read[0]?.rank).toBe(1)
    expect(read[0]?.reason).toContain('parseOrder')
    expect(read[0]?.evidencePath).toBe('src/orders/parse.ts')
    expect(read[0]?.evidenceSymbol).toBe('parseOrder')
    // **The unknowns come back whole** — they are the model's own sentences.
    expect(read[0]?.unknowns).toEqual(['the fixtures were not read'])
    // **The step it names is the step's ROW** ✅ ✅ — and the row's id
    // carries the run with it ✅ ✅ (`stepRowId` ✅) — because the
    // limitations look the step up by that id ✅ ✅, and an id that did not
    // match would say **"untested"** about a step that ran ✅ ⚠️.
    expect(read[0]?.addressesStep).toBe('run-1-step-1')
    expect(read[0]?.radiusMeasured).toBe(true)
    db.close()
  })

  it('keeps the reason on the run row when there are none', () => {
    const db = openExtensionDatabase(':memory:')

    writeRunRecords(db, {
      run: aRun({ hypothesesReason: 'no model is configured, so there is nobody to ask' }),
      steps: [],
      evidence: [],
    })

    expect(readRun(db, 'run-1')?.hypothesesReason).toContain('nobody to ask')
    db.close()
  })

  it('leaves the reason empty on a run that has hypotheses', () => {
    const db = openExtensionDatabase(':memory:')

    writeRunRecords(db, {
      run: aRun(),
      steps: [],
      evidence: [],
      hypotheses: hypothesisRows('run-1', [
        {
          rank: 1,
          reason: 'because',
          evidencePath: 'src/orders/parse.ts',
          unknowns: [],
          radiusMeasured: true,
        },
      ]),
    })

    expect(readRun(db, 'run-1')?.hypothesesReason).toBeUndefined()
    db.close()
  })
})

// ---------------------------------------------------------------------------
// 6. The report and the export
// ---------------------------------------------------------------------------

describe('the report', () => {
  const hypotheses: StoredHypothesis[] = [
    {
      id: 'run-1-hypothesis-1',
      runId: 'run-1',
      rank: 1,
      reason: 'parseOrder decides the total',
      evidencePath: 'src/orders/parse.ts',
      evidenceSymbol: 'parseOrder',
      unknowns: [],
      addressesStep: 'step-1',
      radiusMeasured: true,
    },
    {
      id: 'run-1-hypothesis-2',
      runId: 'run-1',
      rank: 2,
      reason: 'the orders API changed shape',
      evidencePath: 'src/api/orders.ts',
      unknowns: ['the imports of this file could not be read'],
      radiusMeasured: false,
    },
  ]

  it('carries the hypotheses beside the finding, and never as one', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      evidence: [],
      hypotheses,
    })

    expect(report.hypotheses).toHaveLength(2)
    // **A hypothesis is not a finding** — and the report's finding still
    // comes only from the steps.
    expect(report.finding).toBeUndefined()
    expect(report.hypotheses[0]).not.toHaveProperty('classification')
    expect(report.hypotheses[0]).not.toHaveProperty('confidence')
    expect(report.hypotheses[0]).not.toHaveProperty('status')
  })

  it('says a guess where the radius was not measured', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      evidence: [],
      hypotheses,
    })

    expect(report.hypotheses[0]?.basis).toContain('measured')
    expect(report.hypotheses[0]?.basis).not.toContain('guess')
    // **And the unmeasured one says so in words** (G3).
    expect(report.hypotheses[1]?.basis).toContain('guess')
  })

  it('says why there are none', () => {
    const report = buildRunReport({
      run: aRun({ hypothesesReason: 'the model could not be asked' }),
      steps: [],
      evidence: [],
    })

    expect(report.hypotheses).toEqual([])
    expect(report.hypothesesReason).toContain('the model could not be asked')
  })

  it('gives the hypotheses their own section in the markdown', () => {
    const markdown = toMarkdown(
      buildRunReport({ run: aRun(), steps: [], evidence: [], hypotheses }),
    )

    expect(markdown).toContain('## The risk hypotheses')
    expect(markdown).toContain('they are not findings')
    expect(markdown).toContain('parseOrder decides the total')
    // **And the basis is in the table** — a reader sees the guess marked.
    expect(markdown).toContain('this reason is a guess')
  })

  it('never says "no risk was found" when nobody was asked', () => {
    const markdown = toMarkdown(
      buildRunReport({
        run: aRun({ hypothesesReason: 'there is nobody to ask' }),
        steps: [],
        evidence: [],
      }),
    )

    expect(markdown).toContain('there are none — there is nobody to ask')
    expect(markdown).not.toContain('no risk was found')
  })

  it('carries the hypotheses in the json, beside the finding', () => {
    const json = JSON.parse(
      toJson(buildRunReport({ run: aRun(), steps: [], evidence: [], hypotheses })),
    ) as { hypotheses: { rank: number; basis: string }[] }

    expect(json.hypotheses).toHaveLength(2)
    expect(json.hypotheses[0]?.rank).toBe(1)
    expect(json.hypotheses[1]?.basis).toContain('guess')
  })
})
