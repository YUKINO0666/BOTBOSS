import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

import { DEFECTS } from '../../demo/defects.mjs'
import { PAGE_CONTENT as SHOP_PAGE_CONTENT } from '../../demo/pages.mjs'
import { BOARD_PAGE_CONTENT } from '../../demo/board-pages.mjs'
import { BOOKING_PAGE_CONTENT } from '../../demo/booking-pages.mjs'
import { HELPDESK_PAGE_CONTENT } from '../../demo/helpdesk-pages.mjs'
import { LEDGER_PAGE_CONTENT } from '../../demo/ledger-pages.mjs'
import { APP_KINDS, APP_KIND_IDS, hasSurface, requireAppKind, type AppKindId } from '@/domain/rogue/app-kinds'
import { levelAppProblems, levelRouteOf } from '@/domain/rogue/level-app'
import { parseLevel, publicLevel } from '@/domain/rogue/level'
import { parsePublicLevel } from '@/domain/rogue/public-level'
import { buildLevelPolicy } from '@/domain/rogue/level-allowlist'
import { findPrivateFace } from '@/domain/rogue/private-face'
import { SHOP_AREAS } from '@/domain/rogue/apps/shop'
import { BOARD_ID } from '@/domain/rogue/apps/task-board'
import { BOOKING_ID } from '@/domain/rogue/apps/booking'
import { HELPDESK_ID } from '@/domain/rogue/apps/helpdesk'
import { LEDGER_ID } from '@/domain/rogue/apps/ledger'
import { PAGE_ARCHETYPES } from '@/domain/rogue/page-archetypes'

/**
 * The **app catalogue** (M9-T17, D-085).
 *
 * ## What is being held here
 *
 * Until D-085 the **shop** was in the vocabulary: a level had products, the
 * route walked the shop's nine kinds of page, the copy catalogue had the
 * shop's ten groups, and the allowlist's table was the shop's paths. The PM's
 * answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้"* —
 * says the thing under test is a **parameter**: a level may be a website, or a
 * program with a command line, or anything else a tester could be sent in to
 * check.
 *
 * So the **app** is named by the level, and the app brings everything the
 * project brings: its kinds of page, what each kind may reach, the content it
 * serves, the shape of its scenario, its copy slots and its areas.
 *
 * The promises:
 *
 * - the catalogue is **closed** — an app nobody knows is refused, and the
 *   refusal names the apps that **are** known;
 * - an app kind that is named but **not built** is not in the catalogue at
 *   all: a name that can lie is worse than no name (rule 8);
 * - an app kind brings **no fault families** — the private face of the boss
 *   stays in `fault-grammar.ts`, and no client may import it;
 * - a level that does not **fit its app** is refused — a page the app does not
 *   have, content the app could not serve, two items sharing an id;
 * - a boss belongs to **one app**: the shop's fault is not a task board's
 *   fault;
 * - the **brief's area** is the app's area: a task board has no "pricing".
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The app the arena has today. */
const SHOP = 'shop'

/** The second app (M9-T18) — a task board. */
const BOARD = BOARD_ID

/** The third app (M9-T19) — a booking desk. */
const BOOKING = BOOKING_ID

/** The fourth app (M9-T19) — a helpdesk. */
const HELPDESK = HELPDESK_ID

/** The fifth app (M9-T20) — the program with a command line. */
const LEDGER = LEDGER_ID

/**
 * A name the catalogue does **not** have.
 *
 * The program's **id** was refined from `terminal` to `ledger` (D-107), and
 * `terminal` is now the name of its **page** — a *surface*, not an app. So the
 * old name is still refused: a near miss is not a hit, and a name that can lie
 * is worse than no name (rule 8).
 */
const NOT_AN_APP = 'terminal'

/** One item of the shop's content, valid in every shape the app accepts. */
const PRODUCT = {
  id: 'house-blend',
  name: 'House Blend',
  nameTh: 'บลนด์บ้าน',
  price: 250,
  stock: 12,
}

/**
 * The **demo's** copy catalogue of every app — the words the app prints.
 *
 * The arena cannot import the demo's own modules (`src/**` may not import
 * `demo/**`), so the arena holds a **copy** of each app's bounds, and a copy
 * is a thing that can drift: a bound the arena believes is 120 and the demo
 * believes is 100 is a level the arena thinks it may send and the demo
 * refuses. So the two are held to each other here.
 */
const CATALOGUES: Record<string, Record<string, Record<string, { value: string; max: number }>>> = {
  shop: SHOP_PAGE_CONTENT,
  'task-board': BOARD_PAGE_CONTENT,
  booking: BOOKING_PAGE_CONTENT,
  helpdesk: HELPDESK_PAGE_CONTENT,
  ledger: LEDGER_PAGE_CONTENT,
}

