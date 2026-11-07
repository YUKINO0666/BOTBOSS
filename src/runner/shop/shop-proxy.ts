import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import { rewriteShopHtml, rewriteShopLocation, rewriteShopSetCookie } from '@/domain/shop/shop-links'
import {
  CREDENTIAL_PATHS,
  SHOP_PREFIX,
  judgeStorePath,
  shopPathFromSegments,
} from '@/domain/shop/store-paths'
import { WORLD_COOKIE_NAME } from '@/domain/shop/world'
import { checkRateLimit, recordAttempt } from '@/runner/http/rate-limit'
import { SESSION_COOKIE } from '@/runner/http/session'

/**
 * The shop's window: the arena serves the demo store's pages from its own
 * origin (D-071 §4, M8-T4).
 *
 * ## Why the store is proxied at all
 *
 * The store stays on loopback (D-017) — it is the system under test, and a
 * system under test that is on the open internet is a target, not a shop. But
 * the **preview frame** in a person's browser has to show it, and on the open
 * internet the browser cannot reach `127.0.0.1:3101`: that address is the
 * *visitor's* loopback, not the server's. So the frame would load nothing.
 *
 * The answer is not to publish the store. It is to **proxy it**: the arena
 * serves the shop's pages from its own origin and forwards them to the store
 * on loopback, server-side. The only thing facing the internet is the arena.
 *
 * The **runner** is unaffected: it still drives the store directly on loopback,
 * and the navigation guard is unchanged — a run's target is the declared
 * address, not a proxy path (D-071 §4).
 *
 * ## What this proxy is careful about
 *
 * - **The path is a closed list** (`src/domain/shop/store-paths.ts`). The
 *   store's back door — everything under `/__test__` — is not published, and a
 *   path the store does not serve is answered *not found*.
 * - **The client's headers are not the arena's to forward.** `X-Demo-Reset` is
 *   stripped: the store's reset hook answers only to a request carrying it,
 *   and a visitor who could carry it through the window would clear every
 *   shop in the room.
 * - **The world's name is the server's.** The client cannot choose which shop
 *   it is standing in: the world's cookie in the request is **replaced** with
 *   the one the arena holds, and the store's own world cookie never reaches
 *   the browser (D-079 — a world's name is a capability).
 * - **The arena's own cookie does not go to the store.** The session cookie is
 *   a credential (D-071 §7 rule 2); the shop is a different program and does
 *   not need it.
 * - **The shop's door is limited.** The sign-up and sign-in pages are
 *   published — the `m1-guard-the-gate` mission is *about* them — so the proxy
 *   counts the attempts on them, with the same limiter the arena's own door
 *   uses (the PM, 2026-11-06).
 */

/** A shop that does not answer in this long is a shop that is not there. */
const TIMEOUT_MS = 8_000

/** How many attempts at the shop's door one client may make in the window. */
const DEFAULT_AUTH_ATTEMPT_LIMIT = 60

/** How long the shop's door's window lasts. */
const DEFAULT_AUTH_WINDOW_MS = 15 * 60 * 1000

/** What the proxy may depend on. Every one of them is injectable. */
export type ShopProxyDeps = {
  /** Where the store is. It is on loopback and it stays there (D-017). */
  storeOrigin?: string
  /** The fetch the proxy makes. Injected so a test can watch what went out. */
  fetchImpl?: (input: string | URL, init?: RequestInit) => Promise<Response>
  /** The clock. */
  now?: () => number
  /** How many attempts at the shop's door one client may make in the window. */
  authAttemptLimit?: number
  /** How long the shop's door's window lasts. */
  authWindowMs?: number
}

/**
 * Who is looking at the shop.
 *
 * `worldId` is the world's name the arena holds for this viewer, and
 * `clientKey` is how the rate limiter groups callers.
 */
export type ShopViewer = {
  worldId: string
  clientKey: string
}

/**
 * Serve the shop's page, from the arena's own origin.
 */
