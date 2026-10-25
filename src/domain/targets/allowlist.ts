/**
 * The allowlist of paths a run is permitted to touch.
 *
 * Navigation is validated against this before every action (spec §9, rule 5).
 * It lives in the domain layer so the rule is testable without a browser and
 * cannot be bypassed by a UI that forgets to check.
 *
 * The policy belongs to the *target*, not to the guard: a target declares
 * where it lives and which of its own pages a run may reach. The demo's
 * policy is one instance of that, and it is the reason `POST /__test__/reset`
 * is out of a run's reach (D-024) — the route is simply not listed.
 */

export const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/**
 * Paths a mission may navigate to. `/` is listed explicitly rather than implied
 * by a prefix, so adding a route to the demo server does not silently widen
 * what a run may reach — that has to be a deliberate edit here.
 *
 * The basket's four operations are on the list (D-038): a run has to be able to
 * put something in the basket, change how many, take one out and apply a promo
 * code, or it cannot walk any of the missions that are about the basket. They
 * are POST-only endpoints, and the way to reach them is a click — which the
 * risk floor puts at `write` (D-035), so a plan that reaches them must say
 * why, must be confirmed, and must be bound to a digest of the exact plan.
 *
 * What is *not* on the list is `/__test__/reset` (D-024): a run may not reset
 * the store it is testing.
 */
export const DEMO_ALLOWED_PATHS = [
  '/',
  '/cart',
  '/cart/add',
  '/cart/update',
  '/cart/remove',
  '/cart/promo',
  '/checkout',
  '/login',
  '/logout',
  '/orders',
  '/signup',
] as const

export type DemoAllowedPath = (typeof DEMO_ALLOWED_PATHS)[number]

/** Kept in step with demo/data.mjs by a unit test, not by a comment. */
export const DEMO_PRODUCT_IDS = [
  'doi-tang-kolo',
  'akha-washing-station',
  'midnight-assembly',
  'khao-luang',
  'steel-v60',
  'filter-papers',
] as const

/**
 * Which paths of a target a run may touch.
 *
 * Two shapes, because the demo has two shapes of page: whole pages (`/cart`)
 * and collections of things (`/product/<id>`). A collection is a prefix plus
 * a closed set of ids — the id is matched *exactly*, so `/product/../etc/passwd`
 * is not an id and is refused, and neither is `/product/doi-tang-kolo/extra`.
 */
export type PathPolicy = {
  /** Paths that are allowed exactly. The query string is ignored. */
  allowed: readonly string[]
  /** Paths whose remainder after the prefix must be one of a fixed set of ids. */
  collections?: readonly { prefix: string; ids: readonly string[] }[]
}

/** The demo store's policy: its own pages, and its own products. */
export const DEMO_PATH_POLICY: PathPolicy = {
  allowed: DEMO_ALLOWED_PATHS,
  collections: [{ prefix: '/product/', ids: DEMO_PRODUCT_IDS }],
}

/**
 * True when `path` (including its query string) is inside the policy.
 *
 * The query string is dropped before matching: `/?q=chocolate` is the shop's
 * front page with a filter on it, and is the same page as `/`. It is *not*
 * dropped when the path decides what a request does, which is why the reset
 * route stays unreachable whatever query string it is asked with.
 */
export function isAllowedPath(path: string, policy: PathPolicy): boolean {
  const pathname = path.split('?')[0] ?? '/'

  if (policy.allowed.includes(pathname)) return true

  for (const collection of policy.collections ?? []) {
    if (!pathname.startsWith(collection.prefix)) continue
    const id = pathname.slice(collection.prefix.length)
    if (collection.ids.includes(id)) return true
  }

  return false
}

/**
 * True when `path` is inside the demo's allowlist.
 *
 * A thin name for the demo's own policy, so callers that only care about the
 * demo do not have to name the policy they are asking about.
 */
export function isAllowedDemoPath(path: string): boolean {
  return isAllowedPath(path, DEMO_PATH_POLICY)
}
