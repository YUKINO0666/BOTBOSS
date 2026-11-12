import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import { WORLD_COOKIE_NAME, isWorldName } from '@/domain/shop/world'

/**
 * Opening the shop's world (M9-T10).
 *
 * ## What this is
 *
 * The shop keeps its mutable state — the basket, the accounts, the orders,
 * the stock, the search cache — in a **world** per visitor, and the world is
 * named by a cookie (D-079). The arena names the world: it mints a uuid v4 and
 * hands the name to whoever is going to walk that shop.
 *
 * But a name is only a name until the shop **has** it. The store creates a
 * world the first time it is asked for one by name — *"a world named by the
 * arena that the store has not seen: it is made now, empty, and the store
 * stands in it"* — and the only way to ask is to arrive carrying the cookie.
 *
 * So this is that arrival: one request to the shop's front page, carrying the
 * world's name.
 *
 * ## Why the world is opened **before** it is armed
 *
 * The shop's arming door refuses a world it has never seen — *"there is no
 * world with that id"* — because a door that armed a world it had not made
 * would be arming nothing at all. So the order is fixed: the world is opened,
 * and then the level's scenario is armed **into** it.
 *
 * ## Why the name never appears in a reason
 *
 * The world's name is a **capability**: whoever holds it can read that shop's
 * basket, its accounts and its orders. A reason travels to a screen and to a
 * log, so a reason that carried the name would put a capability in both — and
 * the arena does not have to trust the shop not to.
 *
 * ## The fetch is injected
 *
 * So a test can watch what went out without a network and without a port —
 * exactly as `src/runner/shop/arm-scenario.ts` does it. It does not choose the
 * address: the URL is the shop's own origin, always.
 */

/** How long the shop may take to open a world. A shop this slow is a broken shop. */
const TIMEOUT_MS = 5_000

export type OpenWorldResult = { ok: true } | { ok: false; reason: string }

export type OpenWorldOptions = {
  /**
   * The fetch to use. Here so a test can answer without a network.
   *
   * **It does not choose the address**: the URL is the shop's own origin.
   */
  fetchImpl?: typeof fetch
}

/**
 * Open the world the arena named, so the shop has it.
 *
 * **A name that is not a world's name is refused** — the same rule the world's
 * own registry keeps (`src/domain/shop/world.ts`), because a name the shop
 * would reject is a name the arena must not put in front of it.
 */
export async function openShopWorld(
  worldId: string,
  options: OpenWorldOptions = {},
): Promise<OpenWorldResult> {
  if (!isWorldName(worldId)) {
    return { ok: false, reason: 'the shop was asked for a world whose name is not a world’s name' }
  }

  const fetchImpl = options.fetchImpl ?? fetch

  try {
    const response = await fetchImpl(DEMO_ORIGIN, {
      headers: { cookie: `${WORLD_COOKIE_NAME}=${worldId}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // A world is not a cacheable thing: the shop must stand in the world it
      // was asked for, not in the answer it gave last time.
      cache: 'no-store',
    })

    if (!response.ok) {
      return { ok: false, reason: `the demo store answered ${response.status}` }
    }

    return { ok: true }
  } catch {
    // **The reason carries no name.** See the note above.
    return { ok: false, reason: 'the demo store did not answer' }
  }
}
