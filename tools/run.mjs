#!/usr/bin/env node
/**
 * Run a command with the locally extracted Chromium libraries on the
 * library search path (see docs/DECISIONS.md D-014).
 *
 * This machine has no sudo, so Chromium's missing shared libraries were
 * extracted into ~/.tooling/syslibs rather than installed system-wide.
 * Every process that may launch a browser must go through this wrapper.
 *
 * The wrapper is also where the arena's bind address is decided: a Next server
 * command (`next start` / `next dev`) is given `--hostname 127.0.0.1` unless
 * the caller chose a hostname itself, so the app is not reachable from another
 * machine (D-024). `BOT_BOSS_HOST` moves it.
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
 * The address the arena binds to.
 *
 * The demo store has always bound 127.0.0.1 (D-017). The arena used to bind
 * 0.0.0.0, which on a shared network let any other machine reach it — and
 * reach the store's reset route with it (D-024). Loopback is the default here,
 * so the arena is only reachable from the machine it runs on.
 *
 * `BOT_BOSS_HOST` overrides it for a developer who genuinely needs the app on
 * the network. Nothing in the product depends on that; the tests do not.
 */
export const HOST = process.env.BOT_BOSS_HOST ?? '127.0.0.1'

/**
 * The port the arena listens on.
 *
 * The port is decided here, beside the bind address, and `BOT_BOSS_PORT` moves
 * it:
 *
 *     BOT_BOSS_PORT=3067 npm run build && BOT_BOSS_PORT=3067 npm run start
 *
 * The default is **3066**. It used to be 3000, which this shared machine keeps
 * losing: on 2026-10-26 another user's Next.js dev server was holding
 * 0.0.0.0:3000, and the arena could not start at all. The default moved up to
 * a port nobody in the lab uses, so the arena starts without being told where
 * to go.
 *
 * There is no silent fallback. A port that is not a number is handed to Next
 * as it is, and Next refuses it out loud — the arena binds the port it was
 * told to bind, or it does not start.
 */
export const PORT = process.env.BOT_BOSS_PORT ?? '3066'

/**
 * Is this a Next.js *server* invocation (`next start` / `next dev`)?
 *
 * `next build` runs the same binary but has no `--hostname` option, so the
 * check has to be about the subcommand, not just the binary.
 *
 * @param {string[]} argv  the whole command line, the binary first
 * @returns {boolean}
 */
export function isNextServerCommand(argv) {
  const bin = argv[0] ?? ''
  if (!/(^|\/)next$/.test(bin)) return false
  return argv.slice(1).some((arg) => arg === 'start' || arg === 'dev')
}

/**
 * Add the bind address to a Next.js server command.
 *
 * `argv` is the whole command line — the binary first, then its arguments.
 *
 * The command comes back unchanged when it is not a Next server, or when the
 * caller already chose a hostname — an explicit choice always wins, so a
 * developer can still bind 0.0.0.0 by hand. The array is returned as it came
 * in that case, so the caller can tell "changed" from "unchanged" by identity.
 *
 * @param {string[]} argv
 * @param {string} [host]
 * @returns {string[]}
 */
export function withHostname(argv, host = HOST) {
  if (!isNextServerCommand(argv)) return argv

  const alreadyChosen = argv.some(
    (arg) => arg === '-H' || arg === '--hostname' || arg.startsWith('--hostname='),
  )
  if (alreadyChosen) return argv

  return [...argv, '--hostname', host]
}

/**
 * Add the port to a Next.js server command.
 *
 * The same rule as the hostname: a caller who chose a port keeps it, so the
 * e2e suite (`next start -p 3010`) is left exactly as it was.
 *
 * @param {string[]} argv
 * @param {string} [port]
 * @returns {string[]}
 */
export function withPort(argv, port = PORT) {
  if (!isNextServerCommand(argv)) return argv

  const alreadyChosen = argv.some(
    (arg) => arg === '-p' || arg === '--port' || arg.startsWith('--port='),
  )
  if (alreadyChosen) return argv

  return [...argv, '-p', port]
}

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

  const argv = [command, ...args]
  const bound = withPort(withHostname(argv))
  if (bound !== argv) {
    console.log(`[run] binding the arena to ${HOST}:${PORT}`)
  }

  // The binary stays `command`; only the arguments change.
  const child = spawn(command, bound.slice(1), {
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