import { DEMO_TARGET } from '@/runner/target/target-url'
import { checkLocalRequest } from '@/runner/http/same-origin'
import { scopeOf } from '@/domain/people/scope'
import { defaultCaller, type CallerIdentifier } from '@/app/_lib/caller'
import { browserExecution } from '@/runner/orchestrator/browser-execution'
import { persistToArenaDatabase, saveLevelToArenaDatabase } from '@/runner/orchestrator/arena-persistence'
import { createLevelAuthor } from '@/runner/orchestrator/level-author-factory'
import {
  LevelRuns,
  type LevelConfirmOutcome,
  type LevelPrepareOutcome,
} from '@/runner/orchestrator/level-runs'

/**
 * The level's door (M9-T10).
 *
 * The third door, beside the mission's door (`/api/runs`) and the hunt's door.
 * It does what the mission's door does and nothing more: a plan is **prepared**
 * and shown, a person **confirms** it, and the run happens.
 *
 * ## The order, and why it is D-035's order
 *
 * - **`prepare`** — a level is drawn, the shop is armed for it, a plan is built
 *   from the level and comes back **as shown to a person**: every step with
 *   what it may do and why, and every check the plan expects. **Nothing
 *   runs.**
 * - **`confirm`** — the browser names the plan it approves, and the run happens
 *   in the shop that was armed, in the world that was armed in it.
 *
 * ## What the browser may send
 *
 * Two things, and nothing else:
 *
 * - `prepare` — the **app** the level is a level of, and nothing more. The app
 *   is the **project under test** (D-085), and it is **public**: the catalogue
 *   is in the client's reach and the public level names its app, so a browser
 *   that names an app is choosing *what to test* and not *what is wrong with
 *   it*. **It is not the boss** — the private face (D-072 §5) does not move:
 *   a `prepare` still names **no level**, so nobody chooses their own fault.
 *   The name is checked against the **catalogue** before anything is drawn
 *   (D-110), and a name nobody knows is refused with the catalogue's own
 *   reason.
 * - `confirm` — the **id** of the plan and the **name** of the person who
 *   approves it. The plan itself is not sent: the digest is a hash and not a
 *   secret, so a client that could send a plan with a matching digest could
 *   send a plan of its own making and the approval would be a formality
 *   (D-044). The server runs the copy it issued.
 *
 * **The body is strict**, like every other body in this project: a request
 * that carries a field nobody asked for is refused.
 *
 * ## What the route will not do
 *
 * - It will not run a plan that was never prepared, and it will not run a plan
 *   that came from the **mission's** door — the three doors share one store of
 *   prepared plans, and a mission's plan was not armed in a world.
 * - It will not run a plan that belongs to **somebody else** (D-071): the
 *   scope is the caller's, and the pending plan remembers its owner.
 * - It will not run anything without a name on the confirmation.
 * - It will not accept a request from another site, or from another machine
 *   (the shared guard in `src/runner/http/same-origin.ts`).
 * - It will not arm a shop it could not record, and it will not run a plan
 *   whose shop is no longer held.
 *
 * Server-only. This route launches a browser.
 */

/** A level's door reads no request body it cannot parse, and must not be cached. */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** What the browser asked for. */
type LevelRequestBody =
  | { action: 'prepare'; app: string; itemId?: string }
  | { action: 'confirm'; planId: string; by: string }

/**
 * The level's runs, for the process.
 *
 * The **author** is chosen from the environment, once: the procedural author
 * when no model is configured, the model author when there is (D-046). There is
 * no fallback between them — a model path that cannot write a level says so,
 * and never quietly draws one and calls it `llm` (rule 8).
 */
const levelRuns = new LevelRuns({
  target: DEMO_TARGET,
  author: createLevelAuthor(),
  execute: browserExecution,
  // The run's records are written down when it finishes (M5), and they say
  // **which level** the run played.
  persist: persistToArenaDatabase(),
  // The level and its boss are written down when the level is prepared, so the
  // run's row has a level to point at.
  saveLevel: saveLevelToArenaDatabase(),
})

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/**
 * The route, as a function of the runs it drives.
 *
 * The handler takes its `LevelRuns` as an argument, so a test can hand it one
 * whose executor never opens a browser — the route's own decisions (who may
 * call it, what it accepts, what it refuses) are then testable on their own.
 */
