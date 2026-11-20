import { arenaDatabase, type Db } from '@/db/database'
import { deployment, type Deployment } from '@/runner/http/deployment'
import { resolvePerson } from '@/runner/http/person'
import { nameWorld } from '@/runner/orchestrator/shop-worlds'
import { proxyShopRequest } from '@/runner/shop/shop-proxy'
import { armDemoScenario } from '@/runner/shop/arm-scenario'
import { openShopWorld } from '@/runner/shop/open-world'
import { appOwningPath } from '@/domain/rogue/apps/published-paths'
import type { AppKindId } from '@/domain/rogue/app-kinds'
import type { Scenario } from '@/domain/rogue/scenario'
import {
  BOOKING_SCENARIO_SHAPES,
  deriveBookingScenario,
  drawBookingContent,
} from '@/domain/rogue/apps/booking'
import {
  BOARD_SCENARIO_SHAPES,
  deriveBoardScenario,
  drawBoardContent,
} from '@/domain/rogue/apps/task-board'
import {
  HELPDESK_SCENARIO_SHAPES,
  deriveHelpdeskScenario,
  drawHelpdeskContent,
} from '@/domain/rogue/apps/helpdesk'
import {
  LEDGER_SCENARIO_SHAPES,
  deriveLedgerScenario,
  drawLedgerContent,
} from '@/domain/rogue/apps/ledger'
import type { ContentDrawRequest, ContentDrawResult } from '@/domain/rogue/app-kind'
import { shopPathFromSegments } from '@/domain/shop/store-paths'

/**
 * The room's window: the arena serves the demo store's pages from its own
 * origin (D-071 §4, M8-T4).
 *
 * ## Why the window exists
 *
 * The store stays on loopback (D-017) and the arena proxies it, so the only
 * thing facing the internet is the arena. The frame in the Web World points
 * here, and the browser never learns the store's address — on the open
 * internet `127.0.0.1:3101` would be the *visitor's* loopback, and the frame
 * would load nothing.
 *
 * The rules themselves live in two places, both testable without a browser:
 *
 * - **which paths are published** — `src/domain/shop/store-paths.ts`, and the
 *   closed list it judges is **built** from the app kinds' own reach tables
 *   (`src/domain/rogue/apps/published-paths.ts`);
 * - **what the proxy does with the request** — `src/runner/shop/shop-proxy.ts`.
 *
 * This file is the wiring: who is asking, **which app** they are standing in,
 * and the two calls that answer those questions.
 *
 * ## The five apps (D-085, D-094)
 *
 * The store hosts **five** apps today, and a **world is one app**: the store
 * hands a board's world to the board's handlers, and each app's paths answer
 * *not found* in the other's world. So the window does not publish everything
 * the store serves — it publishes the paths of **the app the viewer's world
 * is**, and the path says which app that is.
 *
 * And a viewer's world is a world **of that app**: the arena mints one per
 * person and app, and arms it for the app — the board's world is armed as the
 * board, so the board's pages answer in it. The **shop** is the one app that
 * is not armed: the store's own default world is the shop, with the demo's
 * real catalogue and its shipped faults, and a room that armed the shop would
 * be serving a shop the missions do not walk.
 *
 * ## Who may look
 *
 * The window is behind the room's door (`src/proxy.ts`): in the room, a request
 * without a signed session is refused. The check is repeated here, because a
 * route that decides who may read something should not rely on a file
 * elsewhere having remembered to ask.
 *
 * ## Why it is a factory
 *
 * The wiring is handed in — the database, the deployment, the clock, and the
 * two calls that talk to the store — so a test can stand the window up in a
 * **room** and ask it the question that only a room can answer: *what happens
 * to a request that belongs to nobody?* On loopback there is no such request,
 * so a test that could only run on loopback would never ask it.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The catch-all's own shape: `/shop` has no segments, `/shop/cart` has one. */
type Context = {
  params: Promise<{ path?: string[] }>
}

/** How long a world's name waits to be asked about. */
const WORLD_TTL_MS = 60 * 60 * 1000

/**
 * The seed the room's apps are drawn from.
 *
 * **The same for everybody**: the catalogue is shared (D-079) and the room is
 * a place to look around, not a level to play — the boss lives in a level, and
 * a room that drew a different app for every visitor would be a lottery
 * rather than a shop window.
 */
const ROOM_SEED = 'arena-room'

