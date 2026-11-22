import { randomUUID } from 'node:crypto'

import type { PersonScope } from '@/domain/people/scope'
import { equipItem } from '@/domain/rogue/item/inventory'
import {
  confirmPlan,
  planDigest,
  type Fingerprint,
  type PlannerMode,
  type TestPlan,
} from '@/domain/plans/plan'
import { describePlanForApproval, type PreparedPlan, type RunSummary } from '@/domain/plans/plan-view'
import { requireAppKind } from '@/domain/rogue/app-kinds'
import { publicLevel, type Level } from '@/domain/rogue/level'
import { parseScenario, type Scenario } from '@/domain/rogue/scenario'
import type {
  LevelAuthor,
  LevelAuthorFailureCode,
  LevelAuthorMode,
} from '@/domain/rogue/level/author'
import { levelMissionId, levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario, type LevelScenarioResult } from '@/domain/rogue/level/scenario'
import type { LevelAccount } from '@/domain/rogue/level/walk'
import type { PublicLevel } from '@/domain/rogue/public-level'
import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { LevelBossRow, LevelRow } from '@/db/repositories/levels'
import { listOwnedItemIds } from '@/db/repositories/items'
import { arenaDatabase } from '@/db/database'
import { fingerprint } from '@/runner/evidence/digest'
import {
  summariseRun,
  type ExecutePlan,
  type PersistRun,
} from '@/runner/orchestrator/arena-runs'
import {
  findPendingPlan,
  newPlanId,
  storePendingPlan,
  takePendingPlan,
  PENDING_PLAN_TTL_MS,
} from '@/runner/orchestrator/pending-plans'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import {
  beginRun,
  endRun,
  levelScope,
  publishAction,
  publishConsole,
} from '@/runner/orchestrator/run-progress'
import {
  findPlanWorld,
  nameWorld,
  rememberPersonWorld,
  rememberPlanWorld,
} from '@/runner/orchestrator/shop-worlds'
import { levelAccount as buildLevelAccount } from '@/domain/rogue/level/account'
import { armDemoScenario } from '@/runner/shop/arm-scenario'
import { openShopWorld } from '@/runner/shop/open-world'

/**
 * The **level's door** (M9-T10).
 *
 * ## What this is
 *
 * The third door, beside the mission's door and the hunt's door. A person asks
 * it for a **level**, and it does what the other two doors do, in the same
 * order:
 *
 * 1. **Prepare.** A level is drawn, the shop is armed for that level, a plan is
 *    built from the level, and the plan comes back **as shown to a person**.
 *    **Nothing runs.**
 * 2. **Confirm.** The browser names the plan it approves, and the run happens —
 *    in the shop that was armed, in the world that was armed in it.
 *
 * The order is D-035's: the plan is shown before anything is executed, and the
 * run does not start until the person says yes. A plan is never confirmed on
 * the person's behalf.
 *
 * ## What makes this door different from the mission's door
 *
 * The mission's door asks a **catalogue** for a plan it already ships. This
 * door asks an **author** for a level, and everything after that is a function
 * of the level:
 *
 * - the level's **boss** says which fault the shop has switched on;
 * - the level's **catalogue and rules** become the shop's scenario;
 * - the level's **route** becomes the run's allowlist (M9-T5);
 * - the level's **family** says which walk the plan takes and which check
 *   judges it (M9-T11).
 *
 * So the plan is not written here — it is **derived**, by pure code, from the
 * level. The door's own job is the three things a pure function cannot do:
 * **draw the level**, **arm the shop**, and **run the plan**.
 *
 * ## The world, and why the name is not in the plan
 *
 * The shop keeps its mutable state in a **world** per visitor (D-079), and a
 * level is played in a world of its own: a fresh one, so the basket is empty
 * and the account is the level's own. The run and the person look at the
 * **same** world — the run carries the world's name as the one cookie its
 * browser starts with, and the person's window is given the same name.
 *
 * The world's name is a **capability**: whoever holds it can read that shop's
 * basket, its accounts and its orders. So it never travels with the plan — a
 * plan is written down, hashed and shown to a person, and a capability has no
 * business in any of those. It is held in the **world registry**, under the
 * preparation's own handle, and looked up when the plan is confirmed.
 *
 * ## The person who approved
 *
 * The level's door is **one screen per person** (M8-T5): two people in the room
 * may have the same level open at the same time, and the screen is keyed by
 * the person as well as by the level. The plan remembers its owner too, so one
 * person cannot spend another's approval (D-071).
 *
 * ## What this module does not do
 *
 * It does not decide **which** level a person plays — the door draws a new one
 * every time, from a fresh seed. It does not offer the suggestions the mission
 * door offers after a run: a level run is not recorded for one, so the
 * suggestion route answers *"that run is not on the server any more"* rather
 * than offering a mission's follow-up for a level's shop.
 */

