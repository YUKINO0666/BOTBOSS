import { cookies } from 'next/headers'

import { arenaDatabase } from '@/db/database'
import type { PersonScope } from '@/domain/people/scope'
import { scopeForCookie } from '@/runner/http/person'
import { SESSION_COOKIE } from '@/runner/http/session'

/**
 * Whose rows this page may show (M8-T2, D-071).
 *
 * ## Why a page needs an answer of its own
 *
 * The **route** knows who is calling because it holds the request. A **page**
 * holds a cookie jar, so it has to ask the same question a different way — and
 * the answer must be the same answer, or the page would show rows the route
 * refuses to hand over.
 *
 * So the decision is not made here. It is made in
 * `src/runner/http/person.ts`, which answers it for a cookie; this module only
 * carries the cookie to it.
 *
 * ## `null` means nobody, and a page with nobody says so
 *
 * There is no scope for nobody — a person who has not signed in has no rows.
 * A page that gets `null` must **refuse**: there is nothing to show, and a
 * fallback (say, the local operator) would be exactly the leak this milestone
 * exists to close.
 *
 * On loopback the answer is the machine's own operator and the page behaves
 * exactly as it did before the room existed — the machine is the perimeter
 * (D-025).
 */
export async function pageScope(): Promise<PersonScope | null> {
  const jar = await cookies()
  const cookie = jar.get(SESSION_COOKIE)?.value ?? null
  return scopeForCookie(cookie, () => arenaDatabase())
}
