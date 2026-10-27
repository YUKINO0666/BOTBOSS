import { DEMO_ORIGIN } from '@/domain/targets/allowlist'

/**
 * Resetting the shop the runs walk through.
 *
 * One demo store serves every raid, and its state — the basket, the accounts,
 * the orders, the sticky promotion code — survives from one run to the next.
 * That matters more in a campaign than it did in a single mission: a campaign
 * is **many** raids through **one** shop, and a raid that inherits the last
 * raid's basket is a raid whose numbers are not its own.
 *
 * So the arena resets the shop at the points where a clean shop is the honest
 * starting point:
 *
 * - the **first wave of a raid** — the raid's own route starts from a shop
 *   nobody has touched;
 * - a **re-verification** — a proof has to stand on its own, not on whatever
 *   the run before it left behind.
 *
 * And **not** between the waves of one raid: a wave that follows another is
 * continuing the same journey, and the shop's own state is part of what the
 * wave is looking at. That is the shop-state policy, and it is pure
 * (`src/domain/campaign/shop-state.ts`).
 *
 * ## Why this is a server-side call
 *
 * The store's reset hook answers only to a request carrying `X-Demo-Reset: 1`
 * (D-024), and it is deliberately **not** in the runner's navigation allowlist:
 * a run may never navigate to a reset endpoint. So the reset is done by the
 * arena, on the server, between runs — never by the browser, and never by a
 * plan.
 *
 * The function never throws: a shop that will not reset is a **reason**, and
 * the run that was about to start is refused with it rather than being run
 * against a shop whose state nobody can vouch for.
 */

/** The store's own reset hook. */
const RESET_PATH = '/__test__/reset'

/** A reset is immediate and local. A store this slow is a broken store. */
const TIMEOUT_MS = 5_000

/**
 * Reset the demo store.
 *
 * The answer says what happened: the arena must never claim a reset that did
 * not happen, because the next run's numbers depend on it.
 */
export async function resetDemoShop(): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const response = await fetch(`${DEMO_ORIGIN}${RESET_PATH}`, {
      method: 'POST',
      headers: { 'X-Demo-Reset': '1' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })

    if (!response.ok) {
      return { ok: false, reason: `the demo store answered ${response.status}` }
    }

    return { ok: true }
  } catch {
    return { ok: false, reason: 'the demo store did not answer' }
  }
}