/** Why a preparation was refused. */
export type LevelPrepareRefusalCode =
  /** The model could not be asked, or the prompt could not be built safely. */
  | LevelAuthorFailureCode
  /** The level could not be turned into a scenario the shop can serve. */
  | 'NO_SCENARIO'
  /**
   * The scenario that came back is **not the shop's own shape**.
   *
   * A different refusal from `NO_SCENARIO`, and it has to be a different one:
   * the first says the level could not be turned into a scenario at all, and
   * the second says a scenario came back and the shop would refuse it. Two
   * refusals that share a code are two refusals a reader cannot tell apart —
   * and a guard a test cannot tell apart is a guard no test can fail.
   */
  | 'WRONG_SHAPE'
  /**
   * The level's **public face** does not check out.
   *
   * Its own code, and not the author's `INVALID_LEVEL`: the author refused an
   * answer that is not a level, and the door refused a level whose public face
   * does not hold. Two refusals, and a reader who cannot tell them apart
   * cannot act on either.
   */
  | 'INVALID_FACE'
  /** The level has no walk, so there is no plan the run could take. */
  | 'NO_PLAN'
  /** The shop did not answer, so the world could not be opened. */
  | 'SHOP_UNREACHABLE'
  /**
   * The shop answered, and would not be armed.
   *
   * Its own code, and not the opening's: *"the shop is not there"* and *"the
   * shop is there and would not take this level"* are two different facts, and
   * a reader who cannot tell them apart does not know whether to wait or to
   * look again.
   */
  | 'SHOP_UNARMED'
  /**
   * The level could not be written down.
   *
   * The run's row points at the level, and a foreign key that names a row that
   * is not there would refuse the run's records — so the level is written down
   * **before** the shop is armed, and a store that will not take it stops the
   * preparation here, with the shop untouched.
   */
  | 'NO_RECORD'
  /**
   * The **app** the person asked for is not one the arena knows.
   *
   * Its own code (D-110): the person names the project under test, and a name
   * the catalogue does not hold is refused **before** anything is drawn — with
   * the catalogue's own reason, which says what *is* known.
   */
  | 'NO_APP'
  /**
   * The **item** the person named is not one the arena knows.
   *
   * Its own code (D-073 §3's rule 2 ✅ ✅): an item nobody wrote is not an
   * item ✅ ✅, and carrying it would put a name in the plan that means
   * nothing ✅ ✅ ✅.
   */
  | 'UNKNOWN_ITEM'
  /**
   * The **item** the person named is not theirs.
   *
   * Its own code ✅ ✅: the inventory is the person's own ✅ ✅ ✅, and a run
   * may carry only what they have earned ✅ ✅ ✅.
   */
  | 'NOT_OWNED'

/** What a preparation came to. */
export type LevelPrepareOutcome =
  | {
      ok: true
      /** The plan, as shown to a person. */
      prepared: PreparedPlan
      /** The level's **public** face — the boss is not in it. */
      level: PublicLevel
      /** The level's id — `level:<seed>`. */
      levelId: string
    }
  | { ok: false; code: LevelPrepareRefusalCode; reason: string }

/** Why a confirmation was refused. */
export type LevelConfirmRefusalCode =
  /** No prepared plan has that id, it has expired, or it is not this door's. */
  | 'UNKNOWN_PLAN'
  /** The confirmation names nobody. */
  | 'NO_NAME'
  /** This arena has no runner, so there is nothing that could run a plan. */
  | 'NO_RUNNER'
  /**
   * The shop the level was armed in is no longer held.
   *
   * The world is a capability with a life of its own, and a plan whose world
   * has gone cannot be run: a run in a **different** world would walk a shop
   * that is not the level's, find no boss in it, and call it a clean run.
   */
  | 'NO_WORLD'