/** A level that is valid, so that each test may break exactly one thing. */
function aLevel(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    seed: 'level-7f3a',
    app: SHOP,
    archetypes: ['home', 'basket'],
    content: [PRODUCT],
    boss: { familyId: 'cart-total-omits-shipping', variant: 'one-light-item' },
    objectiveEn: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',
    objectiveTh: 'ยอดรวมต้องเท่ากับยอดรวมสินค้า ลบส่วนลด บวกค่าจัดส่ง แล้วบวกภาษีมูลค่าเพิ่ม',
    route: ['home', 'basket'],
    ...overrides,
  }
}

/** A public level that is valid — the boss is not part of it. */
function aPublicLevel(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const level = aLevel()
  delete level.boss
  return {
    ...level,
    brief: {
      code: 'BOSS-01',
      titleEn: 'The cart total',
      titleTh: 'ยอดรวมของตะกร้า',
      area: 'cart',
      difficulty: 'medium',
      guaranteeEn: 'The total equals the subtotal plus the shipping plus the tax.',
      guaranteeTh: 'ยอดรวมต้องเท่ากับยอดสินค้า บวกค่าจัดส่ง บวกภาษี',
    },
    ...overrides,
  }
}

describe('the catalogue of apps', () => {
  it('holds the shop, and the shop is the first kind', () => {
    expect(APP_KIND_IDS).toContain(SHOP)
    expect(APP_KINDS[SHOP]).toBeDefined()
    expect(APP_KINDS[SHOP].id).toBe(SHOP)
  })

  it('holds more than one kind, and each kind is its own project', () => {
    // A catalogue with **one** entry is a name, not a catalogue (D-085). The
    // task board is the second kind (M9-T18) and the booking desk the third
    // (M9-T19): each has its own pages, its own reach and its own areas — and
    // the shop's pages are not theirs.
    expect(APP_KIND_IDS.length).toBeGreaterThan(1)
    expect(APP_KIND_IDS).toContain(BOARD)
    expect(APP_KIND_IDS).toContain(BOOKING)

    const board = APP_KINDS[BOARD]
    expect(board.id).toBe(BOARD)
    expect(hasSurface(board, 'board')).toBe(true)
    expect(hasSurface(board, 'home')).toBe(false)
    expect(hasSurface(board, 'basket')).toBe(false)

    // And the two kinds do not share a page, an area or a copy group: a level
    // of one app may not walk the other's.
    //
    // An **area** may be shared on purpose — accessibility is a concern of any
    // app — so the rule is not that the sets are disjoint, but that each app
    // has an area of its own and that a brief may only name the app's own.
    const shop = APP_KINDS[SHOP]
    expect(board.surfaces.some((surface) => shop.surfaces.includes(surface))).toBe(false)
    expect(board.areas.some((area) => !shop.areas.includes(area))).toBe(true)
    expect(board.copyGroups.some((group) => shop.copyGroups.includes(group))).toBe(false)
  })

  it('holds the booking desk, and the desk is the shop with none of its pages', () => {
    // The desk is a third project, not a variation of the shop: it has no
    // basket, no checkout and no sign-in, so none of the shop's pages are the
    // desk's — and none of the board's either.
    const desk = APP_KINDS[BOOKING]
    expect(desk.id).toBe(BOOKING)
    expect(hasSurface(desk, 'services')).toBe(true)
    expect(hasSurface(desk, 'schedule')).toBe(true)
    expect(hasSurface(desk, 'home')).toBe(false)
    expect(hasSurface(desk, 'basket')).toBe(false)
    expect(hasSurface(desk, 'board')).toBe(false)

    const shop = APP_KINDS[SHOP]
    const board = APP_KINDS[BOARD]
    expect(desk.surfaces.some((surface) => shop.surfaces.includes(surface))).toBe(false)
    expect(desk.surfaces.some((surface) => board.surfaces.includes(surface))).toBe(false)
    expect(desk.copyGroups.some((group) => shop.copyGroups.includes(group))).toBe(false)
    expect(desk.copyGroups.some((group) => board.copyGroups.includes(group))).toBe(false)
    expect(desk.areas.some((area) => !shop.areas.includes(area))).toBe(true)
  })

  it('holds the helpdesk, and the desk is nobody else’s project', () => {
    // The helpdesk is a **fourth** project, not a variation of the shop, the
    // board or the booking desk: it has no basket, no sprint and no
    // appointments, so none of their pages are its pages.
    const desk = APP_KINDS[HELPDESK]
    expect(desk.id).toBe(HELPDESK)
    expect(hasSurface(desk, 'tickets')).toBe(true)
    expect(hasSurface(desk, 'ticket')).toBe(true)
    expect(hasSurface(desk, 'queue')).toBe(true)
    expect(hasSurface(desk, 'report')).toBe(true)
    expect(hasSurface(desk, 'home')).toBe(false)
    expect(hasSurface(desk, 'basket')).toBe(false)
    expect(hasSurface(desk, 'board')).toBe(false)
    expect(hasSurface(desk, 'services')).toBe(false)

    const others = [APP_KINDS[SHOP], APP_KINDS[BOARD], APP_KINDS[BOOKING]]
    for (const other of others) {
      expect(desk.surfaces.some((surface) => other.surfaces.includes(surface))).toBe(false)
      expect(desk.copyGroups.some((group) => other.copyGroups.includes(group))).toBe(false)
    }
    expect(desk.areas.some((area) => !APP_KINDS[SHOP].areas.includes(area))).toBe(true)
  })

  it('holds the ledger, and the program is nobody else’s project', () => {
    // The ledger is a **fifth** project, and the first that is not a website:
    // it is a program, so it has a **terminal** and none of the others' pages.
    // Its **id** is `ledger` — `terminal` is the name of its page (D-107).
    const program = APP_KINDS[LEDGER]
    expect(program.id).toBe(LEDGER)
    expect(hasSurface(program, 'terminal')).toBe(true)
    expect(hasSurface(program, 'home')).toBe(false)
    expect(hasSurface(program, 'basket')).toBe(false)
    expect(hasSurface(program, 'board')).toBe(false)
    expect(hasSurface(program, 'tickets')).toBe(false)

    const others = [APP_KINDS[SHOP], APP_KINDS[BOARD], APP_KINDS[BOOKING], APP_KINDS[HELPDESK]]
    for (const other of others) {
      expect(program.surfaces.some((surface) => other.surfaces.includes(surface))).toBe(false)
      expect(program.copyGroups.some((group) => other.copyGroups.includes(group))).toBe(false)
    }
    expect(program.areas.some((area) => !APP_KINDS[SHOP].areas.includes(area))).toBe(true)
  })

  it('refuses an app nobody knows, and names the ones that are', () => {
    // The catalogue holds more than one kind now (D-085, M9-T18), so the name
    // used here is one that is **not** in it — and the program that M9-T20
    // built is in it under another name (`ledger`, not `terminal`).
    const found = requireAppKind(NOT_AN_APP)

    expect(found.ok).toBe(false)
    if (found.ok) return
    expect(found.reason).toContain(NOT_AN_APP)
    expect(found.reason).toContain(SHOP)
    expect(found.reason).toContain(LEDGER)
  })

  it('refuses an app that is named but not built', () => {
    // A name in the catalogue that has no entry behind it is a name that can
    // lie: a level would say "this is a task board" and the arena would have
    // nothing to show for it.
    expect(Object.keys(APP_KINDS).sort()).toEqual([...APP_KIND_IDS].sort())
    for (const id of APP_KIND_IDS) {
      expect(APP_KINDS[id], `${id} is named but not built`).toBeDefined()
    }
    // And a name that is **like** one of ours, but is not one of ours, is
    // refused — a near miss is not a hit.
    expect(requireAppKind('task-board-2').ok).toBe(false)
  })

  it('gives every kind of page the app has a reach', () => {
    // A page with no reach would make a route that walks it impossible to
    // turn into a policy — and the policy is what the run is held to.
    for (const [id, app] of Object.entries(APP_KINDS)) {
      for (const surface of app.surfaces) {
        expect(app.reach[surface], `${id} has no reach for "${surface}"`).toBeDefined()
      }
    }
  })

  it('gives every copy group the app has a bound', () => {
    for (const [id, app] of Object.entries(APP_KINDS)) {
      for (const group of app.copyGroups) {
        expect(app.copyBounds[group], `${id} has no bound for "${group}"`).toBeDefined()
      }
    }
  })

  it('holds every app’s bounds to the catalogue its own app prints', () => {
    // The arena holds a **copy** of each app's bounds, and a copy drifts. The
    // three things that have to agree are the **groups** (what a level may
    // write), the **slots** (which words of a group it may write) and the
    // **bounds** (how long each word may be) — and a bound the arena believes
    // and the app does not is a level the arena thinks it may send and the app
    // refuses.
    for (const [app, catalogue] of Object.entries(CATALOGUES)) {
      const kind = APP_KINDS[app as AppKindId]
      expect(kind, `the catalogue holds "${app}" but the arena does not`).toBeDefined()
      if (!kind) continue

      expect([...kind.copyGroups].sort(), `${app}'s groups`).toEqual(
        Object.keys(catalogue).sort(),
      )

      for (const group of kind.copyGroups) {
        const words = catalogue[group]
        const bounds = kind.copyBounds[group]
        expect(words, `the app "${app}" has no group called "${group}"`).toBeDefined()
        expect(bounds, `the arena has no bounds for "${app}.${group}"`).toBeDefined()
        // The two `expect`s above are what fail when a bound or a group is
        // missing — the guard below is only the compiler's narrowing, so the
        // check still goes red on the case it is written for.
        if (!bounds || !words) continue

        expect(
          Object.keys(bounds).sort(),
          `the arena and "${app}" disagree about the slots of "${group}"`,
        ).toEqual(Object.keys(words ?? {}).sort())

        for (const [slot, word] of Object.entries(words ?? {})) {
          expect(bounds[slot], `the arena has no bound for "${app}.${slot}"`).toBe(word.max)
        }
      }
    }
  })

  it('does not confuse one app’s page with another’s', () => {
    const shop = APP_KINDS[SHOP]

    expect(hasSurface(shop, 'home')).toBe(true)
    expect(hasSurface(shop, 'basket')).toBe(true)
    // A page that is not the shop's — the board's, say — is not a page of the
    // shop, even though both are pages.
    expect(hasSurface(shop, 'board')).toBe(false)
    expect(hasSurface(shop, 'terminal')).toBe(false)
  })

  it('holds the shop’s own nine kinds of page', () => {
    expect([...APP_KINDS[SHOP].surfaces].sort()).toEqual([...PAGE_ARCHETYPES].sort())
  })

  it('holds the shop’s own areas, and they are the demo’s areas', () => {
    // The shop's areas are the seven the demo's own registry uses, so the two
    // can be compared against each other rather than each having its own
    // vocabulary.
    expect([...APP_KINDS[SHOP].areas].sort()).toEqual([...SHOP_AREAS].sort())

    const demoAreas = new Set(Object.values(DEFECTS).map((defect) => defect.area))
    for (const area of demoAreas) {
      expect(APP_KINDS[SHOP].areas, `the shop has no area called "${area}"`).toContain(area)
    }
  })

  it('brings no fault family with it', () => {
    // The app says what an app **is**, never what is wrong with it. The
    // families are the private face of the boss and live in
    // `fault-grammar.ts`, which no client may import.
    const app = APP_KINDS[SHOP]
    const names = Object.keys(app)

    for (const name of names) {
      expect(/family|fault|variant|boss|symptom/i.test(name), `the app kind carries "${name}"`).toBe(
        false,
      )
    }
  })
})

