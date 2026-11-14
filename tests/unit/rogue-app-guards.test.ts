import { describe, expect, it } from 'vitest'

import { appOfScenario, validateContentForApp } from '../../demo/apps.mjs'
import { boardCapacity } from '../../demo/board.mjs'
import { bookingLimit } from '../../demo/booking.mjs'
import { helpdeskLimit } from '../../demo/helpdesk.mjs'
import { ledgerMinimum } from '../../demo/ledger.mjs'
import {
  defaultBoardScenario,
  defaultBookingScenario,
  defaultHelpdeskScenario,
  defaultLedgerScenario,
  defaultScenario,
} from '../../demo/scenario.mjs'

import { APP_KINDS, APP_KIND_IDS, type AppKindId } from '@/domain/rogue/app-kinds'
import { playableApps } from '@/domain/rogue/level/app-plans'
import { SHOP_SCENARIO_SHAPES } from '@/domain/rogue/apps/shop'
import { BOARD_SCENARIO_SHAPES } from '@/domain/rogue/apps/task-board'
import { BOOKING_SCENARIO_SHAPES } from '@/domain/rogue/apps/booking'
import { HELPDESK_SCENARIO_SHAPES } from '@/domain/rogue/apps/helpdesk'
import { LEDGER_SCENARIO_SHAPES } from '@/domain/rogue/apps/ledger'

/**
 * **Every app kind's own guards** (M9-T21).
 *
 * ## What this file proves
 *
 * The app half of M9 — the catalogue and the five apps (D-085, D-094, D-097,
 * D-107) — was proved **app by app**: each app's own task carried its own
 * mutations, and each app's faults were proved through the real check. That
 * left the guards **the apps hold about themselves** — the ones that are not a
 * fault and not a dispatch — with no test that could fail.
 *
 * They are three, and they are the app half's own claims:
 *
 * 1. **A shape an app names, its own drawer can draw.** The app kind holds two
 *    lists — the shapes it *performs* and the plans its drawer draws them
 *    with — and **nothing held them together**. A shape in the first list and
 *    not the second is a shape the grammar accepts (the family that names it is
 *    well formed) and the drawer **refuses** — so the boss exists, and nobody
 *    can be sent to play it. Two lists that drift is the drift this milestone's
 *    own words warn about, and it was unguarded.
 * 2. **A drawer refuses a shape it does not perform**, and **never serves what
 *    the app cannot serve.** The refusal is the drawer's own: a drawer that
 *    quietly drew for a shape it does not know would send a level into an app
 *    that never agreed to perform it.
 * 3. **A world is one app.** Each app narrows the world before it reads a rule
 *    out of it, and the store's **dispatch** is proved — but the narrowing
 *    itself, the second lock, had no test: an app that read a shop's rules out
 *    of a board's world would have answered with a number that was never the
 *    board's.
 *
 * And one guard in the **store**: the words of a level are checked against
 * **that app's** catalogue, and an app the store does not host is **refused by
 * name** — the same way the arena's catalogue refuses an app nobody knows.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The world the demo's own handlers read. */
type DemoWorld = import('../../demo/server.mjs').World

/** A scenario of one of the demo's apps. */
type DemoScenario = import('../../demo/scenario.mjs').Scenario

/**
 * The shapes each app **performs** — the app kind's own list.
 *
 * The app kind does not carry this list in its shape (`AppKind` has no field
 * for it), so it is read from the app's own module, the way the fault
 * grammar reads it (M9-T8).
 */
const SHAPES: Record<AppKindId, readonly string[]> = {
  shop: SHOP_SCENARIO_SHAPES,
  'task-board': BOARD_SCENARIO_SHAPES,
  booking: BOOKING_SCENARIO_SHAPES,
  helpdesk: HELPDESK_SCENARIO_SHAPES,
  ledger: LEDGER_SCENARIO_SHAPES,
}

/** The apps, in the order the catalogue holds them. */
const APPS = Object.keys(SHAPES) as AppKindId[]

/** A seed of its own for every draw, so one shape cannot lean on another. */
function aSeed(app: AppKindId, shape: string): string {
  return `guard-${app}-${shape}`
}

/**
 * A world of one app, built the way the store builds one.
 *
 * Only the **scenario** matters to the narrowing — the rules are read out of
 * it — so the rest of the world is the store's own empty state.
 */
function aWorld(scenario: DemoScenario): DemoWorld {
  return {
    id: 'world-1',
    app: appOfScenario(scenario),
    scenario,
    content: {},
    cart: [],
    promoCode: null,
    users: [],
    orders: [],
    searchCache: new Map(),
    stock: {},
    tasks: [],
    services: [],
    tickets: [],
    replies: {},
    transactions: [],
    seq: 0,
  }
}

describe('a shape an app names, its own drawer can draw', () => {
  for (const app of APPS) {
    it(`${app}: every shape it performs can be drawn`, () => {
      for (const shape of SHAPES[app]) {
        const drawn = APP_KINDS[app].drawContent({ seed: aSeed(app, shape), shape })
        expect(
          drawn.ok,
          `${app} performs "${shape}" but cannot draw it: ${drawn.ok ? '' : drawn.reason}`,
        ).toBe(true)
      }
    })
  }
})