/** What a confirmation came to. */
export type LevelConfirmOutcome =
  | { ok: true; run: RunSummary }
  | { ok: false; code: LevelConfirmRefusalCode; reason: string }

/**
 * How the shop is armed with a scenario, in a world.
 *
 * Injected, so this module can be tested without a socket: a test hands in an
 * arming that answers what it wants to answer and watches the door refuse.
 *
 * **The scenario is the app's own** (M9-T22): it names the app it arms
 * (D-085, D-094), so the same seam arms the shop and the board — a seam typed
 * for the shop's shape alone would have refused the board's scenario before it
 * reached the socket.
 */
export type ArmScenario = (
  scenario: Scenario,
  worldId: string,
) => Promise<{ ok: true } | { ok: false; reason: string }>

/** How a world is opened in the shop. Injected, for the same reason. */
export type OpenWorld = (
  worldId: string,
) => Promise<{ ok: true } | { ok: false; reason: string }>

/**
 * How a level is turned into a scenario the shop can serve. Injected, for the
 * same reason as the arming and the opening.
 *
 * **Why the seam exists at all.** The two refusals a scenario can meet are
 * *"the level could not be turned into a scenario"* and *"a scenario came
 * back, and it is not the shop's shape"* — and the second one is
 * unreachable through the real builder, because the builder parses with the
 * app's own schema. A guard that cannot be reached cannot be shown to fail,
 * so the seam is here: a test hands in a scenario of the wrong shape and
 * watches the door refuse it **in its own words**, and the two refusals can
 * be told apart because they say different things.
 */
export type ScenarioBuilder = (level: Level) => LevelScenarioResult

/**
 * How a level and its boss are written down. Injected, for the same reason.
 *
 * It answers what it did, because a write that fails is a **reason** and not
 * an exception: the arena does not crash over a store that will not take a
 * row, it says so and leaves the shop alone.
 */
export type SaveLevel = (
  level: LevelRow,
  boss: LevelBossRow,
) => { saved: boolean; reason?: string }

/** How the arena's level runs are set up. */
export type LevelRunsOptions = {
  /** The target every plan is for. */
  target: TargetDeclaration
  /** Who writes the level. Rule 8: the label is a fact, never a choice. */
  author: LevelAuthor
  /** How a confirmed plan is run. */
  execute?: ExecutePlan
  /** The clock. Injected so a test can decide what "now" means. */
  now?: () => number
  /** The digest used to bind an approval to a plan. */
  fingerprint?: Fingerprint
  /** How long a prepared plan waits for an approval. */
  pendingTtlMs?: number
  /** How a run's id is made. Injected so a test can predict it. */
  runId?: () => string
  /** How a level's seed is made. Injected so a test can predict it. */
  seed?: () => string
  /** How a world's name is made. Injected so a test can predict it. */
  world?: () => string
  /** Where a finished run's records are written (M5). */
  persist?: PersistRun
  /** Where a level and its boss are written down (M9-T6). */
  saveLevel?: SaveLevel
  /** How a level is turned into a scenario. */
  scenario?: ScenarioBuilder
  /** How the shop is armed. */
  arm?: ArmScenario
  /** How a world is opened. */
  open?: OpenWorld
  /** The budget a level's run works inside. */
  budget?: RunBudget
  /**
   * The items a person holds, in ids.
   *
   * **Injected**, for the same reason as the arming and the opening ✅ ✅:
   * the door's rule about an item ✅ ✅ — *"the person must hold it"* ✅ ✅
   * (D-073 §3's rule 2 ✅ ✅) — is testable on its own ✅ ✅ ✅.
   *
   * **The default reads the person's own rows** ✅ ✅ — through the scope ✅
   * ✅ — so the door cannot be tricked into carrying an item the caller has
   * not earned ✅ ✅ ✅.
   */
  ownedItems?: (scope: PersonScope) => string[]
}

/**
 * The level's runs.
 *
 * One instance is enough: the prepared plans live in the process-wide store the
 * other doors use, so a request that prepares a plan and a later request that
 * confirms it find each other.
 */
export class LevelRuns {
  readonly #target: TargetDeclaration
  readonly #author: LevelAuthor
  readonly #execute: ExecutePlan | undefined
  readonly #now: () => number
  readonly #fingerprint: Fingerprint
  readonly #pendingTtlMs: number
  readonly #runId: () => string
  readonly #seed: () => string
  readonly #world: () => string
  readonly #persist: PersistRun | undefined
  readonly #saveLevel: SaveLevel | undefined
  readonly #scenario: ScenarioBuilder
  readonly #arm: ArmScenario
  readonly #open: OpenWorld
  readonly #budget: RunBudget
  readonly #ownedItems: (scope: PersonScope) => string[]

