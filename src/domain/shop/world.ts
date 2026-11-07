/**
 * The shop's world: which basket, which accounts, which orders (D-079).
 *
 * ## What a world is
 *
 * The demo store used to have **one** mutable state that every visitor shared:
 * one basket, one stock, one list of accounts, one list of orders. Two things
 * were true at once, and both of them were wrong:
 *
 * - a run that inherited somebody else's basket could report a defect that
 *   was not there; and
 * - **the same mission run twice gave two different answers** — the second
 *   run's sign-up was refused because the first run had already taken the
 *   address, so the second run found fewer defects than the first.
 *
 * A finding has to be defensible, and a shop that answers differently the
 * second time is not one. So the mutable state moved into the **world**, and
 * the world is named by a cookie.
 *
 * ## Who names a world
 *
 * **The arena names it** (D-079, PM, 2026-11-06). The arena mints a uuid per
 * run chain and seeds the run's browser with exactly one cookie naming it.
 * The alternative — the store names the world and the arena reads the cookie
 * back out of the browser — was not taken: the arena would have to read a
 * credential out of a browser to learn which shop it was in, and a browser is
 * not a place a credential is read from.
 *
 * The store accepts a **uuid** as a world's name and nothing else. A name that
 * is not a uuid is refused and replaced, because a name a client can choose is
 * a name a client can *collide*: `world=main` would put every visitor in the
 * same shop. A uuid is 122 bits of somebody else's randomness, so it cannot
 * be collided on purpose and cannot be guessed.
 *
 * ## The world's name is a capability
 *
 * Whoever holds a world's name can read that shop's basket, its accounts and
 * its orders. So the name never reaches the plan, the evidence, the report,
 * the URL, the database or the client: it is held in memory on the server, and
 * where it has to be compared it is compared as a digest.
 */

/** The cookie that names the world a visitor is standing in. */
export const WORLD_COOKIE_NAME = 'world'

/**
 * The shape of a world's name: a uuid **v4**, and nothing else.
 *
 * The version matters. A v1 uuid is built from a timestamp and the machine's
 * network address, so it can be guessed; a v4 is random, so it cannot. The
 * store refuses a name that is not a v4, which is what stops a client from
 * choosing the name of a shop it wants to walk into.
 */
const WORLD_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/**
 * Is this a name a world may be called?
 *
 * The store asks this of every `world` cookie it is handed, and the arena
 * asks it of every name it mints.
 */
export function isWorldName(value: string): boolean {
  return WORLD_NAME.test(value)
}

/**
 * The one cookie a run's browser is given (D-079).
 *
 * Not a credential: it says **which shop** the run is in, not **who** the run
 * is. The account's own credential is a separate cookie, and a run never
 * carries one — it signs in itself, if the plan says so.
 */
export type WorldSeed = {
  /** The cookie's name. */
  name: string
  /** The world's name — the value of the cookie. */
  value: string
  /** The origin the cookie is scoped to: the target the run is against. */
  origin: string
}
