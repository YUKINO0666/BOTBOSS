import { createServer, type Server } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { judgeSuggestion } from '../src/core/exploration/judgement'
import { chooseSuggestionSource } from '../src/core/exploration/suggestion-factory'
import { scriptedSuggestions } from '../src/core/exploration/scripted-source'
import { judgeSuggestionRequest, planForSuggestion } from '../src/core/exploration/suggested-plan'
import { suggestionIdFor, SUGGESTION_PHRASES } from '../src/core/exploration/suggestion'
import type { PermittedCommand, RiskClass } from '../src/core/planning/command-policy'
import type { ProjectProfile } from '../src/core/project/detector'
import { openExtensionDatabase } from '../src/store/database'
import {
  readSuggestion,
  readSuggestions,
  writeRun,
  writeSuggestions,
  type StoredSuggestion,
} from '../src/store/records'
import { panelDocument } from '../src/ui/panel-document'
import { isApproval } from '../src/ui/panel'
import { runPanelScript } from './stubs/fake-dom'
import { aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The Explorer (E8).
 *
 * > **what else could be tried** — a command **from the project's own
 * > declarations**, a **why**, a **risk class**, and what it would cost
 *
 * ## The rules this file exists to keep
 *
 * 1. **A suggestion names a command the project declared** — and one that
 *    does not is refused.
 * 2. **The risk is the tool's own** — a suggestion may not make a command
 *    look cheaper than it is, and a missing risk is repaired **upwards**.
 * 3. **A suggestion says why, and says what it is about** — the files of
 *    the change.
 * 4. **The approval's scope is the scope** — and no approval covers a
 *    destructive command.
 * 5. **The Explorer looks for what the run did not look at.**
 * 6. **The source is chosen once** — and a model that cannot answer
 *    refuses; it never falls back to the scripted ones.
 * 7. **The panel names a suggestion by its id** — and the request that
 *    names it is strict.
 */
const ROOT = '/workspace/project'

/** The project's own test script. */
const TEST_SCRIPT = 'vitest run'

/** The project's own lint script. */
const LINT_SCRIPT = 'eslint src'

/** The binding of the test script — computed from the script's own text. */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/** The binding of the lint script — computed from the script's own text. */
const LINT_BINDING = aScriptBinding('package.json', 'lint', LINT_SCRIPT)

/** The commands the project declared. */
function aPermitted(): PermittedCommand[] {
  return [
    {
      id: 'npm-test',
      command: { argv: ['npm', 'test'], cwd: ROOT },
      risk: 'write',
      kind: 'test',
      source: 'package.json#scripts.test',
      binding: TEST_BINDING,
    },
    {
      id: 'npm-run-lint',
      command: { argv: ['npm', 'run', 'lint'], cwd: ROOT },
      risk: 'read',
      kind: 'check',
      source: 'package.json#scripts.lint',
      binding: LINT_BINDING,
    },
  ]
}

/** A project, in the shape the extension reads. */
function aProject(): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: aPermitted(),
    sources: ['package.json'],
  }
}

/** A candidate, as the Explorer proposes one. */
function aCandidate(overrides: Partial<{
  commandId: string
  reason: string
  files: string[]
  risk: RiskClass
}> = {}) {
  return {
    commandId: overrides.commandId ?? 'npm-test',
    reason: overrides.reason ?? 'the project declared it in package.json#scripts.test',
    files: overrides.files ?? ['src/app/page.tsx'],
    ...(overrides.risk === undefined ? {} : { risk: overrides.risk }),
  }
}

/** The judgement, with the facts a run would give it. */
function judge(overrides: Partial<Parameters<typeof judgeSuggestion>[0]> = {}) {
  return judgeSuggestion({
    candidate: aCandidate(),
    runId: 'run-1',
    permitted: aPermitted(),
    workspaceRoot: ROOT,
    ceiling: 'write',
    ranArgvs: [],
    changedFiles: ['src/app/page.tsx'],
    costMs: 600_000,
    source: 'scripted',
    ...overrides,
  })
}

