import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it } from 'vitest'

import { resetDeployment } from '@/runner/http/deployment'
import { SESSION_COOKIE, signSession } from '@/runner/http/session'
import { proxy } from '@/proxy'

/**
 * The gate in front of the pages (M8-T1, D-071, D-074).
 *
 * The proxy is the **first** thing a request meets, and in a room it is the
 * difference between a page and a redirect to the sign-in page. The e2e suite
 * runs the arena in **local** mode, where the gate never fires — so the room's
 * door has to be proved here, against the real `NextRequest`, or it is only
 * proved in prose.
 *
 * The two rules this file exists for:
 *
 * - **fail closed.** A deployment that cannot be read is a room with no key,
 *   and a room with no key lets **nobody** in. A configuration mistake must
 *   never open the door.
 * - **the sign-in page is reachable.** A gate that redirects the sign-in page
 *   to the sign-in page is a loop, and a loop is a door that never opens.
 */

const SECRET = 'the key for this test'
const NOW = Date.now()

/** The environment the deployment is read from, before each test. */
const ORIGINAL_ENV = { ...process.env }

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
  resetDeployment()
})

/** Put the arena in a mode, with or without a key. */
function deploy(mode: 'local' | 'room', secret?: string): void {
  process.env = { ...ORIGINAL_ENV }
  delete process.env.BOT_BOSS_ROOM
  delete process.env.BOT_BOSS_SESSION_SECRET
  if (mode === 'room') process.env.BOT_BOSS_ROOM = '1'
  if (secret !== undefined) process.env.BOT_BOSS_SESSION_SECRET = secret
  resetDeployment()
}

/** A request to a page, with the cookies a browser would send. */
function aRequest(path: string, cookie?: string): NextRequest {
  const headers = new Headers()
  if (cookie !== undefined) headers.set('cookie', `${SESSION_COOKIE}=${cookie}`)
  return new NextRequest(new URL(path, 'http://127.0.0.1:3066'), { headers })
}

/** Where a response sends the browser, or `null` when it does not redirect. */
function locationOf(response: Response): string | null {
  return response.headers.get('location')
}

/** A cookie this arena signed, for a person who exists. */
function aValidCookie(): string {
  return signSession(SECRET, 'person-1', NOW + 60 * 60 * 1000)
}

describe('the gate in front of the pages', () => {
  it('lets a request through on loopback, with no cookie at all', () => {
    // The machine **is** the perimeter on loopback: nobody has to sign in,
    // and the arena behaves exactly as it did before the room existed.
    deploy('local')

    const response = proxy(aRequest('/arena/m1-price-check'))

    expect(locationOf(response)).toBeNull()
    expect(response.status).toBe(200)
  })

  it('sends a request with no session to the sign-in page, in a room', () => {
    deploy('room', SECRET)

    const response = proxy(aRequest('/arena/m1-price-check'))

    expect(response.status).toBe(307)
    expect(locationOf(response)).toContain('/signin')
  })

  it('lets a request with a signed session through, in a room', () => {
    deploy('room', SECRET)

    const response = proxy(aRequest('/arena/m1-price-check', aValidCookie()))

    expect(locationOf(response)).toBeNull()
    expect(response.status).toBe(200)
  })

  it('refuses a cookie it did not sign', () => {
    // A cookie that looks right but was made with another key proves nothing.
    deploy('room', SECRET)
    const forged = signSession('another key', 'person-1', NOW + 60 * 60 * 1000)

    const response = proxy(aRequest('/arena/m1-price-check', forged))

    expect(response.status).toBe(307)
    expect(locationOf(response)).toContain('/signin')
  })

  it('refuses a cookie that has run out', () => {
    deploy('room', SECRET)
    const expired = signSession(SECRET, 'person-1', NOW - 1000)

    const response = proxy(aRequest('/arena/m1-price-check', expired))

    expect(response.status).toBe(307)
    expect(locationOf(response)).toContain('/signin')
  })

  it('lets nobody in when the deployment cannot be read', () => {
    // A room with no key is a door with no lock. The deployment **throws**,
    // and the answer is the closed door — not "treat it as loopback".
    deploy('room')

    const response = proxy(aRequest('/arena/m1-price-check'))

    expect(response.status).toBe(307)
    expect(locationOf(response)).toContain('/signin')
  })

  it('never sends the sign-in page to the sign-in page', () => {
    // A gate that redirects the sign-in page to itself is a loop, and a loop
    // is a door that never opens.
    deploy('room', SECRET)

    const response = proxy(aRequest('/signin'))

    expect(locationOf(response)).toBeNull()
    expect(response.status).toBe(200)
  })
})

describe('the 404 the proxy owns', () => {
  it('answers a mission that does not exist with a real 404', () => {
    deploy('local')

    const response = proxy(aRequest('/arena/m1-not-a-mission'))

    expect(response.status).toBe(404)
  })

  it('lets a mission that does exist through', () => {
    deploy('local')

    const response = proxy(aRequest('/arena/m1-price-check'))

    expect(response.status).toBe(200)
  })

  it('still answers 404 in a room, once the person is inside', () => {
    // The gate and the 404 are two different rules, and one must not hide
    // the other.
    deploy('room', SECRET)

    const response = proxy(aRequest('/arena/m1-not-a-mission', aValidCookie()))

    expect(response.status).toBe(404)
  })
})
