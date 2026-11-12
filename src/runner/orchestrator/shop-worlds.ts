import { randomUUID } from 'node:crypto'

import { isWorldName } from '@/domain/shop/world'

/**
 * Which shop a run is standing in (D-079).
 *
 * ## The arena names the world
 *
 * The demo store keeps its mutable state — the basket, the accounts, the
 * orders, the stock — in a **world** per visitor, and the world is named by a
 * cookie. The arena mints that name: a uuid per run chain, handed to the run's
 * browser as the one cookie it starts with. The alternative (the store names
 * the world and the arena reads the cookie back out of the browser) was not
 * taken, because reading a credential out of a browser is not a thing this
 * project does.
 *
 * So the arena has to remember which world a run is standing in — long enough
 * for a **follow-up run** to stand in the same one. The Explorer and the Chaos
 * Tester do not start from nothing: they carry on from the run they follow
 * (M3-T4, M7), and a suggestion that says *"the customer has a record of their
 * own order"* is a suggestion about **that** customer's shop. A follow-up run
 * in a fresh world would find nothing, and would report the nothing as a
 * finding.
 *
 * ## Why this is not the run's record
 *
 * The world's name is a **capability**: whoever holds it can read that shop's
 * basket, its accounts and its orders. So it does not travel with the run's
 * records, does not reach the database, the evidence, the report or the
 * client. It is held here, in the process, and it expires like the run's
 * record does — a suggestion follows its run closely, and a store that kept
 * every world forever would be a store nobody could reason about.
 */

/** How long a world's name waits to be asked about. */
export const WORLD_TTL_MS = 60 * 60 * 1000

/**
 * The worlds this process is holding, on `globalThis`.
 *
 * On `globalThis` for the same reason the run records are: the dev server
 * reloads a route module when its source changes, and a world whose name
 * vanished with the reload would leave a follow-up run standing in an empty
 * shop.
 */
const WORLD_KEY = '__botBossShopWorlds'

/** The key namespace for the world a **run** is standing in. */
const RUN_NAMESPACE = 'run:'

/**
 * The key namespace for the world a **person** is standing in.
 *
 * A person's world and a run's world are two different things that happen to
 * be the same kind of thing, and they are kept apart by their key: a run's id
 * and a person's id are both strings, and one namespace for both would let a
 * run find a person's shop — or the other way round — by naming the same
 * thing.
 */
const PERSON_NAMESPACE = 'person:'

/**
 * The key namespace for the world the **liveness probe** stands in.
 *
 * It is a namespace of its own because the probe is neither a run nor a
 * person: it is the arena asking the shop whether it is up, and the world it
 * asks from is a world nobody's basket is ever in.
 */
const PROBE_NAMESPACE = 'probe:'

/**
 * The key namespace for the world a **prepared plan** was armed in (M9-T10).
 *
 * The level's door arms the shop for a person's session and then waits for an
 * approval, and the run that is approved must stand in **the world that was
 * armed** — the scenario is per world, so a run in another world would walk a
 * shop that is not the level's.
 *
 * So the world's name has to survive from the preparation to the run. It does
 * not survive **in the plan**: a plan is written down, hashed and shown, and a
 * capability has no business in any of those. So the name is held **here**, in
 * the capability registry, under the preparation's own handle — and the
 * pending plan carries the handle and nothing else.
 */
const PLAN_NAMESPACE = 'plan:'

type WorldEntry = {
  /** The world's name. */
  worldId: string
  /** When the run started standing in it. */
  namedAt: number
}

type WorldStore = Map<string, WorldEntry>

function worldStore(): WorldStore {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[WORLD_KEY]
  if (existing instanceof Map) return existing as WorldStore

  const store: WorldStore = new Map()
  holder[WORLD_KEY] = store
  return store
}

/** Forget every world. For tests. */
export function clearWorlds(): void {
  worldStore().clear()
}

/**
 * Name a new world.
 *
 * A uuid v4, because the name is a capability: it has to be unguessable, and
 * it has to be a name the shop will accept (D-079).
 */
export function nameWorld(): string {
  return randomUUID()
}

/**
 * Remember which world this key is standing in.
 *
 * A name that is not a world's name is refused: the arena does not put a name
 * in the registry that the shop would reject, because whoever holds it would
 * be told they were in a shop nobody chose.
 *
 * The rule lives here, once, because a run's world and a person's world are
 * the same kind of thing and the rule about the **name** is the same for both.
 */
function rememberWorldFor(key: string, worldId: string, namedAt: number): void {
  if (!isWorldName(worldId)) return
  worldStore().set(key, { worldId, namedAt })
}

/**
 * Remember which world a run is standing in.
 */
export function rememberWorld(runId: string, worldId: string, namedAt: number): void {
  rememberWorldFor(`${RUN_NAMESPACE}${runId}`, worldId, namedAt)
}

