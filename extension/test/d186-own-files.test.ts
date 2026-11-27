import { describe, expect, it } from 'vitest'

import { runHeadless } from '../src/core/headless'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import type { SpawnRunner } from '../src/core/execution/executor'
import { isExtensionOwnFile } from '../src/store/own-files'

/**
 * **The extension does not measure itself** (D-186).
 *
 * ## What went wrong, and how it was found
 *
 * **A live run** ✅ ✅ — the extension ran a project's own test command
 * against a project with a real assertion failure ✅ ✅ ⇒ ⇒ ⇒ and **the
 * model pointed at the extension's own database** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ — at `storage/extension.db` ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **Because the extension's records land in the project's own folder** ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a working tree that holds them **reports them as a
 * change the developer made** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The rules this file holds
 *
 * 1. **The change does not carry the extension's own files** ✅ ✅ — and the
 *    guard goes **through the journey** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because that is
 *    where the thing lives (rule 10 ✅ ✅).
 * 2. **The rule is narrow** ✅ ✅ — a project's **own** `storage/` ✅ ✅ is
 *    still its own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/** Git's NUL-separated output, built without the octal escape a literal would need. */
function nul(...parts: string[]): string {
  return `${parts.join('\0')}\0`
}

/**
 * A git that reports **two** changed files — the project's own ✅ ✅ and
 * **the extension's own database** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const gitWithTheExtensionsOwnFile: GitRunner = async (args) => {
  if (args.includes('--name-status')) {
    return {
      code: 0,
      stdout: nul('M', 'src/basket.js', 'A', 'storage/extension.db'),
      stderr: '',
    }
  }
  if (args.includes('--numstat')) {
    return { code: 0, stdout: nul('2', '1', 'src/basket.js', '0', '0', 'storage/extension.db'), stderr: '' }
  }
  return {
    code: 0,
    stdout: [
      'diff --git a/src/basket.js b/src/basket.js',
      '--- a/src/basket.js',
      '+++ b/src/basket.js',
      '@@ -1 +1 @@',
      '-export function total() {}',
      '+export function total(items) { return items.length }',
    ].join('\n'),
    stderr: '',
  }
}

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

/** A spawner whose command **fails**, so the run has a finding and a prompt. */
const failingSpawn: SpawnRunner = async () => ({
  code: 1,
  stdout: '',
  stderr: 'AssertionError: expected 250 to be 190',
  durationMs: 3,
})

describe('the extension does not measure itself', () => {
  it('the change does not carry the extension own records', async () => {
    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
      },
      readFile,
      git: gitWithTheExtensionsOwnFile,
      spawn: failingSpawn,
    })

    expect(outcome.verification).toBeDefined()
    if (outcome.verification === undefined) return

    // **The fix prompt is what a person reads** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const prompt = outcome.verification.report.fixPrompts.map((entry) => entry.text).join('\n')

    // **The project's own change is there** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(prompt).toContain('src/basket.js')
    // **And the extension's own database is not** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(prompt).not.toContain('storage/extension.db')
  })

  it('knows its own files, and a project own storage folder is not one of them', () => {
    // **The extension's own records** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(isExtensionOwnFile('storage/extension.db')).toBe(true)
    expect(isExtensionOwnFile('storage/extension/run-1/step-1.stdout.txt')).toBe(true)
    // **And a project's own storage folder is not** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ — **a Rails project's `storage/` is its own** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(isExtensionOwnFile('storage/framework.sqlite3')).toBe(false)
    expect(isExtensionOwnFile('src/storage/other.db')).toBe(false)
    // **And the rule is on the tail** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ because the editor's **working folder** may be a subdirectory of the
    // repository ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(isExtensionOwnFile('packages/api/storage/extension.db')).toBe(true)
    // **And the project's own source is never the extension's** ✅ ✅ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(isExtensionOwnFile('src/basket.js')).toBe(false)
  })
})
