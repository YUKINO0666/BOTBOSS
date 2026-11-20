/**
 * The shop's paths, and which of them the arena may publish (D-071 §4, M8-T4).
 *
 * ## Why there is a list at all
 *
 * The arena **proxies** the demo store: the store stays on loopback (D-017), and
 * the arena serves the shop's pages from its own origin, so the only thing
 * facing the internet is the arena.
 *
 * A proxy that forwards *whatever it is asked for* is not a shop window — it is
 * an open door to the store, and the store is not only a shop. It has a **back
 * door**: `/__test__/reset` clears every world, `/__test__/worlds` lists every
 * world's basket, accounts and orders, and `/__test__/scenario` arms the shop's
 * defects. The arena uses those on the server; a visitor must not be able to.
 *
 * So the proxy asks this list first, and the list is a **closed** one: a path
 * is published or it is not, and a path that is not in the list is **not
 * found** — the same answer the shop itself would give, because the answer
 * must not say "this exists but you may not have it".
 *
 * ## The shop's own door is published (the PM, 2026-11-06)
 *
 * `m1-guard-the-gate` — a shipped mission — is *about* the shop's sign-up and
 * sign-in forms, and its target path is `/signup`. A proxy that hid them would
 * leave that mission's frame empty in the room, and a defect a person cannot
 * reach by hand is not a defect the room can show. So `/signup`, `/login` and
 * `/logout` are published like any other page.
 *
 * The two that check a credential are **rate-limited by the proxy** — the same
 * limiter the arena's own sign-in route uses (`src/runner/http/rate-limit.ts`).
 * A public door that can be guessed without limit is not a door (D-071 §4),
 * and the shop's own door is now a public door.
 */

/** The prefix the shop's pages are served under, on the arena's own origin. */
export const SHOP_PREFIX = '/shop'

/** The methods the store answers. */
export type StoreMethod = 'GET' | 'POST'

/**
 * The store's pages, and the method each one answers.
 *
 * The list is the store's own routing, read off `demo/server.mjs`: a path that
 * is not here is a path the shop does not serve.
 */
const PUBLISHED: readonly { path: string; method: StoreMethod }[] = [
  { path: '/', method: 'GET' },
  { path: '/cart', method: 'GET' },
  { path: '/checkout', method: 'GET' },
  { path: '/checkout', method: 'POST' },
  { path: '/orders', method: 'GET' },
  { path: '/signup', method: 'GET' },
  { path: '/signup', method: 'POST' },
  { path: '/login', method: 'GET' },
  { path: '/login', method: 'POST' },
  { path: '/logout', method: 'GET' },
  { path: '/cart/add', method: 'POST' },
  { path: '/cart/update', method: 'POST' },
  { path: '/cart/remove', method: 'POST' },
  { path: '/cart/promo', method: 'POST' },
]

/**
 * The shop's back door: the namespace the store's own hooks live in.
 *
 * Every path under it is refused, whether or not this list has heard of it —
 * the namespace itself is the rule, so a hook the store adds tomorrow is
 * refused tomorrow without a change here.
 */
/**
 * The namespace the store's own hooks live in — the shop's **back door**.
 *
 * It is named in one place and used from two: the proxy refuses it for the
 * visitors of the room, and the **level's own allowlist** (`M9-T5`) refuses it
 * for a run. A run may never arm the shop it is testing: a plan that could
 * arm the shop could turn it into whatever it liked and then report on it —
 * a finding about a shop the plan wrote itself.
 */
export const SHOP_PRIVATE_NAMESPACE = '/__test__'

/**
 * Why the back door is refused — in the arena's own words, not the visitor's.
 *
 * The **answer** the visitor gets is the same one any unpublished path gets:
 * *not found*. A window that said "that door exists but is not for you" would
 * be telling a stranger about the store's innards, so this reason never leaves
 * the server — it is here so the two refusals can be **told apart** in a test,
 * which is the only way to know the second lock is still locked (D-047's
 * method: two layers that cannot be told apart are one layer that cannot be
 * proved).
 */
export const BACK_DOOR_REASON = "that path is the store's back door"

/**
 * The pages that check a credential.
 *
 * The proxy counts the attempts on these two, because the shop's own door is
 * the room's door now (the PM, 2026-11-06). The shop's accounts are throwaway
 * — they live in the viewer's own world — so what is being limited is not a
 * secret worth stealing but an **unlimited door**, which is what D-071 §4 says
 * must not exist on the public internet.
 */
