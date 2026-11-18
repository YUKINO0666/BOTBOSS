import { NextResponse, type NextRequest } from 'next/server'

import { findMission } from '@/domain/missions/catalog'
import { deployment, type Deployment } from '@/runner/http/deployment'
import { SESSION_COOKIE, verifySession } from '@/runner/http/session'

/**
 * The room's gate, in front of every page (D-071, M8-T1).
 *
 * This is Next.js's **Proxy** — the file convention that used to be called
 * `middleware` and was renamed in Next.js 16. The rename is not cosmetic: a
 * `proxy.ts` runs on the **Node.js runtime**, and a `middleware.ts` runs on
 * the Edge runtime, which has no `node:crypto`. The room's door verifies a
 * cookie's **HMAC signature**, so it needs `node:crypto`, so it needs the
 * Node runtime, so it needs to be a `proxy.ts`.
 *
 * ## Two things happen before a page is rendered.
 *
 * ### 1. The room's door (D-071, M8-T1)
 *
 * In **local** mode the machine is the perimeter, so there is nothing to check
 * and the arena works exactly as it did before the room existed.
 *
 * In **room** mode the arena is open to the internet, so a request must carry
 * a **signed session** or it is sent to the sign-in page. The check here is the
 * **signature**, and nothing else — the cookie proves it was signed by this
 * arena; whether the account behind it still exists is the page's question.
 *
 * A deployment that **cannot be read** — a room that was opened without its
 * key — is treated as a room with no key at all: **nobody gets in**, and the
 * sign-in page says why. That is the fail-closed direction: a configuration
 * mistake must not open the door.
 *
 * ### 2. An unknown mission is a 404
 *
 * `loading.tsx` makes the segment stream: Next flushes a shell and commits
 * HTTP 200 the instant navigation starts. After that point a `notFound()`
 * thrown by the page can only swap the content client-side — the status code is
 * already on the wire, and stays 200.
 *
 * That is not acceptable here. A 404 that reports 200 is worse than no 404: a
 * broken link in a report, a stale bookmark and a monitor checking for dead
 * references would all be told the page exists. `e2e/arena.spec.ts` asserts a
 * real 404, and it was written before streaming existed — the loading state did
 * not get to redefine what a 404 means.
 *
 * Proxy runs before rendering, so this is the one place the status can still
 * be chosen honestly. The page keeps its own `notFound()` as well: that is
 * what catches client-side navigation, which never reaches the proxy.
 *
 * ### 3. The shop's window is behind the door too
 *
 * The arena serves the demo store's pages from its own origin, so the store
 * stays on loopback and the only thing facing the internet is the arena
 * (D-071 §4, M8-T4). The window is a **page like any other**, so it is behind
 * the same door — with one difference: a request for it is **refused**, not
 * redirected, because the window lives inside the arena's own page and a
 * redirect would put the sign-in form *inside somebody else's frame*.
 *
 * ## What it does not do
 *
 * It does not validate anything about the *target* — a mission's target path is
 * already checked against the navigation allowlist in the domain layer, where a
 * test can reach it. This is an id lookup, nothing more.
 */
export function proxy(request: NextRequest): NextResponse {
  const pathname = request.nextUrl.pathname
  const door = doorState(request)

  // The shop's window is behind the room's door too — and it is **refused**
  // rather than redirected. The window lives inside the arena's own page, so a
  // redirect would put the sign-in page *inside somebody else's frame*: the
  // page around it would still be there, and the person would be looking at a
  // sign-in form where a shop should be (D-071 §4, M8-T4).
  if (isShopWindow(pathname)) {
    if (door.needs && !door.signedIn) {
      return new NextResponse('This window belongs to nobody — sign in first.', {
        status: 403,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }
    return NextResponse.next()
  }

  if (pathname !== '/signin' && door.needs && !door.signedIn) {
    return NextResponse.redirect(new URL('/signin', request.url))
  }

  const match = /^\/arena\/([^/?#]+)\/?$/.exec(pathname)
  if (match !== null) {
    const missionId = decodeURIComponent(match[1] ?? '')
    if (findMission(missionId) === undefined) {
      return NextResponse.rewrite(new URL('/not-found', request.url), { status: 404 })
    }
  }

  return NextResponse.next()
}

/**
 * The room's door, asked once per request.
 *
 * Both doors in this file — the pages and the shop's window — ask the **same**
 * question, and they must ask it the same way: a window that let in a request
 * the pages would have refused would be a hole in the wall next to the door.
 *
 * - **needs** — does this deployment need a signed session? On loopback it does
 *   not: the machine is the perimeter. A deployment that **cannot be read** is
 *   treated as a room with no key at all, so it needs one.
 * - **signedIn** — does the request carry a session this arena signed? On a
 *   deployment that needs no session, every request is inside.
 */
function doorState(request: NextRequest): { needs: boolean; signedIn: boolean } {
  const config = readConfig()
  const needsSession = config === null || config.mode === 'room'
  const signedIn = needsSession ? hasSession(request, config) : true
  return { needs: needsSession, signedIn }
}

/**
 * Is this the shop's window?
 *
 * The path the arena serves the demo store's pages under (`/shop`). The store
 * itself is on loopback and is never reached through the browser.
 */
function isShopWindow(pathname: string): boolean {
  return pathname === '/shop' || pathname.startsWith('/shop/')
}

/**
 * The deployment, or `null` when it cannot be read.
 *
 * `null` is **not** the same as "local". A deployment that will not read is a
 * deployment that might be a room, and a room that will not say what it is
 * must not let anybody in.
 */
function readConfig(): Deployment | null {
  try {
    return deployment()
  } catch {
    return null
  }
}

/**
 * Does this request carry a session this arena signed?
 *
 * With no deployment there is no key to check against, so the answer is no.
 */
function hasSession(request: NextRequest, config: Deployment | null): boolean {
  if (config === null) return false

  const cookie = request.cookies.get(SESSION_COOKIE)?.value
  if (cookie === undefined) return false

  return verifySession(config.secret, cookie).ok
}

export const config = {
  matcher: [
    '/',
    '/missions',
    '/arena/:missionId',
    '/campaign',
    '/campaigns/:campaignId',
    '/runs/:runId',
    '/target',
    '/signin',
    '/shop/:path*',
    // **The level's door** ✅ ✅ — it shows the person's own items ✅ ✅ ✅,
    // so it is a page that reads rows ✅ ✅ ✅ and it belongs behind the
    // door ✅ ✅ ✅.
    '/level',
    // **The inventory** ✅ ✅ — the screen of its own ✅ ✅ ✅ — and it is
    // nothing but the person's own rows ✅ ✅ ✅.
    '/inventory',
  ],
}
