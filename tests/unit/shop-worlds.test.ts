import { beforeEach, describe, expect, it } from 'vitest'

import { isWorldName, WORLD_COOKIE_NAME } from '@/domain/shop/world'
import {
  clearWorlds,
  findPersonWorld,
  findPlanWorld,
  findWorld,
  nameWorld,
  rememberPersonWorld,
  rememberPlanWorld,
  rememberWorld,
  WORLD_TTL_MS,
} from '@/runner/orchestrator/shop-worlds'

/**
 * Which shop a run is standing in (D-079).
 *
 * The registry is the arena's side of the world's name: the arena mints the
 * name, hands it to the run's browser as a cookie, and keeps it here — in the
 * process, never in a record — so that a **follow-up run** can stand in the
 * same shop as the run it follows.
 *
 * The world's name is a **capability**: whoever holds it can read that shop's
 * basket, its accounts and its orders. So it is held here and nowhere else,
 * it expires, and it is refused when it is not a name the shop would accept.
 */

/** A world's name: a uuid v4. */
const WORLD = '11111111-2222-4333-8444-555555555555'

/** A second world's name — a second shop. */
const OTHER_WORLD = '22222222-3333-4444-8555-666666666666'

beforeEach(() => {
  clearWorlds()
})

describe('the world\'s cookie', () => {
  it('is called "world", so the account\'s own cookie is left alone', () => {
    // The account's `session` cookie says *who* the visitor is; this one says
    // *where* the visitor is. Two different questions, two different cookies.
    expect(WORLD_COOKIE_NAME).toBe('world')
  })
})

describe('naming a world', () => {
  it('names a world the shop will accept', () => {
    // A name the shop would refuse is a run that is told it is in a shop
    // nobody chose.
    expect(isWorldName(nameWorld())).toBe(true)
  })

  it('never names the same world twice', () => {
    // Two runs standing in one shop would inherit each other's basket, which
    // is the whole thing the world was built to prevent.
    const names = new Set(Array.from({ length: 20 }, () => nameWorld()))
    expect(names.size).toBe(20)
  })

  it('accepts only a uuid v4', () => {
    // A uuid v1 is time- and MAC-based, so it can be guessed; a name like
    // "main" is one a client can choose, and a name a client can choose is a
    // name a client can collide on.
    expect(isWorldName(WORLD)).toBe(true)
    expect(isWorldName('main')).toBe(false)
    expect(isWorldName('11111111-2222-1333-8444-555555555555')).toBe(false)
    expect(isWorldName('')).toBe(false)
  })
})

describe('remembering a world', () => {
  it('finds the world a run is standing in', () => {
    rememberWorld('run-1', WORLD, 1_000)

    expect(findWorld('run-1', 1_000)).toBe(WORLD)
  })

  it('has no world for a run it does not know', () => {
    expect(findWorld('run-nobody-knows', 1_000)).toBeUndefined()
  })

  it('refuses a name the shop would reject', () => {
    // The arena does not put a name in the registry that the shop would
    // reject: a run handed it would be told it was in a shop nobody chose.
    rememberWorld('run-1', 'main', 1_000)

    expect(findWorld('run-1', 1_000)).toBeUndefined()
  })

  it('lets the last world a run stood in win', () => {
    // A run that was re-run stands in the new shop, not the old one.
    rememberWorld('run-1', WORLD, 1_000)
    rememberWorld('run-1', '22222222-3333-4444-8555-666666666666', 2_000)

    expect(findWorld('run-1', 2_000)).toBe('22222222-3333-4444-8555-666666666666')
  })
})

describe('a world that has expired', () => {
  it('is refused, and not returned', () => {
    // The run it belonged to is an hour old, and the shop it was in may have
    // been reset since. A follow-up that gets an expired world's name would
    // be looking at a shop that may hold somebody else's basket.
    rememberWorld('run-1', WORLD, 1_000)

    expect(findWorld('run-1', 1_000 + WORLD_TTL_MS + 1)).toBeUndefined()
  })

  it('is still there at the edge of its life', () => {
    rememberWorld('run-1', WORLD, 1_000)

    expect(findWorld('run-1', 1_000 + WORLD_TTL_MS)).toBe(WORLD)
  })

  it('is not resurrected by being asked about again', () => {
    rememberWorld('run-1', WORLD, 1_000)

    expect(findWorld('run-1', 1_000 + WORLD_TTL_MS + 1)).toBeUndefined()
    // Asking again does not bring it back: a refused world stays refused.
    expect(findWorld('run-1', 1_000 + WORLD_TTL_MS + 2)).toBeUndefined()
  })

  it('expires on the bound the caller names', () => {
    rememberWorld('run-1', WORLD, 1_000)

    expect(findWorld('run-1', 1_500, 400)).toBeUndefined()
    // And the narrower question did not destroy the answer for everybody
    // else: the default bound still finds the world.
    expect(findWorld('run-1', 1_500)).toBe(WORLD)
  })
})

describe('forgetting every world', () => {
  it('leaves the registry empty', () => {
    rememberWorld('run-1', WORLD, 1_000)

    clearWorlds()

    expect(findWorld('run-1', 1_000)).toBeUndefined()
  })
})

describe("the world a prepared plan was armed in (M9-T10)", () => {
  it('is held under the plan’s own handle', () => {
    // The level's door arms the shop for a person's session and then waits for
    // an approval, and the run that is approved must stand in **the world that
    // was armed** — the scenario is per world, so a run in another world would
    // walk a shop that is not the level's.
    rememberPlanWorld('plan-1', WORLD, 1_000)

    expect(findPlanWorld('plan-1', 1_000)).toBe(WORLD)
  })

  it('is not a run’s world, and not a person’s', () => {
    // Three kinds of thing stand in a shop, and they are kept apart by their
    // key: a run's id, a person's id and a plan's id are all strings, and one
    // namespace for all of them would let a run find a person's shop — or the
    // other way round — by naming the same thing.
    //
    // **The same handle, two namespaces, two shops.**
    rememberPlanWorld('handle', WORLD, 1_000)
    rememberPersonWorld('handle', OTHER_WORLD, 1_000)

    expect(findPlanWorld('handle', 1_000)).toBe(WORLD)
    expect(findPersonWorld('handle', 1_000)).toBe(OTHER_WORLD)
  })

  it('does not slide when it is asked about again, the way a person’s does', () => {
    // A person's world slides — the person is here now. A prepared plan's
    // world does not: the shop was armed in **this** world, and a preparation
    // that slid to another world would walk a shop that is not the level's.
    rememberPlanWorld('plan-1', WORLD, 1_000)
    rememberPersonWorld('ada', OTHER_WORLD, 1_000)

    expect(findPlanWorld('plan-1', 1_500)).toBe(WORLD)
    expect(findPersonWorld('ada', 1_500)).toBe(OTHER_WORLD)

    // The person's window slid: asking moved the end of its life out.
    expect(findPersonWorld('ada', 1_000 + WORLD_TTL_MS + 1)).toBe(OTHER_WORLD)
    // The plan's did not: the shop was armed in that world, and asking about
    // it does not make it any younger.
    expect(findPlanWorld('plan-1', 1_000 + WORLD_TTL_MS + 1)).toBeUndefined()
  })

  it('refuses a name the shop would reject', () => {
    rememberPlanWorld('plan-1', 'main', 1_000)

    expect(findPlanWorld('plan-1', 1_000)).toBeUndefined()
  })
})