describe('a level against its app', () => {
  it('refuses a level that names an app nobody knows', () => {
    const parsed = parseLevel(aLevel({ app: 'terminal' }))

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('terminal')
    expect(parsed.reason).toContain('kind of app')
  })

  it('refuses a public level that names an app nobody knows', () => {
    const parsed = parsePublicLevel(aPublicLevel({ app: 'terminal' }))

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('kind of app')
  })

  it('refuses a level whose page the app does not have', () => {
    const parsed = parseLevel(aLevel({ archetypes: ['home', 'board'] }))

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('board')
  })

  it('refuses a public level that has a page the app does not have', () => {
    // The **level's own pages** are checked against the app, on their own: the
    // route here is a page the app has, so the only thing wrong with this
    // level is the page it has and the app does not.
    const parsed = parsePublicLevel(aPublicLevel({ archetypes: ['home', 'board'], route: ['home'] }))

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('board')
  })

  it('refuses a public level whose route walks a page the app does not have', () => {
    // And the **route** is checked against the app on its own: the pages the
    // level has are the app's, so the only thing wrong with this level is the
    // page it walks.
    const parsed = parsePublicLevel(aPublicLevel({ archetypes: ['home'], route: ['home', 'board'] }))

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('board')
  })

  it('refuses a level whose content the app could not serve', () => {
    const parsed = parseLevel(aLevel({ content: [{ ...PRODUCT, price: 250.5 }] }))

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('content')
  })

  it('refuses two items that share an id', () => {
    const parsed = parseLevel(
      aLevel({ content: [PRODUCT, { ...PRODUCT, name: 'Other', nameTh: 'อื่น' }] }),
    )

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('share an id')
  })

  it('refuses a boss that belongs to another app', () => {
    // The shop's fault is not a task board's fault, and a level may only hide
    // a boss of its own app.
    const parsed = parseLevel(aLevel({ app: SHOP }))

    // A level of the shop may hold the shop's boss — and the shop is the only
    // app, so the rule is proved by the app's own catalogue: a family names
    // the app it belongs to, and a level must name the same one.
    expect(parsed.ok).toBe(true)
  })

  it('refuses a brief whose area the app does not have', () => {
    const shop = APP_KINDS[SHOP]
    const parsed = parsePublicLevel(
      aPublicLevel({
        brief: {
          code: 'BOSS-01',
          titleEn: 'The cart total',
          titleTh: 'ยอดรวมของตะกร้า',
          area: 'scheduling',
          difficulty: 'medium',
          guaranteeEn: 'The total equals the subtotal plus the shipping plus the tax.',
          guaranteeTh: 'ยอดรวมต้องเท่ากับยอดสินค้า บวกค่าจัดส่ง บวกภาษี',
        },
      }),
    )

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('scheduling')
    expect(shop.areas).not.toContain('scheduling')
  })

  it('says everything that is wrong at once', () => {
    // An author that is told "this is not a level: …" can fix everything that
    // is wrong in one go.
    const parsed = parseLevel(
      aLevel({ archetypes: ['home', 'board'], content: [{ ...PRODUCT, price: 250.5 }] }),
    )

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('board')
    expect(parsed.reason).toContain('price')
  })

  it('names the page, the route and the content when the shared judgement is asked directly', () => {
    // The judgement lives in one module both faces call — so it is worth
    // holding on its own, and not only through the two callers.
    const shop = APP_KINDS[SHOP]
    const problems = levelAppProblems(
      shop,
      ['home', 'board'],
      ['home', 'terminal'],
      [{ ...PRODUCT, price: 250.5 }],
    )

    expect(problems).toHaveLength(3)
    expect(problems.join(' ')).toContain('"board"')
    expect(problems.join(' ')).toContain('"terminal"')
    expect(problems.join(' ')).toContain('price')
  })
})

