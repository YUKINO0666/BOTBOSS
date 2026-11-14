import { APP_KINDS, requireAppKind } from '@/domain/rogue/app-kinds'
import {
  DEFAULT_SCENARIO_RULES,
  SCENARIO_FAULT_MAX,
  SCENARIO_ID_MAX,
  SCENARIO_PRICE_MAX,
  SCENARIO_PRODUCT_MAX,
  SCENARIO_STOCK_MAX,
  SCENARIO_TEXT_MAX,
  ScenarioProductSchema,
  ScenarioPromoSchema,
  ScenarioRulesSchema,
  ShopScenarioSchema,
  type ScenarioProduct,
  type ScenarioPromo,
  type ScenarioRules,
  type ShopScenario,
} from '@/domain/rogue/apps/shop'
import {
  BOARD_ID,
  BoardRulesSchema,
  BoardScenarioSchema,
  BoardStatusSchema,
  BoardTaskSchema,
  DEFAULT_BOARD_RULES,
  type BoardRules,
  type BoardScenario,
  type BoardStatus,
  type BoardTask,
} from '@/domain/rogue/apps/task-board'
import {
  BOOKING_ID,
  BookingRulesSchema,
  BookingScenarioSchema,
  BookingServiceSchema,
  BookingSlotSchema,
  DEFAULT_BOOKING_RULES,
  type BookingRules,
  type BookingScenario,
  type BookingService,
  type BookingSlot,
} from '@/domain/rogue/apps/booking'
import {
  HELPDESK_ID,
  HelpdeskRulesSchema,
  HelpdeskScenarioSchema,
  HelpdeskTicketSchema,
  DEFAULT_HELPDESK_RULES,
  type HelpdeskRules,
  type HelpdeskScenario,
  type HelpdeskTicket,
} from '@/domain/rogue/apps/helpdesk'
import {
  LEDGER_ID,
  LedgerRulesSchema,
  LedgerScenarioSchema,
  LedgerTransactionSchema,
  DEFAULT_LEDGER_RULES,
  type LedgerRules,
  type LedgerScenario,
  type LedgerTransaction,
} from '@/domain/rogue/apps/ledger'

/**
 * The **scenario** — the app a level is played in (M9-T3).
 *
 * ## What a scenario is
 *
 * A roguelike needs a new world every run, and a new world is the same app
 * with **different numbers**: a different catalogue, a different price of
 * postage, a different rate of tax, and **one fault switched on** instead of
 * the nine the demo ships with. So the app reads those things — its
 * **content**, its **rules** and its **armed faults** — from a scenario
 * rather than from its own code, and a scenario is what makes a level a level.
 *
 * ## The scenario names its app (D-085)
 *
 * A scenario is a thing about **one** app: the shop's catalogue is not the
 * board's catalogue, and a scenario that did not say which app it was for
 * could be armed into the wrong one. So the scenario carries the app's name —
 * and **absent means the shop**, so the scenario the shop has always read
 * stays byte-identical (M9-T3's promise).
 *
 * The shape of the scenario is the **app's** (`apps/<kind>.ts`), so this
 * module is the **dispatcher**: it reads the app's name, finds that app, and
 * hands the scenario to that app's own shape.
 *
 * ## This is the arena's copy of the app's shape
 *
 * The shop checks what arrives (`demo/scenario.mjs`) and this module checks
 * what the arena is about to send. **Two checkers, one shape** — and a unit
 * test holds them to each other, because a shape that drifts in one place is a
 * scenario the arena thinks it may send and the shop refuses.
 *
 * The two are not identical, and the difference is written down rather than
 * papered over:
 *
 * - the **shop** knows which faults it has, so it refuses an armed fault it
 *   has never heard of;
 * - the **arena** knows the *shape* of a fault's name and nothing more, so it
 *   refuses a name that is not a fault's name at all.
 *
 * Neither checker knows the other's business, and together they cover both:
 * an arena that sends a fault id the shop does not have is refused by the
 * shop, **before** anything is armed.
 *
 * ## Why this module imports no catalogue
 *
 * The fault grammar (`src/domain/rogue/fault-grammar.ts`) is **private** — it
 * holds the symptom of every fault, and the symptom must never reach a client,
 * a model's prompt or a plan a person confirms. So this module does not import
 * it, and a client may import this module without dragging the grammar along
 * with it. The armed faults are checked by **shape** here and by **known-ness**
 * at the app.
 */

