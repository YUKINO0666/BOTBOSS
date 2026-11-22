import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import { appMissionLevel } from '@/domain/missions/app-mission'
import type { Mission } from '@/domain/missions/mission'
import type { TestPlan } from '@/domain/plans/plan'
import { levelAccount } from '@/domain/rogue/level/account'
import { levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { parseScenario } from '@/domain/rogue/scenario'
import { armDemoScenario } from '@/runner/shop/arm-scenario'
import { openShopWorld } from '@/runner/shop/open-world'
import { nameWorld } from '@/runner/orchestrator/shop-worlds'

/**
 * **Preparing a mission of another app** (M11-T2 — more mission templates).
 *
 * ## What this is
 *
 * A mission of another app ✅ ✅ is **the roguelike with the randomness taken
 * out** ✅ ✅: the boss is the mission's own ✅ ✅, the seed is **fixed** ✅ ✅,
 * and everything else ✅ ✅ — the app's walks ✅ ✅, the app's scenario ✅ ✅,
 * the app's own rules ✅ ✅ — is the machinery the levels already use ✅ ✅ ✅.
 *
 * So this module does four things ✅ ✅, in this order ✅ ✅:
 *
 * 1. **The level** ✅ ✅ — drawn from the mission ✅ ✅ (`appMissionLevel` ✅ ✅).
 * 2. **The plan** ✅ ✅ — the app's own walks ✅ ✅ (`levelPlan` ✅ ✅), bound
 *    to the **mission's own id** ✅ ✅ so the row ✅ ✅ and the report ✅ ✅ name
 *    the mission ✅ ✅ ✅.
 * 3. **The world** ✅ ✅ — **a fresh one** ✅ ✅, because a mission is played
 *    in a shop of its own ✅ ✅ (D-079 ✅ ✅).
 * 4. **The arming** ✅ ✅ — the app's scenario ✅ ✅ armed in **that** world
 *    ✅ ✅, on the server ✅ ✅, before any browser opens ✅ ✅ ✅.
 *
 * ## Why the arming happens here and not in the run
 *
 * The store's arming door ✅ ✅ answers only to a request carrying
 * `X-Demo-Reset: 1` ✅ ✅, and it is **not** in the runner's allowlist ✅ ✅ —
 * a plan that could arm the shop it is testing could report on a shop it
 * wrote itself ✅ ✅ ✅. So the arming is here ✅ ✅, and the run only ever
 * **walks** ✅ ✅ ✅.
 *
 * ## The world's name is a capability
 *
 * The world's name ✅ ✅ never reaches the plan ✅ ✅, the evidence ✅ ✅, the
 * report ✅ ✅ or the client ✅ ✅ — it is held in memory ✅ ✅ (D-079 ✅ ✅) ✅ ✅.
 *
 * ## Server only
 *
 * This module opens a socket ✅ ✅ — it talks to the store ✅ ✅ — so it lives
 * in `src/runner/` ✅ ✅ ✅.
 */

/** What the preparation answered. */
export type AppMissionPreparation =
  | {
      ok: true
      /** The plan the person is shown. */
      plan: TestPlan
      /** The world the plan is played in. A **capability** (D-079). */
      worldId: string
    }
  | { ok: false; reason: string }

/** What the preparation needs from the outside. */
export type AppMissionOptions = {
  /** The target the mission is played against. */
  target: TargetDeclaration
  /** The budget the run will have. */
  budget?: RunBudget
  /** How the shop is armed. Injected so a test can answer without a socket. */
  arm?: (scenario: unknown, worldId: string) => Promise<{ ok: true } | { ok: false; reason: string }>
  /** How a world is named. Injected for the same reason. */
  world?: () => string
  /**
   * How the world is **opened** ✅ ✅ — that is, how the store is asked to
   * stand in it ✅ ✅. Injected ✅ ✅ for the same reason ✅ ✅ ✅.
   *
   * **The world has to exist before it can be armed** ✅ ✅ — the store
   * creates a world when a request carries its cookie ✅ ✅, and the arming
   * door refuses a world it does not hold ✅ ✅ ✅.
   */
  open?: (worldId: string) => Promise<{ ok: true } | { ok: false; reason: string }>
}

/**
 * Open the world ✅ ✅ — ask the store to stand in it ✅ ✅ ✅.
 *
 * **The world's name goes in a cookie** ✅ ✅ — never in a URL ✅ ✅ and never
 * in a reason ✅ ✅ (D-079 ✅ ✅: the name is a capability ✅ ✅) ✅ ✅.
 */
async function openTheShop(worldId: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  return openShopWorld(worldId)
}

/**
 * Arm the shop, in the world the plan is played in ✅ ✅.
 *
 * **The store's own door** ✅ ✅ — the one that answers only to a request
 * carrying `X-Demo-Reset: 1` ✅ ✅ — and the world's name is **the world's**
 * ✅ ✅ (D-079 ✅ ✅: a capability ✅ ✅, and it never leaves the server ✅ ✅).
 */
async function armTheShop(scenario: unknown, worldId: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const parsed = parseScenario(scenario)
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason }
  }
  return armDemoScenario(parsed.scenario, { worldId })
}