describe('a drawer refuses what its app does not perform', () => {
  for (const app of APPS) {
    it(`${app}: refuses a shape another app performs`, () => {
      // The shape of **another** app: the drawer must not draw for it, because
      // the app has never agreed to perform it.
      const other = APPS.find((candidate) => candidate !== app)
      expect(other, 'the catalogue holds one app only').toBeDefined()
      if (other === undefined) return

      const shape = SHAPES[other][0]
      expect(shape, `${other} performs no shape`).toBeDefined()
      if (shape === undefined) return

      const drawn = APP_KINDS[app].drawContent({ seed: aSeed(app, shape), shape })
      expect(drawn.ok, `${app} drew for "${shape}", which is not its own shape`).toBe(false)
      if (drawn.ok) return
      expect(drawn.reason).toContain(shape)
    })
  }
})

describe('a drawer serves only what its app can serve', () => {
  for (const app of APPS) {
    it(`${app}: the content it draws is content the app can serve`, () => {
      for (const shape of SHAPES[app]) {
        const drawn = APP_KINDS[app].drawContent({ seed: aSeed(app, shape), shape })
        expect(drawn.ok, `${app} cannot draw "${shape}"`).toBe(true)
        if (!drawn.ok) continue

        const parsed = APP_KINDS[app].contentSchema.safeParse(drawn.content)
        expect(
          parsed.success,
          `${app} drew content it cannot serve for "${shape}"`,
        ).toBe(true)
      }
    })
  }
})

describe('the store refuses the words of an app it does not host', () => {
  it('is refused by name', () => {
    // `terminal` is a **page** of the program, not an app (D-107) — so it is
    // exactly the near miss the store must refuse rather than guess at.
    const result = validateContentForApp('terminal', {})
    expect(result.ok, 'the store accepted the words of an app it does not host').toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('terminal')
  })

  it('accepts the words of an app it does host', () => {
    // The canary: a store that refused every app would pass the test above.
    const result = validateContentForApp('shop', {})
    expect(result.ok, 'the store refused the shop’s own words').toBe(true)
  })
})

describe('the catalogue and the walks say the same thing', () => {
  /**
   * **Two lists, and a test holds them together** (D-108's rule).
   *
   * The catalogue says, in the **public** half, whether an app can be played —
   * that is what the room's own choice reads (D-110) — and the **server's**
   * table says what walks actually exist. Two copies of one fact, and the
   * project's way of holding two copies together is a test, not a comment.
   */
  it('agrees, app by app', () => {
    const playable = playableApps()

    for (const id of APP_KIND_IDS) {
      expect(
        APP_KINDS[id].playable,
        `the catalogue says "${id}" is ${APP_KINDS[id].playable ? 'playable' : 'not playable'}, and the walks say otherwise`,
      ).toBe(playable.includes(id))
    }
  })

  it('names the app in both languages', () => {
    for (const id of APP_KIND_IDS) {
      const label = APP_KINDS[id].label
      expect(label.en.length, `${id} has no English name`).toBeGreaterThan(0)
      expect(label.th.length, `${id} has no Thai name`).toBeGreaterThan(0)
    }
  })
})

describe('a world is one app', () => {
  /** Each app's own world, and the number it reads out of it. */
  const OWN: Record<
    'task-board' | 'booking' | 'helpdesk' | 'ledger',
    { scenario: DemoScenario; read: (world: DemoWorld) => unknown }
  > = {
    'task-board': {
      scenario: defaultBoardScenario(),
      read: (world) => boardCapacity(world),
    },
    booking: {
      scenario: defaultBookingScenario(),
      read: (world) => bookingLimit(world),
    },
    helpdesk: {
      scenario: defaultHelpdeskScenario(),
      read: (world) => helpdeskLimit(world),
    },
    ledger: {
      scenario: defaultLedgerScenario(),
      read: (world) => ledgerMinimum(world),
    },
  }

  const OTHERS = Object.keys(OWN) as (keyof typeof OWN)[]

  for (const app of OTHERS) {
    it(`${app}: reads its own world`, () => {
      // The canary: an app that refused every world would pass the test below.
      expect(() => OWN[app].read(aWorld(OWN[app].scenario))).not.toThrow()
    })

    it(`${app}: refuses a world that is not its own`, () => {
      // The shop's world — the app that names no app at all, so every other
      // app must refuse it rather than read a number out of it.
      const shopWorld = aWorld(defaultScenario())

      expect(() => OWN[app].read(shopWorld)).toThrow(/is not a/)
    })

    it(`${app}: refuses another app's world`, () => {
      const other = OTHERS.find((candidate) => candidate !== app)
      expect(other, 'the catalogue holds one desk only').toBeDefined()
      if (other === undefined) return

      expect(() => OWN[app].read(aWorld(OWN[other].scenario))).toThrow(/is not a/)
    })
  }
})
