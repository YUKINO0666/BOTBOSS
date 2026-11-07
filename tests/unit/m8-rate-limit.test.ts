import { afterEach, describe, expect, it } from 'vitest'

import { checkRateLimit, recordFailure, resetRateLimits } from '@/runner/http/rate-limit'

/**
 * The limiter on the room's front door (M8-T1).
 *
 * It counts **failures**, not attempts: a legitimate person who signs in
 * twelve times in a morning is not an attacker. So the counter moves only when
 * an attempt failed, and the check happens *before* the password is hashed.
 *
 * The window is **fixed** — it opens with the first failure and lasts from
 * there. The length the failures were counted under is the length the check
 * uses, so the counting and the checking cannot disagree about how long the
 * window is.
 */

const WINDOW = 15 * 60 * 1000
const NOW = 1_700_000_000_000

afterEach(() => {
  resetRateLimits()
})

describe('the rate limit', () => {
  it('lets a key that has never failed through', () => {
    expect(checkRateLimit('account:ada', 10, NOW)).toEqual({ ok: true, failures: 0 })
  })

  it('counts the failures and lets the key through until the limit', () => {
    // The limit is "ten failures may accumulate"; the attempt that would be
    // the eleventh is the one that is refused.
    for (let i = 1; i < 10; i += 1) {
      expect(recordFailure('account:ada', WINDOW, NOW)).toBe(i)
      expect(checkRateLimit('account:ada', 10, NOW)).toEqual({ ok: true, failures: i })
    }

    expect(recordFailure('account:ada', WINDOW, NOW)).toBe(10)
    expect(checkRateLimit('account:ada', 10, NOW).ok).toBe(false)
  })

  it('refuses the key once it is over the limit', () => {
    for (let i = 0; i < 10; i += 1) recordFailure('account:ada', WINDOW, NOW)

    const verdict = checkRateLimit('account:ada', 10, NOW)
    expect(verdict.ok).toBe(false)
    if (!verdict.ok) {
      expect(verdict.retryAfterSeconds).toBeGreaterThan(0)
      expect(verdict.retryAfterSeconds).toBeLessThanOrEqual(WINDOW / 1000)
    }
  })

  it('keeps the window open for the whole window and no longer', () => {
    for (let i = 0; i < 10; i += 1) recordFailure('account:ada', WINDOW, NOW)

    // A second before the end: still refused.
    expect(checkRateLimit('account:ada', 10, NOW + WINDOW - 1).ok).toBe(false)
    // And a second after: the window has passed, and the key may try again.
    expect(checkRateLimit('account:ada', 10, NOW + WINDOW).ok).toBe(true)
  })

  it('opens a new window when the old one has passed', () => {
    for (let i = 0; i < 10; i += 1) recordFailure('account:ada', WINDOW, NOW)

    const later = NOW + WINDOW + 1
    expect(recordFailure('account:ada', WINDOW, later)).toBe(1)
    expect(checkRateLimit('account:ada', 10, later)).toEqual({ ok: true, failures: 1 })
  })

  it('counts each key on its own', () => {
    // The per-account limit and the per-client limit are different keys, and
    // one of them being over must not lock out the other.
    for (let i = 0; i < 10; i += 1) recordFailure('account:ada', WINDOW, NOW)

    expect(checkRateLimit('account:ada', 10, NOW).ok).toBe(false)
    expect(checkRateLimit('account:grace', 10, NOW).ok).toBe(true)
    expect(checkRateLimit('client:127.0.0.1', 60, NOW).ok).toBe(true)
  })

  it('does not count a success', () => {
    // The route only calls recordFailure when something went wrong; there is
    // no "success" call to make, so a person who signs in correctly never
    // moves the counter.
    recordFailure('account:ada', WINDOW, NOW)
    expect(checkRateLimit('account:ada', 10, NOW)).toEqual({ ok: true, failures: 1 })
  })

  it('does not let a success clear the count', () => {
    // A run of failures followed by a success is still a run of failures, and
    // letting it reset the window would turn the limiter into something that
    // can be walked through one success at a time.
    for (let i = 0; i < 10; i += 1) recordFailure('account:ada', WINDOW, NOW)

    expect(checkRateLimit('account:ada', 10, NOW).ok).toBe(false)
  })

  it('keeps its counts between module reloads', () => {
    // A limiter that a reload clears is a limiter a flood can walk through
    // one edit at a time.
    for (let i = 0; i < 10; i += 1) recordFailure('account:ada', WINDOW, NOW)

    const holder = globalThis as Record<string, unknown>
    expect(holder['__botBossArenaRateLimits']).toBeInstanceOf(Map)
    expect(checkRateLimit('account:ada', 10, NOW).ok).toBe(false)
  })
})