/**
 * Prepare a mission of another app ✅ ✅ — the plan ✅ ✅, the world ✅ ✅, and
 * the shop armed ✅ ✅ ✅.
 *
 * **Every refusal is a sentence** ✅ ✅ — the reader is a person ✅ ✅, about to
 * be told that this mission cannot be played ✅ ✅ ✅.
 */
export async function prepareAppMission(
  mission: Mission,
  options: AppMissionOptions,
): Promise<AppMissionPreparation> {
  const drawn = appMissionLevel(mission)
  if (!drawn.ok) {
    return { ok: false, reason: drawn.reason }
  }

  // --- the scenario --------------------------------------------------------
  //
  // **The app's own** ✅ ✅ — the scenario names the app it arms ✅ ✅ (D-094
  // ✅ ✅), and the store's dispatcher ✅ ✅ refuses a scenario that names
  // another app ✅ ✅ ✅.
  const scenario = levelScenario(drawn.level)
  if (!scenario.ok) {
    return { ok: false, reason: scenario.reason }
  }

  // --- the plan ------------------------------------------------------------
  const built = levelPlan(drawn.level, options.target, {
    scenario: scenario.scenario,
    account: levelAccount(drawn.level.seed),
    budget: options.budget ?? DEFAULT_RUN_BUDGET,
    // **The mission's own id** ✅ ✅ — so the run's row ✅ ✅ and the report
    // ✅ ✅ name the mission ✅ ✅ and not a level ✅ ✅ ✅.
    missionId: mission.id,
  })
  if (!built.ok) {
    return { ok: false, reason: built.reason }
  }

  // --- the world, and the shop armed in it --------------------------------
  //
  // **A fresh world** ✅ ✅ — a mission is played in a shop of its own ✅ ✅
  // (D-079 ✅ ✅), so nobody else's basket is in the way ✅ ✅ ✅.
  const worldId = (options.world ?? nameWorld)()

  // **The world is opened first** ✅ ✅ — the store creates a world when a
  // request carries its cookie ✅ ✅, and the arming door refuses a world it
  // does not hold ✅ ✅ ✅.
  const opened = await (options.open ?? openTheShop)(worldId)
  if (!opened.ok) {
    return { ok: false, reason: opened.reason }
  }

  // **The store's own door** ✅ ✅ — and the world's name goes in its
  // **options** ✅ ✅, not in its place ✅ ✅ (the door's own shape ✅ ✅) ✅ ✅.
  const armed = await (options.arm ?? armTheShop)(scenario.scenario, worldId)
  if (!armed.ok) {
    return { ok: false, reason: armed.reason }
  }

  return { ok: true, plan: built.plan, worldId }
}
