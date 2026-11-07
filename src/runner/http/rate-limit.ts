/**
 * A rate limiter for the room's front door.
 *
 * ## Why it exists
 *
 * The sign-in route is the only route a stranger can reach, and it is the one
 * route where guessing is cheap: a name and a password, tried again and again.
 * On loopback that never mattered — the machine was the perimeter. On the open
 * internet (D-071, the PM's answer **C2**) it matters a great deal, so the
 * route asks this before it hashes anything.
 *
 * ## It counts **failures**, not attempts
 *
 * A legitimate person who signs in twelve times in a morning is not an
 * attacker. So the counter moves only when an attempt **failed**, and the
 * check happens **before** the work: a request that is over the limit is
 * refused without the password ever being hashed, which is the expensive part
 * and the part an attacker wants.
 *
 * A successful attempt does not clear the count — a run of failures followed by
 * a success is still a run of failures, and letting it reset the window would
 * turn the limiter into something that can be walked through one success at a
 * time.
 *
 * ## Where the count lives
 *
 * In this process's memory, on `globalThis` — so a **module reload in
 * development does not reset it**. A limiter that a reload clears is a limiter
 * that a flood can walk through one edit at a time. The arena is a
 * single-process application (the SQLite store is single-process too), so an
 * in-process counter is the whole of it; the day the arena runs on more than
 * one process, this is the thing that has to move into shared storage, and it
 * says so here rather than pretending otherwise.
 */

/** What the limiter decided. */
export type RateLimitVerdict =
  | { ok: true; failures: number }
  | { ok: false; retryAfterSeconds: number }

/** One window of failures for one key. */
type Window = {
  /** When the window opened. */
  startedAt: number
  /** How many failures the window has counted. */
  count: number
  /** How long the window lasts. */
  windowMs: number
}

/** The windows, kept between module reloads. */
const LIMITS_KEY = '__botBossArenaRateLimits'

/** The failures, for this process. */
function windows(): Map<string, Window> {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[LIMITS_KEY]
  if (existing instanceof Map) return existing

  const fresh = new Map<string, Window>()
  holder[LIMITS_KEY] = fresh
  return fresh
}

/**
 * May this key try again?
 *
 * The window is **fixed**: it opens with the first failure and lasts
 * `windowMs` from there — the window the failures were recorded under, so the
 * counting and the checking can never disagree. Past the limit the answer is
 * no, and it stays no until the window ends.
 */
export function checkRateLimit(key: string, limit: number, now: number = Date.now()): RateLimitVerdict {
  const current = windows().get(key)
  if (current === undefined || now - current.startedAt >= current.windowMs) {
    return { ok: true, failures: 0 }
  }

  if (current.count >= limit) {
    const retryAfterMs = current.windowMs - (now - current.startedAt)
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)) }
  }

  return { ok: true, failures: current.count }
}

/**
 * Record a failure.
 *
 * The first failure **opens** the window, so a key that has never failed has
 * no window and cannot be "over the limit".
 */
export function recordFailure(key: string, windowMs: number, now: number = Date.now()): number {
  return recordAttempt(key, windowMs, now)
}

/**
 * Record an **attempt**, not a failure.
 *
 * The limiter counts failures so that a person who signs in twelve times in a
 * morning is not treated as an attacker. Some doors need the opposite: the
 * **shop's** sign-in, reached through the arena's proxy (D-071 §4, M8-T4), is
 * a guess surface — a person who is guessing does not fail cleanly, they try
 * again. The proxy does not read the shop's answer (a refused sign-in is a
 * redirect, and reading it would mean parsing the shop's wording to decide
 * whether it was a failure), so there every attempt counts.
 *
 * The window is the same one: it opens with the first attempt and lasts
 * `windowMs` from there.
 */
export function recordAttempt(key: string, windowMs: number, now: number = Date.now()): number {
  const all = windows()
  const current = all.get(key)

  if (current === undefined || now - current.startedAt >= current.windowMs) {
    all.set(key, { startedAt: now, count: 1, windowMs })
    return 1
  }

  current.count += 1
  return current.count
}

/** Forget every count. For tests. */
export function resetRateLimits(): void {
  windows().clear()
}
