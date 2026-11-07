import type { Db } from '@/db/database'
import { findPersonById } from '@/db/repositories/people'
import { LOCAL_PERSON_ID, LOCAL_PERSON_NAME } from '@/domain/people/account'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { deployment, type Deployment } from './deployment'
import { readSessionCookie, verifySession } from './session'

/**
 * Who is making this request.
 *
 * ## The two answers
 *
 * - **local** mode — the machine is the perimeter (D-025), so anybody at the
 *   machine is the operator: the built-in `local` person. **No login is asked
 *   for**, and the arena works exactly as it did before the room existed.
 * - **room** mode — the machine is not the perimeter, so a request must carry
 *   a **signed session** or it belongs to **nobody**.
 *
 * ## The cookie is checked before the fallback
 *
 * A request that carries a **bad** cookie — forged, cut in half, or expired —
 * does **not** get the local fallback in local mode; it is treated as "not
 * signed in", and in local mode that lands on the local person anyway. The
 * point is that the fallback is a *decision about the deployment*, never a
 * way to make a broken cookie look like a good one: a cookie that fails its
 * signature has not proved anything, and nothing in the arena acts as if it
 * had.
 *
 * A cookie that **verifies** but names a person who is not in the database is
 * refused the same way — a session for an account that has been removed proves
 * that the signature was good, not that the person exists.
 */

/** A person, as a request resolved them. */
export type ResolvedPerson = {
  id: string
  name: string
  /** The loopback operator — the machine itself. */
  isLocal: boolean
}

/**
 * The person behind a request, or `null` when there is nobody.
 *
 * `null` means **"this request belongs to nobody"**, and every caller has to
 * decide what to do about it: a page redirects to the sign-in page, a route
 * answers 401. Nothing treats it as "the local operator" on its own.
 *
 * The database is a **getter**, not a value, because the local fallback never
 * needs it: on loopback the operator is a fact about the machine, and a
 * request that has to open the database to find out who it is would make every
 * route pay for a store it may not touch.
 */
export function resolvePerson(
  request: Request,
  db: () => Db,
  config: Deployment = deployment(),
): ResolvedPerson | null {
  return personForCookie(readSessionCookie(request), db, config)
}

/**
 * The person behind a **cookie**, or `null` when there is nobody.
 *
 * **The cookie and the request are the same question.** A page does not hold a
 * `Request` — it holds a cookie jar — so the decision is made here once and
 * both callers use it: the route reads the cookie off the request, the page
 * reads it off the jar. Two answers to one question is a question with no
 * answer, and a page that answered it differently from the route would be a
 * page that shows rows the route would refuse.
 */
export function personForCookie(
  cookie: string | null,
  db: () => Db,
  config: Deployment = deployment(),
): ResolvedPerson | null {
  if (cookie !== null) {
    const verdict = verifySession(config.secret, cookie)
    if (verdict.ok) {
      const person = findPersonById(db(), verdict.personId)
      if (person !== undefined && !person.isLocal) {
        return { id: person.id, name: person.name, isLocal: false }
      }
      // A session for the local operator, or for an account that is gone:
      // the signature was good and the person is not there. Nobody.
    }
  }

  if (config.mode === 'local') {
    return { id: LOCAL_PERSON_ID, name: LOCAL_PERSON_NAME, isLocal: true }
  }

  return null
}

/**
 * The rows this request may read, or `null` when there is nobody.
 *
 * **The scope is the person's answer turned into something a repository can
 * use.** `resolvePerson` says *who* is asking; this says *whose rows are
 * theirs* — and the difference between the two is the whole of M8-T2: on
 * loopback the operator also owns the rows written before the room existed,
 * and in the room nobody does.
 *
 * `null` means the request belongs to **nobody**, and there is no scope for
 * nobody. A caller that gets `null` must refuse the request rather than fall
 * back to a scope of its own — a fallback here would be exactly the leak the
 * milestone exists to close.
 */
export function scopeForRequest(
  request: Request,
  db: () => Db,
  config: Deployment = deployment(),
): PersonScope | null {
  const person = resolvePerson(request, db, config)
  if (person === null) return null
  return scopeOf(person)
}

/**
 * The rows this **cookie** may read, or `null` when there is nobody.
 *
 * The page's half of the same question. The cookie is the only thing a page
 * can be given, and the answer is made by the same code that answers it for a
 * route — so a page cannot show a person rows the route would refuse.
 */
export function scopeForCookie(
  cookie: string | null,
  db: () => Db,
  config: Deployment = deployment(),
): PersonScope | null {
  const person = personForCookie(cookie, db, config)
  if (person === null) return null
  return scopeOf(person)
}