/** What the proxy may depend on. Every one of them is injectable. */
export type ShopHandlerDeps = {
  /** The arena's own records. */
  db: () => Db
  /** How the arena is running: local, or a room. */
  config: () => Deployment
  /** The clock. */
  now: () => number
  /** The proxy itself. Injected so a test can watch what went to the store. */
  proxy?: typeof proxyShopRequest
  /** Open the world the arena named, so the store has it. */
  open?: (worldId: string) => Promise<{ ok: boolean; reason?: string }>
  /** Arm the app in the world the arena named. */
  arm?: (scenario: Scenario, worldId: string) => Promise<{ ok: boolean; reason?: string }>
}

/**
 * The window, with its wiring handed in.
 */
export function createShopHandler(deps: ShopHandlerDeps) {
  const open = deps.open ?? ((worldId: string) => openShopWorld(worldId))
  const arm =
    deps.arm ?? ((scenario: Scenario, worldId: string) => armDemoScenario(scenario, { worldId }))

  return async function serve(request: Request, context: Context): Promise<Response> {
    const person = resolvePerson(request, deps.db, deps.config())
    if (person === null) {
      return new Response('This window belongs to nobody — sign in first.', {
        status: 403,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }

    const { path } = await context.params
    const now = deps.now()

    // **Which app is this request for?** The path says, and the path is read
    // off the closed list the app kinds' reach tables build — so a path no app
    // owns is not an app's page, and the window answers *not found*.
    const built = shopPathFromSegments(path)
    const app: AppKindId | undefined = built.ok ? appOwningPath(built.path) : undefined

    // **Which world is this person standing in?** One per person *and* app:
    // a world is one app (D-094), so a person looking at the board and a
    // person looking at the shop are standing in two different worlds.
    const world = worldFor(person.id, app, now)

    if (world.fresh) {
      // A world that was just made is a world the store has not seen, and the
      // store's arming door refuses a world it has never seen. So the world is
      // **opened** first and **armed** after it.
      const armed = await armWorld(app, world.worldId, open, arm)
      if (!armed.ok) {
        return new Response('The shop did not answer — try again in a moment.', {
          status: 502,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        })
      }
    }

    const proxy = deps.proxy ?? proxyShopRequest
    return proxy(
      request,
      path,
      {
        worldId: world.worldId,
        clientKey: callerKey(request),
        ...(app === undefined ? {} : { app }),
      },
      {
        // The store forgets every world when it is reset, and a world that is
        // made again is born in the shop — so the window puts the world back
        // when the store says the page is not there.
        ensureApp: async (worldId: string, wanted: AppKindId) => {
          const restored = await armWorld(wanted, worldId, open, arm)
          return restored.ok
        },
      },
    )
  }
}

/**
 * Put the world in the app the window is standing in.
 *
 * The **shop** is not armed: the store's own default world is the shop, with
 * the demo's catalogue and its shipped faults, and the missions walk that
 * shop. Every other app is armed with **its own** scenario — the app as it
 * is, with no fault switched on, because the board's, the desk's, the
 * helpdesk's and the program's faults all ship off and the boss lives in a
 * level, not in a room.
 */
async function armWorld(
  app: AppKindId | undefined,
  worldId: string,
  open: (worldId: string) => Promise<{ ok: boolean; reason?: string }>,
  arm: (scenario: Scenario, worldId: string) => Promise<{ ok: boolean; reason?: string }>,
): Promise<{ ok: boolean; reason?: string }> {
  if (app === undefined || app === 'shop') return { ok: true }

  const scenario = roomScenario(app)
  if (!scenario.ok) return { ok: false, reason: scenario.reason }

  const opened = await open(worldId)
  if (!opened.ok) return { ok: false, reason: opened.reason }

  return arm(scenario.scenario, worldId)
}

/**
 * The scenario the room's app is armed with.
 *
 * The app's **own** modules draw it and shape it (D-085): the app knows what
 * a task is and what a service costs, and the arena asks the app rather than
 * learning what a task is. The faults are **off** — a room shows the app a
 * person would meet.
 */
function roomScenario(
  app: AppKindId,
): { ok: true; scenario: Scenario } | { ok: false; reason: string } {
  const shape = ROOM_SHAPES[app]
  const drawer = ROOM_DRAWERS[app]
  const deriver = ROOM_DERIVERS[app]
  if (shape === undefined || drawer === undefined || deriver === undefined) {
    return { ok: false, reason: `the room does not know how to open a ${app}` }
  }

  const drawn = drawer({ seed: ROOM_SEED, shape })
  if (!drawn.ok) return { ok: false, reason: drawn.reason }

  const derived = deriver({ shape, content: drawn.content, armedFaults: [] })
  if (!derived.ok) return { ok: false, reason: derived.reason }

  return { ok: true, scenario: derived.scenario }
}

/** The shape each app performs in the room. */
const ROOM_SHAPES: Readonly<Record<AppKindId, string | undefined>> = {
  shop: undefined,
  'task-board': BOARD_SCENARIO_SHAPES.at(0),
  booking: BOOKING_SCENARIO_SHAPES.at(0),
  helpdesk: HELPDESK_SCENARIO_SHAPES.at(0),
  ledger: LEDGER_SCENARIO_SHAPES.at(0),
}

/** Each app's own drawer (D-085). */
const ROOM_DRAWERS: Readonly<Record<AppKindId, ((request: ContentDrawRequest) => ContentDrawResult) | undefined>> =
  {
    shop: undefined,
    'task-board': drawBoardContent,
    booking: drawBookingContent,
    helpdesk: drawHelpdeskContent,
    ledger: drawLedgerContent,
  }

/** Each app's own way of turning its content into a scenario (D-085). */
type Deriver = (request: {
  shape: string
  content: readonly unknown[]
  armedFaults: readonly string[]
}) => { ok: true; scenario: Scenario } | { ok: false; reason: string }

const ROOM_DERIVERS: Readonly<Record<AppKindId, Deriver | undefined>> = {
  shop: undefined,
  'task-board': deriveBoardScenario,
  booking: deriveBookingScenario,
  helpdesk: deriveHelpdeskScenario,
  ledger: deriveLedgerScenario,
}

/**
 * The worlds the window is holding, on `globalThis`.
 *
 * On `globalThis` for the same reason the run records are: the dev server
 * reloads a route module when its source changes, and a world whose name
 * vanished with the reload would leave a visitor standing in a shop the
 * store has never heard of.
 */
const WORLD_KEY = '__botBossRoomWorlds'

type RoomWorld = {
  /** The world's name. */
  worldId: string
  /** The app the world is (D-094). */
  app: AppKindId
  /** When the visitor was last here. */
  namedAt: number
}

function worldStore(): Map<string, RoomWorld> {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[WORLD_KEY]
  if (existing instanceof Map) return existing as Map<string, RoomWorld>

  const store = new Map<string, RoomWorld>()
  holder[WORLD_KEY] = store
  return store
}

/** Forget every world the window is holding. For tests. */
export function clearRoomWorlds(): void {
  worldStore().clear()
}

/**
 * The world this person is standing in, for this app.
 *
 * One per person **and** app: a world is one app (D-094), so a person looking
 * at the board and a person looking at the shop are in two worlds, and the
 * basket in one is not the basket in the other.
 *
 * The window **slides**: a person who keeps looking keeps their world, and a
 * person who goes away for an hour comes back to a new one.
 */
function worldFor(
  personId: string,
  app: AppKindId | undefined,
  now: number,
): { worldId: string; fresh: boolean } {
  const key = `${personId}:${app ?? 'shop'}`
  const store = worldStore()
  const existing = store.get(key)

  if (existing !== undefined) {
    const age = now - existing.namedAt
    if (age <= WORLD_TTL_MS) {
      // The person is here now.
      existing.namedAt = now
      return { worldId: existing.worldId, fresh: false }
    }
    store.delete(key)
  }

  const worldId = nameWorld()
  store.set(key, { worldId, app: app ?? 'shop', namedAt: now })
  return { worldId, fresh: true }
}

/**
 * Who is calling, as far as the request says.
 *
 * The same grouping the arena's own door uses: behind the room's proxy this is
 * the forwarded address; on loopback it is the host, which every local caller
 * shares — which is the right grouping there, because on loopback the machine
 * is the perimeter.
 */
function callerKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded !== null) {
    const first = forwarded.split(',')[0]?.trim()
    if (first !== undefined && first.length > 0) return first
  }
  return request.headers.get('host') ?? 'unknown'
}

/** The window as the arena runs it. */
const handler = createShopHandler({
  db: () => arenaDatabase(),
  config: () => deployment(),
  now: () => Date.now(),
})

export async function GET(request: Request, context: Context): Promise<Response> {
  return handler(request, context)
}

export async function POST(request: Request, context: Context): Promise<Response> {
  return handler(request, context)
}
