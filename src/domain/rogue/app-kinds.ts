import { z } from 'zod'

import type { AppKind, AppKindLookup } from '@/domain/rogue/app-kind'
import {
  SHOP_AREAS,
  SHOP_LABEL,
  SHOP_COPY_BOUNDS,
  SHOP_COPY_GROUPS,
  SHOP_ID,
  SHOP_REACH,
  SHOP_SURFACES,
  ShopLevelContentSchema,
  ShopScenarioSchema,
  ShopSurfaceSchema,
  drawShopContent,
} from '@/domain/rogue/apps/shop'
import {
  BOARD_AREAS,
  BOARD_LABEL,
  BOARD_COPY_BOUNDS,
  BOARD_COPY_GROUPS,
  BOARD_ID,
  BOARD_REACH,
  BOARD_SURFACES,
  BoardLevelContentSchema,
  BoardScenarioSchema,
  BoardSurfaceSchema,
  drawBoardContent,
} from '@/domain/rogue/apps/task-board'
import {
  BOOKING_AREAS,
  BOOKING_LABEL,
  BOOKING_COPY_BOUNDS,
  BOOKING_COPY_GROUPS,
  BOOKING_ID,
  BOOKING_REACH,
  BOOKING_SURFACES,
  BookingLevelContentSchema,
  BookingScenarioSchema,
  BookingSurfaceSchema,
  drawBookingContent,
} from '@/domain/rogue/apps/booking'
import {
  HELPDESK_AREAS,
  HELPDESK_LABEL,
  HELPDESK_COPY_BOUNDS,
  HELPDESK_COPY_GROUPS,
  HELPDESK_ID,
  HELPDESK_REACH,
  HELPDESK_SURFACES,
  HelpdeskLevelContentSchema,
  HelpdeskScenarioSchema,
  HelpdeskSurfaceSchema,
  drawHelpdeskContent,
} from '@/domain/rogue/apps/helpdesk'
import {
  LEDGER_AREAS,
  LEDGER_LABEL,
  LEDGER_COPY_BOUNDS,
  LEDGER_COPY_GROUPS,
  LEDGER_ID,
  LEDGER_REACH,
  LEDGER_SURFACES,
  LedgerLevelContentSchema,
  LedgerScenarioSchema,
  LedgerSurfaceSchema,
  drawLedgerContent,
} from '@/domain/rogue/apps/ledger'

/**
 * The **app kinds** — the catalogue of *projects under test* (D-085).
 *
 * ## What changed, and why this module exists
 *
 * Until D-085 the **shop** was in the vocabulary: the level had products, the
 * route walked the shop's nine kinds of page, the copy catalogue had the
 * shop's ten groups, and the allowlist's table was the shop's eleven paths.
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็ป หรือ โปรแกรมอะไรก็ได้"* —
 * says the thing under test is a **parameter**: a level may be a website, or a
 * program with a command line, or anything else a tester could be sent in to
 * check.
 *
 * So the shop's data moves **here**, one app kind at a time, and this module
 * is where the catalogue is looked up.
 *
 * ## What an app kind brings, and what it does not
 *
 * An app kind brings everything the **project** brings:
 *
 * - its **surfaces** — the kinds of page it has;
 * - the **paths** each surface reaches — the closed table the run's allowlist
 *   is built from (M9-T5);
 * - the **content** a level supplies (the shop's products);
 * - the **scenario's** shape — what a world of this app reads when it is armed
 *   (M9-T3);
 * - the **copy slots** — the words a level may write (M9-T4);
 * - its **areas** — where a fault of this app lives.
 *
 * It does **not** bring the fault families: those are the private face of the
 * boss, they live in `fault-grammar.ts`, and no client may import them. An app
 * kind says what an app *is*, never what is wrong with it.
 *
 * ## The catalogue is closed, and it holds only what exists
 *
 * A level naming an app kind nobody knows is **refused**, and an app kind that
 * is named but **not built** is not in the catalogue at all: a name that can
 * lie is worse than no name (rule 8). The shop is the first kind; the task
 * board (M9-T18), the booking desk and the helpdesk (M9-T19) follow; and the
 * **ledger** — the program with a command line (M9-T20) — is the fifth, and
 * the first that is not a website.
 */

/** The closed list of app kinds. */
export const APP_KIND_IDS = [SHOP_ID, BOARD_ID, BOOKING_ID, HELPDESK_ID, LEDGER_ID] as const

export const AppKindIdSchema = z.enum(APP_KIND_IDS)

export type AppKindId = z.infer<typeof AppKindIdSchema>

/**
 * The **name of an app kind**, narrowed to the catalogue's own union.
 *
 * A name rather than an enum, because the **catalogue** is what knows the
 * names — and the catalogue's refusal is the one a reader wants:
 * *"\"task-board\" is not a kind of app the arena knows (shop)"* rather than
 * zod's *"expected \"shop\""*, which says what is allowed and not what the
 * caller wrote.
 *
 * The transform narrows the name to `AppKindId`, so a level that survived it
 * names an app that **is** in the catalogue — and the two places that check
 * the level against its app do not have to ask twice.
 */