describe('a suggestion names a command the project declared', () => {
  it('refuses a command the project never declared', () => {
    const verdict = judge({ candidate: aCandidate({ commandId: 'npm-run-deploy' }) })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_DECLARED')
    // **Its own words** — and they say *which* rule was hit.
    expect(verdict.reason).toContain('did not declare')
  })

  it('accepts the project own command, and says what it would cost', () => {
    const verdict = judge()

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.suggestion.commandId).toBe('npm-test')
    expect(verdict.suggestion.label).toBe('npm test')
    expect(verdict.suggestion.costMs).toBe(600_000)
    expect(verdict.suggestion.files).toEqual(['src/app/page.tsx'])
  })
})

describe('the risk is the tool own', () => {
  it('refuses a suggestion that makes the command look cheaper', () => {
    // **The floor is the policy's own** — the shape's floor is `write`, so a
    // suggestion that says `read` is refused.
    const verdict = judge({ candidate: aCandidate({ risk: 'read' }) })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('RISK_TOO_LOW')
    expect(verdict.reason).toContain('may not look cheaper')
  })

  it('repairs a missing risk upwards, and says that it did', () => {
    const verdict = judge()

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.suggestion.risk).toBe('write')
    // **A repair a person cannot see is not a repair that happened.**
    expect(verdict.repaired.join(' ')).toContain('the risk was missing')
  })
})

describe('a suggestion says why, and says what it is about', () => {
  it('refuses a suggestion with no reason', () => {
    const verdict = judge({ candidate: aCandidate({ reason: '   ' }) })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NO_REASON')
  })

  it('refuses a suggestion that names no file — it could be about anything', () => {
    const verdict = judge({ candidate: aCandidate({ files: [] }) })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NO_FILE')
    expect(verdict.reason).toContain('could be about anything')
  })

  it('refuses a suggestion that points at a file that did not change', () => {
    const verdict = judge({ candidate: aCandidate({ files: ['src/other.ts'] }) })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('FILE_NOT_CHANGED')
    expect(verdict.reason).toContain('src/other.ts')
  })
})

