/**
 * The allowlist of paths a run is permitted to touch on the demo target.
 *
 * Navigation is validated against this before every action (spec §9, rule 5).
 * It lives in the domain layer so the rule is testable without a browser and
 * cannot be bypassed by a UI that forgets to check.
 */

export const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/**
 * Paths a mission may navigate to. `/` is listed explicitly rather than implied
 * by a prefix, so adding a route to the demo server does not silently widen
 * what a run may reach — that has to be a deliberate edit here.
 */
export const DEMO_ALLOWED_PATHS = [
  '/',
  '/cart',
  '/checkout',
  '/login',
  '/logout',
  '/orders',
  '/signup',
] as const

export type DemoAllowedPath = (typeof DEMO_ALLOWED_PATHS)[number]

/**
 * True when `path` (including its query string) is inside the allowlist.
 *
 * Product pages are `/product/<id>` with a controlled id set, so they are
 * matched by prefix and validated separately against DEMO_PRODUCT_IDS rather
 * than by trusting the shape of the string.
 */
export function isAllowedDemoPath(path: string): boolean {
  const pathname = path.split('?')[0] ?? '/'

  if ((DEMO_ALLOWED_PATHS as readonly string[]).includes(pathname)) return true

  const productId = /^\/product\/([a-z0-9-]+)$/.exec(pathname)?.[1]
  if (productId !== undefined) return (DEMO_PRODUCT_IDS as readonly string[]).includes(productId)

  return false
}

/** Kept in step with demo/data.mjs by a unit test, not by a comment. */
export const DEMO_PRODUCT_IDS = [
  'doi-tang-kolo',
  'akha-washing-station',
  'midnight-assembly',
  'khao-luang',
  'steel-v60',
  'filter-papers',
] as const