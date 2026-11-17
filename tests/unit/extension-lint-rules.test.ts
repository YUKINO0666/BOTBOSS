import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'

import eslintConfig from '../../eslint.config.mjs'

/**
 * The extension's lint rules (E0-T6, EXTENSION_SPEC §5.5).
 *
 * ## Why this file exists at all
 *
 * Rule 9: *a check that cannot fail is not a check.* A lint rule nobody has
 * proved can go red is a decoration — and the arena's own rule-9 audits have
 * found exactly that three times (a mutation that changed nothing, two layers
 * that could not be told apart, a classifier that mistook a proof for a
 * syntax error).
 *
 * The extension's rules are **written before there is any extension code**
 * (E0-T6), so there is nothing to break yet. That is exactly why the proof
 * has to live here: the rules are run against **sample code written in
 * memory**, against **the repository's real config**, so each one is shown to
 * go red on a violation and to stay quiet on clean code.
 *
 * ## The rules are the real ones, not a copy
 *
 * The config is imported from `eslint.config.mjs` — the file the project
 * actually lints with. A test that built its own copy of the patterns would
 * pass while the real rule rotted; that is the "two layers that could not be
 * told apart" finding from the M4 audit, and this file avoids it by using the
 * repository's own config object.
 */

/** One config block, as this test needs to see it. */
type ConfigBlock = {
  name?: string
  files?: string[]
  rules?: Record<string, unknown>
}

const blocks = eslintConfig as unknown as ConfigBlock[]

/** The names of the blocks the extension's rules live in. */
const EXTENSION_BLOCKS = [
  'extension/boundaries',
  'extension/no-llm-in-ui',
  'extension/no-vscode-in-core',
  'extension/ui-does-not-know-the-core',
  'extension/one-plan-maker',
  'extension/headless-has-no-editor',
  'extension/the-executor-may-spawn',
  'extension/store-is-the-store',
]

/**
 * The rules are **in** the config. If a block is renamed or removed, this
 * fails — which is the point: a rule that has quietly disappeared must not
 * leave a green suite behind it.
 */
describe('the extension\'s lint rules are in the config', () => {
  it('has every extension block, under the names the plan names', () => {
    const names = blocks.map((block) => block.name).filter(Boolean)
    for (const expected of EXTENSION_BLOCKS) {
      expect(names).toContain(expected)
    }
  })

  it('gives each extension block a file set', () => {
    for (const block of blocks) {
      if (block.name === undefined || !block.name.startsWith('extension/')) continue
      expect(block.files, `${block.name} has no files`).toBeDefined()
      expect(Array.isArray(block.files)).toBe(true)
      expect(block.files?.length ?? 0).toBeGreaterThan(0)
    }
  })
})

/** Run the project's own ESLint over a sample and return what it said. */
function lint(code: string, filename: string) {
  const linter = new Linter()
  return linter.verify(code, eslintConfig as never, filename)
}

/**
 * A case: a rule, the file it applies to, code that breaks it, and code that
 * does not.
 */
type Case = {
  /** What this case is about, in words. */
  what: string
  /** The file the sample pretends to be. */
  file: string
  /** Code that breaks the rule. */
  breaks: string
  /** Code that must stay quiet. */
  clean: string
  /** The rule id that must report it. */
  ruleId: string
  /** A phrase from the message, so the test knows *which* pattern fired. */
  says: string
}