  constructor(options: LevelRunsOptions) {
    this.#target = options.target
    this.#author = options.author
    this.#execute = options.execute
    this.#now = options.now ?? Date.now
    this.#fingerprint = options.fingerprint ?? fingerprint
    this.#pendingTtlMs = options.pendingTtlMs ?? PENDING_PLAN_TTL_MS
    this.#runId = options.runId ?? (() => newRunId(this.#now()))
    this.#seed = options.seed ?? (() => randomUUID())
    this.#world = options.world ?? nameWorld
    this.#persist = options.persist
    this.#saveLevel = options.saveLevel
    this.#scenario = options.scenario ?? levelScenario
    this.#arm =
      options.arm ??
      (async (scenario, worldId) => armDemoScenario(scenario, { worldId }))
    this.#open = options.open ?? (async (worldId) => openShopWorld(worldId))
    this.#budget = options.budget ?? DEFAULT_RUN_BUDGET
    this.#ownedItems = options.ownedItems ?? ((scope) => listOwnedItemIds(arenaDatabase(), scope))
  }

  /**
   * Draw a level, arm the shop for it, and show the plan it produces.
   *
   * **Nothing runs here.** The plan is built by pure code (M9-T11) and it is
   * the server's own copy; the browser is given its id and a description of it.
   *
   * ## The app, and who names it
   *
   * **The person names the app** (D-110) — the project under test is a
   * **parameter** of a level (D-085), and the room's choice is the only place
   * it can be chosen from: the browser names the app, and the browser may
   * name **any** app in the catalogue, because the app is **public** — the
   * catalogue is in the client's reach and the public level names its app.
   *
   * **It is not the boss.** The boss is the private face (D-072 §5) and the
   * door's contract about it does not move: a `prepare` still names **no
   * level**, so nobody can choose their own fault. The app is the opposite of
   * that: it is the project, and it is public.
   *
   * ## The order, and why it is this order
   *
   * 1. **The level** is drawn, from a fresh seed. The seed is a uuid v4, so a
   *    record that names a seed means one level and not several (D-072 §3).
   * 2. **The scenario** is derived from the level — the boss says which fault
   *    is switched on, and the level's catalogue and rules say what the app
   *    sells and what its quotes are computed from.
   * 3. **The plan** is derived from the level and the scenario — the walk of
   *    the level's family, and the one check that judge can make.
   * 4. **The app** is opened and armed — the world first, because the app's
   *    arming door refuses a world it has never seen.
   * 5. **The rows** are written down: the level and its boss.
   * 6. **The plan** is kept, waiting for an approval.
   *
   * Every step before the fourth is pure, so a level that cannot be played is
   * refused **without the app being touched at all**.
   */
  async prepare(
    scope: PersonScope,
    app: string,
    itemId?: string,
  ): Promise<LevelPrepareOutcome> {
    // --- the app --------------------------------------------------------------
    //
    // **The catalogue's own answer** (D-110), and the first thing asked: a name
    // the catalogue does not hold is refused before anything is drawn ✅, and
    // the reason says what *is* known ✅.
    const known = requireAppKind(app)
    if (!known.ok) {
      return { ok: false, code: 'NO_APP', reason: known.reason }
    }

    // --- the item -------------------------------------------------------------
    //
    // **The item the run will carry** (M9-T29, D-073 §3's rule 2 ✅ ✅) — and
    // it is asked **before** the level is drawn ✅ ✅, because a refusal that
    // needs no level should not cost a level ✅ ✅ ✅ (the same rule as the
    // one about the app ✅ ✅).
    //
    // **Two questions, and both must be answered yes** ✅ ✅: the catalogue
    // must have an item with that id ✅ ✅, and the person must **hold** it ✅
    // ✅ — the inventory is theirs ✅ ✅ ✅, and a client that names an item
    // it has not earned is refused ✅ ✅ ✅ ✅.
    let carriedItemId: string | undefined
    if (itemId !== undefined) {
      const owned = this.#ownedItems(scope)
      const equipped = equipItem(itemId, owned)
      if (!equipped.ok) {
        return { ok: false, code: equipped.code, reason: equipped.reason }
      }
      carriedItemId = equipped.itemId
    }

    // --- the level ------------------------------------------------------------
    const seed = this.#seed()
    const authored = await this.#author.author({ seed, app: known.app.id })
    if (!authored.ok) {
      // **The author's own reason, and its own code** (D-046): a model path
      // that could not write a level says why, and never draws one itself.
      return { ok: false, code: authored.code, reason: authored.reason }
    }
    const level = authored.level

    // --- the scenario ---------------------------------------------------------
    //
    // **Two refusals, and they say different things.** The first is the
    // level's own: it could not be turned into a scenario at all — the boss is
    // unknown, or the app is not one the door can arm. The second is the
    // shop's: a scenario came back and the shop would refuse it.
    //
    // They have their own codes because a refusal a reader cannot tell apart
    // is a refusal nobody can act on — and because a guard a test cannot tell
    // apart is a guard no test can fail (rule 9).
    const scenario = this.#scenario(level)
    if (!scenario.ok) {
      return { ok: false, code: 'NO_SCENARIO', reason: scenario.reason }
    }

    // The scenario the level produced is **the app's own** — the level's app is
    // the app, and the door arms **the app the level is a level of** (M9-T22).
    //
    // **The app's own schema is asked, so the narrowing is checked rather than
    // assumed** — and it is the app's schema, not the shop's: a level of the
    // board brings the board's scenario, and a door that narrowed it to the
    // **shop's** shape would refuse a board before a browser was opened, and
    // would say *"the shop"* about a board (M9-T22, D-094, D-085).
    const appScenario = parseScenario(scenario.scenario)
    if (!appScenario.ok) {
      return {
        ok: false,
        code: 'WRONG_SHAPE',
        reason: `the level’s scenario is not a scenario this app can serve: ${appScenario.reason}`,
      }
    }

    // --- the plan -------------------------------------------------------------
    const account = levelAccount(seed)
    const built = levelPlan(level, this.#target, {
      scenario: appScenario.scenario,
      account,
      budget: this.#budget,
      // **The item the run will carry** ✅ ✅ — the plan's own field ✅ ✅,
      // and the **digest** ✅ ✅ binds it ✅ ✅ (so an approval is bound to
      // the plan **with** its item ✅ ✅ ✅ ✅).
      ...(carriedItemId === undefined ? {} : { itemId: carriedItemId }),
    })
    if (!built.ok) {
      return { ok: false, code: 'NO_PLAN', reason: built.reason }
    }
    const plan: TestPlan = built.plan

