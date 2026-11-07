import { describe, expect, it } from 'vitest'

import {
  PROBE_TIMEOUT_MS,
  classifyProbeFailure,
  webWorldState,
  type DemoProbe,
} from '@/domain/missions/web-world'

/**
 * Web World state derivation (M1-T7).
 *
 * The arena must be honest in both directions: no blank frame when nothing is
 * listening, and no invented failure when the store is up. Both directions are
 * pure functions of a probe result, so they are checked here rather than only
 * through a browser.
 */

const ORIGIN = 'http://127.0.0.1:3101'

describe('classifyProbeFailure', () => {
  it('separates a refused connection from a timeout, which need different fixes', () => {
    expect(classifyProbeFailure(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }))).toBe(
      'refused',
    )
    expect(classifyProbeFailure(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(
      'refused',
    )
    expect(classifyProbeFailure(new DOMException('timed out', 'TimeoutError'))).toBe('timeout')
  })

  it('reports an abort as a timeout', () => {
    // AbortSignal.timeout rejects with AbortError in some runtimes.
    expect(classifyProbeFailure(new DOMException('aborted', 'AbortError'))).toBe('timeout')
  })

  it('falls back to unknown rather than guessing', () => {
    expect(classifyProbeFailure(new Error('something else'))).toBe('unknown')
    expect(classifyProbeFailure('not even an error')).toBe('unknown')
  })
})

describe('webWorldState', () => {
  it('renders the frame when the store answers 2xx', () => {
    const state = webWorldState({ up: true, status: 200 }, ORIGIN, '/cart')

    expect(state).toEqual({ kind: 'frame', src: '/shop/cart' })
  })

  it('points the frame at the arena\'s own origin, never at the store', () => {
    // The store is on loopback. A browser on another machine cannot reach
    // `127.0.0.1:3101` — that address is the *visitor's* loopback — so a frame
    // pointed at the store loads nothing outside this machine (D-071 §4).
    const state = webWorldState({ up: true, status: 200 }, ORIGIN, '/cart')

    if (state.kind !== 'frame') throw new Error('frame')
    expect(state.src.startsWith('/')).toBe(true)
    expect(state.src).not.toContain('127.0.0.1')
    expect(state.src).not.toContain(ORIGIN)
  })

  it('points the frame at the window\'s home without a trailing slash', () => {
    // The arena answers `/shop/` with a redirect, so the window's home is the
    // prefix itself.
    const state = webWorldState({ up: true, status: 200 }, ORIGIN, '/')

    expect(state).toEqual({ kind: 'frame', src: '/shop' })
  })

  it('treats a 5xx as unusable rather than framing it', () => {
    // A server that answers 500 is not showing the shop. Putting it in an
    // iframe would hide the failure behind a blank white box.
    const state = webWorldState({ up: false, reason: 'bad-status', status: 500 }, ORIGIN, '/cart')

    expect(state.kind).toBe('unreachable')
    if (state.kind !== 'unreachable') throw new Error('unreachable')
    expect(state.detailEn).toContain('500')
  })

  it('names the origin when nothing is listening', () => {
    const state = webWorldState({ up: false, reason: 'refused' }, ORIGIN, '/cart')

    expect(state.kind).toBe('unreachable')
    if (state.kind !== 'unreachable') throw new Error('unreachable')
    expect(state.headlineEn).toBe('Demo store is not running')
    expect(state.detailEn).toContain(ORIGIN)
  })

  it('says "not responding" rather than "not running" for a timeout', () => {
    // A player who is told the server is not running, when it is up but wedged,
    // will restart something that was never broken.
    const state = webWorldState({ up: false, reason: 'timeout' }, ORIGIN, '/cart')

    if (state.kind !== 'unreachable') throw new Error('unreachable')
    expect(state.headlineEn).toBe('Demo store is not responding')
    expect(state.detailEn).toContain(String(PROBE_TIMEOUT_MS))
  })

  it('gives every failure state a Thai explanation, because the PM asked for bilingual copy', () => {
    const reasons = ['refused', 'timeout', 'bad-status', 'unknown'] as const

    for (const reason of reasons) {
      const probe: DemoProbe = { up: false, reason, status: 503 }
      const state = webWorldState(probe, ORIGIN, '/cart')

      if (state.kind !== 'unreachable') throw new Error('unreachable')
      expect(state.hintTh.trim(), reason).not.toBe('')
      expect(state.detailEn.trim(), reason).not.toBe('')
    }
  })

  it('never builds a frame URL from an unreachable result', () => {
    const state = webWorldState({ up: false, reason: 'refused' }, ORIGIN, '/cart')

    expect('src' in state).toBe(false)
  })
})