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

import { DEMO_ORIGIN } from '@/domain/targets/allowlist'

/**
 * The store's own reset hook.
 *
 * It is deliberately absent from `DEMO_ALLOWED_PATHS`: a browser run may never
 * navigate here, and tests/unit/missions.test.ts asserts that it cannot.
 */
const RESET_PATH = '/__test__/reset'

/** A reset is immediate and local. A store this slow is a broken store. */
const TIMEOUT_MS = 5_000

/** This route reads no request body and must not be cached. */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Hostnames that mean "this machine". */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

function isLoopbackHost(host: string): boolean {
  const hostname = host.replace(/:\d+$/, '').toLowerCase()
  return LOOPBACK_HOSTS.has(hostname) || hostname.endsWith('.localhost')
}

/**
 * Is this request coming from the arena's own page?
 *
 * The browser's `Origin` header names the page that made the request, and the
 * `Host` header names the authority the browser connected to. For a request
 * from the arena's own page those two are the same string — and that is the
 * comparison to make.
 *
 * It is deliberately **not** a comparison against `request.url`. Next.js builds
 * that URL from the request path alone, so on a server started without a
 * configured hostname it reads `http://localhost/api/demo/reset` — no host, no
 * port — and comparing the Origin against it refuses every real request from
 * the arena's own page while passing a unit test that fabricated an absolute
 * URL. That is exactly what happened: the unit test was green and the button
 * did nothing. The Host header is what the browser actually used.
 */
function isSameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site === 'cross-site') return false

  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (origin === null || host === null) return false

  let originHost: string
  try {
    originHost = new URL(origin).host.toLowerCase()
  } catch {
    return false
  }

  return originHost === host.toLowerCase()
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

export async function POST(request: Request): Promise<Response> {
  const host = request.headers.get('host') ?? ''
  if (!isLoopbackHost(host)) {
    return json({ ok: false, reason: 'the arena is not addressed as a local host' }, 403)
  }

  if (!isSameOrigin(request)) {
    return json({ ok: false, reason: 'the request did not come from this page' }, 403)
  }

  try {
    const response = await fetch(`${DEMO_ORIGIN}${RESET_PATH}`, {
      method: 'POST',
      headers: { 'X-Demo-Reset': '1' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })

    if (!response.ok) {
      return json({ ok: false, reason: `the demo store answered ${response.status}` }, 502)
    }

    return json({ ok: true }, 200)
  } catch {
    // The store is down, slow, or unreachable. That is reported as itself —
    // the button must never claim a reset that did not happen.
    return json({ ok: false, reason: 'the demo store did not answer' }, 502)
  }
}
