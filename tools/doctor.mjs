#!/usr/bin/env node
/**
 * Environment preflight for BOT BOSS ARENA.
 *
 * Exists because this project's two historical blockers — a volume at 100%
 * and a Chromium that could not launch — both surfaced as confusing errors
 * deep inside `npm install` or a Playwright launch. This turns them into one
 * fast command with a specific remedy for each failure.
 *
 * Usage:   npm run doctor
 * Exit:    0 when the environment can build and run tests, 1 otherwise.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, statfsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

import { browserEnv, FONTS_CONF } from './run.mjs'

const MIN_FREE = 1.5 * 1024 ** 3
const RECOMMENDED_FREE = 3 * 1024 ** 3

/**
 * @typedef {'pass'|'warn'|'fail'} Level
 * @typedef {{level: Level, name: string, detail: string, remedy?: string, note?: string}} Check
 */

/** @type {Check[]} */
const checks = []

/**
 * @param {string} name
 * @param {string} detail
 * @param {string} [note]
 */
function ok(name, detail, note) {
  checks.push({ level: note ? 'warn' : 'pass', name, detail, note })
}

/**
 * @param {string} name
 * @param {string} detail
 * @param {string} [remedy]
 */
function fail(name, detail, remedy) {
  checks.push({ level: 'fail', name, detail, remedy })
}

/** Library prefix extracted from Ubuntu .deb packages (DECISIONS.md D-014). */
const libDir =
  process.env.BOT_BOSS_LIB_DIR ??
  join(homedir(), '.tooling', 'syslibs', 'usr', 'lib', 'x86_64-linux-gnu')

const hasLibs = existsSync(libDir)

// ---------------------------------------------------------------- Node version
{
  const major = Number(process.versions.node.split('.')[0])
  if (major >= 22) {
    ok('Node.js version', process.version)
  } else {
    fail(
      'Node.js version',
      process.version,
      'Requires Node 22 or newer — the persistence layer uses the built-in node:sqlite module.',
    )
  }
}

// ------------------------------------------------------------------ Disk space
{
  let free = null
  try {
    const stats = statfsSync(process.cwd())
    free = stats.bavail * stats.bsize
  } catch {
    // statfs unavailable on this platform; skip rather than fail the run.
  }

  if (free === null) {
    ok('Free disk space', 'unknown')
  } else {
    const gb = `${(free / 1024 ** 3).toFixed(2)} GB free`
    if (free < MIN_FREE) {
      fail(
        'Free disk space',
        gb,
        'Not enough room to build or test. Try: npm cache clean --force, and prune unused ' +
          'VS Code Server versions under ~/.vscode-server/cli/servers.',
      )
    } else if (free < RECOMMENDED_FREE) {
      ok('Free disk space', gb, 'Workable but tight. This volume is shared with other users — monitor it.')
    } else {
      ok('Free disk space', gb)
    }
  }
}

// ------------------------------------------------- Extracted Chromium libraries
if (hasLibs) {
  ok('Chromium libraries', libDir)
} else {
  fail(
    'Chromium libraries',
    'not found',
    'This machine has no sudo, so Chromium libraries are extracted to ~/.tooling/syslibs ' +
      '(DECISIONS.md D-014). Re-create them with: bash tools/setup-browser-libs.sh',
  )
}

// ------------------------------------------------------------- Browser binaries
{
  const cacheDir = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), '.cache', 'ms-playwright')
  const chromium = join(cacheDir, 'chromium-1248', 'chrome-linux64', 'chrome')
  if (existsSync(chromium)) {
    ok('Playwright browsers', 'chromium-1248')
  } else {
    fail('Playwright browsers', 'not found', 'Run: npx playwright install chromium  (needs ~170 MB free)')
  }
}

// -------------------------------------------------------- Real browser launch
{
  let detail = 'Chromium launched'
  let failed = false

  try {
    execFileSync(process.execPath, ['tools/browser-check.mjs'], {
      stdio: 'pipe',
      timeout: 60_000,
      env: { ...process.env, ...browserEnv() },
    })
  } catch (error) {
    failed = true
    const io = /** @type {{stdout?: string, stderr?: string}} */ (
      /** @type {unknown} */ (error)
    )
    const output = `${io.stdout ?? ''}${io.stderr ?? ''}`.trim().split('\n')
    detail = output.at(-1) ?? 'launch failed'
  }

  if (failed) {
    fail('Browser launch', detail, 'Re-run tools/setup-browser-libs.sh, then npm run doctor.')
  } else {
    ok('Browser launch', detail)
  }
}

// -------------------------------------------------------------- Font config
{
  const configured = Boolean(process.env.FONTCONFIG_FILE) || existsSync(FONTS_CONF)
  if (configured) {
    ok('Font configuration', process.env.FONTCONFIG_FILE ?? FONTS_CONF)
  } else {
    fail(
      'Font configuration',
      'not configured',
      'This machine has no usable fontconfig, so every glyph lays out at zero ' +
        'height: pages look blank, screenshots are empty, and visibility ' +
        'assertions fail silently. Run: bash tools/setup-browser-libs.sh',
    )
  }
}

// -------------------------------------------------------------- Dependencies
if (existsSync(join(process.cwd(), 'node_modules'))) {
  ok('Dependencies', 'node_modules present')
} else {
  fail('Dependencies', 'missing', 'Run: npm ci')
}

// ------------------------------------------------------------------- Report
const ICON = { pass: '[32m✓[0m', warn: '[33m![0m', fail: '[31m✗[0m' }
const LABEL = { pass: '[32mPASS[0m', warn: '[33mWARN[0m', fail: '[31mFAIL[0m' }

for (const check of checks) {
  console.log(`${ICON[check.level]} ${LABEL[check.level]}  ${check.name.padEnd(22)} ${check.detail}`)
  if (check.remedy) console.log(`         → ${check.remedy}`)
  if (check.note) console.log(`         → ${check.note}`)
}

const failed = checks.filter((c) => c.level === 'fail').length
const warned = checks.filter((c) => c.level === 'warn').length

console.log('')
if (failed > 0) {
  console.log(`[31m✗ ${failed} check(s) failed[0m — the environment cannot build or run tests yet.`)
  process.exit(1)
}
if (warned > 0) {
  console.log(`[33m! Environment ready[0m — ${warned} warning(s) above.`)
} else {
  console.log('[32m✓ Environment ready[0m')
}