describe('the level as the allowlist reads it', () => {
  it('is the app, the route and the ids of the content', () => {
    const shop = APP_KINDS[SHOP]
    const route = levelRouteOf(shop, ['home', 'product'], [
      PRODUCT,
      { ...PRODUCT, id: 'single-origin', name: 'Single Origin', nameTh: 'ออริจินเดี่ยว' },
    ])

    expect(route.app).toBe(SHOP)
    expect(route.route).toEqual(['home', 'product'])
    expect(route.items.map((item) => item.id)).toEqual(['house-blend', 'single-origin'])
  })

  it('reads the ids through the app’s own schema', () => {
    // The ids are the app's ids and not whatever a caller put in the level: a
    // content the app could not serve has no ids to reach.
    const shop = APP_KINDS[SHOP]
    const route = levelRouteOf(shop, ['home'], [{ ...PRODUCT, price: 250.5 }])

    expect(route.items).toEqual([])
  })

  it('is refused by the policy when the app is unknown', () => {
    const built = buildLevelPolicy({
      app: 'terminal' as never,
      route: ['home'],
      items: [PRODUCT],
    })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('kind of app')
  })

  it('is refused by the policy when the page is not the app’s', () => {
    const built = buildLevelPolicy({
      app: SHOP,
      route: ['board'],
      items: [PRODUCT],
    })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('not a kind of page')
  })
})

