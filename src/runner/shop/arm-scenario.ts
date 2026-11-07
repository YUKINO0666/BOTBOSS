import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import { parseScenario, type Scenario } from '@/domain/rogue/scenario'

/**
 * Arming the shop a run will walk through.
 *
 * ## What this is
 *
 * A level is a **shop** with different numbers (M9-T3), so before a run the
 * shop has to be told what it is. The demo store has a door for that —
 * `POST /__test__/scenario` — and this is the arena's way through it.
 *
 * ## Why it is a server-side call, and never a run's
 *
 * The door answers only to a request carrying `X-Demo-Reset: 1`, exactly like
 * the reset hook (D-024): a cross-origin form post cannot set that header, and
 * a cross-origin fetch cannot send it without a preflight the store never
 * answers. And the door is **not** in the runner's navigation allowlist, so a
 * run may never re-arm the shop it is testing — a plan that could arm the shop
 * could turn it into whatever it liked and then report on it (a finding about
 * a shop the plan wrote itself).
 *
 * So the arming happens here, on the server, before the browser opens.
 *
 * ## Why the scenario is checked twice
 *
 * Once here, against the arena's own schema, and once at the shop, against
 * the shop's own checker. The two are held to each other by a unit test, so
 * "the arena's shape" and "the shop's shape" cannot drift. The arena's check
 * is also the one that stops a bad scenario from reaching the socket at all.
 *
 * ## Why this never throws
 *
 * A shop that will not arm is a **reason**, and the run that was about to
 * start is refused with it — not run against a shop whose numbers nobody can
 * vouch for, and not crashed.
 */

/** The shop's own door. */
const SCENARIO_PATH = '/__test__/scenario'

/** An arming is immediate and local. A shop this slow is a broken shop. */
const TIMEOUT_MS = 5_000

export type ArmScenarioResult = { ok: true } | { ok: false; reason: string }

export type ArmScenarioOptions = {
  /**
   * The world to arm. Without one the scenario waits for the next world to
   * be made — the path a browser with no cookie of its own takes.
   */
  worldId?: string
  /**
   * The fetch to use. Here so a test can answer without a network, exactly as
   * `src/runner/target/target-pages.ts` does it. **It does not choose the
   * address**: the URL is built from the shop's own origin.
   */
  fetchImpl?: typeof fetch
}

/**
 * Arm the demo shop.
 *
 * The world's name is a **capability** (D-079): whoever holds it can read that
 * shop's basket, its accounts and its orders. So it is never logged, never put
 * in a reason, and never reaches the evidence.
 */
export async function armDemoScenario(
  scenario: Scenario,
  options: ArmScenarioOptions = {},
): Promise<ArmScenarioResult> {
  // The arena's own check first: a scenario the arena cannot vouch for does
  // not reach the socket.
  const parsed = parseScenario(scenario)
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason }
  }

  // The scenario **names the app it arms** (D-085): the door belongs to the
  // shop, and a scenario that did not say which app it was for could be armed
  // into the wrong one.
  //
  // The name is **the scenario's own** (M9-T18): the board's scenario carries
  // `app: 'task-board'` and the shop's carries none — absent means the shop —
  // so the same door arms whichever app the level is a level of. It used to
  // be written here, and a hard-coded `'shop'` would have armed a task board
  // as a coffee shop.
  const body: { scenario: Scenario; worldId?: string } = {
    scenario: parsed.scenario,
  }
  if (options.worldId !== undefined) body.worldId = options.worldId

  const fetchImpl = options.fetchImpl ?? fetch

  try {
    const response = await fetchImpl(`${DEMO_ORIGIN}${SCENARIO_PATH}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'X-Demo-Reset': '1',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })

    if (!response.ok) {
      // The shop's own reason, when it gives one. It never carries a world.
      let reason = `the demo store answered ${response.status}`
      try {
        const answer = (await response.json()) as { reason?: unknown }
        if (typeof answer.reason === 'string' && answer.reason.length > 0) {
          reason = answer.reason
        }
      } catch {
        // A shop that answered with something that is not JSON still refused.
      }
      // **A reason never carries the world's name.** The name is a capability:
      // whoever holds it can read that shop's basket, its accounts and its
      // orders. A reason travels to a screen and to a log, so a shop that
      // echoed the name back would put a capability in both — and the arena
      // does not have to trust the shop not to.
      if (options.worldId !== undefined && reason.includes(options.worldId)) {
        reason = `the demo store answered ${response.status}`
      }
      return { ok: false, reason }
    }

    return { ok: true }
  } catch {
    return { ok: false, reason: 'the demo store did not answer' }
  }
}
