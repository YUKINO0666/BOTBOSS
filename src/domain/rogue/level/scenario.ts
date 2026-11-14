import { faultFamily } from '@/domain/rogue/fault-grammar'
import { deriveBookingScenario, BOOKING_ID } from '@/domain/rogue/apps/booking'
import { deriveBoardScenario, BOARD_ID } from '@/domain/rogue/apps/task-board'
import { deriveHelpdeskScenario, HELPDESK_ID } from '@/domain/rogue/apps/helpdesk'
import { deriveLedgerScenario, LEDGER_ID } from '@/domain/rogue/apps/ledger'
import { deriveShopScenario, SHOP_ID } from '@/domain/rogue/apps/shop'
import type { Level } from '@/domain/rogue/level'
import { parseScenario, type Scenario } from '@/domain/rogue/scenario'

/**
 * The **scenario a level is played in** (M9-T10).
 *
 * ## What this is
 *
 * A level is **data** (D-072 §3): a catalogue, a shape, a boss and a route.
 * The shop, on the other hand, is a **programme** — it serves what it is told
 * to serve. So something has to turn the one into the other before a run can
 * walk a level, and this is that something:
 *
 * - the level's **content** becomes the shop's catalogue;
 * - the level's **rules** are derived from the app's own defaults and the
 *   shape (the shop's own defaults — the app decides, not the door);
 * - the level's **boss** becomes the one fault this shop has switched on.
 *
 * ## Why the boss is named here and not by the caller
 *
 * The fault is the level's **private** face: the family id names the fault,
 * and the family id is the demo registry's own id. A caller that could choose
 * which fault to arm could arm a fault the level's route cannot reach, and
 * the run would then walk a level and find nothing — or find something the
 * level was never about. So the boss is read from the level itself, and the
 * only thing the caller may say is *which level*.
 *
 * ## Why the scenario is checked again afterwards
 *
 * The app builds the scenario in the app's own shape, and the **shop's
 * dispatcher** (`src/domain/rogue/scenario.ts`) parses it with that app's
 * schema. The two are the same shape, and the check is done twice on purpose:
 * the app knows the shape it built, and the dispatcher knows the shape the
 * app will be asked to serve. A scenario that one of them accepts and the
 * other refuses is a scenario the store would refuse at the door — and the
 * refusal here says so, in words, before a browser is opened.
 *
 * ## What this does not do
 *
 * It does not open a browser, arm anything, or decide **which** level a person
 * plays. The door (`src/runner/orchestrator/level-runs.ts`) does that.
 */

export type LevelScenarioResult =
  | { ok: true; scenario: Scenario }
  | { ok: false; reason: string }

/**
 * The scenario a level is played in.
 *
 * The refusal is a refusal and not an exception, and it names the thing that
 * is wrong: a level with no boss, a boss with no scenario, an app the door
 * cannot arm yet.
 */
export function levelScenario(level: Level): LevelScenarioResult {
  const family = faultFamily(level.boss.familyId)
  if (family === undefined) {
    return { ok: false, reason: `there is no fault family called "${level.boss.familyId}"` }
  }

  const variant = family.variants.find((candidate) => candidate.id === level.boss.variant)
  if (variant === undefined) {
    return { ok: false, reason: `"${family.code}" has no scenario called "${level.boss.variant}"` }
  }

  const request = {
    shape: variant.shape,
    content: level.content,
    // **The boss, and only the boss.** A level is a shop with one fault
    // switched on — the level's own. The id is the family's, which is the
    // demo registry's own id for the same fault.
    armedFaults: [family.id],
  }

  let derived: { ok: true; scenario: Scenario } | { ok: false; reason: string }

  switch (level.app) {
    case SHOP_ID:
      derived = deriveShopScenario(request)
      break
    case BOARD_ID:
      // **The door arms the app the level is a level of** (M9-T22): the
      // board's scenario is the board's own — its cards and its capacity ✅ —
      // and the store's arming door takes whichever scenario names its app ✅
      // (D-094).
      derived = deriveBoardScenario(request)
      break
    case BOOKING_ID:
      // **The desk is a project of its own** (M9-T23): its scenario is the
      // desk's own — its services and its limit ✅ — and the store's arming
      // door takes whichever scenario names its app ✅ (D-094).
      derived = deriveBookingScenario(request)
      break
    case HELPDESK_ID:
      // **The helpdesk is a project of its own** (M9-T24): its scenario is the
      // helpdesk's own — its tickets and its limit ✅ — and the store's arming
      // door takes whichever scenario names its app ✅ (D-094).
      derived = deriveHelpdeskScenario(request)
      break
    case LEDGER_ID:
      // **The program is a project of its own** (M9-T25): its scenario is the
      // program's own — its transactions and its minimum balance ✅ — and the
      // store's arming door takes whichever scenario names its app ✅ (D-094).
      derived = deriveLedgerScenario(request)
      break
    default:
      // Every app in the catalogue has its own scenario ✅ and its own walks ✅
      // — so this branch is only reached by an app the catalogue does not
      // know ✅, and it says so ✅ rather than arming a shop for it ✅.
      return {
        ok: false,
        reason: `the ${level.app} cannot be armed — it is not an app this arena knows`,
      }
  }

  if (!derived.ok) {
    return { ok: false, reason: derived.reason }
  }

  // The scenario is parsed once more, by the app's own schema, so a scenario
  // that the app built but the store would refuse never leaves this function.
  const parsed = parseScenario(derived.scenario)
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason }
  }

  return { ok: true, scenario: parsed.scenario }
}
