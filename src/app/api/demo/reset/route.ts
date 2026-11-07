/**
 * Reset the demo store on the player's behalf.
 *
 * ## Why this exists
 *
 * One demo store serves every live mission, and its state — cart, accounts,
 * orders — survives from one mission to the next. A player who leaves a basket
 * over ฿2,000 behind, or an account signed up during the auth mission, changes
 * what the next mission shows them. The pricing defect becomes invisible at a
 * basket that qualifies for free shipping, and the arena would then be serving
 * a correct store under a mission that promises a defect — the one failure this
 * product exists to avoid (D-022).
 *
 * `POST /__test__/reset` already exists in the store (demo/server.mjs) and
 * clears it. What was missing was a way for a *player* to reach it.
 *
 * ## Why it is a server route and not a button in the store
 *
 * A button inside the store's own HTML would put a control into the system
 * under test: an agent driving that page would see a "Reset" button it could
 * click, mid-run, and wipe the very state its finding depends on. The store
 * also sends no CORS headers, so the arena's page cannot call it from the
 * browser at all. The route below is the arena talking to its own store,
 * server-side, on the store's loopback address.
 *
 * The route is deliberately *not* in the runner's navigation allowlist
 * (`DEMO_ALLOWED_PATHS` in src/domain/targets/allowlist.ts). A test run may not
 * navigate to a reset endpoint; a person may press a button.
 *
 * ## What stops someone else pressing it
 *
 * Three checks, in order, each answering a different question:
 *
 * 1. **Method.** Only POST is exported. A GET cannot reach the store's reset
 *    hook, so a link, an image tag or a prefetch cannot trigger it.
 * 2. **Origin.** The `Origin` header must name the same authority as the
 *    `Host` header, and `Sec-Fetch-Site` must not say `cross-site`. That is the
 *    browser-side defence: a page on another site cannot set `Origin`, so a
 *    comment or a form on a random website cannot wipe the store through the
 *    player's browser. A missing `Origin` is refused rather than assumed safe.
 * 3. **Host.** The arena must be addressed as a loopback name. The demo store
 *    itself only ever binds 127.0.0.1 (D-017); the reset path should not be
 *    reachable from further away than the thing it resets.
 *
 * The store's own hook is closed as well: it answers only to a request carrying
 * `X-Demo-Reset: 1`, which a cross-origin form post cannot set and a
 * cross-origin fetch cannot send without a preflight the store never answers.
 * The arena is the only thing that can reset the store.
 *
 * These are CSRF and reachability checks, not authentication: a program that
 * can already reach this port can still call the route. The demo store holds
 * no secrets and no real money, so the impact of that is a reset shop — but it
 * is why the arena's own bind address is recorded as an open PM question in
 * docs/DECISIONS.md (D-024).
 *
 * Every failure is reported as it happened. The route never claims the store
 * was reset unless the store said so.
 */

import { checkLocalRequest } from '@/runner/http/same-origin'
import { resolvePerson } from '@/runner/http/person'
import { arenaDatabase } from '@/db/database'
import { resetDemoShop } from '@/runner/shop/reset-shop'

/** This route reads no request body and must not be cached. */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

export async function POST(request: Request): Promise<Response> {
  // The two guards — loopback host, same origin — live in one place now, so
  // the route that starts a run and the route that resets the shop cannot
  // drift apart (src/runner/http/same-origin.ts).
  const guard = checkLocalRequest(request)
  if (!guard.ok) {
    return json({ ok: false, reason: guard.reason }, guard.status)
  }

  // The room's door (D-071): in the room, only a signed-in person may wipe
  // the shop everybody else is looking at.
  const caller = resolvePerson(request, () => arenaDatabase())
  if (caller === null) {
    return json({ ok: false, reason: 'sign in first' }, 401)
  }

  const result = await resetDemoShop()
  if (!result.ok) {
    return json({ ok: false, reason: result.reason }, 502)
  }

  return json({ ok: true }, 200)
}
