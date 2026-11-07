import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { createSessionHandler } from '@/app/api/session/route'
import { openDatabase, type Db } from '@/db/database'
import { readDeployment, type Deployment } from '@/runner/http/deployment'
import { resetRateLimits } from '@/runner/http/rate-limit'
import { SESSION_COOKIE, verifySession } from '@/runner/http/session'

/**
 * The room's front door (M8-T1).
 *
 * The plan's verification for the route is one sentence: *"the sign-in route
 * refuses a request from another site, and a refused sign-in leaves no
 * cookie."* Both are here, and so are the refusals that matter on the open
 * internet (D-071): a body that is not a sign-in, a name that is already
 * taken, a password that is wrong, and a door that has been hammered.
 *
 * The database, the deployment and the clock are handed in, so the route's own
 * decisions are tested without a server and without the arena's real store.
 */

const LOCAL_ORIGIN = 'http://127.0.0.1:3066'

/**
 * The clock the test's door reads.
 *
 * It is the **real** wall clock, not a fixed number: the session cookie
 * carries an expiry, and the resolver that reads it back compares that expiry
 * against the real clock. A frozen clock in the test and a running clock in
 * the code would make every cookie look expired.
 */
const NOW = Date.now()

let root = ''
let db: Db

afterEach(async () => {
  db?.close()
  db = undefined as unknown as Db
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
  resetRateLimits()
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-door-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

function localDeployment(): Deployment {
  return readDeployment({ BOT_BOSS_SESSION_SECRET: 'the key' })
}

function roomDeployment(): Deployment {
  return readDeployment({
    BOT_BOSS_ROOM: '1',
    BOT_BOSS_SESSION_SECRET: 'the key',
    BOT_BOSS_PUBLIC_ORIGIN: 'https://arena.example.com',
  })
}

/** A request shaped the way a browser sends it. */
function browserRequest(
  body: unknown,
  options: {
    origin?: string | null
    host?: string
    method?: string
    headers?: Record<string, string>
  } = {},
): Request {
  const headers = new Headers()
  if (options.origin !== null) headers.set('origin', options.origin ?? LOCAL_ORIGIN)
  headers.set('host', options.host ?? '127.0.0.1:3066')
  for (const [name, value] of Object.entries(options.headers ?? {})) headers.set(name, value)

  return new Request('http://localhost/api/session', {
    method: options.method ?? 'POST',
    headers: { ...Object.fromEntries(headers.entries()), 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

/** The door, with the test's own database and clock. */
function aDoor(deployment: Deployment = localDeployment()) {
  return createSessionHandler({
    db: () => db,
    config: () => deployment,
    now: () => NOW,
  })
}

/** The `Set-Cookie` header of a response, or null. */
function cookieOf(response: Response): string | null {
  return response.headers.get('set-cookie')
}

describe('the door', () => {
  it('refuses a request from another site, and leaves no cookie', async () => {
    await aDatabase()
    const door = aDoor()

    const response = await door.POST(
      browserRequest(
        { action: 'create', name: 'Ada', password: 'the correct horse' },
        { origin: 'https://somewhere-else.example' },
      ),
    )

    expect(response.status).toBe(403)
    expect(cookieOf(response)).toBeNull()

    // And nothing was created: the refusal came before the work.
    const body = (await response.json()) as { ok: boolean; reason: string }
    expect(body.ok).toBe(false)
    expect(body.reason).toMatch(/did not come from this page/)
  })

  it('refuses a request that says it came from another site', async () => {
    await aDatabase()
    const door = aDoor()

    const response = await door.POST(
      browserRequest(
        { action: 'create', name: 'Ada', password: 'the correct horse' },
        { headers: { 'sec-fetch-site': 'cross-site' } },
      ),
    )

    expect(response.status).toBe(403)
    expect(cookieOf(response)).toBeNull()
  })

  it('creates an account and signs the person in', async () => {
    await aDatabase()
    const door = aDoor()

    const response = await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'the correct horse' }),
    )

    expect(response.status).toBe(200)
    const body = (await response.json()) as { ok: boolean; person: { name: string } }
    expect(body.ok).toBe(true)
    expect(body.person.name).toBe('Ada')

    // The cookie says who, and it verifies against the deployment's key.
    const cookie = cookieOf(response)
    expect(cookie).toContain(`${SESSION_COOKIE}=`)
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Strict')

    const value = /bba_session=([^;]+)/.exec(cookie ?? '')?.[1] ?? ''
    const verdict = verifySession('the key', value, NOW)
    expect(verdict.ok).toBe(true)
  })

  it('says the same thing whether the name is wrong or the password is', async () => {
    // An account that does not exist and an account whose password is wrong
    // must be indistinguishable from outside, or the route is a list of who is
    // in the room.
    await aDatabase()
    const door = aDoor()

    await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'the correct horse' }),
    )

    const wrongPassword = await door.POST(
      browserRequest({ action: 'sign-in', name: 'Ada', password: 'not the password' }),
    )
    const noSuchPerson = await door.POST(
      browserRequest({ action: 'sign-in', name: 'Grace', password: 'the correct horse' }),
    )

    expect(wrongPassword.status).toBe(401)
    expect(noSuchPerson.status).toBe(401)
    expect(await wrongPassword.json()).toEqual(await noSuchPerson.json())
    expect(cookieOf(wrongPassword)).toBeNull()
    expect(cookieOf(noSuchPerson)).toBeNull()
  })

  it('says when a name is already taken, because creating has to', async () => {
    await aDatabase()
    const door = aDoor()

    await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'the correct horse' }),
    )
    const second = await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'another password' }),
    )

    expect(second.status).toBe(409)
    const body = (await second.json()) as { ok: boolean; reason: string }
    expect(body.reason).toBe('that name is already taken')
    expect(cookieOf(second)).toBeNull()
  })

  it('refuses a body that is not a sign-in', async () => {
    await aDatabase()
    const door = aDoor()

    // Not JSON at all.
    const notJson = await door.POST(browserRequest('this is not json'))
    expect(notJson.status).toBe(400)

    // JSON, but with a key that rides along.
    const extraKey = await door.POST(
      browserRequest({
        action: 'create',
        name: 'Ada',
        password: 'the correct horse',
        isAdmin: true,
      }),
    )
    expect(extraKey.status).toBe(400)
    expect(cookieOf(extraKey)).toBeNull()

    // JSON, but the action is one nobody wrote.
    const unknownAction = await door.POST(
      browserRequest({ action: 'delete-everything', name: 'Ada', password: 'x' }),
    )
    expect(unknownAction.status).toBe(400)
  })

  it('refuses a name that is not a name and a password that is not a password', async () => {
    await aDatabase()
    const door = aDoor()

    const badName = await door.POST(
      browserRequest({ action: 'create', name: '   ', password: 'the correct horse' }),
    )
    expect(badName.status).toBe(400)

    const badPassword = await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'short' }),
    )
    expect(badPassword.status).toBe(400)
    expect(cookieOf(badPassword)).toBeNull()
  })

  it('locks the account out after too many failures', async () => {
    await aDatabase()
    const door = aDoor()

    for (let i = 0; i < 10; i += 1) {
      const attempt = await door.POST(
        browserRequest({ action: 'sign-in', name: 'Ada', password: 'not the password' }),
      )
      expect(attempt.status).toBe(401)
    }

    // The eleventh attempt is refused before the password is even looked at.
    const locked = await door.POST(
      browserRequest({ action: 'sign-in', name: 'Ada', password: 'not the password' }),
    )
    expect(locked.status).toBe(429)
    const body = (await locked.json()) as { reason: string; retryAfterSeconds: number }
    expect(body.reason).toMatch(/too many failed attempts/)
    expect(body.retryAfterSeconds).toBeGreaterThan(0)
    expect(cookieOf(locked)).toBeNull()
  })

  it('does not lock out a person who signs in correctly', async () => {
    // The limiter counts **failures**, so a person who signs in twelve times
    // in a morning is not an attacker.
    await aDatabase()
    const door = aDoor()

    await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'the correct horse' }),
    )

    for (let i = 0; i < 12; i += 1) {
      const attempt = await door.POST(
        browserRequest({ action: 'sign-in', name: 'Ada', password: 'the correct horse' }),
      )
      expect(attempt.status).toBe(200)
    }
  })

  it('clears the cookie when the person signs out', async () => {
    await aDatabase()
    const door = aDoor()

    const response = await door.DELETE(browserRequest({}, { method: 'DELETE' }))

    expect(response.status).toBe(200)
    const cookie = cookieOf(response)
    expect(cookie).toContain(`${SESSION_COOKIE}=`)
    expect(cookie).toContain('Max-Age=0')
  })

  it('says who is calling', async () => {
    await aDatabase()
    const door = aDoor()

    const signedIn = await door.POST(
      browserRequest({ action: 'create', name: 'Ada', password: 'the correct horse' }),
    )
    const cookie = /bba_session=([^;]+)/.exec(cookieOf(signedIn) ?? '')?.[1] ?? ''

    const withCookie = new Request('http://localhost/api/session', {
      headers: { cookie: `${SESSION_COOKIE}=${cookie}` },
    })
    const answer = await door.GET(withCookie)
    const body = (await answer.json()) as { ok: boolean; person: { name: string } | null }
    expect(body.person?.name).toBe('Ada')

    // And with no cookie, on loopback, the answer is the machine's own
    // operator: there is nobody to sign in on a machine that is the
    // perimeter.
    const nobody = await door.GET(new Request('http://localhost/api/session'))
    const operator = (await nobody.json()) as { person: { name: string; isLocal: boolean } | null }
    expect(operator.person?.name).toBe('local')
    expect(operator.person?.isLocal).toBe(true)
  })

  it('says nobody in a room, when the request carries no session', async () => {
    // The room's machine is not the perimeter, so a request with no signed
    // session belongs to nobody at all.
    await aDatabase()
    const door = aDoor(roomDeployment())

    const nobody = await door.GET(new Request('http://localhost/api/session'))
    const body = (await nobody.json()) as { person: { name: string } | null }
    expect(body.person).toBeNull()
  })
})

