import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import {
  PROBE_TIMEOUT_MS,
  classifyProbeFailure,
  type DemoProbe,
} from '@/domain/missions/web-world'
import { WORLD_COOKIE_NAME } from '@/domain/shop/world'
import { findProbeWorld } from '@/runner/orchestrator/shop-worlds'

/**
 * The arena's **liveness probe** — is the demo store up?
 *
 * ## What the probe asks, and what it does not
 *
 * The question is narrow: *does the shop answer?* So the probe asks the shop's
 * own front page, over loopback, from the server. It asks the **real** page and
 * not a health endpoint, so a shop that is up but **broken** — a front page
 * that throws — is still reported as broken (`bad-status`), and the Web World
 * says so instead of showing an empty frame that looks like a shop that
 * rendered nothing.
 *
 * ## Why the probe carries the world's cookie
 *
 * The store gives every visitor a world of its own, and a request without the
 * world's cookie gets a **new** world (D-079). A probe with no cookie therefore
 * mints a world on every page render — one throwaway world per render — and
 * the store keeps a bounded number of worlds, dropping the least recently used
 * when the bound is reached. A throwaway world can then be the one that is
 * dropped, and when it is a **real** visitor's world that is dropped, that
 * visitor's basket, promotion code, accounts and orders go with it.
 *
 * So the probe names **one** world and carries it: the arena holds the name in
 * its process (`findProbeWorld`), the store stands in that world, and the
 * probe stops making worlds nobody asked for. The name is a capability, so it
 * never reaches a client, a record, a reason or a log.
 *
 * ## Why the fetch is injected
 *
 * So a test can watch what went out without a network and without a port —
 * exactly as `src/runner/shop/arm-scenario.ts` does it. It does not choose the
 * address: the URL is the shop's own origin, always.
 */

export type ProbeStoreOptions = {
  /**
   * The fetch the probe makes. Injected so a test can answer without a
   * network. **It does not choose the address.**
   */
  fetchImpl?: typeof fetch
  /**
   * The world the probe stands in. Without one, the arena's own is used — the
   * same one every time, so the probe does not mint a world per render.
   */
  worldId?: string
  /** How long the shop may take to answer. */
  timeoutMs?: number
}

/**
 * Ask the shop whether it is up.
 *
 * Never throws: a shop that does not answer is a **reason**, and the region
 * that draws it says what a person can do about it.
 */
export async function probeStore(options: ProbeStoreOptions = {}): Promise<DemoProbe> {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? PROBE_TIMEOUT_MS
  const worldId = options.worldId ?? findProbeWorld(Date.now())

  try {
    const response = await fetchImpl(DEMO_ORIGIN, {
      headers: { cookie: `${WORLD_COOKIE_NAME}=${worldId}` },
      signal: AbortSignal.timeout(timeoutMs),
      // A liveness probe must not be answered from a cache: a cached 200 would
      // say "the shop is up" about a shop that has gone away.
      cache: 'no-store',
    })

    return response.ok
      ? { up: true, status: response.status }
      : { up: false, reason: 'bad-status', status: response.status }
  } catch (error) {
    return { up: false, reason: classifyProbeFailure(error) }
  }
}
