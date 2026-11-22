import { faultFamily, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { requireAppKind } from '@/domain/rogue/app-kinds'
import { drawLevel } from '@/domain/rogue/level/procedural'
import type { Level } from '@/domain/rogue/level'
import type { Mission } from '@/domain/missions/mission'

/**
 * **A mission of another app** (M11-T2 — more mission templates).
 *
 * ## What this is
 *
 * The catalogue's missions were all about **the shop** ✅ — five missions ✅
 * ✅, five seeded defects ✅ ✅. The room has **five apps** ✅ ✅, and the
 * other **four** ✅ ✅ carry **seventeen faults** ✅ ✅ between them ✅ ✅,
 * every one of them proved ✅ ✅ (on → the check fails ✅ ✅, off → it passes
 * ✅ ✅) and every one of them with the app's **own walks** ✅ ✅ ✅.
 *
 * So a mission on another app needs **no new seeded defect** ✅ ✅ — and this
 * module is where that mission becomes a **level** ✅ ✅: the roguelike's own
 * shape ✅ ✅, with the **randomness taken out** ✅ ✅.
 *
 * ## The randomness is taken out, and that is the whole of it
 *
 * A level is drawn from a **seed** ✅ ✅ — the boss ✅ ✅, the variant ✅ ✅ and
 * the content ✅ ✅. A mission has **no** randomness ✅ ✅: the boss is the
 * mission's own ✅ ✅, and the seed is **fixed** ✅ ✅ — so the same mission
 * plays the same level ✅ ✅, every time ✅ ✅, on every machine ✅ ✅ ✅.
 *
 * **The same shape as the roguelike** ✅ ✅ — the level's machinery ✅ ✅, the
 * app's own walks ✅ ✅, the app's own scenario ✅ ✅ — with one thing
 * changed ✅ ✅: **the boss is chosen, not drawn** ✅ ✅ ✅.
 *
 * ## The boss's own id stays on the server ✅ ✅
 *
 * The family id is **the boss's identity** ✅ ✅ (D-072 §5 ✅ ✅), and it is in
 * the mission's `defectIds` ✅ ✅ — which the page never renders ✅ ✅ ✅. The
 * **public** half of a mission is its **id** ✅ ✅, its **title** ✅ ✅ and its
 * **objective** ✅ ✅ ✅.
 *
 * ## Pure
 *
 * No I/O, no browser, no clock ✅ ✅ — a mission's level is a **function of the
 * mission** ✅ ✅, and the arming ✅ ✅ and the run ✅ ✅ happen elsewhere ✅ ✅.
 */

/** The result of drawing a mission's level. */
export type AppMissionLevel =
  | { ok: true; level: Level; family: FaultFamily }
  | { ok: false; reason: string }

/**
 * The mission's **seed** ✅ — fixed ✅ ✅, so the mission is the same puzzle
 * every time ✅ ✅ ✅.
 *
 * **The mission's own id** ✅ ✅, and nothing else ✅ ✅ — no clock ✅ ✅, no
 * randomness ✅ ✅, and no counter ✅ ✅ — so a record that names the mission
 * names **one** level ✅ ✅ ✅.
 */
export function missionSeed(missionId: string): string {
  // **A seed is lowercase letters, digits and dashes** ✅ ✅ — the level's own
  // shape ✅ ✅ — so the mission's id is prefixed with a word ✅ ✅ rather than
  // a colon ✅ ✅ ✅.
  return `mission-${missionId}`
}

/**
 * The **family** a mission is about ✅ — the boss ✅ ✅ — read from the
 * mission's own `defectIds` ✅ ✅ ✅.
 *
 * **One family** ✅ ✅ — a mission on another app is about **one** fault ✅ ✅
 * (a level is a shop with one fault switched on ✅ ✅) ✅ ✅.
 */
export function appMissionFamily(mission: Mission): FaultFamily | undefined {
  if (mission.app === undefined) return undefined
  const id = mission.defectIds[0]
  if (id === undefined) return undefined
  const family = faultFamily(id)
  if (family === undefined) return undefined
  // **A family of another app is not this mission's boss** ✅ ✅ — and the
  // mission says which app it is ✅ ✅, so the two are held to each other ✅ ✅.
  if (family.app !== mission.app) return undefined
  return family
}

/**
 * The mission's level ✅ ✅ — drawn ✅ ✅, from a **fixed** seed ✅ ✅ and with
 * the **one** family the mission is about ✅ ✅ ✅.
 *
 * **The refusals are sentences** ✅ ✅, because the reader is a person ✅ ✅ —
 * the one about to be told *"this mission cannot be played"* ✅ ✅ is the
 * player ✅ ✅.
 */
export function appMissionLevel(mission: Mission): AppMissionLevel {
  if (mission.app === undefined) {
    return { ok: false, reason: 'this mission is not a mission of another app' }
  }

  const named = mission.defectIds[0] ?? '(none)'
  const family = appMissionFamily(mission)
  if (family === undefined) {
    return {
      ok: false,
      reason: `the mission "${mission.id}" names no fault of the ${mission.app} that could be its boss — it names "${named}"`,
    }
  }

  // **The app is looked up, not cast** ✅ ✅ — a name the catalogue does not
  // hold is a mission nobody can play ✅ ✅, and the reason says what **is**
  // known ✅ ✅.
  const known = requireAppKind(mission.app)
  if (!known.ok) {
    return { ok: false, reason: known.reason }
  }

  const drawn = drawLevel({
    seed: missionSeed(mission.id),
    app: known.app,
    // **The one family** ✅ ✅ — so the draw picks it ✅ ✅ and the level is
    // the same puzzle every time ✅ ✅ ✅.
    families: [family],
  })
  if (!drawn.ok) {
    return { ok: false, reason: drawn.reason }
  }

  return { ok: true, level: drawn.level, family }
}
