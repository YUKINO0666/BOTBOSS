import { z } from 'zod'

import { arenaDatabase, type Db } from '@/db/database'
import {
  checkPersonPassword,
  createPerson,
  findPersonByName,
} from '@/db/repositories/people'
import { deployment, isSecureRequest, type Deployment } from '@/runner/http/deployment'
import { resolvePerson } from '@/runner/http/person'
import { checkRateLimit, recordFailure } from '@/runner/http/rate-limit'
import { checkLocalRequest } from '@/runner/http/same-origin'
import {
  clearedSessionCookieHeader,
  sessionCookieHeader,
  signSession,
} from '@/runner/http/session'

/**
 * The room's front door (D-071, M8-T1).
 *
 * Three actions on one route, because the person at the door has one question
 * and two answers to it: *sign in* and *create an account*. The first visit
 * **creates**; every visit after that **signs in**.
 *
 * ## What is checked, in order
 *
 * 1. **The method and the body.** The body is a **strict** Zod object: an
 *    unknown key is an error, so nothing can ride along with an otherwise
 *    valid request. The password is bounded so a megabyte of it cannot be
 *    hashed.
 * 2. **The origin.** The request must come from the arena's own page
 *    (`checkLocalRequest`). A page on another site cannot set `Origin`, so it
 *    cannot sign a visitor in, and it cannot create an account.
 * 3. **The limit.** The route is the one place a stranger can reach, so it is
 *    rate-limited **per account and per client**, and the check happens
 *    *before* the password is hashed.
 * 4. **The password.** Hashed with `scrypt` and compared in constant time. The
 *    password itself is never stored, never logged and never written down.
 *
 * ## What it will not say
 *
 * A sign-in that fails says **"that name or that password is not right"** —
 * the same words whether the account does not exist or the password is wrong.
 * An account that does not exist and an account whose password is wrong are
 * indistinguishable from outside, or the route is a list of who is in the room.
 *
 * The one place a name is confirmed is **creating** an account, which has to
 * say so: "that name is already taken" is the honest answer there.
 *
 * ## Why the handler is a factory
 *
 * The route's decisions — what is refused, what a cookie says — are the
 * interesting part, and they are testable only if the database, the deployment
 * and the clock can be handed in. So `createSessionHandler` takes them, and
 * the exported `GET`/`POST`/`DELETE` are the ones built from the process's own.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The body of a sign-in or a sign-up. Strict: no key rides along. */
const SessionBody = z
  .object({
    action: z.enum(['sign-in', 'create']),
    name: z.string().min(1).max(200),
    password: z.string().min(1).max(400),
  })
  .strict()

/** How many failures one account may accumulate before it is locked out. */
const ACCOUNT_FAILURE_LIMIT = 10

/** How many failures one client may accumulate before it is locked out. */
const CLIENT_FAILURE_LIMIT = 60

/** How long the windows last. */
const FAILURE_WINDOW_MS = 15 * 60 * 1000

