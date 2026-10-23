import { NextResponse, type NextRequest } from 'next/server'

import { findMission } from '@/domain/missions/catalog'

/**
 * Reject an unknown mission id before the arena renders anything.
 *
 * ## Why this exists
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
 * Middleware runs before rendering, so this is the one place the status can
 * still be chosen honestly. The page keeps its own `notFound()` as well: that
 * is what catches client-side navigation, which never reaches middleware.
 *
 * ## What it does not do
 *
 * It does not validate anything about the *target* — a mission's target path is
 * already checked against the navigation allowlist in the domain layer, where a
 * test can reach it. This is an id lookup, nothing more.
 */
export function middleware(request: NextRequest): NextResponse {
  const match = /^\/arena\/([^/?#]+)\/?$/.exec(request.nextUrl.pathname)
  if (match === null) return NextResponse.next()

  const missionId = decodeURIComponent(match[1] ?? '')
  if (findMission(missionId) !== undefined) return NextResponse.next()

  return NextResponse.rewrite(new URL('/not-found', request.url), { status: 404 })
}

export const config = {
  matcher: '/arena/:missionId',
}