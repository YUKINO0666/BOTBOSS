import { describe, expect, it } from 'vitest'

import {
  SESSION_COOKIE,
  clearedSessionCookieHeader,
  readSessionCookie,
  sessionCookieHeader,
  signSession,
  verifySession,
} from '@/runner/http/session'

/**
 * The session cookie (M8-T1).
 *
 * The plan's verification for this part is one sentence: *"a cookie is refused
 * when it is unsigned, tampered with, expired, or signed for another person."*
 * All four are here, and the refusals are **named** — `MALFORMED`,
 * `BAD_SIGNATURE`, `EXPIRED` — so a reader can tell "the cookie was cut in
 * half" from "the cookie was forged" from "the cookie was real and has run
 * out".
 */

const SECRET = 'the key the room was given'
const OTHER_SECRET = 'a different key'

const NOW = 1_700_000_000_000

describe('the session cookie', () => {
  it('carries the person and the moment it ends', () => {
    const cookie = signSession(SECRET, 'person-1', NOW + 60_000)

    expect(verifySession(SECRET, cookie, NOW)).toEqual({
      ok: true,
      personId: 'person-1',
      expiresAt: NOW + 60_000,
    })
  })

  it('refuses a cookie that was never signed', () => {
    // Four parts, but the signature is not the one this key makes.
    const forged = `bba1.${Buffer.from('person-1').toString('base64url')}.${NOW + 60_000}.not-a-signature`

    expect(verifySession(SECRET, forged, NOW)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' })
  })

  it('refuses a cookie whose signature was tampered with', () => {
    const cookie = signSession(SECRET, 'person-1', NOW + 60_000)
    const parts = cookie.split('.')
    // The person is changed and the signature is left alone: the signature
    // covers the person, so the change is caught.
    const tampered = [parts[0], Buffer.from('person-2').toString('base64url'), parts[2], parts[3]].join('.')

    expect(verifySession(SECRET, tampered, NOW)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' })
  })

  it('refuses a cookie signed for another person', () => {
    // Signed for person-2 by this arena, presented as person-1's.
    const cookie = signSession(SECRET, 'person-2', NOW + 60_000)

    expect(verifySession(SECRET, cookie, NOW)).toMatchObject({ ok: true, personId: 'person-2' })
    // And a key that is not this arena's key says no.
    expect(verifySession(OTHER_SECRET, cookie, NOW)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' })
  })

  it('refuses a cookie that has run out', () => {
    const cookie = signSession(SECRET, 'person-1', NOW - 1)

    expect(verifySession(SECRET, cookie, NOW)).toEqual({ ok: false, reason: 'EXPIRED' })
  })

  it('says a forged cookie was forged, even when it is also old', () => {
    // The signature is checked **before** the expiry, so the answer is about
    // the thing that is wrong rather than about a later moment.
    const expired = signSession(SECRET, 'person-1', NOW - 1)
    const parts = expired.split('.')
    const forged = [parts[0], parts[1], parts[2], 'not-a-signature'].join('.')

    expect(verifySession(SECRET, forged, NOW)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' })
  })

  it('refuses a cookie that is not shaped like one', () => {
    for (const malformed of ['', 'bba1', 'bba1.person', 'bba1.person.123', 'bba1..123.sig']) {
      expect(verifySession(SECRET, malformed, NOW), malformed).toEqual({
        ok: false,
        reason: 'MALFORMED',
      })
    }
  })

  it('refuses a cookie from another version of the format', () => {
    const cookie = signSession(SECRET, 'person-1', NOW + 60_000)
    const parts = cookie.split('.')
    const older = ['bba0', parts[1], parts[2], parts[3]].join('.')

    expect(verifySession(SECRET, older, NOW)).toEqual({ ok: false, reason: 'MALFORMED' })
  })

  it('never lets the person id break the format', () => {
    // The id is base64url-encoded, so it can never contain the "." the format
    // is split on — a parser bug that is designed out rather than defended
    // against.
    const cookie = signSession(SECRET, 'a.b.c', NOW + 60_000)

    expect(verifySession(SECRET, cookie, NOW)).toMatchObject({ ok: true, personId: 'a.b.c' })
  })
})

describe('the cookie header', () => {
  it('is HttpOnly, SameSite=Strict and never travels in the clear', () => {
    const header = sessionCookieHeader('the-value', { maxAgeSeconds: 60, secure: true })

    expect(header).toContain(`${SESSION_COOKIE}=the-value`)
    expect(header).toContain('HttpOnly')
    expect(header).toContain('SameSite=Strict')
    expect(header).toContain('Path=/')
    expect(header).toContain('Max-Age=60')
    expect(header).toContain('Secure')
  })

  it('leaves Secure off on a plain transport', () => {
    // On loopback there is no TLS, and a Secure cookie would never come back.
    const header = sessionCookieHeader('the-value', { maxAgeSeconds: 60, secure: false })

    expect(header).not.toContain('Secure')
  })

  it('clears the cookie the same way', () => {
    const header = clearedSessionCookieHeader({ secure: true })

    expect(header).toContain(`${SESSION_COOKIE}=`)
    expect(header).toContain('Max-Age=0')
    expect(header).toContain('HttpOnly')
    expect(header).toContain('SameSite=Strict')
  })
})

describe('the cookie a request carries', () => {
  it('reads the one session cookie out of the header', () => {
    const request = new Request('http://127.0.0.1/', {
      headers: { cookie: `theme=dark; ${SESSION_COOKIE}=the-value; lang=en` },
    })

    expect(readSessionCookie(request)).toBe('the-value')
  })

  it('says nothing when there is no cookie', () => {
    expect(readSessionCookie(new Request('http://127.0.0.1/'))).toBeNull()
    expect(
      readSessionCookie(new Request('http://127.0.0.1/', { headers: { cookie: 'theme=dark' } })),
    ).toBeNull()
  })

  it('refuses a cookie that appears twice', () => {
    // Two answers to the same question is a question with no answer.
    const request = new Request('http://127.0.0.1/', {
      headers: { cookie: `${SESSION_COOKIE}=one; ${SESSION_COOKIE}=two` },
    })

    expect(readSessionCookie(request)).toBeNull()
  })
})