    // --- the public face ------------------------------------------------------
    const face = publicLevel(level)
    if (!face.ok) {
      return { ok: false, code: 'INVALID_FACE', reason: face.reason }
    }

    // --- the rows -------------------------------------------------------------
    //
    // The level and its boss are written down **before** the shop is armed,
    // for two reasons. The run's row points at the level
    // (`test_runs.level_id` is a foreign key), so the level has to be there
    // before the run is written down; and a store that will not take the row
    // should stop the preparation **before** the shop has been armed, rather
    // than leave a fault switched on in a shop nobody holds the plan for.
    //
    // A level that was prepared and never played is still a level: the person
    // asked for it, and it is on the record.
    const preparedAt = this.#now()
    const levelId = levelMissionId(level)
    const saved = this.#saveLevel?.(
      levelRow(level, levelId, scope.personId, preparedAt, authored.mode, face.level.brief),
      bossRow(level, levelId),
    )
    if (saved !== undefined && !saved.saved) {
      return {
        ok: false,
        code: 'NO_RECORD',
        reason: saved.reason ?? 'the level could not be written down',
      }
    }

    // --- the shop -------------------------------------------------------------
    //
    // A **fresh** world for every level: the basket is empty, the account is
    // the level's own, and the shop is the level's own shop. A world that was
    // already standing would carry a basket the level did not put there, and a
    // check about the total would be judged against somebody else's shopping.
    const worldId = this.#world()

    const opened = await this.#open(worldId)
    if (!opened.ok) {
      return { ok: false, code: 'SHOP_UNREACHABLE', reason: opened.reason }
    }

    const armed = await this.#arm(appScenario.scenario, worldId)
    if (!armed.ok) {
      return { ok: false, code: 'SHOP_UNARMED', reason: armed.reason }
    }

    // --- the plan, waiting for an approval ------------------------------------
    const id = newPlanId(preparedAt)
    const digest = planDigest(plan, this.#fingerprint)
    const plannerMode = plannerModeOf(authored.mode)

    // The world's name is held **here** — under the preparation's own handle.
    // It is not in the plan, and it is not in the level's rows.
    rememberPersonWorld(scope.personId, worldId, preparedAt)
    rememberPlanWorld(id, worldId, preparedAt)

    storePendingPlan({
      id,
      missionId: levelId,
      plan,
      plannerMode,
      digest,
      preparedAt,
      source: 'level',
      levelId,
      ownerId: scope.personId,
    })

    return {
      ok: true,
      prepared: describePlanForApproval(plan, {
        id,
        digest,
        preparedAt,
        plannerMode,
      }),
      level: face.level,
      levelId,
    }
  }

  /**
   * Approve a prepared plan and play the level.
   *
   * The plan that runs is the server's own copy of the plan that was shown —
   * the browser names it, it does not supply it — and the approval is bound to
   * the plan's digest (D-035).
   *
   * **The scope says whose plan it is** (D-071): a plan prepared for somebody
   * else is not found by its id, so one person in the room cannot spend
   * another's approval on their own level.
   *
   * **A level is played once.** The plan is taken out of the store when the
   * run starts — and not before, so a refusal leaves it on the table for the
   * person to try again.
   */
  async confirm(
    planId: string,
    by: string,
    scope: PersonScope,
  ): Promise<LevelConfirmOutcome> {
    const name = by.trim()
    if (name === '') {
      return {
        ok: false,
        code: 'NO_NAME',
        reason: 'the confirmation names nobody, and a confirmation with nobody on it is not one',
      }
    }

    const pending = findPendingPlan(planId, this.#now(), scope, this.#pendingTtlMs)
    if (pending === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason:
          'no prepared plan has that id — it may have expired, or the page may be showing a plan from another session',
      }
    }

    // **The three doors share one store of prepared plans**, so a plan issued
    // by the mission's door could be named here. It is not this door's plan:
    // it was not armed in a world, and it has no level. So it is refused — and
    // it is refused as *unknown*, because the question this door answers is
    // "which level's plan is this?", and a mission's plan is not one.
    if (pending.source !== 'level' || pending.levelId === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason: 'that plan did not come from the level’s door',
      }
    }

    if (this.#execute === undefined) {
      return {
        ok: false,
        code: 'NO_RUNNER',
        reason: 'this arena has no runner, so no plan can be run',
      }
    }

    // **The world the shop was armed in.** Without it the run would walk a
    // different shop — one with no boss in it — and a clean run would be
    // reported for a level that was never played.
    const worldId = findPlanWorld(planId, this.#now())
    if (worldId === undefined) {
      return {
        ok: false,
        code: 'NO_WORLD',
        reason:
          'the shop this level was armed in is no longer held, so the plan cannot be run against the level it was prepared for',
      }
    }

    const confirmation = confirmPlan(
      pending.plan,
      name,
      this.#now(),
      this.#fingerprint,
    ).confirmation

    // The panel is told about the run while it is happening, so the screen is
    // claimed **before** the browser opens and released when the run is over.
    //
    // Two things live here and they are not the same: the screen is the
    // **level's door and the person standing at it** (M8-T5), and the scope is
    // the **person** the run belongs to.
    const screen = levelScope(scope.personId, pending.levelId)

    // **There is no "another run is in flight" guard here, and there is
    // deliberately none.**
    //
    // The mission's door has one (D-061) because a **follow-up** run stands in
    // the **same world** as the run it follows — the Chaos Tester continues in
    // the Explorer's shop — so two runs in one world at once would read each
    // other's writes and manufacture failures out of a shared fixture.
    //
    // A level does not share a world with anything. Every preparation makes a
    // **fresh** world, arms **that** world, and hands it to the run that plays
    // it; two levels are two shops, and the arming door writes to the world it
    // is told to write to. So two level runs cannot interfere, and a guard
    // that could never fire would be a check that cannot fail (rule 9).
    //
    // What does stop the same level being run twice is the plan itself: it is
    // **spent** when the run starts, and a level is played once.

    // **The plan is spent here, and not before.**
    //
    // Every refusal above leaves the plan on the table: a person whose
    // approval was refused can fix the problem and try again, and a plan that
    // vanishes because the shop was busy would be a plan the arena threw away.
    //
    // But a run that has **started** spends it. A level is played once, in a
    // world of its own, and the world's basket is not empty after the first
    // run — so a second run of the same plan would walk a shop that is not the
    // one the plan was built for. Taking the plan here says so.
    //
    // The take is **synchronous** and there is no `await` between the check
    // and the take, so two approvals arriving at the same moment cannot both
    // be granted.
    const taken = takePendingPlan(planId, scope)
    if (taken === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason: 'that plan was not there to be approved',
      }
    }

    const runId = this.#runId()
    const prepared = describePlanForApproval(pending.plan, {
      id: pending.id,
      digest: pending.digest,
      preparedAt: pending.preparedAt,
      plannerMode: pending.plannerMode,
    })
    beginRun(screen, {
      runId,
      missionId: pending.missionId,
      startedAt: this.#now(),
      steps: prepared.steps,
      checks: prepared.checks,
      maxActions: this.#budget.maxActions,
    })

    let run: OrchestratedRun
    let persisted: { saved: boolean; reason?: string } | undefined
    try {
      run = await this.#execute({
        runId,
        plan: pending.plan,
        confirmation,
        plannerMode: pending.plannerMode,
        // **The world**, and nothing else about it: the run's browser starts
        // with exactly one cookie, and that cookie names the shop the level
        // was armed in (D-079).
        shop: { worldId },
        onAction: (entry) => publishAction(runId, entry),
        onConsole: (message) => publishConsole(runId, message),
      })

      // The run's records are written down (M5), and they say **which level**
      // the run played — the level's id, and not the level's boss. The boss is
      // the private face and stays in its own table.
      //
      // The row is written **before** the live entry is released (M8-T5): the
      // picture route asks the live registry while a run is happening and the
      // rows once it is over, and there must be no instant in which neither
      // knows whose run it was.
      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: 'explorer',
        personId: scope.personId,
        levelId: pending.levelId,
      })
    } finally {
      endRun(runId)
    }

    return { ok: true, run: summariseRun(run, persisted, 'explorer') }
  }
}