describe('the door in a room', () => {
  it('accepts a request addressed to the room, not only to loopback', async () => {
    // The room is open to the internet by design, so refusing a request
    // because it was not addressed to 127.0.0.1 would refuse the room itself.
    await aDatabase()
    const door = aDoor(roomDeployment())

    const response = await door.POST(
      browserRequest(
        { action: 'create', name: 'Ada', password: 'the correct horse' },
        { origin: 'https://arena.example.com', host: '127.0.0.1:3066' },
      ),
    )

    expect(response.status).toBe(200)
  })

  it('still refuses a request from another site', async () => {
    await aDatabase()
    const door = aDoor(roomDeployment())

    const response = await door.POST(
      browserRequest(
        { action: 'create', name: 'Ada', password: 'the correct horse' },
        { origin: 'https://somewhere-else.example', host: '127.0.0.1:3066' },
      ),
    )

    expect(response.status).toBe(403)
    expect(cookieOf(response)).toBeNull()
  })

  it('marks the cookie Secure, because the room is on https', async () => {
    await aDatabase()
    const door = aDoor(roomDeployment())

    const response = await door.POST(
      browserRequest(
        { action: 'create', name: 'Ada', password: 'the correct horse' },
        { origin: 'https://arena.example.com', host: '127.0.0.1:3066' },
      ),
    )

    expect(cookieOf(response)).toContain('Secure')
  })
})
