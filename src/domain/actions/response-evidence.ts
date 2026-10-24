/**
 * What a response may be shown as.
 *
 * A vulnerability scan reads responses: the status code, the headers, the
 * body. Those are also where credentials live — a `Set-Cookie` carries the
 * session, and the body of a page can carry a token in a hidden field. So the
 * runner may read a response, and what it may *show* is a smaller thing than
 * what it read.
 *
 * The rule is narrow on purpose:
 *
 * - **A cookie's value is never shown.** Its *attributes* are — `HttpOnly`,
 *   `Secure`, `SameSite`, `Path`, `Max-Age` — because those attributes are
 *   exactly what a hardening check is about. A check that can only say "the
 *   cookie exists" cannot say "the cookie is not `HttpOnly`", which is the
 *   finding worth reporting.
 * - **Nothing else about the headers is touched.** A `Location` header is
 *   evidence for an open-redirect check; a `Server` header is evidence for a
 *   version-disclosure check. Redacting them would remove the evidence rather
 *   than protect anything.
 *
 * The same reasoning applies to the browser's cookie jar: the runner may say
 * *which* cookies exist and what flags they carry, but a cookie's value is
 * replaced by a digest — which is enough to prove that two cookies are the
 * same cookie and not enough to use it.
 *
 * Pure: it takes strings and returns strings. No I/O, no framework.
 */

/** How a value that may not be shown is written instead. */
export const REDACTED = '<redacted>'

/**
 * The name and the attributes of a cookie, without its value.
 *
 * `session=abc123; HttpOnly; Secure; SameSite=Lax` becomes the name
 * `session` and the three attributes.
 */
export type CookieDescriptor = {
  /** The cookie's name — never its value. */
  name: string
  /** The attributes after the value: HttpOnly, Secure, SameSite, Path, … */
  attributes: readonly string[]
}

/**
 * Split a `Set-Cookie` header into its name and its attributes.
 *
 * The value is dropped, not shortened. It is the session credential, and no
 * part of a check needs it.
 */
export function describeSetCookie(header: string): CookieDescriptor {
  const [pair, ...rest] = header.split(';')
  const name = (pair ?? '').split('=')[0]?.trim() ?? ''
  const attributes = rest.map((part) => part.trim()).filter((part) => part.length > 0)
  return { name, attributes }
}

/**
 * Write one redacted `Set-Cookie` header.
 *
 * The attributes are kept because they are the evidence; the value becomes
 * `<redacted>`.
 */
export function redactSetCookie(header: string): string {
  const described = describeSetCookie(header)
  const attributes =
    described.attributes.length > 0 ? `; ${described.attributes.join('; ')}` : ''
  return `${described.name}=${REDACTED}${attributes}`
}

/**
 * Reduce the headers of a response to the ones that may be shown.
 *
 * `set-cookie` is redacted. Everything else is passed through untouched —
 * see the note at the top of this file for why.
 */
export function redactHeaders(
  headers: Readonly<Record<string, string>>,
): Record<string, string> {
  const safe: Record<string, string> = {}

  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() !== 'set-cookie') {
      safe[name] = value
      continue
    }

    // A response may carry more than one `Set-Cookie`; Playwright joins them
    // with a newline.
    safe[name] = value
      .split('\n')
      .map((line) => redactSetCookie(line))
      .join('\n')
  }

  return safe
}

/**
 * Whether a cookie belongs to the domain a check asked about.
 *
 * A cookie set on `shop.example.com` belongs to `example.com` as well, so
 * the match is "the same domain, or a subdomain of it". The comparison is
 * case-insensitive, and a leading dot — which some servers put on the
 * domain — means the same thing as no dot.
 */
export function cookieMatchesDomain(cookieDomain: string, wanted: string): boolean {
  const cookie = cookieDomain.toLowerCase().replace(/^\./, '')
  const target = wanted.toLowerCase().replace(/^\./, '')

  if (cookie.length === 0 || target.length === 0) return false
  return cookie === target || cookie.endsWith(`.${target}`)
}

/**
 * The header names whose *values* are credentials and never shown.
 *
 * A test asserts that the set of redacted headers is exactly this list, so a
 * new credential-bearing header cannot be added without deciding about it.
 */
export const REDACTED_HEADERS: readonly string[] = ['set-cookie']
