#!/usr/bin/env node
/**
 * Check the shape of `.claude/settings.json` without reading its values.
 *
 * This exists for one workflow: the credential rotation in B3. The PM edits
 * that file by hand — replacing a token — and a typo in the JSON breaks
 * Claude Code in a way whose message does not say "your JSON is malformed".
 * This tool answers the question that matters ("is the file still valid, and
 * does it still have the keys it needs?") and **never prints a value**.
 *
 * It reports key names, value types and lengths. That is enough to spot a
 * truncated token, a missing key or a broken JSON, and not enough to leak
 * one.
 *
 *   node tools/check-settings.mjs              # the default path
 *   node tools/check-settings.mjs other.json   # some other file
 *
 * Exit code 0 when the file is sound, 1 when it is not.
 */

import { readFileSync, realpathSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** The keys the tooling configuration is expected to carry. */
const EXPECTED_ENV_KEYS = ['ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_MODEL']

/**
 * Inspect a settings file's text.
 *
 * Pure: it takes the text and returns a report, so it can be tested without a
 * file and without a credential. **Nothing in the returned report is derived
 * from a secret's content** — only its length.
 *
 * @param {string} text the file's contents
 * @returns {{
 *   ok: boolean,
 *   error?: string,
 *   envKeys: string[],
 *   missingKeys: string[],
 *   token: { present: boolean; length: number } | null,
 *   baseUrlHost: string | null,
 *   model: { present: boolean; length: number } | null,
 * }}
 */
export function inspectSettings(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return {
      ok: false,
      error: `the file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      envKeys: [],
      missingKeys: [...EXPECTED_ENV_KEYS],
      token: null,
      baseUrlHost: null,
      model: null,
    }
  }

  const env = parsed.env ?? {}
  const envKeys = Object.keys(env)

  const tokenValue = env.ANTHROPIC_AUTH_TOKEN
  const token =
    typeof tokenValue === 'string'
      ? { present: true, length: tokenValue.length }
      : { present: false, length: 0 }

  const modelValue = env.ANTHROPIC_MODEL
  const model =
    typeof modelValue === 'string'
      ? { present: true, length: modelValue.length }
      : { present: false, length: 0 }

  // The host only — the path of a gateway URL can carry a key of its own.
  let baseUrlHost = null
  if (typeof env.ANTHROPIC_BASE_URL === 'string') {
    try {
      baseUrlHost = new URL(env.ANTHROPIC_BASE_URL).host
    } catch {
      baseUrlHost = null
    }
  }

  const missingKeys = EXPECTED_ENV_KEYS.filter((key) => !(key in env))

  return {
    ok: missingKeys.length === 0 && token.present,
    envKeys,
    missingKeys,
    token,
    baseUrlHost,
    model,
  }
}

/**
 * Is the file excluded from git?
 *
 * @param {string} path the file to ask about
 * @returns {boolean}
 */
function isGitIgnored(path) {
  try {
    execFileSync('git', ['check-ignore', '-q', path], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/**
 * Is this file the program the user ran?
 *
 * The checker is **imported** by a unit test, and the test wants the pure part
 * of it — `inspectSettings` — and nothing else. Without this guard, importing
 * the module runs the command line with it: the command reads
 * `.claude/settings.json`, which is deliberately **not** in the repository (it
 * holds a credential, D-006/B3, so it is gitignored), so on a fresh clone the
 * file is missing, the command prints a failure and calls `process.exit(1)` —
 * and the whole test file dies before a single test has run.
 *
 * That is what a clean checkout is for: it found this on 2026-10-29, and the
 * working tree could not have, because there the settings file happens to be
 * present and the mistake stays quiet.
 *
 * `realpathSync` on both sides so a symlinked path, or a relative one, still
 * counts as "the same file".
 *
 * @returns {boolean}
 */
function isEntryPoint() {
  const entry = process.argv[1]
  if (entry === undefined) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

/**
 * The command line: read the file, print its shape, and say whether it is sound.
 *
 * It prints **shapes, never values** — the same promise `inspectSettings`
 * makes, and the reason the report is safe to show a person.
 */
function runCli() {
  const target = process.argv[2] ?? '.claude/settings.json'

  let text
  try {
    text = readFileSync(target, 'utf8')
  } catch (error) {
    console.log(`✗ ${target} could not be read: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }

  const report = inspectSettings(text)

  console.log(`${target}`)
  console.log(`  valid JSON        : ${report.error === undefined ? 'yes' : 'no'}`)
  if (report.error) console.log(`  ${report.error}`)

  console.log(`  env keys          : ${report.envKeys.length === 0 ? '(none)' : report.envKeys.join(', ')}`)
  console.log(`  token present     : ${report.token?.present ? `yes (${report.token.length} characters)` : 'no'}`)
  console.log(`  base url host     : ${report.baseUrlHost ?? '(not set or not a URL)'}`)
  console.log(`  model             : ${report.model?.present ? `set (${report.model.length} characters)` : 'not set'}`)
  console.log(`  missing keys      : ${report.missingKeys.length === 0 ? 'none' : report.missingKeys.join(', ')}`)
  console.log(`  excluded from git : ${isGitIgnored(target) ? 'yes' : 'NO — fix .gitignore before committing'}`)

  if (!report.ok) {
    console.log('\n✗ the file is not ready. The values above are shapes, not contents.')
    process.exit(1)
  }

  console.log('\n✓ the file is well formed. No value was printed.')
}

if (isEntryPoint()) {
  runCli()
}
