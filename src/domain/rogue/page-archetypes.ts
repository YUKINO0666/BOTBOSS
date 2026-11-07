import { z } from 'zod'

/**
 * The kinds of page a level's **route** may walk — **the shop's** ones.
 *
 * ## What an archetype is
 *
 * Not a URL — a **kind of page**. The demo store serves seven URLs and renders
 * nine kinds of page, because two of the kinds are states of a URL the shop
 * already serves:
 *
 * - `home` — the shop front (`/`): the catalogue, the search box, and the
 *   "add to basket" control on every card.
 * - `search` — the shop front **in its search state** (`/?q=…`): the same page,
 *   filtered.
 * - `list` — the catalogue as a list: the grid the front renders.
 * - `product` — one product's own page (`/product/<id>`).
 * - `basket` — `/cart`: the lines, the summary and the promo box.
 * - `promo` — the promo box inside the basket (a region of `/cart`).
 * - `checkout` — `/checkout`: the address form and the submit control.
 * - `orders` — `/orders`: what the customer has bought.
 * - `account` — the shop's account surfaces: the sign-up form, the sign-in
 *   form, and the header's account area (who the shop thinks you are).
 *
 * The list is **closed** on purpose (D-072 §3). A "new page" in a generated
 * level is a new *arrangement and content* of pages the shop already knows how
 * to render — never HTML that arrives from nowhere. A level that names a page
 * outside this list is refused, so the shop's renderer never has to cope with
 * something it has never seen.
 *
 * ## And the other apps' kinds (D-085)
 *
 * The list here is **the shop's**, because the shop is the app the arena has
 * today. A level is a **project under test** and the app is a **parameter**
 * (D-085), so another app brings its own kinds of page — and the closed list
 * that a level is held to is the **app's** (`apps/<kind>.ts`), not this one.
 * This module is where the shop's nine are written down; the catalogue that
 * holds them is `app-kinds.ts`.
 *
 * ## Why the list is a list of kinds and not of URLs
 *
 * A level's route is also the run's **allowlist** for that level (M9-T5), and
 * the allowlist is about paths. But the route is also about *what the plan
 * walks*, and the plan walks pages, not paths: the search state and the front
 * page are the same path and different pages, and the promo box is not a path
 * at all. Naming the kind keeps the two apart — the route says what the run
 * does, and the allowlist is built from the kinds that have a path.
 */
export const PAGE_ARCHETYPES = [
  'home',
  'product',
  'list',
  'basket',
  'checkout',
  'account',
  'search',
  'orders',
  'promo',
] as const

export const PageArchetypeSchema = z.enum(PAGE_ARCHETYPES)

export type PageArchetype = z.infer<typeof PageArchetypeSchema>
