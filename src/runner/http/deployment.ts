import { randomBytes } from 'node:crypto'

import { parseBrand, type Brand } from '@/domain/arena/brand'

/**
 * Where the arena is running, and who may come in.
 *
 * ## The two modes
 *
 * - **local** — the arena is one operator's, on one machine, reachable only
 *   from that machine (`127.0.0.1`, D-025). The **machine is the perimeter**:
 *   anybody at the machine is the operator, so no login is asked for, and the
 *   operator is the built-in `local` person.
 * - **room** — the arena is open to people who are not on this machine (D-071,
 *   the PM's answer **C2**). Now the **machine is not the perimeter**, so a
 *   login is asked for, and the identity is a **signed session**.
 *
 * The mode is not a guess: it is **set**. `BOT_BOSS_ROOM=1` opens the room, and
 * nothing else does.
 *
 * ## What the room refuses to start without
 *
 * A session is signed with a key from the environment (`BOT_BOSS_SESSION_SECRET`).
 * In **room** mode that key is **required**: without it the deployment is
 * **refused**, because a room whose sessions are signed with a key anybody can
 * guess is not a room — it is a form that anyone can fill in.
 *
 * In **local** mode the key may be absent, and one is **generated at boot**.
 * That is honest: the key lives in this process's memory and dies with it, so
 * the sessions do not survive a restart. On loopback, where the machine is the
 * perimeter, that costs nothing.
 *
 * ## The bind address is never `0.0.0.0`
 *
 * D-025 said the arena binds `127.0.0.1` because the machine is shared. D-071
 * **amended** it: the bind address is now a setting, so the room can be opened
 * on **one named address** — but never on **all** of them. A configuration that
 * asks for `0.0.0.0` is **refused**, loudly, rather than quietly obeyed.
 */

/** How the arena is being run. */
export type DeploymentMode = 'local' | 'room'

/** Everything the arena needs to know about its own deployment. */
export type Deployment = {
  /** Which of the two modes this is. */
  mode: DeploymentMode
  /** The address the arena binds to. Never `0.0.0.0`, never `::`. */
  bindHost: string
  /** The room's public origin, when there is one. */
  origin: string | null
  /** The session signing key. Never leaves the server. */
  secret: string
  /** How long a session lasts, in milliseconds. */
  ttlMs: number
  /**
   * The room's own identity (M11-T3 — the limited white-label).
   *
   * **The deployment's** ✅ — the name the room shows ✅ and the accent it
   * wears ✅. **Never the target's** ✅ (D-085 ✅): the shop's own words ✅
   * and the words a finding is read through ✅ are the shop's ✅ ✅.
   */
  brand: Brand
}

/** The deployment is wrong, and the arena must not start on it. */
export class DeploymentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DeploymentError'
  }
}

/** The default bind address. Loopback, unless the room says otherwise. */
export const DEFAULT_BIND_HOST = '127.0.0.1'

/** How long a session lasts by default: a working day at a committee. */
export const DEFAULT_SESSION_TTL_HOURS = 12

/** The key a local deployment generates when the environment has none. */
const GENERATED_SECRET_BYTES = 32

/**
 * Read the deployment from an environment.
 *
 * Pure, so the rules are testable without starting a server — and so the
 * **refusals** are testable too, which is the part that matters.
 */
export function readDeployment(env: Record<string, string | undefined>): Deployment {
  const mode: DeploymentMode = env.BOT_BOSS_ROOM === '1' ? 'room' : 'local'

  const bindHost = (env.BOT_BOSS_BIND_HOST ?? DEFAULT_BIND_HOST).trim()
  if (bindHost.length === 0) {
    throw new DeploymentError('BOT_BOSS_BIND_HOST cannot be empty')
  }
  if (bindHost === '0.0.0.0' || bindHost === '::' || bindHost === '[::]') {
    throw new DeploymentError(
      `the arena cannot bind ${bindHost}: the room binds one named address, never all of them (D-025, D-071)`,
    )
  }

  const origin = readOrigin(env.BOT_BOSS_PUBLIC_ORIGIN)

  const configured = env.BOT_BOSS_SESSION_SECRET?.trim()
  if (mode === 'room' && (configured === undefined || configured.length === 0)) {
    throw new DeploymentError(
      'the room is open but BOT_BOSS_SESSION_SECRET is not set: a room whose sessions are signed with a guessable key is not a room',
    )
  }
  const secret = configured !== undefined && configured.length > 0 ? configured : localSecret()

  // **The room's own identity** ✅ (M11-T3 ✅) — read here ✅, with the rest
  // of the deployment ✅, and **refused here** ✅: a configuration the room
  // cannot honour is a configuration the room must not start with ✅ ✅ (the
  // same rule as the bind address ✅ ✅, D-025 ✅ ✅).
  const brand = parseBrand(env)
  if (!brand.ok) {
    throw new DeploymentError(brand.reason)
  }

  return {
    mode,
    bindHost,
    origin,
    secret,
    ttlMs: readTtl(env.BOT_BOSS_SESSION_TTL_HOURS),
    brand: brand.brand,
  }
}

/**
 * The public origin, if there is one.
 *
 * It must be an absolute URL. A half-written origin is worse than none: the
 * origin check would compare against nonsense and refuse everything.
 */
function readOrigin(raw: string | undefined): string | null {
  if (raw === undefined) return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new DeploymentError(`BOT_BOSS_PUBLIC_ORIGIN is not a URL: "${trimmed}"`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new DeploymentError(`BOT_BOSS_PUBLIC_ORIGIN must be http or https: "${trimmed}"`)
  }

  return parsed.origin
}

/** The session's lifetime, in milliseconds. */
function readTtl(raw: string | undefined): number {
  if (raw === undefined || raw.trim().length === 0) {
    return DEFAULT_SESSION_TTL_HOURS * 60 * 60 * 1000
  }
  const hours = Number(raw)
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new DeploymentError(`BOT_BOSS_SESSION_TTL_HOURS is not a number of hours: "${raw}"`)
  }
  return hours * 60 * 60 * 1000
}

/**
 * The key a local deployment generates when the environment has none.
 *
 * It is **per process** and it is **not stored**: the sessions it signs do not
 * survive a restart. That is the honest behaviour for a machine that is the
 * perimeter, and it is why a room must bring its own key.
 */
function localSecret(): string {
  return randomBytes(GENERATED_SECRET_BYTES).toString('hex')
}

/**
 * The deployment, for this process.
 *
 * Read once and kept, so that the key does not change under a request — a key
 * that changed between two requests would sign a cookie one way and read it
 * another.
 */
const DEPLOYMENT_KEY = '__botBossArenaDeployment'

/** The deployment this process is running under. */
export function deployment(): Deployment {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[DEPLOYMENT_KEY]
  if (existing !== undefined) return existing as Deployment

  const read = readDeployment(process.env)
  holder[DEPLOYMENT_KEY] = read
  return read
}

/** Forget the deployment. For tests. */
export function resetDeployment(): void {
  const holder = globalThis as Record<string, unknown>
  delete holder[DEPLOYMENT_KEY]
}

/**
 * Is this request arriving over a secure transport?
 *
 * The cookie's `Secure` flag is set from this, so a session never travels in
 * the clear — and the room's own origin counts, because a TLS-terminating
 * proxy in front of the arena is the normal shape of a public deployment and
 * the request the arena sees is plain HTTP.
 */
export function isSecureRequest(request: Request, config: Deployment = deployment()): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')
  if (forwarded !== null && forwarded.toLowerCase().includes('https')) return true
  if (request.url.startsWith('https://')) return true
  return config.origin !== null && config.origin.startsWith('https://')
}