describe('the approval scope is the scope', () => {
  it('refuses a command that does more than the approval covers', () => {
    const verdict = judge({ ceiling: 'read' })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('OUT_OF_SCOPE')
    expect(verdict.reason).toContain('approval covers')
  })

  it('refuses a destructive command, and no approval covers one', () => {
    const destructive: PermittedCommand[] = [
      {
        id: 'npm-run-deploy',
        command: { argv: ['npm', 'run', 'deploy'], cwd: ROOT },
        risk: 'destructive',
        kind: 'check',
        source: 'package.json#scripts.deploy',
        binding: LINT_BINDING,
      },
    ]

    const verdict = judgeSuggestion({
      candidate: aCandidate({ commandId: 'npm-run-deploy', risk: 'destructive' }),
      runId: 'run-1',
      permitted: destructive,
      workspaceRoot: ROOT,
      ceiling: 'destructive',
      ranArgvs: [],
      changedFiles: ['src/app/page.tsx'],
      costMs: 600_000,
      source: 'scripted',
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
    expect(verdict.reason).toContain('destructive command')
  })
})

describe('the Explorer looks for what the run did not look at', () => {
  it('refuses a command the run already ran', () => {
    const verdict = judge({ ranArgvs: [['npm', 'test']] })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ALREADY_DONE')
    expect(verdict.reason).toContain('did not look at')
  })

  it('proposes the project own commands the run did not run', () => {
    const outcome = scriptedSuggestions({
      runId: 'run-1',
      permitted: aPermitted(),
      workspaceRoot: ROOT,
      ceiling: 'write',
      ranArgvs: [['npm', 'test']],
      changedFiles: ['src/app/page.tsx'],
      costMs: 600_000,
    })

    expect(outcome.mode).toBe('scripted')
    expect(outcome.suggestions.map((suggestion) => suggestion.commandId)).toEqual([
      'npm-run-lint',
    ])
    // **The reason is the project's own words** — where it declared it.
    expect(outcome.suggestions[0]?.reason).toContain('package.json#scripts.lint')
  })

  it('names a suggestion by a name that is derived', () => {
    expect(suggestionIdFor('run-1', 'npm-test')).toBe('suggestion:run-1:npm-test')
    // **The same name every time** — the panel and the headless agree.
    expect(suggestionIdFor('run-1', 'npm-test')).toBe(suggestionIdFor('run-1', 'npm-test'))
  })
})

describe('the source is chosen once', () => {
  it('answers with the scripted source when there is no model', async () => {
    const choice = await chooseSuggestionSource({
      project: aProject(),
      workspaceRoot: ROOT,
      permitted: aPermitted(),
      runId: 'run-1',
      ceiling: 'write',
      ranArgvs: [['npm', 'test']],
      ranLabels: ['npm test'],
      changedFiles: ['src/app/page.tsx'],
      costMs: 600_000,
      env: {},
    })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.suggestions.map((suggestion) => suggestion.commandId)).toEqual([
      'npm-run-lint',
    ])
  })

  it('refuses when the model cannot answer, and never falls back', async () => {
    // **A model that is configured and cannot answer** — the endpoint is
    // this machine, and it says no.
    const server = createServer((_request, response) => {
      response.writeHead(500, { 'content-type': 'application/json' })
      response.end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address !== null ? address.port : 0

    try {
      const choice = await chooseSuggestionSource({
        project: aProject(),
        workspaceRoot: ROOT,
        permitted: aPermitted(),
        runId: 'run-1',
        ceiling: 'write',
        ranArgvs: [],
        ranLabels: [],
        changedFiles: ['src/app/page.tsx'],
        costMs: 600_000,
        env: {
          BOT_BOSS_LLM_PROVIDER: 'anthropic',
          ANTHROPIC_API_KEY: 'sk-ant-extension-test-0123456789abcdef',
          ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
        },
      })

      // **It refuses** — and it does not fall back to the scripted ones
      // wearing an `llm` label (rule 8).
      expect(choice.ok).toBe(false)
      if (choice.ok) return
      expect(choice.code).toBe('NO_MODEL')
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})

describe('the panel names a suggestion by its id', () => {
  it('refuses a request carrying a field it does not have', () => {
    const verdict = judgeSuggestionRequest({
      request: { suggestionId: 'suggestion:run-1:npm-test', reason: 'because' },
      suggestions: [],
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses a request naming a suggestion this run does not have', () => {
    const verdict = judgeSuggestionRequest({
      request: { suggestionId: 'suggestion:run-1:npm-test' },
      suggestions: [],
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('UNKNOWN_SUGGESTION')
  })

  it('builds the plan the suggestion names, and the plan is the tool own', () => {
    const suggestion = {
      id: suggestionIdFor('run-1', 'npm-test'),
      runId: 'run-1',
      commandId: 'npm-test',
      label: 'npm test',
      risk: 'write' as RiskClass,
      reason: 'the project declared it in package.json#scripts.test',
      files: ['src/app/page.tsx'],
      costMs: 600_000,
      source: 'scripted' as const,
    }

    const built = planForSuggestion({
      suggestion,
      permitted: aPermitted(),
      workspaceRoot: ROOT,
    })

    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.plan.steps).toHaveLength(1)
    const step = built.plan.steps[0]
    expect(step?.kind).toBe('command')
    if (step?.kind !== 'command') return
    expect(step.command.argv).toEqual(['npm', 'test'])
    // **The strength is looked up from the kind**, never written by hand.
    expect(step.strength).toBe('rule')
  })

  it('shows the suggestions, and names one by its id', () => {
    const panel = runPanelScript()

    panel.onMessage({
      type: 'suggestions',
      runId: 'run-1',
      none: SUGGESTION_PHRASES.noneFound,
      suggestions: [
        {
          id: 'suggestion:run-1:npm-run-lint',
          label: 'npm run lint',
          risk: 'write',
          reason: 'the project declared it in package.json#scripts.lint',
          files: ['src/app/page.tsx'],
          cost: 'at most 600 s',
        },
      ],
      refused: [],
    })

    // **The screen** — the panel's own script is run, and what it drew is
    // read ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const shown = panel.text()
    expect(shown).toContain('What else could be tried')
    expect(shown).toContain('npm run lint')
    expect(shown).toContain('package.json#scripts.lint')
    expect(shown).toContain('at most 600 s')
    expect(shown).toContain('src/app/page.tsx')

    // **And the button names the suggestion by its id** — and by nothing
    // else.
    const name = findInput(panel.root)
    expect(name).toBeDefined()
    ;(name as unknown as { value: string }).value = 'Ploy'

    const button = findButton(panel.root, 'Run this')
    expect(button).toBeDefined()
    ;(button as unknown as { onclick?: () => void }).onclick?.()

    // **The panel announced itself first** (D-202) — and the approval is
    // the last thing it said.
    const posted = panel.posted.map((entry) => entry.message)
    expect(posted[0]).toEqual({ type: 'ready' })
    expect(posted[posted.length - 1]).toEqual({
      type: 'approve',
      name: 'Ploy',
      ceiling: 'write',
      suggestionId: 'suggestion:run-1:npm-run-lint',
    })
  })

  it('drops an approval carrying a field it does not have', () => {
    // **The request is strict** — no payload rides along with an
    // otherwise-valid request (D-044).
    expect(isApproval({ type: 'approve', name: 'Ploy', ceiling: 'write' })).toBe(true)
    expect(
      isApproval({ type: 'approve', name: 'Ploy', ceiling: 'write', command: 'rm -rf /' }),
    ).toBe(false)
    expect(
      isApproval({ type: 'approve', name: 'Ploy', ceiling: 'write', suggestionId: 's-1' }),
    ).toBe(true)
  })
})

describe('the rows keep the suggestions', () => {
  let directory = ''

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-e8-explorer-'))
  })

  afterEach(async () => {
    if (directory !== '') await rm(directory, { recursive: true, force: true })
  })

  it('writes them down, and reads one back by its own name', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const row: StoredSuggestion = {
      id: 'suggestion:run-1:npm-test',
      runId: 'run-1',
      commandId: 'npm-test',
      label: 'npm test',
      risk: 'write',
      reason: 'the project declared it in package.json#scripts.test',
      files: ['src/app/page.tsx'],
      costMs: 600_000,
      source: 'scripted',
      status: 'proposed',
    }

    // **The suggestion names a run** — and the constraint is the schema's
    // own, so the run has to be there.
    writeRun(db, {
      id: 'run-1',
      projectRoot: ROOT,
      plannerMode: 'scripted',
      status: 'passed',
      startedAt: 1000,
      completedAt: 1500,
      durationMs: 500,
      approvedBy: 'Ploy',
      summary: "the project's own commands",
    })

    writeSuggestions(db, 'run-1', [row])

    expect(readSuggestions(db, 'run-1')).toHaveLength(1)
    // **The panel names it by its id** — so the whole of it is read back.
    const read = readSuggestion(db, 'suggestion:run-1:npm-test')
    expect(read?.reason).toBe('the project declared it in package.json#scripts.test')
    expect(read?.files).toEqual(['src/app/page.tsx'])
    db.close()
  })

  it('keeps a refusal with its reason', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))

    writeRun(db, {
      id: 'run-1',
      projectRoot: ROOT,
      plannerMode: 'scripted',
      status: 'passed',
      startedAt: 1000,
      completedAt: 1500,
      durationMs: 500,
      approvedBy: 'Ploy',
      summary: "the project's own commands",
    })

    writeSuggestions(db, 'run-1', [
      {
        id: 'suggestion:run-1:npm-run-lint',
        runId: 'run-1',
        commandId: 'npm-run-lint',
        label: 'npm run lint',
        risk: 'read',
        reason: 'the run already ran this command',
        files: [],
        costMs: 0,
        source: 'scripted',
        status: 'refused',
        refusalCode: 'ALREADY_DONE',
        refusalReason: 'the run already ran this command',
      },
    ])

    const read = readSuggestions(db, 'run-1')
    expect(read[0]?.status).toBe('refused')
    expect(read[0]?.refusalCode).toBe('ALREADY_DONE')
    db.close()
  })
})

/** The input, wherever it is in the tree. */
function findInput(root: { readonly children: readonly unknown[] }): unknown {
  for (const child of root.children) {
    const node = child as { tag?: string; children?: readonly unknown[] }
    if (node.tag === 'input') return node
    if (node.children !== undefined) {
      const found = findInput(node as never)
      if (found !== undefined) return found
    }
  }
  return undefined
}

/** The button with the given text, wherever it is in the tree. */
function findButton(root: { readonly children: readonly unknown[] }, text: string): unknown {
  for (const child of root.children) {
    const node = child as { textContent?: string; onclick?: unknown; children?: readonly unknown[] }
    if (node.textContent === text && node.onclick !== undefined) return node
    if (node.children !== undefined) {
      const found = findButton(node as never, text)
      if (found !== undefined) return found
    }
  }
  return undefined
}
