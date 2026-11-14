import type { PlanStep } from '@/domain/plans/plan'
import type { AppKindId } from '@/domain/rogue/app-kinds'
import { BOARD_ID } from '@/domain/rogue/apps/task-board'
import { BOOKING_ID } from '@/domain/rogue/apps/booking'
import { HELPDESK_ID } from '@/domain/rogue/apps/helpdesk'
import { LEDGER_ID } from '@/domain/rogue/apps/ledger'
import { SHOP_ID } from '@/domain/rogue/apps/shop'
import type {
  LevelAccount,
  LevelCheckDraft,
  LevelWalkTable,
} from '@/domain/rogue/level/walk'
import { boardPlanBuilder } from '@/domain/rogue/level/board-walks'
import { shopPlanBuilder } from '@/domain/rogue/level/shop-walks'

/**
 * **The apps' own plans** (M9-T22 — the apps beyond the shop).
 *
 * ## What this is
 *
 * A level is **data** and a plan is **steps** — so something has to turn the
 * one into the other, and it has to be the **app** that does it: the shop's
 * walks are the shop's pages, the board's walks are the board's pages, and a
 * plan module that held one app's walks would hold the next app's too, one
 * `if` at a time.
 *
 * So the **app brings its own plan** — D-085's rule, one step further — and
 * this module is where the apps are **wired** to the plans they bring.
 *
 * ## Why this table is **not** in the app catalogue
 *
 * Because the catalogue is **in the client's reach** (the public level names
 * its app, so the catalogue is the client's business) — and a walk table is
 * keyed by the **family's own id**, which is the boss's identity. So the
 * table lives here, on the **server's** side, and the client's half of the
 * app kind (its surfaces, its paths, its copy slots, its areas) stays clean.
 *
 * The **private-face guard** (`tests/unit/rogue-app-kinds.test.ts`) is what
 * says so — it caught this shape when it was first written, and the guard was
 * right: the two faces have to be two faces.
 */

/**
 * What the app's own **plan builder** is given.
 *
 * **The app knows its own world** — its pages, its numbers, its words and its
 * own rules — and the plan module knows none of them. So the app is handed
 * what the level is about, and it answers with the steps and the check.
 */
export type AppPlanInput = {
  /** Where the app is. */
  readonly origin: string
  /**
   * The level's own content — what this app serves.
   *
   * **Untyped on purpose**: a product, a card, a booking and a transaction are
   * four vocabularies, and the app — not the plan — is what knows which one
   * this is.
   */
  readonly content: readonly unknown[]
  /**
   * The account the walk may sign up with.
   *
   * **The shop's walks need one**; a board's does not (a board has no
   * sign-in). It is handed over either way, so the app may use it and the
   * plan module never has to know whether it means anything here.
   */
  readonly account: LevelAccount
  /**
   * The scenario the app is armed with.
   *
   * **Untyped on purpose**, for the same reason the content is: the app parses
   * it with **its own** schema (the app kind carries `scenarioSchema` ✅), and
   * the plan module never sees another app's shape.
   */
  readonly scenario: unknown
  /** Which variant of the family the level is playing. */
  readonly variant: string
  /**
   * The **family** the level hides — the fault's own id.
   *
   * It is the walk table's key, so the app knows which walk to look up: the
   * shop's walks are the shop's faults' walks, and the board's are the
   * board's.
   */
  readonly family: string
  /**
   * The walks, by family — a **parameter**, so that the refusals can be
   * proved to fail: a test hands in a walk that reads something else, and
   * watches the plan be refused (rule 9).
   */
  readonly table?: LevelWalkTable
}

/**
 * What the app's own plan builder answered.
 *
 * The **steps** and the **check the walk expects** — the check is still a
 * *draft*: it names what it reads, and the plan module binds it to a step.
 */
export type AppPlanResult =
  | {
      readonly ok: true
      readonly steps: readonly PlanStep[]
      readonly check: LevelCheckDraft
    }
  | { readonly ok: false; readonly reason: string }

/**
 * How a level of this app becomes a plan.
 */
export type AppPlanBuilder = (input: AppPlanInput) => AppPlanResult

/**
 * The refusal an app answers with **while it has no walks**.
 *
 * An app that cannot be played says so, in words, and says it **itself** —
 * the app's own name in the sentence, because the person reading it is about
 * to play a level of *that* app.
 *
 * It is a **refusal and not a missing entry**: an app with no builder at all
 * would be a shape that could be filled in wrongly, and a plan that says
 * *"the board has no walks yet"* is a plan that can be fixed.
 */
export function noWalksYet(appId: string): AppPlanBuilder {
  return () => ({
    ok: false,
    reason: `the ${appId} has no walks yet — nothing can play a level of it yet`,
  })
}

/**
 * **The apps' own plans**, by the app they belong to.
 *
 * The shop's walks are the shop's; the board's walks are the board's; and the
 * **desk**, the **helpdesk** and the **ledger** have none yet — so they say
 * so, in their own words, rather than the plan pretending they are the shop.
 */
const APP_PLANS: Readonly<Record<AppKindId, AppPlanBuilder>> = {
  [SHOP_ID]: shopPlanBuilder,
  [BOARD_ID]: boardPlanBuilder,
  [BOOKING_ID]: noWalksYet(BOOKING_ID),
  [HELPDESK_ID]: noWalksYet(HELPDESK_ID),
  [LEDGER_ID]: noWalksYet(LEDGER_ID),
}

/**
 * The plan of the app this level is a level of.
 *
 * **An app nobody knows has no plan** — and the level's app is checked
 * against the catalogue before this is asked, so this is the last of the
 * refusals, not the first.
 */
export function appPlanFor(appId: AppKindId): AppPlanBuilder {
  return APP_PLANS[appId]
}