const CASES: Case[] = [
  {
    what: 'NO_VSCODE_IN_CORE — the core may not import the editor API',
    file: 'extension/src/core/plan.ts',
    breaks: "import { commands } from 'vscode'\nexport const run = commands\n",
    clean: 'export function plan() {\n  return { steps: [] }\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'callable from a hook',
  },
  {
    what: 'NO_PLAYWRIGHT_IN_EXTENSION — the extension runs commands, it does not drive a browser',
    file: 'extension/src/runner/command.ts',
    breaks: "import { chromium } from 'playwright'\nexport const browser = chromium\n",
    clean: 'export function runCommand() {\n  return 1\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'does not drive a browser',
  },
  {
    what: 'NO_NEXT_IN_EXTENSION — the extension is not part of the Next app',
    file: 'extension/src/ui/panel.ts',
    breaks: "import { NextResponse } from 'next/server'\nexport const answer = NextResponse\n",
    clean: 'export function render() {\n  return null\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'not part of the Next app',
  },
  {
    what: 'NO_LLM_IN_UI — the webview may not reach the key',
    file: 'extension/src/ui/webview.ts',
    breaks: "import { readLlmConfig } from '@/llm/provider'\nexport const config = readLlmConfig\n",
    clean: 'export function render() {\n  return null\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'untrusted surface',
  },
  {
    what: 'NO_TOOLING_SECRETS — an import of the tooling credential',
    file: 'extension/src/store/read.ts',
    breaks: "import settings from '../../../.claude/settings.json'\nexport const value = settings\n",
    clean: 'export function read() {\n  return 1\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'Never read tooling configuration',
  },
  {
    what: 'NO_TOOLING_SECRETS — a read of the tooling credential',
    file: 'extension/src/store/read.ts',
    breaks:
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('.claude/settings.json')\n",
    clean: "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('README.md')\n",
    ruleId: 'no-restricted-syntax',
    says: 'Never read tooling configuration',
  },
  {
    what: 'NO_SQLITE_OUTSIDE_STORES — one place touches the database',
    file: 'extension/src/core/project/detector.ts',
    breaks:
      "import { DatabaseSync } from 'node:sqlite'\nexport const db = new DatabaseSync(':memory:')\n",
    clean: 'export function detect() {\n  return { language: null }\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'Only src/db/** and extension/src/store/** may import node:sqlite',
  },
  {
    what: 'NO_RAW_CHILD_PROCESS_IN_CORE — the core produces plans, only the executor spawns',
    file: 'extension/src/core/planning/gate.ts',
    breaks:
      "import { execFile } from 'node:child_process'\nexport const run = execFile\n",
    clean: 'export function judge() {\n  return { ok: true }\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'only extension/src/core/execution/executor.ts may spawn a process',
  },
  {
    what: 'the headless entry may not import the editor — it is the answer to a caller outside it',
    file: 'extension/src/headless.ts',
    breaks: "import * as vscode from 'vscode'\nexport const answer = vscode\n",
    clean: 'export function main() {\n  return 0\n}\n',
    ruleId: 'no-restricted-imports',
    says: 'answer to a caller outside the editor',
  },
  {
    what: 'the panel does not know the core — the surface and the brain are apart',
    file: 'extension/src/ui/panel.ts',
    breaks:
      "import { plan } from '../core/planning/plan'\nexport const shown = plan\n",
    clean: "export function panel() {\n  return null\n}\n",
    ruleId: 'no-restricted-imports',
    says: 'The panel is a surface',
  },
  {
    what: 'NO_SECOND_PLAN_MAKER — only the factory may build a plan',
    file: 'extension/src/core/run/journey.ts',
    breaks:
      "import { buildScriptedPlan } from '../planning/scripted-planner'\nexport const plan = buildScriptedPlan\n",
    clean:
      "import { type TestPlan } from '../planning/plan'\nexport const plan = undefined as unknown as TestPlan\n",
    ruleId: 'no-restricted-imports',
    says: 'may build a plan',
  },
  {
    what: 'NO_SECOND_PLAN_MAKER — a namespace import cannot slip past it either',
    file: 'extension/src/core/run/journey.ts',
    breaks:
      "import * as maker from '../planning/model-planner'\nexport const plan = maker.modelPlanner\n",
    clean:
      "import { type TestPlan } from '../planning/plan'\nexport const plan = undefined as unknown as TestPlan\n",
    ruleId: 'no-restricted-imports',
    says: 'may build a plan',
  },
]

describe('every extension rule can go red, and stays quiet on clean code', () => {
  for (const testCase of CASES) {
    it(testCase.what, () => {
      const breaking = lint(testCase.breaks, testCase.file)
      const reported = breaking.filter(
        (message) => message.ruleId === testCase.ruleId && message.message.includes(testCase.says),
      )
      expect(
        reported.length,
        `the rule did not fire on ${testCase.file}:\n${JSON.stringify(breaking, null, 2)}`,
      ).toBeGreaterThan(0)

      const clean = lint(testCase.clean, testCase.file)
      const quiet = clean.filter(
        (message) => message.ruleId === testCase.ruleId && message.message.includes(testCase.says),
      )
      expect(
        quiet.length,
        `the rule fired on clean code in ${testCase.file}:\n${JSON.stringify(clean, null, 2)}`,
      ).toBe(0)
    })
  }
})

describe('the narrow blocks do not weaken the broad one', () => {
  it('a core file is still forbidden from importing playwright', () => {
    const messages = lint(
      "import { chromium } from 'playwright'\nexport const browser = chromium\n",
      'extension/src/core/plan.ts',
    )
    expect(messages.some((m) => m.message.includes('does not drive a browser'))).toBe(true)
  })

  it('a ui file is still forbidden from importing playwright', () => {
    const messages = lint(
      "import { chromium } from 'playwright'\nexport const browser = chromium\n",
      'extension/src/ui/panel.ts',
    )
    expect(messages.some((m) => m.message.includes('does not drive a browser'))).toBe(true)
  })

  it('a core file may import vscode — only the core may not', () => {
    const messages = lint(
      "import { commands } from 'vscode'\nexport const run = commands\n",
      'extension/src/ui/panel.ts',
    )
    expect(messages.some((m) => m.message.includes('callable from a hook'))).toBe(false)
  })
})

describe('the exemptions are narrow, and only where they are written down', () => {
  it('the executor may spawn — spawning is its whole job', () => {
    const messages = lint(
      "import { execFile } from 'node:child_process'\nexport const run = execFile\n",
      'extension/src/core/execution/executor.ts',
    )
    expect(messages.some((m) => m.message.includes('may spawn a process'))).toBe(false)
  })

  it('the store may touch the database — it is the store', () => {
    const messages = lint(
      "import { DatabaseSync } from 'node:sqlite'\nexport const db = new DatabaseSync(':memory:')\n",
      'extension/src/store/db.ts',
    )
    expect(messages.some((m) => m.message.includes('may import node:sqlite'))).toBe(false)
  })

  it('the headless entry may not spawn, even though the executor may', () => {
    const messages = lint(
      "import { execFile } from 'node:child_process'\nexport const run = execFile\n",
      'extension/src/headless-cli.ts',
    )
    expect(messages.some((m) => m.message.includes('may spawn a process'))).toBe(true)
  })

  it('the headless entry may not import the editor, and the core rule still holds there', () => {
    const messages = lint(
      "import * as vscode from 'vscode'\nexport const answer = vscode\n",
      'extension/src/core/headless.ts',
    )
    expect(messages.some((m) => m.message.includes('callable from a hook'))).toBe(true)
  })
})

describe('the extension rules do not reach the arena', () => {
  it('an arena file importing vscode is not the extension\'s business', () => {
    const messages = lint(
      "import { commands } from 'vscode'\nexport const run = commands\n",
      'src/domain/thing.ts',
    )
    expect(messages.some((m) => m.message.includes('callable from a hook'))).toBe(false)
  })
})
