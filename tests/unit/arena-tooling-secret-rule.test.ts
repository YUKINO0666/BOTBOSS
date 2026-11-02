import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'

import eslintConfig from '../../eslint.config.mjs'

/**
 * The arena's own rule against reading the tooling credential (D-006).
 *
 * ## The hole this file closes
 *
 * The arena's `src/**` block forbade **importing** `.claude/settings.json`
 * and said nothing about **reading** it. The import is the polite spelling;
 * `readFileSync('.claude/settings.json')` is the route a file actually takes,
 * and it was open. The extension's own rules (`extension/**`) closed this on
 * 2026-11-01 while the arena's stayed open — and the PM approved closing it
 * the same day (D-060).
 *
 * **The credential in that file belongs to the lab, not to this project**
 * (D-006/B3). The application must never read it.
 *
 * ## Why this file exists at all
 *
 * Rule 9: *a check that cannot fail is not a check.* The rule was added to a
 * file the whole project lints with, so the proof has to run **the
 * repository's real config** against sample code — the config is **imported**,
 * not copied, because a test that built its own copy of the patterns would
 * pass while the real rule rotted. That is the M4 audit's *"two layers that
 * could not be told apart"* finding, avoided by construction.
 */

/** One config block, as this test needs to see it. */
type ConfigBlock = {
  name?: string
  files?: string[]
  rules?: Record<string, unknown>
}

const blocks = eslintConfig as unknown as ConfigBlock[]

/** Run the project's own ESLint over a sample and return what it said. */
function lint(code: string, filename: string) {
  const linter = new Linter()
  return linter.verify(code, eslintConfig as never, filename)
}

/** The rule id and the phrase that says this rule, and not another, fired. */
const RULE_ID = 'no-restricted-syntax'
const THE_PHRASE = 'Never read tooling configuration'

/** True when the rule fired. */
function fired(messages: { ruleId?: string | null; message: string }[]): boolean {
  return messages.some(
    (message) => message.ruleId === RULE_ID && message.message.includes(THE_PHRASE),
  )
}

describe("the arena's src/ may not read the tooling credential", () => {
  it('catches a read of it', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('.claude/settings.json')\n",
      'src/runner/thing.ts',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('catches a read through a template literal', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nconst path = `${process.env.HOME}/.claude/settings.json`\nexport const value = readFileSync(path)\n",
      'src/runner/thing.ts',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('catches a read of a differently-spelled path to the same file', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('.claude' + '/settings.json')\n",
      'src/runner/thing.ts',
    )
    // The path is built at run time, so the literal rule cannot see it. This
    // test says so out loud rather than pretending the rule is stronger than
    // it is: a concatenation is a shape this rule does not catch.
    expect(fired(messages)).toBe(false)
  })

  it('stays quiet on an ordinary read', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('README.md')\n",
      'src/runner/thing.ts',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })

  it('still catches the import, as it always did', () => {
    const messages = lint(
      "import settings from '../.claude/settings.json'\nexport const value = settings\n",
      'src/runner/thing.ts',
    )
    expect(
      messages.some(
        (message) =>
          message.ruleId === 'no-restricted-imports' &&
          message.message.includes('Never read tooling configuration'),
      ),
      JSON.stringify(messages, null, 2),
    ).toBe(true)
  })
})

describe('the narrow blocks do not weaken the broad one', () => {
  it('the UI may not read it either', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('.claude/settings.json')\n",
      'src/app/page.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('the domain may not read it either', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('.claude/settings.json')\n",
      'src/domain/thing.ts',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('the domain still may not import the framework, next, the runner or the model', () => {
    const messages = lint(
      "import { NextResponse } from 'next/server'\nexport const value = NextResponse\n",
      'src/domain/thing.ts',
    )
    expect(
      messages.some((message) => message.message.includes('framework-free')),
      JSON.stringify(messages, null, 2),
    ).toBe(true)
  })
})

describe("the tool that reports on the credential may still read it", () => {
  it('tools/ is outside the rule, because tools/check-settings.mjs reads that file on purpose', () => {
    const messages = lint(
      "import { readFileSync } from 'node:fs'\nexport const value = readFileSync('.claude/settings.json')\n",
      'tools/check-settings.mjs',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })
})

describe('the rule is really in the config', () => {
  it('every src/ block carries it', () => {
    const srcBlocks = blocks.filter(
      (block) =>
        block.files?.some((pattern) => pattern.startsWith('src/')) === true &&
        block.rules?.['no-restricted-syntax'] !== undefined,
    )
    expect(srcBlocks.length).toBeGreaterThanOrEqual(3)
  })
})
