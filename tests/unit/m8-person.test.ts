import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { createPerson, findPersonByName } from '@/db/repositories/people'
import { LOCAL_PERSON_ID } from '@/domain/people/account'
import { readDeployment, type Deployment } from '@/runner/http/deployment'
import { resolvePerson } from '@/runner/http/person'
import { SESSION_COOKIE, signSession } from '@/runner/http/session'

/**
 * Who is making this request (M8-T1).
 *
 * `resolvePerson` is the one place that turns a request into a person, and it
 * has **three** answers: a person, the local operator, or **nobody**. The
 * third one is the one that is easy to get wrong, because every caller has to
 * decide what to do about it — a page redirects, a route answers 401 — and a
 * caller that never receives `null` never has to decide.
 *
 * ## The two refusals this file exists for
 *
 * A cookie that **verifies** — the signature is good, the clock has not run
 * out — still does not make a person, when:
 *
 * - **the account is gone.** The signature proves the arena signed the cookie;
 *   it does not prove the account is still there. A session for an account
 *   that has been removed proves nothing about the person.
 * - **the account is the local operator.** The operator is the machine, not
 *   somebody at the machine: it has no password, and a cookie for it must not
 *   be a way to *become* it in a room.
 *
 * ## The fallback is a fact about the deployment
 *
 * On loopback the machine is the perimeter, so a request with no session — or
 * with a **bad** session — is the operator's. That is not a way to make a
 * broken cookie look like a good one: a cookie that fails its signature has
 * proved nothing, and nothing in the arena acts as if it had. In a room the
 * same request belongs to **nobody**, and the answer is `null` rather than a
 * fallback.
 */

const SECRET = 'the key for this test'
const NOW = Date.now()

let root = ''
let db: Db

afterEach(async () => {
  db?.close()
  db = undefined as unknown as Db
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-person-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

/** A deployment in one of the two modes. */
function aDeployment(mode: 'local' | 'room'): Deployment {
  return readDeployment(
    mode === 'room'
      ? { BOT_BOSS_ROOM: '1', BOT_BOSS_SESSION_SECRET: SECRET }
      : { BOT_BOSS_SESSION_SECRET: SECRET },
  )
}

/** A request, with the cookie a browser would send. */
function aRequest(cookie?: string): Request {
  const headers = new Headers()
  if (cookie !== undefined) headers.set('cookie', `${SESSION_COOKIE}=${cookie}`)
  return new Request('http://127.0.0.1:3066/arena/m1-price-check', { headers })
}

/** A cookie this arena signed, for whoever it names. */
function aCookieFor(personId: string): string {
  return signSession(SECRET, personId, NOW + 60 * 60 * 1000)
}

describe('the person behind a request', () => {
  it('is the local operator on loopback, when the request carries no session', async () => {
    const database = await aDatabase()

    const person = resolvePerson(aRequest(), () => database, aDeployment('local'))

    expect(person?.id).toBe(LOCAL_PERSON_ID)
    expect(person?.isLocal).toBe(true)
  })

  it('is nobody in a room, when the request carries no session', async () => {
    const database = await aDatabase()

    const person = resolvePerson(aRequest(), () => database, aDeployment('room'))

    expect(person).toBeNull()
  })

  it('is the person the cookie names, when that person is there', async () => {
    const database = await aDatabase()
    expect(createPerson(database, 'Ada', 'the correct horse').ok).toBe(true)
    const ada = findPersonByName(database, 'Ada')!

    const person = resolvePerson(
      aRequest(aCookieFor(ada.id)),
      () => database,
      aDeployment('room'),
    )

    expect(person?.id).toBe(ada.id)
    expect(person?.name).toBe('Ada')
    expect(person?.isLocal).toBe(false)
  })
})

describe('the two refusals a good signature does not buy', () => {
  it('is nobody, when the cookie names an account that is gone', async () => {
    // The signature is **good** — the arena signed this cookie itself — and the
    // account is **not there**. A session proves the cookie was signed, not
    // that the person exists.
    const database = await aDatabase()

    const person = resolvePerson(
      aRequest(aCookieFor('a-person-who-left')),
      () => database,
      aDeployment('room'),
    )

    expect(person).toBeNull()
  })

  it('is nobody, when the cookie names the local operator', async () => {
    // The operator is the machine, not somebody at the machine. A cookie for
    // it must not be a way to *become* the operator in a room.
    const database = await aDatabase()
    expect(LOCAL_PERSON_ID).toBe('local')

    const person = resolvePerson(
      aRequest(aCookieFor(LOCAL_PERSON_ID)),
      () => database,
      aDeployment('room'),
    )

    expect(person).toBeNull()
  })

  it('falls back to the operator on loopback, for an account that is gone', async () => {
    // On loopback the machine is the perimeter, so the request is the
    // operator's whoever it says it is. The **room** is the case that matters,
    // and it is the case above.
    const database = await aDatabase()

    const person = resolvePerson(
      aRequest(aCookieFor('a-person-who-left')),
      () => database,
      aDeployment('local'),
    )

    expect(person?.id).toBe(LOCAL_PERSON_ID)
  })
})

describe('a cookie that fails its signature', () => {
  it('is nobody in a room', async () => {
    const database = await aDatabase()
    const forged = signSession('another key', 'a-person', NOW + 60 * 60 * 1000)

    const person = resolvePerson(aRequest(forged), () => database, aDeployment('room'))

    expect(person).toBeNull()
  })

  it('is nobody in a room, when the cookie has run out', async () => {
    const database = await aDatabase()
    const expired = signSession(SECRET, 'a-person', NOW - 1000)

    const person = resolvePerson(aRequest(expired), () => database, aDeployment('room'))

    expect(person).toBeNull()
  })

  it('does not make a bad cookie look like a good one on loopback', async () => {
    // The fallback is a fact about the **deployment**, not a way to rescue a
    // broken cookie: the operator is the operator because the machine is the
    // perimeter — and the person is the operator, never a person named by a
    // cookie that failed.
    const database = await aDatabase()
    const forged = signSession('another key', 'a-person', NOW + 60 * 60 * 1000)

    const person = resolvePerson(aRequest(forged), () => database, aDeployment('local'))

    expect(person?.id).toBe(LOCAL_PERSON_ID)
    expect(person?.isLocal).toBe(true)
  })
})
