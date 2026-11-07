import { arenaDatabase, type Db } from '@/db/database'
import { deployment, type Deployment } from '@/runner/http/deployment'
import { resolvePerson } from '@/runner/http/person'
import {
  findPersonWorld,
  nameWorld,
  rememberPersonWorld,
} from '@/runner/orchestrator/shop-worlds'
import { proxyShopRequest } from '@/runner/shop/shop-proxy'

/**
 * The shop's window: the arena serves the demo store's pages from its own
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
 * - **which paths are published** — `src/domain/shop/store-paths.ts`;
 * - **what the proxy does with the request** — `src/runner/shop/shop-proxy.ts`.
 *
 * This file is the wiring: who is asking, which shop they are standing in,
 * and the two calls that answer those questions.
 *
 * ## Who is standing in the shop
 *
 * The **person** — not the run. A run stands in its own world (D-079), and the
 * person looking at the shop stands in another one, so two people in the room
 * are not looking at the same basket. The world's name is the arena's to hold:
 * it is minted here, remembered here, and never sent to the browser (D-079).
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
 * The wiring is handed in — the database, the deployment, the clock — so a test
 * can stand the window up in a **room** and ask it the question that only a
 * room can answer: *what happens to a request that belongs to nobody?* On
 * loopback there is no such request, so a test that could only run on
 * loopback would never ask it.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The catch-all's own shape: `/shop` has no segments, `/shop/cart` has one. */
type Context = {
  params: Promise<{ path?: string[] }>
}

/** What the window depends on. Every one of them is injectable. */
export type ShopHandlerDeps = {
  /** The arena's own records. */
  db: () => Db
  /** How the arena is running: local, or a room. */
  config: () => Deployment
  /** The clock. */
  now: () => number
  /** The proxy itself. Injected so a test can watch what went to the store. */
  proxy?: typeof proxyShopRequest
}

/**
 * The window, with its wiring handed in.
 */
export function createShopHandler(deps: ShopHandlerDeps) {
  return async function serve(request: Request, context: Context): Promise<Response> {
    const person = resolvePerson(request, deps.db, deps.config())
    if (person === null) {
      return new Response('This window belongs to nobody — sign in first.', {
        status: 403,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }

    const { path } = await context.params

    const proxy = deps.proxy ?? proxyShopRequest
    return proxy(request, path, {
      worldId: worldFor(person.id, deps.now()),
      clientKey: callerKey(request),
    })
  }
}

/**
 * The world this person is standing in, minted the first time they look.
 *
 * The name is a uuid v4 (`nameWorld`), because a world's name is a capability
 * (D-079). It is remembered in the process and never given to the browser.
 */
function worldFor(personId: string, now: number): string {
  const existing = findPersonWorld(personId, now)
  if (existing !== undefined) return existing

  const worldId = nameWorld()
  rememberPersonWorld(personId, worldId, now)
  return worldId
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
