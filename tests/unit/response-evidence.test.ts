import { describe, expect, it } from 'vitest'

import {
  cookieMatchesDomain,
  describeSetCookie,
  REDACTED,
  REDACTED_HEADERS,
  redactHeaders,
  redactSetCookie,
} from '@/domain/actions/response-evidence'

/**
 * What a response may be shown as.
 *
 * The runner may read a credential; it may not show one. The rule is narrow
 * on purpose — a `Set-Cookie` loses its value and keeps its flags, because
 * the flags are the evidence a hardening check is about, and every other
 * header is passed through untouched, because redacting them would remove the
 * evidence rather than protect anything.
 *
 * The mutation proofs at the bottom of this file are the point of it: a
 * redaction that is not actually redacting is worse than no redaction, because
 * the report would say it was safe.
 */
describe('the redaction of a Set-Cookie', () => {
  it('keeps the name and the attributes, and loses the value', () => {
    const redacted = redactSetCookie('session=abc123; HttpOnly; Secure; SameSite=Lax')

    expect(redacted).toBe(`session=${REDACTED}; HttpOnly; Secure; SameSite=Lax`)
    expect(redacted).not.toContain('abc123')
  })

  it('keeps the attributes even when the cookie has none', () => {
    expect(redactSetCookie('session=abc123')).toBe(`session=${REDACTED}`)
  })

  it('describes a cookie without naming its value', () => {
    const described = describeSetCookie('sid=s3cr3t; HttpOnly; Path=/')

    expect(described.name).toBe('sid')
    expect(described.attributes).toEqual(['HttpOnly', 'Path=/'])
    expect(JSON.stringify(described)).not.toContain('s3cr3t')
  })

  it('copes with a header that has no value at all', () => {
    expect(redactSetCookie('broken')).toBe(`broken=${REDACTED}`)
    expect(describeSetCookie('broken').name).toBe('broken')
  })
})

describe('the redaction of a response’s headers', () => {
  it('redacts the set-cookie header and leaves the rest alone', () => {
    const safe = redactHeaders({
      'content-type': 'text/html; charset=utf-8',
      'set-cookie': 'session=abc123; HttpOnly',
      server: 'nginx/1.24.0',
    })

    expect(safe['set-cookie']).toBe(`session=${REDACTED}; HttpOnly`)
    // The evidence a scan needs — a server banner, a content type — survives.
    expect(safe['content-type']).toBe('text/html; charset=utf-8')
    expect(safe.server).toBe('nginx/1.24.0')
  })

  it('redacts every one of several cookies in one header', () => {
    const safe = redactHeaders({
      'set-cookie': 'a=one; HttpOnly\nb=two; Secure',
    })

    expect(safe['set-cookie']).toBe(
      `a=${REDACTED}; HttpOnly\nb=${REDACTED}; Secure`,
    )
    expect(safe['set-cookie']).not.toContain('one')
    expect(safe['set-cookie']).not.toContain('two')
  })

  it('redacts a header whatever case it is written in', () => {
    const safe = redactHeaders({ 'Set-Cookie': 'session=abc123' })

    expect(safe['Set-Cookie']).toBe(`session=${REDACTED}`)
  })

  it('names exactly the headers it redacts', () => {
    // A new credential-bearing header cannot be added without deciding about
    // it, because this list has to change too.
    expect([...REDACTED_HEADERS]).toEqual(['set-cookie'])
  })
})

describe('the domain a cookie belongs to', () => {
  it('matches the domain itself', () => {
    expect(cookieMatchesDomain('127.0.0.1', '127.0.0.1')).toBe(true)
    expect(cookieMatchesDomain('.127.0.0.1', '127.0.0.1')).toBe(true)
  })

  it('matches a subdomain of the domain', () => {
    expect(cookieMatchesDomain('shop.example.com', 'example.com')).toBe(true)
  })

  it('does not match a different domain', () => {
    expect(cookieMatchesDomain('example.com', '127.0.0.1')).toBe(false)
    // The suffix check is anchored by a dot, so "notexample.com" is not a
    // subdomain of "example.com".
    expect(cookieMatchesDomain('notexample.com', 'example.com')).toBe(false)
  })

  it('ignores case', () => {
    expect(cookieMatchesDomain('Shop.Example.COM', 'example.com')).toBe(true)
  })
})

/**
 * The mutation proofs.
 *
 * Each one breaks the rule the test above defends, and shows that the rule
 * was the thing holding the line.
 */
describe('the mutation proofs', () => {
  it('a redaction that keeps the value would show the session', () => {
    const real = redactSetCookie('session=abc123; HttpOnly')
    const broken = (header: string) => header

    expect(real).not.toContain('abc123')
    expect(broken('session=abc123; HttpOnly')).toContain('abc123')
  })

  it('a header filter that forgets set-cookie would leak the session', () => {
    const real = redactHeaders({ 'set-cookie': 'session=abc123' })
    const broken = (headers: Readonly<Record<string, string>>) => ({ ...headers })

    expect(real['set-cookie']).not.toContain('abc123')
    expect(broken({ 'set-cookie': 'session=abc123' })['set-cookie']).toContain('abc123')
  })

  it('a domain match without the dot would claim a foreign cookie', () => {
    const real = cookieMatchesDomain('notexample.com', 'example.com')
    const broken = (cookieDomain: string, wanted: string) =>
      cookieDomain.endsWith(wanted)

    expect(real).toBe(false)
    expect(broken('notexample.com', 'example.com')).toBe(true)
  })
})