/** What the handler is allowed to depend on. Every one of them is injectable. */
export type SessionHandlerDeps = {
  /** The database the accounts live in. */
  db: () => Db
  /** How this arena is deployed. */
  config: () => Deployment
  /** The clock. */
  now: () => number
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/**
 * Build the door.
 *
 * The defaults are the process's own: the arena's database, the deployment
 * read from the environment, and the wall clock.
 */
export function createSessionHandler(overrides: Partial<SessionHandlerDeps> = {}) {
  const db = overrides.db ?? (() => arenaDatabase())
  const config = overrides.config ?? (() => deployment())
  const clock = overrides.now ?? (() => Date.now())

  /**
   * Who am I?
   *
   * This route reads nothing sensitive — it says whether the request carries a
   * session, and who that session names — and the cookie it reads is
   * `SameSite=Strict`, so a request from another site does not carry one at
   * all. A cross-origin caller cannot read the answer either, because the
   * route sends no CORS headers.
   */
  async function GET(request: Request): Promise<Response> {
    const person = resolvePerson(request, db, config())
    if (person === null) return json({ ok: true, person: null }, 200)

    return json(
      { ok: true, person: { id: person.id, name: person.name, isLocal: person.isLocal } },
      200,
    )
  }

  /** Sign in, or create an account. */
  async function POST(request: Request): Promise<Response> {
    const current = config()

    const guard = checkLocalRequest(request, current)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json({ ok: false, reason: 'the request body is not JSON' }, 400)
    }

    const parsed = SessionBody.safeParse(body)
    if (!parsed.success) {
      return json({ ok: false, reason: 'the request body is not a sign-in' }, 400)
    }

    const { action, name, password } = parsed.data
    const database = db()

    const accountKey = `account:${name.trim().toLowerCase()}`
    const clientKey = `client:${callerKey(request)}`

    // The limit is checked **before** the password is hashed: the hashing is
    // the expensive part and the part an attacker wants.
    for (const [key, limit] of [
      [accountKey, ACCOUNT_FAILURE_LIMIT],
      [clientKey, CLIENT_FAILURE_LIMIT],
    ] as const) {
      const verdict = checkRateLimit(key, limit, clock())
      if (!verdict.ok) {
        return json(
          {
            ok: false,
            reason: 'too many failed attempts — wait a while and try again',
            retryAfterSeconds: verdict.retryAfterSeconds,
          },
          429,
        )
      }
    }

    if (action === 'create') {
      const created = createPerson(database, name, password)
      if (!created.ok) {
        recordFailure(accountKey, FAILURE_WINDOW_MS, clock())
        recordFailure(clientKey, FAILURE_WINDOW_MS, clock())
        return json(
          { ok: false, reason: created.detail },
          created.reason === 'NAME_TAKEN' ? 409 : 400,
        )
      }
      return issueSession(request, current, created.person.id, created.person.name, clock)
    }

    const person = findPersonByName(database, name.trim())
    if (person === undefined || !checkPersonPassword(database, person, password)) {
      recordFailure(accountKey, FAILURE_WINDOW_MS, clock())
      recordFailure(clientKey, FAILURE_WINDOW_MS, clock())
      return json({ ok: false, reason: 'that name or that password is not right' }, 401)
    }

    return issueSession(request, current, person.id, person.name, clock)
  }

  /** Sign out. The cookie is cleared, and nothing else changes. */
  async function DELETE(request: Request): Promise<Response> {
    const current = config()

    const guard = checkLocalRequest(request, current)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'set-cookie': clearedSessionCookieHeader({ secure: isSecureRequest(request, current) }),
      },
    })
  }

  /**
   * Sign a person in.
   *
   * The cookie is `HttpOnly` (no script can read it), `SameSite=Strict` (it is
   * never sent with another site's request) and `Secure` whenever the
   * transport is — which, behind the room's proxy, is decided by the configured
   * public origin as well as by the request itself.
   */
  function issueSession(
    request: Request,
    current: Deployment,
    personId: string,
    personName: string,
    now: () => number,
  ): Response {
    const expiresAt = now() + current.ttlMs
    const value = signSession(current.secret, personId, expiresAt)

    return new Response(JSON.stringify({ ok: true, person: { id: personId, name: personName } }), {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'set-cookie': sessionCookieHeader(value, {
          maxAgeSeconds: Math.floor(current.ttlMs / 1000),
          secure: isSecureRequest(request, current),
        }),
      },
    })
  }

  return { GET, POST, DELETE }
}

/**
 * Who is calling, as far as the request says.
 *
 * Behind the room's proxy this is the forwarded address; on loopback it is the
 * host, which every local caller shares — which is the right grouping there,
 * because on loopback the machine is the perimeter.
 */
function callerKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded !== null) {
    const first = forwarded.split(',')[0]?.trim()
    if (first !== undefined && first.length > 0) return first
  }
  return request.headers.get('host') ?? 'unknown'
}

const handler = createSessionHandler()

export const GET = handler.GET
export const POST = handler.POST
export const DELETE = handler.DELETE
