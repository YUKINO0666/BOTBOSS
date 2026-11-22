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
 * the network. `BOT_BOSS_BIND_HOST` is the name D-071 gives the room's
 * setting and takes precedence over it. Nothing in the product depends on
 * either; the tests do not.
 *
 * **The address is a setting, but the wildcard is not** (D-071 §5): the room
 * binds *one named address*, never `0.0.0.0`. `assertBindHost` refuses the
 * wildcard before anything is started.
 */
export const HOST =
  process.env.BOT_BOSS_BIND_HOST ?? process.env.BOT_BOSS_HOST ?? '127.0.0.1'

/**
 * The addresses the arena may **not** bind.
 *
 * `0.0.0.0` and `::` mean *every* interface: the arena would answer on the
 * public internet and on the lab's LAN, whatever the operator meant. A room
 * wants one address it can put in a DNS record and a firewall rule; a wildcard
 * is not an address, it is the absence of one.
 */
export const REFUSED_BIND_HOSTS = ['0.0.0.0', '::', '[::]', '0:0:0:0:0:0:0:0']

/**
 * Is this address one the arena may bind?
 *
 * @param {string} host
 * @returns {string | null} the reason it may not, or null when it may.
 */
export function refusedBindHostReason(host) {
  const trimmed = host.trim()
  if (trimmed.length === 0) return 'the bind address is empty'
  if (REFUSED_BIND_HOSTS.includes(trimmed)) {
    return `the arena binds one named address, never ${trimmed}`
  }
  return null
}

/**
 * Is this a room?
 *
 * The room is the arena opened to the internet (D-071). It is chosen **once**,
 * from the environment, and never guessed at runtime.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {boolean}
 */
export function isRoom(env = process.env) {
  return env.BOT_BOSS_ROOM === '1'
}

/**
 * Does this environment open the room without a key?
 *
 * A room without a session secret is a room whose cookies anybody can forge,
 * so the arena **refuses to start** rather than open a door with no lock
 * (D-071 §5). The check is here as well as in the application: the wrapper
 * speaks first, and a refusal at the command line is easier to act on than a
 * refusal in a log.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | null} the reason it may not start, or null when it may.
 */
export function refusedRoomReason(env = process.env) {
  if (!isRoom(env)) return null
  const secret = env.BOT_BOSS_SESSION_SECRET
  if (secret === undefined || secret.trim().length === 0) {
    return 'the room needs BOT_BOSS_SESSION_SECRET — a room without a key is a door with no lock'
  }
  return null
}

/**
 * The accents the room wears (M11-T3).
 *
 * **A copy** ✅ ⚠️ ✅ — the list itself lives in `src/domain/arena/brand.ts` ✅ ✅,
 * which is TypeScript ✅ ✅ and cannot be imported here ✅ ✅ — so a **test**
 * holds the two together ✅ ✅ (the house's rule ✅ ✅: two lists, one test
 * ✅ ✅) ✅ ✅ ✅.
 */
export const BRAND_ACCENTS = ['cyan', 'amber', 'violet', 'rose']

/**
 * How long the room's own name may be.
 *
 * **A copy** ✅ ⚠️ ✅ — of `MAX_BRAND_NAME_CHARS` ✅ ✅, held to the source by
 * the same test ✅ ✅ ✅.
 */
export const MAX_BRAND_NAME_CHARS = 60

/**
 * Does this environment open the room with an identity it cannot wear?
 *
 * **The accent is a name from a closed set** ✅ ✅ (M11-T3 ✅ ✅) — never a
 * colour a person wrote ✅ ✅ — and a name that is too long ✅ ✅ is a
 * paragraph where a label belongs ✅ ✅ ✅.
 *
 * The refusal is here as well as in the application ✅ ✅ — the wrapper
 * speaks first ✅ ✅, and a refusal at the command line is easier to act on
 * than a refusal in a log ✅ ✅ ✅.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | null} the reason it may not start, or null when it may.
 */
export function refusedBrandReason(env = process.env) {
  const accent = env.BOT_BOSS_ARENA_ACCENT?.trim().toLowerCase() ?? ''
  if (accent !== '' && !BRAND_ACCENTS.includes(accent)) {
    return `the accent "${accent}" is not one this room wears — the accents are ${BRAND_ACCENTS.join(', ')}`
  }

  for (const key of ['BOT_BOSS_ARENA_NAME', 'BOT_BOSS_ARENA_NAME_TH']) {
    const name = env[key]?.trim() ?? ''
    if (name.length > MAX_BRAND_NAME_CHARS) {
      return `the arena's name is ${name.length} characters long, and a name may be at most ${MAX_BRAND_NAME_CHARS}`
    }
  }

  return null
}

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
 * developer can bind a named address by hand. The array is returned as it came
 * in that case, so the caller can tell "changed" from "unchanged" by identity.
 *
 * The explicit choice is **not** a way around the wildcard: `effectiveBindHost`
 * finds it, and `refusedBindHostReason` refuses it whatever way it was given.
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
 * The address the arena will actually bind.
 *
 * It is the one the caller typed on the command line when they typed one, and
 * the one from the environment otherwise. Both are looked at, because the
 * refusal has to hold whichever way the address was given.
 *
 * @param {string[]} argv  the whole command line, the binary first
 * @param {string} [host]  the address from the environment
 * @returns {string}
 */
export function effectiveBindHost(argv, host = HOST) {
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '-H' || arg === '--hostname') {
      return argv[index + 1] ?? ''
    }
    if (arg !== undefined && arg.startsWith('--hostname=')) {
      return arg.slice('--hostname='.length)
    }
  }
  return host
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

  // The two refusals (D-071 §5) happen **before** anything is spawned, and
  // only for the arena itself: the browser libraries, the doctor and the demo
  // store are not the arena and do not open a door.
  if (isNextServerCommand(argv)) {
    const refusedHost = refusedBindHostReason(effectiveBindHost(argv))
    if (refusedHost !== null) {
      console.error(`[run] refusing to start the arena: ${refusedHost}`)
      console.error('[run] name one address instead — for example 127.0.0.1')
      process.exit(2)
    }

    const refusedRoom = refusedRoomReason(process.env)
    if (refusedRoom !== null) {
      console.error(`[run] refusing to start the arena: ${refusedRoom}`)
      process.exit(2)
    }

    const refusedBrand = refusedBrandReason(process.env)
    if (refusedBrand !== null) {
      console.error(`[run] refusing to start the arena: ${refusedBrand}`)
      process.exit(2)
    }
  }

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