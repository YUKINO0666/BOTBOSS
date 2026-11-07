import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * The session cookie: who a request is from, proved by a signature.
 *
 * ## What it is
 *
 * A **signed** string and nothing else. It holds the person's id and the moment
 * the session ends, and it carries an **HMAC-SHA256** over both, keyed by the
 * deployment's secret. The server keeps no session table and no session store:
 * the cookie *is* the session, and it is valid because it was signed by a key
 * the client does not have.
 *
 * The format is `bba1.<personId>.<expiresAt>.<signature>`, with the id in
 * **base64url** so that it can never contain the `.` the format is split on —
 * a parser bug that is designed out rather than defended against.
 *
 * ## What it is not
 *
 * It is not a token, not a JWT, and not a lookup key. There is nothing to
 * revoke and nothing to store, which is a real simplification: the room's
 * sessions are stateless, and a session dies when its expiry passes or when
 * the secret changes.
 *
 * ## The refusals are named
 *
 * `MALFORMED`, `BAD_SIGNATURE`, `EXPIRED` — a test can say which one it is
 * expecting, and a reader can tell "the cookie was cut in half" from "the
 * cookie was forged" from "the cookie was real and has run out".
 */

export const SESSION_COOKIE = 'bba_session'

/** The version tag. A change to the format gets a new one. */
const VERSION = 'bba1'

/** What the session says, or why it is refused. */
export type SessionVerdict =
  | { ok: true; personId: string; expiresAt: number }
  | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' }

/** Sign a session for a person, until a moment in time. */
export function signSession(secret: string, personId: string, expiresAt: number): string {
  const payload = `${VERSION}.${encodePersonId(personId)}.${expiresAt}`
  return `${payload}.${signature(secret, payload)}`
}

/**
 * Check a session cookie.
 *
 * The signature is checked **before** the expiry, so that a cookie that was
 * tampered with is reported as tampered with rather than as "expired" — the
 * difference between "you are signed out" and "something is wrong".
 */
export function verifySession(
  secret: string,
  cookie: string,
  now: number = Date.now(),
): SessionVerdict {
  const parts = cookie.split('.')
  if (parts.length !== 4) return { ok: false, reason: 'MALFORMED' }

  const [version, encodedId, expiresAtText, givenSignature] = parts as [string, string, string, string]
  if (version !== VERSION) return { ok: false, reason: 'MALFORMED' }

  const personId = decodePersonId(encodedId)
  if (personId === null) return { ok: false, reason: 'MALFORMED' }

  const expiresAt = Number(expiresAtText)
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= 0) {
    return { ok: false, reason: 'MALFORMED' }
  }

  const payload = `${version}.${encodedId}.${expiresAtText}`
  if (!sameSignature(signature(secret, payload), givenSignature)) {
    return { ok: false, reason: 'BAD_SIGNATURE' }
  }

  if (expiresAt <= now) return { ok: false, reason: 'EXPIRED' }

  return { ok: true, personId, expiresAt }
}

/** The `Set-Cookie` value for a session. */
export function sessionCookieHeader(
  value: string,
  options: { maxAgeSeconds: number; secure: boolean },
): string {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
  ]
  if (options.secure) parts.push('Secure')
  return parts.join('; ')
}

/** The `Set-Cookie` value that clears a session. */
export function clearedSessionCookieHeader(options: { secure: boolean }): string {
  const parts = [ `${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0' ]
  if (options.secure) parts.push('Secure')
  return parts.join('; ')
}

/**
 * The session cookie a request carries, if it carries one.
 *
 * Read from the `Cookie` header by hand rather than through a framework, so
 * the rule is visible: a cookie that appears **twice** is refused rather than
 * resolved, because two answers to the same question is a question with no
 * answer.
 */
export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get('cookie')
  if (header === null) return null

  const found = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${SESSION_COOKIE}=`))
    .map((part) => part.slice(SESSION_COOKIE.length + 1))

  if (found.length === 0) return null
  if (found.length > 1) return null
  return decodeURIComponent(found[0] ?? '')
}

/** The HMAC over a payload, as base64url. */
function signature(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

/**
 * Are two signatures the same?
 *
 * `timingSafeEqual` refuses buffers of different lengths, and a length is not
 * a secret — the signature is a fixed length — so the lengths are compared
 * first and the rest is compared in constant time.
 */
function sameSignature(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/** The person id, base64url-encoded so it cannot contain a `.`. */
function encodePersonId(personId: string): string {
  return Buffer.from(personId, 'utf8').toString('base64url')
}

/** The person id, or `null` when the encoding is not one. */
function decodePersonId(encoded: string): string | null {
  if (encoded.length === 0) return null
  try {
    const decoded = Buffer.from(encoded, 'base64url').toString('utf8')
    return decoded.length === 0 ? null : decoded
  } catch {
    return null
  }
}