export const AppKindNameSchema = z
  .string()
  .min(1)
  .max(40)
  .transform((name, ctx) => {
    const found = requireAppKind(name)
    if (!found.ok) {
      ctx.addIssue({ code: 'custom', message: found.reason })
      return z.NEVER
    }
    return found.app.id
  })

/** The catalogue. */
export const APP_KINDS: Readonly<Record<AppKindId, AppKind<AppKindId>>> = {
  shop: {
    id: SHOP_ID,
    label: SHOP_LABEL,
    playable: true,
    surfaces: SHOP_SURFACES,
    surfaceSchema: ShopSurfaceSchema,
    reach: SHOP_REACH,
    contentSchema: ShopLevelContentSchema,
    drawContent: drawShopContent,
    scenarioSchema: ShopScenarioSchema,
    copyGroups: SHOP_COPY_GROUPS,
    copyBounds: SHOP_COPY_BOUNDS,
    areas: SHOP_AREAS,
  },
  'task-board': {
    id: BOARD_ID,
    label: BOARD_LABEL,
    playable: true,
    surfaces: BOARD_SURFACES,
    surfaceSchema: BoardSurfaceSchema,
    reach: BOARD_REACH,
    contentSchema: BoardLevelContentSchema,
    drawContent: drawBoardContent,
    scenarioSchema: BoardScenarioSchema,
    copyGroups: BOARD_COPY_GROUPS,
    copyBounds: BOARD_COPY_BOUNDS,
    areas: BOARD_AREAS,
  },
  booking: {
    id: BOOKING_ID,
    label: BOOKING_LABEL,
    playable: false,
    surfaces: BOOKING_SURFACES,
    surfaceSchema: BookingSurfaceSchema,
    reach: BOOKING_REACH,
    contentSchema: BookingLevelContentSchema,
    drawContent: drawBookingContent,
    scenarioSchema: BookingScenarioSchema,
    copyGroups: BOOKING_COPY_GROUPS,
    copyBounds: BOOKING_COPY_BOUNDS,
    areas: BOOKING_AREAS,
  },
  helpdesk: {
    id: HELPDESK_ID,
    label: HELPDESK_LABEL,
    playable: false,
    surfaces: HELPDESK_SURFACES,
    surfaceSchema: HelpdeskSurfaceSchema,
    reach: HELPDESK_REACH,
    contentSchema: HelpdeskLevelContentSchema,
    drawContent: drawHelpdeskContent,
    scenarioSchema: HelpdeskScenarioSchema,
    copyGroups: HELPDESK_COPY_GROUPS,
    copyBounds: HELPDESK_COPY_BOUNDS,
    areas: HELPDESK_AREAS,
  },
  ledger: {
    id: LEDGER_ID,
    label: LEDGER_LABEL,
    playable: false,
    surfaces: LEDGER_SURFACES,
    surfaceSchema: LedgerSurfaceSchema,
    reach: LEDGER_REACH,
    contentSchema: LedgerLevelContentSchema,
    drawContent: drawLedgerContent,
    scenarioSchema: LedgerScenarioSchema,
    copyGroups: LEDGER_COPY_GROUPS,
    copyBounds: LEDGER_COPY_BOUNDS,
    areas: LEDGER_AREAS,
  },
}

/**
 * The app kind with this id — or a refusal that says what is known.
 *
 * The refusal names the kinds that **are** known, because the caller is
 * usually a server that has to answer *"which projects are there?"* and a
 * bare "unknown" is a question back.
 */
export function requireAppKind(id: string): AppKindLookup<AppKindId> {
  const app = APP_KINDS[id as AppKindId]
  if (app === undefined) {
    const known = APP_KIND_IDS.join(', ')
    return { ok: false, reason: `"${id}" is not a kind of app the arena knows (${known})` }
  }
  return { ok: true, app }
}

/**
 * The apps a level of them can be **played** today — the shop and the board.
 *
 * **A reader of the catalogue's own flags**, so the room's choice cannot drift
 * from what the catalogue says ✅ — and the catalogue's flags are held to the
 * **server's** walks by a test ✅ (D-110, D-108's rule).
 */
export function playableAppKinds(): readonly AppKindId[] {
  return APP_KIND_IDS.filter((id) => APP_KINDS[id].playable)
}

/**
 * Does this app kind have this kind of page?
 *
 * The surfaces are the app's own closed list, and a surface from another app
 * is **not** a surface of this one: the task board's `board` is not the shop's
 * `home`, even though both are a page.
 */
export function hasSurface(app: AppKind, surface: string): boolean {
  return app.surfaces.includes(surface)
}
