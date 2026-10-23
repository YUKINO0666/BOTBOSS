#!/usr/bin/env node
/**
 * Run a command with the locally extracted Chromium libraries on the
 * library search path (see docs/DECISIONS.md D-014).
 *
 * This machine has no sudo, so Chromium's missing shared libraries were
 * extracted into ~/.tooling/syslibs rather than installed system-wide.
 * Every process that may launch a browser must go through this wrapper.
 *
 * Usage: node tools/run.mjs <command> [...args]
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const LIB_DIR =
  process.env.BOT_BOSS_LIB_DIR ?? join(homedir(), '.tooling', 'syslibs', 'usr', 'lib', 'x86_64-linux-gnu')

/**
 * fontconfig override for the extracted fonts.
 * Without it this machine renders every glyph at zero height — pages look
 * blank and every visibility-based assertion fails.
 */
export const FONTS_CONF =
  process.env.BOT_BOSS_FONTS_CONF ?? join(homedir(), '.tooling', 'fonts.conf')

/**
 * Builds the environment overrides this machine needs to run a browser.
 * @returns a partial env to merge over process.env.
 */
export function browserEnv(env = process.env) {
  const overrides = {}

  if (existsSync(LIB_DIR)) {
    overrides.LD_LIBRARY_PATH = env.LD_LIBRARY_PATH
      ? `${LIB_DIR}${delimiter}${env.LD_LIBRARY_PATH}`
      : LIB_DIR
  }

  if (existsSync(FONTS_CONF) && !env.FONTCONFIG_FILE) {
    overrides.FONTCONFIG_FILE = FONTS_CONF
  }

  return overrides
}

// Only spawn when executed directly. Importing this module for its helpers
// (tools/doctor.mjs does) must not launch anything.
const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  const [, , command, ...args] = process.argv

  if (!command) {
    console.error('Usage: node tools/run.mjs <command> [...args]')
    process.exit(2)
  }

  const child = spawn(command, args, {
    stdio: 'inherit',
    env: { ...process.env, ...browserEnv() },
  })

  child.on('error', (error) => {
    console.error(`[run] failed to start "${command}":`, error.message)
    process.exit(1)
  })

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }
    process.exit(code ?? 0)
  })
}