/**
 * The entry for this key, when it is still worth handing out.
 *
 * An expired world is **refused**, not returned: the run it belonged to is an
 * hour old, and the shop it was in may have been reset since.
 *
 * The caller may ask with a **narrower** bound — "is this world still worth
 * handing to the run that follows?" — and a narrower question does not
 * destroy the answer for anybody else. The entry is dropped only when it is
 * past its own life.
 */
function liveEntry(key: string, now: number, ttlMs: number): WorldEntry | undefined {
  const store = worldStore()
  const entry = store.get(key)
  if (entry === undefined) return undefined

  const age = now - entry.namedAt

  // Past its own life: the entry goes, so the registry does not grow for
  // ever and a world that is gone cannot come back.
  if (age > WORLD_TTL_MS) {
    store.delete(key)
    return undefined
  }

  // Past the bound this caller asked about: refused, but still there.
  if (age > ttlMs) return undefined

  return entry
}

/**
 * The world a run is standing in, when it is still remembered.
 */
export function findWorld(
  runId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  return liveEntry(`${RUN_NAMESPACE}${runId}`, now, ttlMs)?.worldId
}

/**
 * Remember which world a **person** is standing in (M8-T4).
 *
 * The person looking at the shop through the window stands in a world of their
 * own, the same way a run does — otherwise every visitor in the room would be
 * looking at the same basket, which is exactly the leak the world model
 * exists to close (D-079).
 *
 * The rule about the name is the same rule as the run's: a name that is not a
 * world's name is refused, so the arena never puts a name in the registry that
 * the shop would reject.
 */
export function rememberPersonWorld(personId: string, worldId: string, namedAt: number): void {
  rememberWorldFor(`${PERSON_NAMESPACE}${personId}`, worldId, namedAt)
}

/**
 * The world a person is standing in, when it is still remembered.
 *
 * The window **slides**: a person who keeps looking at the shop keeps their
 * basket, and a person who goes away for an hour comes back to a new one. The
 * run's world does not slide — a run's world has to survive exactly as long as
 * the run that follows it, and no longer (D-079 §7).
 */
export function findPersonWorld(
  personId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  const entry = liveEntry(`${PERSON_NAMESPACE}${personId}`, now, ttlMs)
  if (entry === undefined) return undefined

  // The window slides: the person is here now.
  entry.namedAt = now
  return entry.worldId
}

/**
 * Remember which world a **prepared plan** was armed in (M9-T10).
 *
 * The rule about the name is the same rule as the run's and the person's: a
 * name that is not a world's name is refused, so the arena never puts a name
 * in the registry that the shop would reject.
 */
export function rememberPlanWorld(planId: string, worldId: string, namedAt: number): void {
  rememberWorldFor(`${PLAN_NAMESPACE}${planId}`, worldId, namedAt)
}

/**
 * The world a prepared plan was armed in, when it is still remembered.
 *
 * The window does **not** slide: the shop was armed in this world, and a
 * preparation that slid to another world would walk a shop that is not the
 * level's — the scenario is per world, and the run would find a shop with no
 * boss in it and call it a clean run.
 */
export function findPlanWorld(
  planId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  return liveEntry(`${PLAN_NAMESPACE}${planId}`, now, ttlMs)?.worldId
}

/**
 * The world the store's **liveness probe** stands in (the probe that asks the
 * shop whether it is up).
 *
 * ## Why the probe needs a world at all
 *
 * The store gives **every** visitor a world of its own, and a visitor that
 * arrives without the world's cookie gets a new one (D-079). So a probe that
 * carries no cookie mints a world **on every page render** — one world per
 * render, each of them a world nobody will ever walk into again.
 *
 * The store keeps a bounded number of worlds and drops the least recently used
 * when the bound is reached (`MAX_WORLDS` in the store). A throwaway world can
 * therefore be the one that is dropped, and when it is a **real** visitor's
 * world that is dropped, that visitor's basket, promotion code, accounts and
 * orders go with it — silently, and for no reason the visitor can act on.
 *
 * ## Why one world for the whole process
 *
 * So the probe carries a cookie too, and names **one** world: the first probe
 * makes it, and every probe after that stands in the same one. The name is a
 * capability, so it is held here, in the process, and never travels to a
 * client, a record, a reason or a log.
 *
 * The window **slides**, like a person's: the probe is standing in the shop for
 * as long as the arena is asking.
 */
export function findProbeWorld(now: number, ttlMs: number = WORLD_TTL_MS): string {
  const key = `${PROBE_NAMESPACE}store`
  const existing = liveEntry(key, now, ttlMs)
  if (existing !== undefined) {
    existing.namedAt = now
    return existing.worldId
  }
  const worldId = nameWorld()
  rememberWorldFor(key, worldId, now)
  return worldId
}