export function createLevelsHandler(
  runs: LevelRuns,
  identify: CallerIdentifier = defaultCaller,
): (request: Request) => Promise<Response> {
  return async function handle(request: Request): Promise<Response> {
    const guard = checkLocalRequest(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    // The room's door (D-071): in the room, a request with no session belongs
    // to nobody, and nobody drives a browser.
    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }

    // **Whose rows this request touches** (M8-T2). The scope is carried down
    // into the level's rows and the plan's owner, so a level prepared for one
    // person cannot be approved by another.
    const scope = scopeOf(caller)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json({ ok: false, reason: 'the request body was not JSON' }, 400)
    }

    const parsed = parseBody(body)
    if (!parsed.ok) {
      return json({ ok: false, reason: parsed.reason }, 400)
    }

    if (parsed.body.action === 'prepare') {
      const outcome: LevelPrepareOutcome = await runs.prepare(
        scope,
        parsed.body.app,
        parsed.body.itemId,
      )
      if (!outcome.ok) {
        return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
      }
      return json(
        {
          ok: true,
          prepared: outcome.prepared,
          level: outcome.level,
          levelId: outcome.levelId,
        },
        200,
      )
    }

    const outcome: LevelConfirmOutcome = await runs.confirm(
      parsed.body.planId,
      parsed.body.by,
      scope,
    )
    if (!outcome.ok) {
      return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
    }
    return json({ ok: true, run: outcome.run }, 200)
  }
}

/** The route the application serves. */
export async function POST(request: Request): Promise<Response> {
  return createLevelsHandler(levelRuns)(request)
}

/**
 * What the browser asked for, or why it cannot be understood.
 *
 * **The body is strict**, for the same reason every other schema in this
 * project is `.strict()`: nothing may ride along with an otherwise-valid
 * request.
 */
function parseBody(
  body: unknown,
): { ok: true; body: LevelRequestBody } | { ok: false; reason: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, reason: 'the request body is not an object' }
  }

  const raw = body as Record<string, unknown>

  if (raw.action === 'prepare') {
    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'app' && key !== 'itemId',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a prepare request does not have`,
      }
    }

    // **The app the level is a level of** (D-110). It is the one thing a
    // prepare request names, and it has to be there: a request that says
    // nothing would leave the door to guess which project under test to send
    // a person into, and a door that guesses is a door with two answers.
    const app = raw.app
    if (typeof app !== 'string' || app.trim() === '') {
      return {
        ok: false,
        reason: 'the prepare request does not say which app to play',
      }
    }

    // **The item the run will carry** (M9-T29) — **optional** ✅ ✅, and it is
    // the **second** thing a prepare request may name ✅ ✅.
    //
    // **It is public** ✅ ✅ — the item's id is the catalogue's ✅ ✅, and it
    // says *what to carry* ✅ ✅ and not *what is wrong* ✅ ✅ ✅ — the same
    // shape as the app ✅ ✅ ✅. **The server checks it** ✅ ✅: the person
    // must **hold** the item ✅ ✅ (D-073 §3's rule 2 ✅ ✅), and a client that
    // names an item it has not earned is refused ✅ ✅ ✅.
    const rawItemId = raw.itemId
    if (rawItemId !== undefined && (typeof rawItemId !== 'string' || rawItemId.trim() === '')) {
      return {
        ok: false,
        reason: 'the request names an item, but not one the arena could read',
      }
    }
    const itemId = typeof rawItemId === 'string' ? rawItemId.trim() : undefined

    return {
      ok: true,
      body: {
        action: 'prepare',
        app,
        ...(itemId === undefined ? {} : { itemId }),
      },
    }
  }

  if (raw.action === 'confirm') {
    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'planId' && key !== 'by',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a confirm request does not have`,
      }
    }

    const planId = raw.planId
    if (typeof planId !== 'string' || planId.trim() === '') {
      return { ok: false, reason: 'the request does not say which plan it approves' }
    }
    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the plan' }
    }
    return { ok: true, body: { action: 'confirm', planId, by } }
  }

  return {
    ok: false,
    reason: `the request asks for ${JSON.stringify(raw.action ?? null)}, and this route knows only "prepare" and "confirm"`,
  }
}