export const CREDENTIAL_PATHS: readonly string[] = ['/login', '/signup']

/** What the proxy decided about a request for the shop. */
export type StorePathVerdict =
  | { ok: true; method: StoreMethod; path: string }
  | { ok: false; status: number; reason: string }

/**
 * The path the store answers, from the segments the route was given.
 *
 * The segments arrive from the URL, so they are **decoded** here and checked:
 * a segment that decodes into a path separator or a dot segment is not a
 * segment, it is an attempt to walk out of the shop's prefix. Such a segment
 * is refused rather than cleaned up — cleaning it up would mean deciding what
 * the visitor meant, and this proxy does not guess.
 */
export function shopPathFromSegments(
  segments: readonly string[] | undefined,
): { ok: true; path: string } | { ok: false; reason: string } {
  if (segments === undefined || segments.length === 0) return { ok: true, path: '/' }

  const decoded: string[] = []
  for (const segment of segments) {
    let value: string
    try {
      value = decodeURIComponent(segment)
    } catch {
      return { ok: false, reason: 'the shop does not publish that path' }
    }
    if (value.length === 0 || value === '.' || value === '..' || value.includes('/')) {
      return { ok: false, reason: 'the shop does not publish that path' }
    }
    if (value.includes('\0')) {
      return { ok: false, reason: 'the shop does not publish that path' }
    }
    decoded.push(value)
  }

  return { ok: true, path: `/${decoded.join('/')}` }
}

/**
 * May this request be sent to the shop?
 *
 * Three refusals, in a fixed order, and each one says which it is:
 *
 * 1. **The method.** The shop answers `GET` and `POST`; anything else is a
 *    method the shop does not have.
 * 2. **The path.** The path must be one the shop serves, with the method it
 *    serves it with. A path the shop does not serve is **not found** — the
 *    same answer the shop would give, so the proxy does not become a place
 *    that says "this exists but not for you".
 * 3. **The back door.** Everything under the store's test namespace is
 *    refused, and it is refused as *not found* for the same reason.
 */
export function judgeStorePath(method: string, path: string): StorePathVerdict {
  if (method !== 'GET' && method !== 'POST') {
    return { ok: false, status: 405, reason: 'the shop answers GET and POST only' }
  }

  const normalised = normalisePath(path)
  if (normalised === null) {
    return { ok: false, status: 404, reason: 'the shop does not publish that path' }
  }

  if (normalised === SHOP_PRIVATE_NAMESPACE || normalised.startsWith(`${SHOP_PRIVATE_NAMESPACE}/`)) {
    return { ok: false, status: 404, reason: BACK_DOOR_REASON }
  }

  if (isProductPath(normalised)) {
    if (method !== 'GET') {
      return { ok: false, status: 405, reason: 'the shop answers GET there' }
    }
    return { ok: true, method: 'GET', path: normalised }
  }

  // A path the shop serves may answer more than one method — `/checkout` is a
  // page you look at and a form you post — so the routes for this path are
  // collected first. The **path** decides whether the answer is *not found*; the
  // **method** decides whether it is *not allowed*.
  const routes = PUBLISHED.filter((candidate) => candidate.path === normalised)
  if (routes.length === 0) {
    return { ok: false, status: 404, reason: 'the shop does not publish that path' }
  }

  const route = routes.find((candidate) => candidate.method === method)
  if (route === undefined) {
    const methods = routes.map((candidate) => candidate.method).join(' and ')
    return { ok: false, status: 405, reason: `the shop answers ${methods} there` }
  }

  return { ok: true, method: route.method, path: normalised }
}

/**
 * The shop's product page: `/product/<id>`.
 *
 * The id is one segment and it is not empty. A path with more segments is not
 * a product page, and the shop answers it with its own not-found page.
 */
function isProductPath(path: string): boolean {
  if (!path.startsWith('/product/')) return false
  const id = path.slice('/product/'.length)
  return id.length > 0 && !id.includes('/')
}

/**
 * The path as the shop would read it: no trailing slash, no dot segments.
 *
 * A trailing slash is the same page (the shop's own router answers `/cart/`
 * and `/cart` the same way), so it is trimmed rather than refused. A dot
 * segment is refused — it is never a page.
 */
function normalisePath(path: string): string | null {
  if (!path.startsWith('/')) return null
  if (path.includes('\0')) return null

  const segments = path.split('/').filter((segment) => segment.length > 0)
  for (const segment of segments) {
    if (segment === '.' || segment === '..') return null
  }

  return `/${segments.join('/')}`
}