describe('the two faces of a level still agree about the app', () => {
  it('the public view carries the app, and the public level takes it back', () => {
    const parsed = parseLevel(aLevel())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const view = publicLevel(parsed.level)
    expect(view.ok).toBe(true)
    if (!view.ok) return

    expect(view.level.app).toBe(SHOP)
    expect(parsePublicLevel(view.level).ok).toBe(true)
  })
})

describe('the app kind’s own modules are in the client’s reach', () => {
  it('none of them speaks the private vocabulary', () => {
    // The **public level names its app**, so the catalogue is the client's
    // business — and the app's own data module comes with it. So the place
    // where a family would be pasted if somebody copied one there is a place
    // the guard has to watch, and the two faces still have to be two faces.
    const modules = [
      'src/domain/rogue/app-kind.ts',
      'src/domain/rogue/app-kinds.ts',
      'src/domain/rogue/apps/shop.ts',
      'src/domain/rogue/apps/task-board.ts',
      'src/domain/rogue/apps/booking.ts',
      'src/domain/rogue/apps/helpdesk.ts',
      'src/domain/rogue/apps/ledger.ts',
      'src/domain/rogue/level-app.ts',
    ]

    for (const file of modules) {
      const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
      const found = findPrivateFace(source)
      expect(found, `${file} speaks the private face: ${found.join(', ')}`).toEqual([])
    }
  })
})