export async function proxyShopRequest(
  request: Request,
  segments: readonly string[] | undefined,
  viewer: ShopViewer,
  deps: ShopProxyDeps = {},
): Promise<Response> {
  const method = request.method.toUpperCase()
  const clock = deps.now ?? (() => Date.now())
  const now = clock()

  const built = shopPathFromSegments(segments)
  if (!built.ok) return refuse(404, built.reason)

  const judged = judgeStorePath(method, built.path)
  if (!judged.ok) return refuse(judged.status, judged.reason)

  const limit = deps.authAttemptLimit ?? DEFAULT_AUTH_ATTEMPT_LIMIT
  const windowMs = deps.authWindowMs ?? DEFAULT_AUTH_WINDOW_MS

  // The shop's door is the room's door now, so the room's limit applies to it.
  if (judged.method === 'POST' && CREDENTIAL_PATHS.includes(judged.path)) {
    const key = `shop-auth:${viewer.clientKey}`
    const verdict = checkRateLimit(key, limit, now)
    if (!verdict.ok) {
      return new Response(
        'Too many attempts at the shop’s door — wait a while and try again.',
        {
          status: 429,
          headers: {
            'content-type': 'text/plain; charset=utf-8',
            'retry-after': String(verdict.retryAfterSeconds),
          },
        },
      )
    }
    recordAttempt(key, windowMs, now)
  }

  const storeOrigin = deps.storeOrigin ?? DEMO_ORIGIN
  const upstream = new URL(judged.path, storeOrigin)
  upstream.search = new URL(request.url).search

  const headers = new Headers()
  const accept = request.headers.get('accept')
  headers.set('accept', accept ?? 'text/html,application/xhtml+xml')
  const contentType = request.headers.get('content-type')
  if (contentType !== null) headers.set('content-type', contentType)
  headers.set('cookie', cookieHeader(request, viewer.worldId))

  const body = judged.method === 'POST' ? await request.arrayBuffer() : undefined

  let response: Response
  try {
    const doFetch = deps.fetchImpl ?? ((input, init) => fetch(input, init))
    response = await doFetch(upstream, {
      method: judged.method,
      headers,
      body,
      // The shop's redirect must reach the browser as a redirect — with the
      // path rewritten to the window's. Following it here would hide the
      // shop's own navigation behind the proxy's.
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return refuse(502, 'the shop did not answer')
  }

  const responseType = response.headers.get('content-type')
  const out = new Headers()
  if (responseType !== null) out.set('content-type', responseType)
  const cacheControl = response.headers.get('cache-control')
  if (cacheControl !== null) out.set('cache-control', cacheControl)

  const location = response.headers.get('location')
  if (location !== null) out.set('location', rewriteShopLocation(location))

  for (const cookie of response.headers.getSetCookie()) {
    const rewritten = rewriteShopSetCookie(cookie)
    if (rewritten !== null) out.append('set-cookie', rewritten)
  }

  const payload = (responseType ?? '').includes('text/html')
    ? rewriteShopHtml(await response.text())
    : await response.arrayBuffer()

  return new Response(payload, { status: response.status, headers: out })
}

/**
 * The answer a visitor gets for a path the window does not publish.
 *
 * The **same** answer for every unpublished path — including the store's back
 * door. A window that answered the back door differently would be telling a
 * stranger that the path exists; the judge's own reason (`BACK_DOOR_REASON`)
 * never leaves this server (D-071 §4).
 */
const NOT_FOUND_BODY = 'the shop does not publish that path'

/**
 * The cookies the shop is given.
 *
 * Three of the client's cookies are **not** the shop's business:
 *
 * - the **world's** cookie is replaced by the one the arena holds, so a client
 *   cannot choose the shop it walks into (D-079);
 * - the **arena's session cookie** is a credential and the shop is a different
 *   program (D-071 §7 rule 2);
 * - and every other cookie is the shop's own — the account cookie the shop
 *   issued, which is how the person stays signed in to the shop.
 */
function cookieHeader(request: Request, worldId: string): string {
  const raw = request.headers.get('cookie') ?? ''
  const kept = raw
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .filter((part) => !part.startsWith(`${WORLD_COOKIE_NAME}=`))
    .filter((part) => !part.startsWith(`${SESSION_COOKIE}=`))

  return [...kept, `${WORLD_COOKIE_NAME}=${worldId}`].join('; ')
}

/** A refusal, said plainly. */
function refuse(status: number, reason: string): Response {
  return new Response(status === 404 ? NOT_FOUND_BODY : reason, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}

/** The prefix the shop's window is served under, for the pages that link to it. */
export { SHOP_PREFIX }
