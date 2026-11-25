import { planDigest, confirmPlan, type Fingerprint, type PlanConfirmation, type PlannerMode, type TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { defaultPlanner, type Planner } from '@/domain/plans/planner'
import type { AgentRole } from '@/domain/arena/agent-role'
import { clickPlanFor, type ShopClick } from '@/domain/arena/click-plan'
import { judgeShopFree } from '@/domain/arena/team-order'
import type { RunBudget } from '@/domain/runs/budget'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import type { RetentionOutcome } from '@/domain/runs/retention'
import { actionKindTh } from '@/domain/plans/plan-words'
import {
  describePlanForApproval,
  type PreparedPlan,
  type RunCheckSummary,
  type RunStepSummary,
  type RunSummary,
  RUN_TEXT_LIMIT,
} from '@/domain/plans/plan-view'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { unownedScope, type PersonScope } from '@/domain/people/scope'
import { findMission } from '@/domain/missions/catalog'
import type { Mission } from '@/domain/missions/mission'
import type { ObjectiveBrief } from '@/domain/objectives/brief'
import type { EquipOutcome } from '@/domain/rogue/item/inventory'
import type { ItemEffectRecord } from '@/domain/rogue/item/effect-ledger'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { describeCheck } from '@/domain/verification/checks'
import { fingerprint } from '@/runner/evidence/digest'
import { prepareAppMission } from '@/runner/orchestrator/app-mission-runs'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { recordRun } from '@/runner/orchestrator/run-records'
import {
  beginRun,
  endRun,
  missionScope,
  objectiveScope,
  publishAction,
  publishConsole,
  runInFlight,
} from '@/runner/orchestrator/run-progress'
import {
  clearPendingPlans,
  findPendingPlan,
  newPlanId,
  storePendingPlan,
  PENDING_PLAN_TTL_MS,
  type PendingPlan,
} from '@/runner/orchestrator/pending-plans'

/**
 * The arena's way in: prepare a plan, then run it once it is confirmed.
 *
 * M3's own gate is *"AI-assisted runs execute against the demo without
 * bypassing the action policy"*, and until now nothing in the product could
 * start a run at all — the planner, the gate, the orchestrator, the evidence
 * store and the verifier were all built and reachable from code, but no route
 * under `src/app/` called them, so the arena showed *"Awaiting runner"* and
 * *"Not started"* forever.
 *
 * This module is the seam the route uses. It does two things, and the order is
 * the whole design:
 *
 * 1. **Prepare.** The planner is asked for a plan; the plan is validated
 *    (M3-T3) and its digest is taken. **Nothing runs.** What comes back is a
 *    plan *as shown to a person* — every step with what it may do and why, and
 *    every check the plan expects to make — plus the id the approval comes
 *    back with.
 * 2. **Confirm.** The approval names the prepared plan, and the run happens.
 *
 * **The server keeps the plan; the browser never sends it back.** The digest
 * is not a secret — it is a hash, and anybody can compute one — so a client
 * that sent the plan and the digest with it could send a plan of its own
 * making with a digest to match. That would make the confirmation a
 * formality. So the plan the player approves is the plan the server issued,
 * byte for byte, and the confirmation carries the id of the preparation it
 * answers. The browser says *"I approve plan 7"*, not *"here is a plan and a
 * digest that says it is fine"*.
 *
 * Pure of the browser: the executor is injected, so this module can be tested
 * without launching anything (see `tests/unit/arena-runs.test.ts`).
 */

/** How a plan is run. Injected, so this module needs no browser. */
export type ExecutePlan = (input: {
  runId: string
  plan: TestPlan
  confirmation: PlanConfirmation
  plannerMode: PlannerMode
  /**
   * The limits the run works inside.
   *
   * Absent means the executor's own default. A **follow-up run** — the run
   * that carries out a suggestion — is bounded by the actions the run it
   * follows had left (M3-T4), and that number is passed here.
   */
  budget?: RunBudget
  /**
   * The shop's world this run stands in (D-079).
   *
   * Absent means the run gets a world of its own, named by the arena. A
   * **follow-up run** — the run that carries out a suggestion — carries the
   * world of the run it follows, so it can see what that run left behind.
   */
  shop?: {
    /** The world's name. */
    worldId: string
  }
  /**
   * Told about each action as it happens (M4-T3).
   *
   * The evidence panel needs the run's actions in the order they happened,
   * and the run is the only thing that knows that.
   */
  onAction?: (entry: ActionLogEntry) => void
  /** Told about each console message as it happens. */
  onConsole?: (message: { type: string; text: string }) => void
}) => Promise<OrchestratedRun>

/** Why a preparation was refused. */
export type PrepareRefusalCode =
  /** The project ships no plan for this mission. */
  | 'NO_PLAN'
  /** The plan that exists is not a plan the runner can run. */
  | 'INVALID_PLAN'
  /** There is no model to ask, or the model could not be reached. */
  | 'NO_MODEL'
  /** The target could not be reached, so nothing could be planned against it. */
  | 'TARGET_UNREACHABLE'
  /** The mission is not one the arena knows. */
  | 'UNKNOWN_MISSION'
  /** There is no item with that id (M9-T14, D-073 §3). */
  | 'UNKNOWN_ITEM'
  /** The person does not hold the item they asked to carry. */
  | 'NOT_OWNED'
  /** This arena has no inventory to equip from. */
  | 'NO_INVENTORY'
  /**
   * The click was refused: it did not say enough, or the page it was on is
   * outside the target's own declaration (D-152).
   */
  | 'NO_CLICK'

/** What a preparation came to. */
export type PrepareOutcome =
  | { ok: true; prepared: PreparedPlan }
  | { ok: false; code: PrepareRefusalCode; reason: string }

/**
 * What the arena does with a run's records when it finishes.
 *
 * Injected, so this module needs no database: a test can hand it one that
 * counts the runs instead of writing them, and the application hands it the
 * real writer (M5). The writer never throws — a run that has already happened
 * must not be lost because its records could not be written — so it answers
 * with what it did.
 */
export type PersistRun = (
  run: OrchestratedRun,
  plan: TestPlan,
  by: string,
  /**
   * Where the run sits in the hunt, and which agent it belongs to.
   *
   * The run does not know: the campaign, the wave it follows, the lead it
   * was bought with and the agent that made it are the arena's bookkeeping,
   * and they are written onto the run's row by the writer.
   */
  where?: {
    campaignId?: string
    parentRunId?: string
    leadId?: string
    /**
     * The objective a person wrote (M11-T1).
     *
     * The **person's own words** ✅ — the question the run was for ✅ — and
     * the run does not know it ✅: the door the person came through knows it
     * ✅, and the door writes it onto the row ✅.
     */
    objective?: string
    /** The quick look the run was bought with (D-125). */
    lookId?: string
    /** Which agent the run belongs to (D-061, M7). */
    agentRole?: AgentRole
    /** Which team the run is in (D-061, M7). */
    teamId?: string
    /**
     * Whose run this is (D-071, M8-T2).
     *
     * Absent means the row belongs to **nobody** — which on loopback is the
     * operator's own business (the machine is the perimeter, D-025) and in
     * the room means the row is nobody's.
     */
    personId?: string
    /**
     * The level the run played, when it played one (M9-T14, D-098).
     *
     * The run does not know its level: the level's door does, and the door
     * writes it here — the same way the campaign and the agent are the arena's
     * bookkeeping rather than the run's own.
     *
     * It is also what the **unlock** needs (D-073 §3): the level's boss says
     * which family it hid, and the family says which item the run earned.
     */
    levelId?: string
    /**
     * The effect that happened on this run, when the run's own item did not
     * carry it (M9-T15, D-073 §5).
     *
     * The **re-verification** is the case: a run made free by the receipt
     * carries no item of its own, but the effect that happened on it is the
     * item's — and the row says so, so the hunt can count how many free
     * re-verifications have been used without keeping a counter of its own.
     */
    itemEffect?: ItemEffectRecord
  },
) => { saved: boolean; reason?: string; retention?: RetentionOutcome }

/** Why a confirmation was refused. */
export type ConfirmRefusalCode =
  /** No prepared plan has that id, or it has expired. */
  | 'UNKNOWN_PLAN'
  /** The confirmation names nobody. */
  | 'NO_NAME'
  /** This arena has no runner, so there is nothing that could run a plan. */
  | 'NO_RUNNER'
  /**
   * Another run is in the shop right now (M7-T2, D-061).
   *
   * The team works one world at a time (D-079) — and the check and the claim
   * are together, with no await between them, so two approvals arriving at
   * the same moment cannot both be granted.
   */
  | 'A_RUN_IS_IN_FLIGHT'

/** What a confirmation came to. */
export type ConfirmOutcome =
  | { ok: true; run: RunSummary }
  | { ok: false; code: ConfirmRefusalCode; reason: string }

/** A plan the arena issued, waiting to be approved. */
export type { PendingPlan }

/**
 * How long a prepared plan waits for an approval.
 *
 * The store is shared with the market's door, so the rule lives in one place:
 * `src/runner/orchestrator/pending-plans.ts`.
 */
export { clearPendingPlans }

/**
 * How the arena learns what a person may carry into a run (M9-T14, D-073 §3, D-100).
 *
 * **The browser names the item by its id; the server looks it up** (D-044).
 * The lookup asks two questions — is there an item with that id, and does
 * this person hold it — and answers with the rule in
 * `src/domain/rogue/item/inventory.ts`.
 *
 * It is injected, for the same reason the executor is: this module needs no
 * database, so a test can hand it one whose inventory says what it says.
 */
export type ResolveEquip = (input: { scope: PersonScope; itemId: string }) => EquipOutcome

/** How the arena's runs are set up. */
export type ArenaRunsOptions = {
  /** Where the plans come from. The scripted one, unless said otherwise. */
  planner?: Planner
  /** The target every plan is for. */
  target: TargetDeclaration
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
  /**
   * Where a finished run's records are written (M5).
   *
   * Absent means the arena keeps no records — which is what the tests do,
   * because a test that wrote to the project's database would leave its rows
   * behind. The application passes the real writer.
   */
  persist?: PersistRun
  /**
   * What a person may carry into a run (M9-T14).
   *
   * Absent means this arena has no inventory, so a request that names an
   * item is refused rather than answered.
   */
  equip?: ResolveEquip
  /**
   * The budget a run works inside (M11-T2).
   *
   * Absent means the project's own default ✅ — and a plan of another app's
   * ✅ ✅ has to fit inside it ✅ ✅, because a plan that does not fit is a
   * plan the runner cannot run ✅ ✅ ✅.
   */
  budget?: RunBudget
  /**
   * How the shop is **armed** (M11-T2).
   *
   * **Injected** ✅ ✅, so a test can answer without a socket ✅ ✅ — and the
   * application passes the real one ✅ ✅, which talks to the store's arming
   * door ✅ ✅ (the door that answers only to `X-Demo-Reset: 1` ✅ ✅) ✅ ✅.
   */
  arm?: (scenario: unknown, worldId: string) => Promise<{ ok: true } | { ok: false; reason: string }>
  /**
   * How a world is named (M11-T2).
   *
   * **Injected** ✅ ✅, so a test can say which world the mission is played in
   * ✅ ✅ — and the application passes the real one ✅ ✅, which names it with
   * a **uuid v4** ✅ ✅ (D-079 ✅ ✅: a world's name is a capability ✅ ✅) ✅ ✅.
   */
  world?: () => string
  /**
   * How the world is **opened** (M11-T2) ✅ ✅ — the store is asked to stand
   * in it ✅ ✅. Injected ✅ ✅, like the arming ✅ ✅ ✅.
   */
  open?: (worldId: string) => Promise<{ ok: true } | { ok: false; reason: string }>
}
/**
 * The arena's runs.
 *
 * One instance is enough: the prepared plans live in the process-wide store
 * above, so a request that prepares a plan and a later request that confirms
 * it find each other.
 */
export class ArenaRuns {
  readonly #planner: Planner
  readonly #target: TargetDeclaration
  readonly #execute: ExecutePlan | undefined
  readonly #now: () => number
  readonly #fingerprint: Fingerprint
  readonly #pendingTtlMs: number
  readonly #runId: () => string
  readonly #persist: PersistRun | undefined
  readonly #equip: ResolveEquip | undefined
  readonly #budget: RunBudget | undefined
  readonly #arm: ArenaRunsOptions['arm']
  readonly #world: ArenaRunsOptions['world']
  readonly #open: ArenaRunsOptions['open']

  constructor(options: ArenaRunsOptions) {
    this.#planner = options.planner ?? defaultPlanner()
    this.#target = options.target
    this.#budget = options.budget
    this.#arm = options.arm
    this.#world = options.world
    this.#open = options.open
    this.#execute = options.execute
    this.#now = options.now ?? Date.now
    this.#fingerprint = options.fingerprint ?? fingerprint
    this.#pendingTtlMs = options.pendingTtlMs ?? PENDING_PLAN_TTL_MS
    this.#runId = options.runId ?? (() => newRunId(this.#now()))
    this.#persist = options.persist
    this.#equip = options.equip
  }

  /**
   * Ask the planner for a plan, and show it.
   *
   * **Nothing runs here.** The plan is validated (M3-T3) — a plan that is not
   * a plan is refused now, while it can still be fixed — and its digest is
   * taken, so the approval can be bound to exactly this plan.
   *
   * **The scope says whose plan it is** (D-071, M8-T2). The room has more than
   * one person in it, and a plan prepared for one of them must not be
   * approvable by the other — so the prepared plan remembers its owner. A
   * caller that names no scope leaves the plan belonging to nobody, and
   * nobody but the machine's own operator may approve it.
   *
   * **The item is the arena's** (M9-T14, D-073 §3). The browser names the item
   * by its id, the server looks it up and checks the person holds it, and
   * the item is **inside the plan's digest** — so the approval covers the run
   * *with* the item, and the plan the person is shown says which item it is.
   */
  async prepare(
    missionId: string,
    scope?: PersonScope,
    itemId?: string,
    click?: ShopClick,
  ): Promise<PrepareOutcome> {
    // **The click's own plan** (D-152, GAME.md §7.7). The player clicked
    // something in the shop, and the click becomes a proposal: the plan is
    // built here, shown the way every plan is shown, and confirmed by the
    // person before anything runs (D-035).
    //
    // **The planner is not asked** — the click *is* the plan's subject, and a
    // planner would only replace it with a plan of its own ✗.
    if (click !== undefined) {
      return this.#prepareClick(missionId, scope, click)
    }

    // **A mission of another app** (M11-T2 — more mission templates) ✅ ✅.
    //
    // **The planner is not asked** ✅ ✅ — the mission's plan is the **app's
    // own walk** ✅ ✅ (the board's walk ✅ ✅, the desk's ✅ ✅, the
    // helpdesk's ✅ ✅, the program's ✅ ✅), and a planner could only replace
    // it with a plan of its own ✅ ⚠️ ✅ — which is exactly what a **shop**
    // mission's plan is ✅ ✅, and exactly what another app's is **not** ✅ ✅.
    //
    // **The shop is armed for it** ✅ ✅ — in a world of its own ✅ ✅ (D-079
    // ✅ ✅) — because the fault is the mission's ✅ ✅ and the mission is
    // about **that** fault ✅ ✅ ✅.
    const mission = findMission(missionId)
    if (mission?.app !== undefined) {
      return this.#prepareAppMission(mission, scope)
    }

    const outcome = await this.#planner.plan({
      kind: 'mission',
      missionId,
      target: this.#target,
    })

    if (!outcome.ok) {
      const code: PrepareRefusalCode =
        outcome.code === 'NO_PLAN'
          ? 'NO_PLAN'
          : outcome.code === 'INVALID_PLAN'
            ? 'INVALID_PLAN'
            : outcome.code === 'TARGET_UNREACHABLE'
              ? 'TARGET_UNREACHABLE'
              : 'NO_MODEL'
      return { ok: false, code, reason: outcome.reason }
    }

    // The plan is checked again here, and the answer is the same one the
    // runner will give later: a plan that is not a plan is refused, and a
    // plan that is **not whole** is refused too.
    //
    // The second half is D-043's rule, kept in one place: **the planner
    // repairs, and everybody else refuses.** A plan that still needs a repair
    // has not been shown to anybody yet, so repairing it here would be
    // harmless — but it would also mean the arena had become a second
    // planner, and the rule the PM approved says it is not one. So a plan
    // that needs a repair is refused, and the person is told what was
    // missing.
    const validation = parseTestPlan(outcome.plan)
    if (!validation.ok) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not a plan the runner can run: ${validation.reason}`,
      }
    }
    if (validation.repaired.length > 0) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not whole: ${validation.repaired.join('; ')}`,
      }
    }

    // **The item** (M9-T14). Two questions, and both must be answered yes:
    // the catalogue has an item with that id, and **this person holds it**.
    // The second question is the one that keeps one person out of another's
    // inventory — the lookup is made with the caller's own scope.
    let equipped: string | undefined
    if (itemId !== undefined) {
      if (this.#equip === undefined) {
        return {
          ok: false,
          code: 'NO_INVENTORY',
          reason: 'this arena has no inventory, so no item can be equipped',
        }
      }

      const equip = this.#equip({ scope: scope ?? unownedScope(), itemId })
      if (!equip.ok) {
        return { ok: false, code: equip.code, reason: equip.reason }
      }
      equipped = equip.itemId
    }

    // **Whatever the plan carried is replaced by what the arena equipped.**
    // The planner does not choose the item — the person does, from their own
    // inventory — so a plan that arrived with an item of its own making is
    // not a plan the arena would run.
    const plan: TestPlan = { ...validation.plan, itemId: equipped }

    return this.#keepPrepared(plan, outcome.mode, scope, { source: 'mission' })
  }

  /**
   * The **objective door** (M11-T1) — the question a person wrote themselves.
   *
   * The fourth door beside the mission door, the hunt and the level's door.
   * The person writes the question in their own words; the **model planner**
   * writes the plan for it (the scripted planner refuses — rule 8: no
   * fallback, ever); the plan is shown and confirmed by name like any other
   * plan (D-035); and the run happens against the **authorized target** ✅ —
   * this door changes the question, not the target.
   *
   * **The brief travels with the plan** ✅ — it is kept by the server with
   * the plan that was shown, and it is written onto the run's row when the
   * run is over ✅ (a column of its own, D-… the migration) ✅. The browser
   * never sends the plan back (D-044) ✅, and the brief is the person's own
   * words ✅ — which is why it is shown to them and to nobody else ✅.
   */
  async prepareObjective(
    brief: ObjectiveBrief,
    scope?: PersonScope,
  ): Promise<PrepareOutcome> {
    const outcome = await this.#planner.plan({
      kind: 'objective',
      brief,
      target: this.#target,
    })

    if (!outcome.ok) {
      const code: PrepareRefusalCode =
        outcome.code === 'NO_PLAN'
          ? 'NO_PLAN'
          : outcome.code === 'INVALID_PLAN'
            ? 'INVALID_PLAN'
            : outcome.code === 'TARGET_UNREACHABLE'
              ? 'TARGET_UNREACHABLE'
              : 'NO_MODEL'
      return { ok: false, code, reason: outcome.reason }
    }

    // **The same check the planner's plan gets** (D-043: the planner repairs,
    // everybody else refuses) — a plan that is not whole is refused, and the
    // person is told what was missing.
    const validation = parseTestPlan(outcome.plan)
    if (!validation.ok) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not a plan the runner can run: ${validation.reason}`,
      }
    }
    if (validation.repaired.length > 0) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not whole: ${validation.repaired.join('; ')}`,
      }
    }

    return this.#keepPrepared(validation.plan, outcome.mode, scope, {
      source: 'objective',
      objective: brief,
    })
  }

  /**
   * **A mission of another app** (M11-T2) ✅ ✅ — the plan ✅ ✅, the world
   * ✅ ✅ and the shop armed ✅ ✅ ✅.
   *
   * **The refusal is a refusal** ✅ ✅ and says why ✅ ✅ — a mission whose
   * app ✅ ✅, whose fault ✅ ✅ or whose walk ✅ ✅ cannot answer is a
   * mission nobody can play ✅ ✅, and the person is told ✅ ✅ ✅.
   */
  async #prepareAppMission(
    mission: Mission,
    scope: PersonScope | undefined,
  ): Promise<PrepareOutcome> {
    const prepared = await prepareAppMission(mission, {
      target: this.#target,
      ...(this.#budget === undefined ? {} : { budget: this.#budget }),
      ...(this.#arm === undefined ? {} : { arm: this.#arm }),
      ...(this.#world === undefined ? {} : { world: this.#world }),
      ...(this.#open === undefined ? {} : { open: this.#open }),
    })
    if (!prepared.ok) {
      return { ok: false, code: 'NO_PLAN', reason: prepared.reason }
    }

    // **The plan is checked again here** ✅ ✅ — the same check the planner's
    // plan gets ✅ ✅ (D-043 ✅ ✅): the planner repairs ✅ ✅, everybody else
    // refuses ✅ ✅ ✅.
    const validation = parseTestPlan(prepared.plan)
    if (!validation.ok) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not a plan the runner can run: ${validation.reason}`,
      }
    }
    if (validation.repaired.length > 0) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not whole: ${validation.repaired.join('; ')}`,
      }
    }

    // **The plan's mode** ✅ ✅ — the plan came from the app's own walk ✅ ✅,
    // and nobody had a hand in it ✅ ✅ — so the label says **scripted** ✅ ✅
    // (rule 8 ✅ ✅: a label that can lie is worse than no label ✅ ✅).
    return this.#keepPrepared(validation.plan, 'scripted', scope, {
      source: 'mission',
      worldId: prepared.worldId,
    })
  }

  /**
   * Keep the plan the server issued, and hand the person what they approve.
   *
   * **One place** ✅ — the mission door, the objective door and the click all
   * end here ✅, so a plan that was shown is kept the same way whatever
   * asked for it ✅.
   */
  #keepPrepared(
    plan: TestPlan,
    plannerMode: PlannerMode,
    scope: PersonScope | undefined,
    extra: {
      source: PendingPlan['source']
      objective?: ObjectiveBrief
      /**
       * The world the plan is played in (M11-T2) ✅ ✅ — the shop that was
       * **armed for this mission** ✅ ✅ ✅. Absent for every other plan ✅ ✅.
       */
      worldId?: string
    },
  ): PrepareOutcome {
    const preparedAt = this.#now()
    const id = newPlanId(preparedAt)
    const digest = planDigest(plan, this.#fingerprint)

    storePendingPlan({
      id,
      missionId: plan.missionId,
      plan,
      plannerMode,
      digest,
      preparedAt,
      source: extra.source,
      ...(extra.objective === undefined ? {} : { objective: extra.objective }),
      ...(extra.worldId === undefined ? {} : { worldId: extra.worldId }),
      ...(scope === undefined ? {} : { ownerId: scope.personId }),
    })

    return {
      ok: true,
      prepared: describePlanForApproval(plan, {
        id,
        digest,
        preparedAt,
        plannerMode,
      }),
    }
  }

  /**
   * The plan a **click in the shop** becomes (D-152, GAME.md §7.7).
   *
   * The player clicked something in the target under test, and the click is
   * the plan's subject. So the plan is built from the click — not asked for —
   * and then it is shown and confirmed like any other plan (D-035), and it
   * claims nothing: it has no checks, so it can never come back with a
   * finding (D-125).
   */
  async #prepareClick(
    missionId: string,
    scope: PersonScope | undefined,
    click: ShopClick,
  ): Promise<PrepareOutcome> {
    const built = clickPlanFor(missionId, this.#target, click)
    if (!built.ok) {
      return { ok: false, code: 'NO_CLICK', reason: built.reason }
    }

    // **The same check the planner's plan gets** (D-043: the planner repairs,
    // everybody else refuses) — a plan that is not whole is refused, and the
    // person is told what was missing.
    const validation = parseTestPlan(built.plan)
    if (!validation.ok) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not a plan the runner can run: ${validation.reason}`,
      }
    }
    if (validation.repaired.length > 0) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `the plan is not whole: ${validation.repaired.join('; ')}`,
      }
    }

    const plan: TestPlan = validation.plan
    const preparedAt = this.#now()
    const id = newPlanId(preparedAt)
    const digest = planDigest(plan, this.#fingerprint)

    storePendingPlan({
      id,
      missionId: plan.missionId,
      plan,
      plannerMode: built.mode,
      digest,
      preparedAt,
      source: 'mission',
      ...(scope === undefined ? {} : { ownerId: scope.personId }),
    })

    return {
      ok: true,
      prepared: describePlanForApproval(plan, {
        id,
        digest,
        preparedAt,
        plannerMode: built.mode,
      }),
    }
  }

  /**
   * Approve a prepared plan and run it.
   *
   * The plan that runs is the server's own copy of the plan that was shown —
   * the browser names it, it does not supply it. The approval is bound to the
   * plan's digest (D-035), and the gate in front of the run checks that
   * binding again.
   *
   * **The scope says whose plan it is** (D-071, M8-T2). A plan prepared for
   * somebody else is not found by its id, so one person in the room cannot
   * spend another's approval on their own run.
   */
  async confirm(planId: string, by: string, scope?: PersonScope): Promise<ConfirmOutcome> {
    const name = by.trim()
    if (name === '') {
      return {
        ok: false,
        code: 'NO_NAME',
        reason: 'the confirmation names nobody, and a confirmation with nobody on it is not one',
      }
    }

    const pending = this.#find(planId, scope)
    if (pending === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason:
          'no prepared plan has that id — it may have expired, or the page may be showing a plan from another session',
      }
    }

    if (this.#execute === undefined) {
      return {
        ok: false,
        code: 'NO_RUNNER',
        reason: 'this arena has no runner, so no plan can be run',
      }
    }

    const confirmation = confirmPlan(pending.plan, name, this.#now(), this.#fingerprint).confirmation

    // The panel is told about the run while it is happening (M4-T3), so the
    // shop scope is claimed **before** the browser opens and released when the
    // run is over.
    //
    // Two scopes live here, and they are not the same thing: `shopScope` is
    // the **screen** the run is on — the mission's door, and the person
    // standing at it (M8-T5, D-071) — and `scope` is the **person** the run
    // belongs to.
    //
    // **The objective door has a screen of its own** (M11-T1) — the person's
    // own objective screen ✅, beside the mission's ✅, the hunt's ✅ and the
    // level's ✅.
    const shopScope =
      pending.source === 'objective'
        ? objectiveScope(scope?.personId ?? '')
        : missionScope(scope?.personId ?? '', pending.missionId)

    // **The team works one world at a time** (M7-T2, D-061; D-079). A follow-up
    // stands in the same world as the run it follows, so two runs in one world
    // at once would read each other's writes and manufacture failures out of
    // a shared fixture.
    //
    // The check and the claim are together — there is no `await` between them
    // — so two approvals arriving at the same moment cannot both be granted.
    const shop = judgeShopFree({ anotherInFlight: runInFlight(shopScope) !== undefined })
    if (!shop.ok) {
      return { ok: false, code: shop.code, reason: shop.reason }
    }

    const runId = this.#runId()
    const prepared = describePlanForApproval(pending.plan, {
      id: pending.id,
      digest: pending.digest,
      preparedAt: pending.preparedAt,
      plannerMode: pending.plannerMode,
    })
    beginRun(shopScope, {
      runId,
      missionId: pending.missionId,
      startedAt: this.#now(),
      steps: prepared.steps,
      checks: prepared.checks,
      maxActions: DEFAULT_RUN_BUDGET.maxActions,
    })

    let run: OrchestratedRun
    let persisted: { saved: boolean; reason?: string; retention?: RetentionOutcome } | undefined
    try {
      run = await this.#execute({
        runId,
        plan: pending.plan,
        confirmation,
        plannerMode: pending.plannerMode,
        // **The world the plan is played in** (M11-T2) ✅ ✅ — the shop that
        // was **armed for this mission** ✅ ✅ ✅. Absent for every other plan
        // ✅ ✅ — those are played in the world the run would name for itself
        // ✅ ✅ ✅.
        ...(pending.worldId === undefined ? {} : { shop: { worldId: pending.worldId } }),
        onAction: (entry) => publishAction(runId, entry),
        onConsole: (message) => publishConsole(runId, message),
      })

      // The run's records are written down (M5). This happens **after** the
      // run and **before** the run is recorded for the suggestions, and it can
      // fail without losing the run: the writer answers with what it did, and
      // the answer is carried to the reader.
      //
      // The run belongs to the **Explorer** (D-061): it walks the plan and
      // finds the seams. A team of one is still a team of one, and the row says
      // which agent made it.
      //
      // And the row says **whose** run it is (D-071, M8-T2): the run's records
      // are the person's, and in the room a person cannot see another's.
      //
      // **The row is written before the live entry is released** (M8-T5). The
      // picture route asks the live registry while a run is happening and the
      // rows once it is over — so there has to be no instant in which the
      // registry has let the run go and the row is not there yet. Writing the
      // row first closes that gap: the two authorities hand over, they never
      // both say "I do not know whose run this is".
      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: 'explorer',
        ...(scope === undefined ? {} : { personId: scope.personId }),
        // **The objective a person wrote** (M11-T1) — the row keeps the
        // question ✅, and the report reads it back from there ✅.
        ...(pending.objective === undefined
          ? {}
          : { objective: pending.objective.objective }),
      })
    } finally {
      endRun(runId)
    }

    // The run is recorded, so a suggestion may follow it (M3-T4). The record
    // is made from the run the orchestrator returned, so it cannot disagree
    // with what actually happened.
    recordRun(run, this.#now(), scope?.personId)

    return { ok: true, run: summariseRun(run, persisted, 'explorer') }
  }

  /** The prepared plan with that id, when it is still there. */
  #find(planId: string, scope?: PersonScope): PendingPlan | undefined {
    return findPendingPlan(planId, this.#now(), scope ?? unownedScope(), this.#pendingTtlMs)
  }
}

/**
 * A run, as the arena shows it.
 *
 * Two things are deliberately **not** here: the plan's own text (the digest is
 * enough to say which plan ran, and the text may be a password — D-036), and
 * the text a `fill` typed (the same rule). What a `read_text` brought back is
 * here, because that is the target's own word and it is the evidence.
 *
 * The **agent** is here too (M7): the reader has to know which agent made
 * the run, and the run itself does not know — the agent is the arena's
 * bookkeeping, and the caller is the one that knows it.
 */
export function summariseRun(
  run: OrchestratedRun,
  persisted?: { saved: boolean; reason?: string; retention?: RetentionOutcome },
  agentRole?: AgentRole,
): RunSummary {
  const verification = run.verification

  return {
    runId: run.runId,
    ...(run.missionId === undefined ? {} : { missionId: run.missionId }),
    ...(agentRole === undefined ? {} : { agentRole }),
    plannerMode: run.plannerMode,
    status: run.status,
    stopReason: run.stop.reason,
    stopDetail: run.stop.detail,
    actionsUsed: run.actionsUsed,
    maxActions: run.budget.maxActions,
    elapsedMs: run.elapsedMs,
    outcome: verification?.outcome ?? 'inconclusive',
    ...(verification?.classification === undefined
      ? {}
      : { classification: verification.classification }),
    summary: verification?.summary ?? 'the run stopped before it could be verified',
    checks: (verification?.checks ?? []).map((check): RunCheckSummary => ({
      index: check.index,
      kind: check.check.kind,
      strength: check.strength,
      says: describeCheck(check.check),
      verdict: check.verdict.verdict,
      reason: check.verdict.reason,
      evidenceCount: check.evidenceCount,
    })),
    steps: run.outcomes.map((outcome, index): RunStepSummary => {
      if (outcome.status === 'failed') {
        return {
          index,
          action: outcome.actionType ?? 'an action',
          ...(actionKindTh(outcome.actionType ?? '') === undefined
            ? {}
            : { actionTh: actionKindTh(outcome.actionType ?? '') as string }),
          status: 'failed',
          reason: outcome.reason,
        }
      }

      const result = outcome.result
      const target = result.type === 'navigate' ? result.url : 'selector' in result ? result.selector : undefined
      const text = textOf(result)

      return {
        index,
        action: result.type,
        ...(actionKindTh(result.type) === undefined
          ? {}
          : { actionTh: actionKindTh(result.type) as string }),
        ...(target === undefined ? {} : { target }),
        status: 'ok',
        ...(text === undefined
          ? {}
          : { text: text.text, ...(text.truncated ? { truncated: true } : {}) }),
      }
    }),
    evidence: {
      plan: run.evidence.plan,
      verification: run.evidence.verification,
      logged: run.evidence.logged,
      refused: run.evidence.refused,
      // Where the artefacts are — the paths, and not the bytes. The panel
      // points at them; the store keeps them.
      items: run.evidence.items.map((item) => ({ kind: item.kind, path: item.path })),
    },
    ...(persisted === undefined ? {} : { persisted }),
    // **The bound on what is kept** (D-143) rides with the summary, so a
    // prune that could not run is carried to the reader instead of being
    // forgotten.
    ...(persisted?.retention === undefined ? {} : { retention: persisted.retention }),
    ...(run.leakScan === undefined
      ? {}
      : {
          leakScan: {
            ok: run.leakScan.ok,
            watched: run.leakScan.watched,
            findings: run.leakScan.findings.map((finding) => ({
              place: finding.place,
              secret: finding.secret,
              occurrences: finding.occurrences,
            })),
            ...(run.leakScan.reason === undefined ? {} : { reason: run.leakScan.reason }),
          },
        }),
  }
}

/**
 * The words a step brought back, cut to a length that says so.
 *
 * A `fill` is the one action whose result is **not** shown: the text a plan
 * typed is not the target's word, and D-036 keeps it out of the evidence for
 * exactly the reason it is kept out of here.
 */
function textOf(result: { type: string } & Record<string, unknown>): { text: string; truncated: boolean } | undefined {
  if (result.type === 'fill') return undefined

  const raw = result.text
  if (typeof raw !== 'string') return undefined

  if (raw.length <= RUN_TEXT_LIMIT) return { text: raw, truncated: false }
  return { text: raw.slice(0, RUN_TEXT_LIMIT), truncated: true }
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
