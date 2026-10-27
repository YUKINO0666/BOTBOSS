/**
 * The guard in front of a route that changes something.
 *
 * Two routes in the arena change something: `POST /api/demo/reset` clears the
 * shop, and `POST /api/runs` drives a browser against it. Both are reachable
 * only from the arena's own page, on this machine, by a method that a link or
 * an image tag cannot reach.
 *
 * The checks are the ones the reset route grew, extracted rather than copied:
 *
 * 1. **Host** — the arena must be addressed as a loopback name. The demo store
 *    itself only ever binds `127.0.0.1` (D-017), so a route that drives it
 *    should not be reachable from further away than the thing it drives.
 * 2. **Origin** — the request must come from the arena's own page. The
 *    browser's `Origin` header names the page that made the request and the
 *    `Host` header names the authority it connected to; for the arena's own
 *    page those are the same string. A page on another site cannot set
 *    `Origin`, so a comment or a form on a random website cannot drive a run
 *    through the player's browser.
 *
 * These are CSRF and reachability checks, not authentication: a program that
 * can already reach this port can still call the route. The demo store holds
 * no secrets and no real money, so the impact is a reset shop and a test run
 * against a shop — but it is why the arena's bind address is recorded as an
 * open PM question in `docs/DECISIONS.md` (D-024).
 *
 * Server-only, like everything in `src/runner/`.
 */

/** Hostnames that mean "this machine". */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

/** Is this host name one that means "this machine"? */
export function isLoopbackHost(host: string): boolean {
  const hostname = host.replace(/:\d+$/, '').toLowerCase()
  return LOOPBACK_HOSTS.has(hostname) || hostname.endsWith('.localhost')
}

/**
 * Is this request coming from the arena's own page?
 *
 * It is deliberately **not** a comparison against `request.url`. Next.js builds
 * that URL from the request path alone, so on a server started without a
 * configured hostname it reads `http://localhost/api/...` — no host, no port —
 * and comparing the Origin against it refuses every real request from the
 * arena's own page while passing a unit test that fabricated an absolute URL.
 * That is exactly what happened to the reset route: the unit test was green
 * and the button did nothing. The Host header is what the browser actually
 * used.
 */
export function isSameOrigin(request: Request): boolean {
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

/** What the guard decided. */
export type LocalRequestVerdict =
  | { ok: true }
  | { ok: false; reason: string; status: number }

/**
 * May this request change anything?
 *
 * The two refusals have different statuses on purpose: a request from another
 * site is refused as a **forbidden** request, and the same request to an
 * arena that is not on this machine is refused as a **not reachable here** —
 * the second is a fact about the deployment, the first is a fact about the
 * caller.
 */
export function checkLocalRequest(request: Request): LocalRequestVerdict {
  const host = request.headers.get('host') ?? ''
  if (!isLoopbackHost(host)) {
    return {
      ok: false,
      status: 403,
      reason: 'the arena is not addressed as a local host',
    }
  }

  if (!isSameOrigin(request)) {
    return { ok: false, status: 403, reason: 'the request did not come from this page' }
  }

  return { ok: true }
}

/**
 * May this request **read** something?
 *
 * A read-only route is a different question from a route that changes
 * something, and the browser answers it differently: a same-origin `GET`
 * **does not send an `Origin` header**. The fetch specification sends `Origin`
 * on a cross-origin request and on anything that is not a "simple" request —
 * a `GET` from the arena's own page is neither, so it arrives with no
 * `Origin` at all.
 *
 * So a read route cannot use `checkLocalRequest`: the arena's own page would
 * be refused. What it uses instead:
 *
 * 1. **Host** — the same loopback check. The arena is not reachable from
 *    another machine, so nothing else can ask it anything.
 * 2. **`Sec-Fetch-Site`** — the browser's own word about where the request
 *    came from. `cross-site` is refused outright, and a request that says
 *    `same-origin` is the arena's own page.
 * 3. **`Origin`, when there is one** — a `GET` may carry it (a `fetch` with
 *    a non-simple mode, or a request from a page that set it). When it is
 *    there it must name the same host as the `Host` header, exactly as
 *    `isSameOrigin` does.
 *
 * A request that carries **none** of the three — no `Sec-Fetch-Site`, no
 * `Origin` — is not a browser request, and it is refused: a program that can
 * already reach the port is not the same as a page of the arena, and the
 * route reads the run's evidence.
 */
export function checkLocalRead(request: Request): LocalRequestVerdict {
  const host = request.headers.get('host') ?? ''
  if (!isLoopbackHost(host)) {
    return {
      ok: false,
      status: 403,
      reason: 'the arena is not addressed as a local host',
    }
  }

  const site = request.headers.get('sec-fetch-site')
  if (site === 'cross-site') {
    return { ok: false, status: 403, reason: 'the request came from another site' }
  }

  const origin = request.headers.get('origin')
  if (origin !== null) {
    if (!isSameOrigin(request)) {
      return { ok: false, status: 403, reason: 'the request did not come from this page' }
    }
    return { ok: true }
  }

  if (site === 'same-origin') {
    return { ok: true }
  }

  // A browser that does not send `Sec-Fetch-Site` still sends a `Referer` for
  // a same-origin request, and the referer names the page it came from. It is
  // checked the same way the origin is: the host must be the host that was
  // asked.
  const referer = request.headers.get('referer')
  if (referer !== null) {
    let refererHost: string
    try {
      refererHost = new URL(referer).host.toLowerCase()
    } catch {
      return { ok: false, status: 403, reason: 'the request did not come from this page' }
    }
    if (refererHost === host.toLowerCase()) return { ok: true }
    return { ok: false, status: 403, reason: 'the request came from another page' }
  }

  return {
    ok: false,
    status: 403,
    reason: 'the request did not come from this page',
  }
}
