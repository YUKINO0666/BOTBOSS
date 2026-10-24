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

import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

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