export {
  DEFAULT_SCENARIO_RULES,
  SCENARIO_FAULT_MAX,
  SCENARIO_ID_MAX,
  SCENARIO_PRICE_MAX,
  SCENARIO_PRODUCT_MAX,
  SCENARIO_STOCK_MAX,
  SCENARIO_TEXT_MAX,
  ScenarioProductSchema,
  ScenarioPromoSchema,
  ScenarioRulesSchema,
}
export type { ScenarioProduct, ScenarioPromo, ScenarioRules, ShopScenario }

/** The task board's own pieces — named so a caller can hold them to the shop's. */
export {
  BOARD_ID,
  BoardRulesSchema,
  BoardScenarioSchema,
  BoardStatusSchema,
  BoardTaskSchema,
  DEFAULT_BOARD_RULES,
}
export type { BoardRules, BoardStatus, BoardTask }

/** The booking desk's own pieces — named so a caller can hold them to the shop's. */
export {
  BOOKING_ID,
  BookingRulesSchema,
  BookingScenarioSchema,
  BookingServiceSchema,
  BookingSlotSchema,
  DEFAULT_BOOKING_RULES,
}
export type { BookingRules, BookingService, BookingSlot }

/** The helpdesk's own pieces — named so a caller can hold them to the shop's. */
export {
  HELPDESK_ID,
  HelpdeskRulesSchema,
  HelpdeskScenarioSchema,
  HelpdeskTicketSchema,
  DEFAULT_HELPDESK_RULES,
}
export type { HelpdeskRules, HelpdeskTicket }

/** The ledger's own pieces — named so a caller can hold them to the shop's. */
export {
  LEDGER_ID,
  LedgerRulesSchema,
  LedgerScenarioSchema,
  LedgerTransactionSchema,
  DEFAULT_LEDGER_RULES,
}
export type { LedgerRules, LedgerTransaction }

/**
 * The scenario of the **shop** — the app of today.
 *
 * Kept as a named export because the shop is the app the arena has today, and
 * a shape that is only reachable through a function is a shape nobody holds to
 * anything.
 */
export const ScenarioSchema = ShopScenarioSchema

/**
 * Any app's scenario — a union of the apps' own shapes.
 *
 * The shop's scenario names no app (absent means the shop) and every other
 * app's names its own, so the union is closed on both sides: a scenario that
 * says `app: 'task-board'` is a board's, one that says `app: 'booking'` is the
 * desk's, one that says `app: 'helpdesk'` is the helpdesk's, one that says
 * `app: 'ledger'` is the program's, and one that says nothing is the shop's.
 */
export type Scenario =
  | ShopScenario
  | BoardScenario
  | BookingScenario
  | HelpdeskScenario
  | LedgerScenario

export type ScenarioParseResult = { ok: true; scenario: Scenario } | { ok: false; reason: string }

/**
 * The app a scenario names — or nothing, when it names none.
 *
 * A **string**, not an app id: the name is read from whatever arrived, and a
 * name the arena does not know is a name the catalogue refuses. Casting it to
 * an id here would be a claim the type system cannot check.
 *
 * A name that is not a string is **not** a name: the scenario goes to the
 * shop, and the shop's own shape refuses it (its `app` is a literal).
 */
function readAppName(input: unknown): string | undefined {
  if (typeof input !== 'object' || input === null) return undefined
  const named = (input as { app?: unknown }).app
  if (typeof named !== 'string') return undefined
  return named
}

/**
 * Parse a scenario, and refuse one the app would not take.
 *
 * The refusal carries every reason at once, so a caller that is told *"this is
 * not a scenario: …"* can fix everything that is wrong in one go.
 */
export function parseScenario(input: unknown): ScenarioParseResult {
  const named = readAppName(input)
  const app = requireAppKind(named ?? APP_KINDS.shop.id)
  if (!app.ok) {
    return { ok: false, reason: `this is not a scenario: ${app.reason}` }
  }

  const parsed = app.app.scenarioSchema.safeParse(input)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `this is not a scenario: ${issues}` }
  }
  return { ok: true, scenario: parsed.data as Scenario }
}
