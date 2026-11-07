import { SHOP_PREFIX } from './store-paths'

/**
 * The shop's links, rewritten for the arena's origin (D-071 §4, M8-T4).
 *
 * ## Why the links have to be rewritten
 *
 * The store writes **absolute** links: `href="/cart"`, `action="/cart/add"`.
 * An absolute path is resolved against the **origin**, so the moment the arena
 * serves the shop's pages from its own origin, every one of those links points
 * at the **arena** — `/cart` is the arena's page, not the shop's, and the
 * shop's own navigation would leave the frame and land on a 404.
 *
 * So the proxy rewrites them: the store's `/cart` becomes the arena's
 * `/shop/cart`, and the shop's navigation keeps working inside the frame.
 *
 * ## What is rewritten, and what is not
 *
 * Only the three attributes that carry a path in the shop's own HTML — `href`,
 * `action` and `src` — and only when the path is a **single-slash** path. A
 * protocol-relative URL (`//example.com/x`) is somebody else's page and is
 * left exactly as it is.
 *
 * The rewrite is **not** a search for the word "/shop" in the document. A
 * product called "/shop" would be rewritten twice; a sentence that mentions
 * the word would be mangled. The rule is about the attribute, not the text.
 */

/** The attributes that carry a path in the shop's HTML. */
const URL_ATTRIBUTE = /\b(href|action|src)="(\/(?!\/)[^"]*)"/g

/**
 * The shop's HTML, with its links pointing at the shop's window.
 *
 * The shop's home page is `/`, and the window's is the prefix itself — so
 * `/shop` and not `/shop/`, which the arena would answer with a redirect.
 */
export function rewriteShopHtml(html: string, prefix: string = SHOP_PREFIX): string {
  return html.replace(URL_ATTRIBUTE, (_match, attribute: string, path: string) => {
    return `${attribute}="${prefix}${path === '/' ? '' : path}"`
  })
}

/**
 * The shop's redirect, pointed at the shop's window.
 *
 * The shop redirects after a form is posted (`/cart/add` answers `/cart`), and
 * a redirect that still names the shop's own path would take the frame off the
 * arena and onto a 404. The query string is kept exactly as it was: it carries
 * the shop's own words — the message, the error — and those are the shop's to
 * say.
 */
export function rewriteShopLocation(location: string, prefix: string = SHOP_PREFIX): string {
  if (!location.startsWith('/') || location.startsWith('//')) return location

  const questionMark = location.indexOf('?')
  const path = questionMark === -1 ? location : location.slice(0, questionMark)
  const query = questionMark === -1 ? '' : location.slice(questionMark)

  return `${prefix}${path === '/' ? '' : path}${query}`
}

/**
 * The shop's cookies, kept inside the shop's window.
 *
 * Two things happen here, and both of them matter:
 *
 * 1. **The world's cookie is dropped.** The name of a world is a **capability**
 *    (D-079): whoever holds it can read that shop's basket, its accounts and
 *    its orders. It never reaches the client — not in the plan, the evidence,
 *    the report, the URL, the database, and not in a cookie jar either. The
 *    proxy holds the name and sends it upstream; the browser is never told.
 * 2. **The path is narrowed.** The store's own cookie says `Path=/`, which
 *    would make it travel with every request to the arena — the shop's
 *    session in the arena's cookie jar. It is scoped to the shop's window
 *    instead, so the shop's cookie stays in the shop.
 *
 * `null` means the cookie is **dropped**, not emptied: a browser that is told
 * to clear a cookie it never had is told to do nothing.
 */
export function rewriteShopSetCookie(header: string, prefix: string = SHOP_PREFIX): string | null {
  const parts = header.split(';').map((part) => part.trim()).filter((part) => part.length > 0)
  const first = parts[0] ?? ''

  const equals = first.indexOf('=')
  const name = equals === -1 ? first : first.slice(0, equals)
  const value = equals === -1 ? '' : first.slice(equals + 1)

  if (name === 'world') return null

  const rest = parts.slice(1)
  const withoutPath = rest.filter((part) => !/^path=/i.test(part))

  return [`${name}=${value}`, ...withoutPath, `Path=${prefix}`].join('; ')
}