/**
 * The account a level's walk signs up with.
 *
 * **Derived from the seed**, and not from the world's name: the world's name is
 * a capability (D-079), and a capability is not an email address. The seed is
 * public — it is in the level's own row — and the account is a throwaway in a
 * world of its own, so the address says nothing about anybody.
 *
 * The address has to look like an address and the password has to be long
 * enough, because the shop refuses both — and a walk that meant to be refused
 * for something else would be refused for the wrong reason.
 */
export function levelAccount(seed: string): LevelAccount {
  return buildLevelAccount(seed)
}

/**
 * Which writer wrote the level, as the run's own label (rule 8).
 *
 * The plan is a function of the level, so the run's label follows the level's:
 * a level a model wrote gives a plan a model had a hand in, and a level the
 * grammar drew gives a plan nobody had a hand in. The label is a **fact** —
 * there is no path here where a plan is called `llm` because a fallback said
 * so.
 */
export function plannerModeOf(mode: LevelAuthorMode): PlannerMode {
  return mode === 'llm' ? 'llm' : 'scripted'
}

/** The level, as a row. */
function levelRow(
  level: Level,
  levelId: string,
  personId: string,
  createdAt: number,
  author: LevelAuthorMode,
  brief: unknown,
): LevelRow {
  return {
    id: levelId,
    personId,
    seed: level.seed,
    app: level.app,
    archetypes: level.archetypes,
    content: level.content,
    objective: level.objectiveEn,
    // **Both languages** ✅ ✅ — the report reads the row ✅ ✅ (D-072 §7 rule
    // 4 ✅ ✅), and a row that held only one would show only one ✅ ✅.
    objectiveTh: level.objectiveTh,
    route: level.route,
    brief,
    author,
    createdAt,
  }
}

/** The boss the level hides, as a row. */
function bossRow(level: Level, levelId: string): LevelBossRow {
  return {
    levelId,
    familyId: level.boss.familyId,
    variant: level.boss.variant,
  }
}

/** A run's id. */
function newRunId(at: number): string {
  return `run-${at.toString(36)}-${randomSuffix()}`
}

/** A few characters that make an id unique. */
function randomSuffix(): string {
  const bytes = new Uint8Array(3)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
