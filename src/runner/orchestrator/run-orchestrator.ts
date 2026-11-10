import type { ActionOutcome } from '@/domain/actions/action-outcome'
import {
  buildPlanRecord,
  buildRefusedPlanRecord,
  formatPlanRecord,
  formatRefusedPlanRecord,
} from '@/domain/evidence/plan-record'
import type { ActionLogEntry, Fingerprint } from '@/domain/evidence/action-log'
import type { EvidenceItem } from '@/domain/evidence/evidence-policy'
import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import { DEFAULT_RUN_BUDGET, statusForStop, type RunBudget, type StopReason } from '@/domain/runs/budget'
import type { RunStatus } from '@/domain/runs/run-status'
import { judgePlan, type PlanGateVerdict } from '@/domain/plans/plan-gate'
import type { PlanRequest, PlannerMode, TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { afterRun } from '@/domain/rogue/after-run'
import type { ItemEffectRecord } from '@/domain/rogue/item/effect-ledger'
import { publicItem, type PublicItem } from '@/domain/rogue/item/public-item'
import {
  judgeChecks,
  type VerificationReport,
} from '@/domain/verification/verifier'
import {
  buildVerificationRecord,
  formatVerificationRecord,
} from '@/domain/verification/verification-record'
import type { RunContext, ContextSeed } from '@/runner/browser/run-context'
import { fingerprint } from '@/runner/evidence/digest'
import type { EvidenceStore } from '@/runner/evidence/evidence-store'
import { scanRunEvidence, type LeakScan } from '@/runner/evidence/secret-scan'
import { runPlan } from '@/runner/plan/plan-runner'
import { nameWorld, rememberWorld } from '@/runner/orchestrator/shop-worlds'
import { WORLD_COOKIE_NAME } from '@/domain/shop/world'

/**
 * The run, from the arena's request to a stored result.
 *
 * The pieces below the orchestrator each know one thing: the validator knows
 * whether a plan is a plan, the gate knows whether a plan may run, the plan
 * runner knows how to run a plan, the evidence store knows what to keep, and
 * the verifier knows what the run's observations mean. **This is where they
 * are put in order**, and the order is the point:
 *
 * 1. **The plan is validated first.** A plan that is not a plan — an action
 *    nobody wrote, a check of a kind nobody wrote, a check about a step that
 *    does not exist — is refused *before a browser is opened* (M3-T3). It is
 *    refused rather than repaired here, because a repair is a change, and a
 *    change after the approval is a different plan from the one that was
 *    approved. Repairs belong to the **planner**, which repairs before the
 *    human is shown the plan.
 * 2. **The gate comes next.** A plan that was not confirmed, or one that
 *    changed after it was confirmed, or one that calls a click read-only, is
 *    refused *before a browser is opened*. A run that never started must not
 *    leave a browser behind, and must not touch the target at all (D-035).
 * 3. **The plan is written down before it runs.** The record — the plan, the
 *    checks, the risk summary and the confirmation — goes to the evidence
 *    store first, so a run that dies mid-way still leaves behind what it was
 *    asked to do (D-036).
 * 4. **The run happens in its own context**, and the context is given back
 *    whatever happens (D-032).
 * 5. **The status comes from why the run stopped**, not from whether the
 *    actions worked. A plan that ran out of budget did not check the mission,
 *    so it is `inconclusive` and never `completed` (D-034).
 * 6. **The verification stage comes last**, and only for a run that finished
 *    its plan. The status machine says the same thing: a run that ran out of
 *    budget never reached verification, so there is nothing to judge and
 *    nothing to say.
 * 7. **The secret-leak scan comes after that** (M3-T7). Everything the run
 *    kept is read back and looked for the arena's own credentials, so a leak
 *    is a fact on the run rather than something a reader has to hope did not
 *    happen.
 *
 * Server-only, like everything in `src/runner/`.
 */

/**
 * Where a run's browser context comes from.
 *
 * A port, not the `RunBrowser` class, so the orchestrator can be tested
 * without launching a browser — and so the real browser can be proved to
 * satisfy it.
 */
export type ContextOpener = {
  /** Open a fresh context for a run. */
  openContext(runId: string, seed?: ContextSeed): Promise<RunContext>
}

/** What the arena asks for. */
export type RunRequest = {
  /** The run's own name. It becomes the run's directory in the evidence. */
  runId: string
  /** The plan, and the confirmation that says it may run. */
  request: PlanRequest
  /** Where the plan came from — `scripted` for a plan written in the source. */
  plannerMode: PlannerMode
  /**
   * The limits this run works inside.
   *
   * Absent means the orchestrator's own budget. It is here for the one case
   * that needs a different one: **a follow-up run** — the run that carries out
   * a suggestion — is bounded by the actions the run it follows had left
   * (M3-T4), not by a fresh budget.
   */
  budget?: RunBudget
  /**
   * The shop's world this run stands in (D-079).
   *
   * Absent means the run gets a **world of its own**, named by the arena. A
   * **follow-up run** — the run that carries out a suggestion — carries the
   * world of the run it follows, so it can see what that run left behind: the
   * basket, the account, the order.
   */
  shop?: {
    /** The world's name. */
    worldId: string
  }
}

/** What a run did. */
export type OrchestratedRun = {
  /** The run's name. */
  runId: string
  /**
   * The mission the plan was for.
   *
   * Absent when the plan was refused before it said: a plan that is not a
   * plan may not have named a mission, and a run does not claim one on its
   * behalf.
   */
  missionId?: string
  /**
   * The target the run was against.
   *
   * The origin the plan declared, e.g. `http://127.0.0.1:3101`. It is empty
   * when the plan never said — a plan that is not a plan may not have named a
   * target, and a run does not name one on its behalf.
   */
  targetUrl: string
  /** When the run began, in milliseconds since the epoch. */
  startedAt: number
  /** Where the plan came from (rule 8). */
  plannerMode: PlannerMode
  /**
   * The limits this run worked inside.
   *
   * A fact about the run, kept on the run: the arena shows how many actions a
   * run was allowed, and a suggestion that follows the run is bounded by what
   * was left of them (M3-T4).
   */
  budget: RunBudget
  /** Where the run got to. */
  status: RunStatus
  /** Why the run stopped. */
  stop: { reason: StopReason; detail: string }
  /** One outcome per action the run performed. */
  outcomes: readonly ActionOutcome[]
  /** How many actions were performed. */
  actionsUsed: number
  /**
   * How many of the performed actions were **free** (M9-T15).
   *
   * A free action was performed and was not paid for: the hunt's pool keeps
   * it. Absent means none — a run with no item pays for everything it did.
   */
  actionsFree?: number
  /**
   * What the item's effect did, when it did something (M9-T15, D-073 §5).
   *
   * The effect is **recorded when it fires**, never inferred afterwards from
   * the rows. Absent means the run carried no item, or the item's condition
   * was not met — and the report says so rather than saying nothing
   * (D-073 §3's first rule).
   */
  itemEffect?: ItemEffectRecord
  /** How long the run took, in milliseconds. */
  elapsedMs: number
  /** What the gate said. Absent when the gate was never asked. */
  gate?: PlanGateVerdict
  /**
   * What the verification stage found.
   *
   * Absent when the run never got as far as being checked: a plan the gate
   * refused, and a run whose browser would not open, have nothing to verify.
   */
  verification?: VerificationReport
  /** What the evidence store was told. */
  evidence: {
    /** Whether the plan record was written, and where. */
    plan: { saved: boolean; path?: string; reason?: string }
    /** Whether the verification report was written, and where. */
    verification: { saved: boolean; path?: string; reason?: string }
    /** How many lines of the action log were written. */
    logged: number
    /** How many lines of the action log were refused. */
    refused: number
    /**
     * The run's own evidence index — what the store holds for this run.
     *
     * The artefacts themselves stay on disk under the store's quota; this is
     * the list of **where they are**, so the report can point at them
     * without the store having to be open (D-036).
     */
    items: readonly EvidenceItem[]
  }
  /**
   * What the secret-leak scan found (M3-T7).
   *
   * Absent only when the run kept no evidence store at all — there was
   * nothing to scan. A scan that ran and found nothing is present with an
   * empty `findings` list, and a scan that could not be done is present with
   * `ok: false` and the reason why.
   */
  leakScan?: LeakScan
  /** What could not be closed, when something could not be closed. */
  cleanup: { failures: readonly string[] }
}

/** How the orchestrator is set up. */
export type RunOrchestratorOptions = {
  /** Where the run's context comes from. */
  browser: ContextOpener
  /** Where the evidence goes. Without one, the run keeps no evidence. */
  evidence?: EvidenceStore
  /** The limits the run works inside. */
  budget?: RunBudget
  /** The clock. Injected so a test can decide what "now" means. */
  now?: () => number
  /** The digest used to stand in for what the runner typed. */
  fingerprint?: Fingerprint
  /**
   * The secrets the run's evidence must not hold.
   *
   * The arena's own credentials: the model's API key and the base URL it is
   * sent to (M3-T7). After the run the evidence is read back and looked for
   * them, so a leak is a **fact on the run** rather than something a reader
   * has to hope did not happen.
   */
  secrets?: readonly WatchedSecret[]
  /**
   * Told about each action as it happens (M4-T3).
   *
   * The panel needs the run's actions in the order they happened, and the run
   * is the only thing that knows that. A hook that throws is swallowed: a
   * panel that cannot be drawn is not a reason for a run to fail.
   */
  onAction?: (entry: ActionLogEntry) => void
  /** Told about each console message as it happens. */
  onConsole?: (message: { type: string; text: string }) => void
  /**
   * Where the item a run carries is looked up (M9-T15).
   *
   * The **server's** catalogue by default: the plan names the item by its id,
   * and the arena resolves it here — the browser never names an item's
   * effect (D-044, D-073 §3).
   *
   * The seam is here so that a run can be proved against an item the shipped
   * catalogue does not carry — the forgiveness effect, which no shipped item
   * grants, but which the language allows.
   */
  itemFor?: (id: string) => PublicItem | undefined
}

/**
 * Runs a plan, with the gate in front of it.
 *
 * Built with `new RunOrchestrator(options)`; the browser and the evidence
 * store are the ones it is given.
 */
export class RunOrchestrator {
  readonly #browser: ContextOpener
  readonly #evidence: EvidenceStore | undefined
  readonly #budget: RunBudget | undefined
  readonly #now: () => number
  readonly #fingerprint: Fingerprint
  readonly #secrets: readonly WatchedSecret[]
  readonly #onAction: ((entry: ActionLogEntry) => void) | undefined
  readonly #onConsole: ((message: { type: string; text: string }) => void) | undefined
  readonly #itemFor: (id: string) => PublicItem | undefined

  constructor(options: RunOrchestratorOptions) {
    this.#browser = options.browser
    this.#evidence = options.evidence
    this.#budget = options.budget
    this.#now = options.now ?? Date.now
    this.#fingerprint = options.fingerprint ?? fingerprint
    this.#secrets = options.secrets ?? []
    this.#onAction = options.onAction
    this.#onConsole = options.onConsole
    this.#itemFor = options.itemFor ?? publicItem
  }

  /**
   * Run a plan, and say what happened.
   *
   * The function never throws for anything the run could meet: a browser that
   * will not open, a target that will not answer and a plan that was never
   * confirmed all come back as a run with a status. A run that cannot be
   * described is a run that cannot be recorded, and a lost record is worse
   * than an honest `infra_failure`.
   */
  async run(request: RunRequest): Promise<OrchestratedRun> {
    const startedAt = this.#now()

    // The limits this run works inside: the caller's, the orchestrator's, or
    // the project's default. Kept in one place, so every early return below
    // reports the same budget the run would have used.
    const budget = request.budget ?? this.#budget ?? DEFAULT_RUN_BUDGET

    // 1. The plan is validated before anything else looks at it.
    //
    // A plan that is not a plan never reaches the gate and never reaches a
    // browser. The check is here rather than only in the planner because the
    // planner is not the only door: a plan can arrive from a file, from a
    // model, or from a caller that built one by hand.
    const validation = parseTestPlan(request.request.plan)
    if (!validation.ok) {
      return this.#refused(request, startedAt, validation.reason)
    }
    if (validation.repaired.length > 0) {
      // A repair is a change, and a change after the approval is a different
      // plan from the one the person said yes to. So the orchestrator refuses
      // a plan that is not whole, and says what was missing.
      return this.#refused(
        request,
        startedAt,
        `the plan is not whole: ${validation.repaired.join('; ')}`,
      )
    }

    // The plan that runs is the validated one. It is the same plan the
    // approval was bound to, and it is the plan every later stage reads.
    const plan: TestPlan = validation.plan
    const planRequest: PlanRequest = {
      plan,
      ...(request.request.confirmation === undefined
        ? {}
        : { confirmation: request.request.confirmation }),
    }

    // 2. The gate, before anything is opened.
    const gate = judgePlan(planRequest, this.#fingerprint)
    if (!gate.ok) {
      const record = await this.#writePlan(request, plan, planRequest)
      return {
        runId: request.runId,
        missionId: plan.missionId,
        targetUrl: plan.target.origin,
        startedAt,
        plannerMode: request.plannerMode,
        budget,
        status: statusForStop('blocked'),
        stop: { reason: 'blocked', detail: gate.reason },
        outcomes: [],
        actionsUsed: 0,
        actionsFree: 0,
        elapsedMs: this.#now() - startedAt,
        gate,
        evidence: {
          plan: record,
          verification: { saved: false, reason: 'the plan was refused, so there was nothing to verify' },
          logged: 0,
          refused: 0,
          items: this.#evidenceIndex(request.runId),
        },
        leakScan: await this.#scan(request.runId),
        cleanup: { failures: [] },
      }
    }

    // 3. The plan is written down before it runs.
    const record = await this.#writePlan(request, plan, planRequest)

    // 4. The run, in its own context.
    //
    // The context is seeded with **the world's cookie** (D-079) and nothing
    // else: the name of the shop this run is standing in. A run that follows
    // another run carries that run's world, so it can see what the first run
    // left behind; a run that starts a chain gets a world of its own, named by
    // the arena.
    //
    // The world's name is a capability, so it is not written into the run's
    // result: the run's records, its evidence, its report and everything the
    // client is told stay free of it.
    const worldId = request.shop?.worldId ?? nameWorld()
    const seed: ContextSeed = {
      name: WORLD_COOKIE_NAME,
      value: worldId,
      origin: plan.target.origin,
    }

    let run: RunContext
    try {
      run = await this.#browser.openContext(request.runId, seed)
    } catch (error) {
      const detail = `the browser could not be opened: ${describeError(error)}`
      return {
        runId: request.runId,
        missionId: plan.missionId,
        targetUrl: plan.target.origin,
        startedAt,
        plannerMode: request.plannerMode,
        budget,
        status: statusForStop('infra_failure'),
        stop: { reason: 'infra_failure', detail },
        outcomes: [],
        actionsUsed: 0,
        actionsFree: 0,
        elapsedMs: this.#now() - startedAt,
        gate,
        evidence: {
          plan: record,
          verification: {
            saved: false,
            reason: 'the browser could not be opened, so there was nothing to verify',
          },
          logged: 0,
          refused: 0,
          items: this.#evidenceIndex(request.runId),
        },
        leakScan: await this.#scan(request.runId),
        cleanup: { failures: [] },
      }
    }

    // The run is standing in a world now, so the world is remembered — under
    // this run's id. A **follow-up run** reads it back from here, so that it
    // stands in the same shop as the run it follows (D-079).
    rememberWorld(request.runId, worldId, startedAt)

    // **The item this run carries** (M9-T15, D-073 §3).
    //
    // The plan names the item by its id and the arena resolves it here — the
    // browser never names an item's effect (D-044). A plan that names an item
    // this build does not know carries **no item**, and the run says so
    // rather than guessing.
    const item = plan.itemId === undefined ? undefined : this.#itemFor(plan.itemId)

    const result = await runPlan(run, planRequest, {
      budget,
      now: this.#now,
      startedAt,
      fingerprint: this.#fingerprint,
      // The run may change the target exactly when the confirmed plan says it
      // may. The gate has already refused a plan whose state-changing step
      // has no reason, and this is the other half of the read-only default:
      // the runner refuses to perform a step that may change anything in a
      // run that was not allowed to (spec §4).
      authorisesStateChanges: !gate.readOnly,
      // The item changes how the plan's **own** actions are paid for — and
      // nothing else (M9-T15, D-073 §2). The permitted action set is not
      // widened, and the run's budget still counts what the run did.
      ...(item === undefined ? {} : { item }),
      ...(this.#evidence === undefined ? {} : { evidence: this.#evidence }),
      ...(this.#onAction === undefined ? {} : { onAction: this.#onAction }),
      ...(this.#onConsole === undefined ? {} : { onConsole: this.#onConsole }),
    })

    // 5. The status comes from why the run stopped.
    const stopped = statusForStop(result.stop.reason)

    // 6. The verification stage, for a run that finished its plan.
    //
    // A run that stopped early — out of budget, out of time, with a dead
    // browser — never reached verification, and the status says why. Judging
    // the checks of a plan that did not finish would produce a verdict about
    // a run that never happened.
    //
    // The checks are judged first and the **outcome** is decided afterwards
    // (M9-T15): an item may forgive one inconclusive check, and whether it may
    // is only known once the checks have been judged (D-073 §2). The after-
    // stage is a **pure function** (`src/domain/rogue/after-run.ts`),
    // so the rule that a forgiven check does not turn into a pass can be
    // proved without a browser anywhere near it.
    const checks =
      stopped === 'verifying' ? judgeChecks({ plan, outcomes: result.outcomes }) : undefined

    const finished = afterRun({
      item,
      missionId: plan.missionId,
      outcomes: result.outcomes,
      actionsUsed: result.actionsUsed,
      budget,
      checks,
      stopped,
    })

    // The run's **own** effect wins when it has one: a run that carried the
    // source lens and used it says what *it* did, and the after-stage has
    // nothing to add to it.
    const itemEffect = result.itemEffect ?? finished.itemEffect
    const verification = finished.verification
    const status = finished.status

    const verdict = await this.#writeVerification(request.runId, verification, result.stop.reason)

    // 7. The secret-leak scan, last.
    //
    // Everything the run kept is read back and looked for the arena's own
    // credentials (M3-T7). It comes after the verification report because the
    // report is part of what is scanned — a credential that reached the report
    // reached the thing a person reads.
    const leakScan = await this.#scan(request.runId)

    return {
      runId: request.runId,
      missionId: plan.missionId,
      targetUrl: plan.target.origin,
      startedAt,
      plannerMode: request.plannerMode,
      budget,
      status,
      stop: result.stop,
      outcomes: result.outcomes,
      actionsUsed: result.actionsUsed,
      actionsFree: result.actionsFree,
      ...(itemEffect === undefined ? {} : { itemEffect }),
      elapsedMs: result.elapsedMs,
      gate,
      ...(verification === undefined ? {} : { verification }),
      evidence: {
        plan: record,
        verification: verdict,
        logged: result.evidence.logged,
        refused: result.evidence.refused,
        items: this.#evidenceIndex(request.runId),
      },
      leakScan,
      cleanup: result.cleanup,
    }
  }

  /**
   * The run's own evidence index.
   *
   * What the store holds for this run, and where each thing is — the path is
   * relative to the store's root, never absolute (D-036). A run that kept no
   * evidence store has no index, and an empty one is the honest answer: there
   * was nothing to index.
   */
  #evidenceIndex(runId: string): readonly EvidenceItem[] {
    if (this.#evidence === undefined) return []
    return this.#evidence.list().filter((item) => item.runId === runId)
  }

  /**
   * Read the run's evidence back and look for the arena's credentials.
   *
   * Absent when the run kept no evidence at all: there was nothing to scan,
   * and a scan of nothing would say "nothing was found" about a run that kept
   * nothing.
   *
   * A scan that fails is a **reason**, not a crash: the run has already
   * happened, and a run that threw while checking its own evidence would lose
   * the result it had.
   */
  async #scan(runId: string): Promise<LeakScan | undefined> {
    if (this.#evidence === undefined) return undefined

    try {
      return await scanRunEvidence(this.#evidence, runId, this.#secrets)
    } catch (error) {
      return {
        ok: false,
        watched: this.#secrets.length,
        places: [],
        findings: [],
        reason: `the evidence could not be scanned: ${describeError(error)}`,
      }
    }
  }

  /**
   * A run that was refused before it started.
   *
   * The refusal is a **blocked** run: the plan did not run, nothing was
   * touched, and no browser was opened. The record says why (D-036) — a
   * refused run still leaves a trace, in the shape that fits: a plan that was
   * never a plan has no steps to write down, so the record says it was
   * refused.
   */
  async #refused(
    request: RunRequest,
    startedAt: number,
    reason: string,
  ): Promise<OrchestratedRun> {
    const record = await this.#writeRefusedPlan(request, reason)

    return {
      runId: request.runId,
      missionId: missionIdOf(request.request.plan),
      targetUrl: targetUrlOf(request.request.plan),
      startedAt,
      plannerMode: request.plannerMode,
      budget: request.budget ?? this.#budget ?? DEFAULT_RUN_BUDGET,
      status: statusForStop('blocked'),
      stop: { reason: 'blocked', detail: reason },
      outcomes: [],
      actionsUsed: 0,
      actionsFree: 0,
      elapsedMs: this.#now() - startedAt,
      evidence: {
        plan: record,
        verification: {
          saved: false,
          reason: 'the plan was refused before it ran, so there was nothing to verify',
        },
        logged: 0,
        refused: 0,
        items: this.#evidenceIndex(request.runId),
      },
      leakScan: await this.#scan(request.runId),
      cleanup: { failures: [] },
    }
  }

  /**
   * Write the plan record, and say whether it was written.
   *
   * A store that refuses the record is told, and the run says so — the record
   * is evidence, and evidence that does not exist is never reported as
   * evidence (rule 7).
   */
  async #writePlan(
    request: RunRequest,
    plan: TestPlan,
    planRequest: PlanRequest,
  ): Promise<{ saved: boolean; path?: string; reason?: string }> {
    if (this.#evidence === undefined) {
      return { saved: false, reason: 'the run kept no evidence store, so it wrote no plan record' }
    }

    const record = buildPlanRecord(plan, {
      ...(planRequest.confirmation === undefined
        ? {}
        : { confirmation: planRequest.confirmation }),
      fingerprint: this.#fingerprint,
      plannerMode: request.plannerMode,
    })

    return this.#evidence.writePlan(request.runId, formatPlanRecord(record))
  }

  /**
   * Write down that the plan was refused, and say whether it was written.
   *
   * The same file as the plan record, and the same promise: a refused run
   * leaves a record (D-036).
   */
  async #writeRefusedPlan(
    request: RunRequest,
    reason: string,
  ): Promise<{ saved: boolean; path?: string; reason?: string }> {
    if (this.#evidence === undefined) {
      return { saved: false, reason: 'the run kept no evidence store, so it wrote no plan record' }
    }

    const missionId = missionIdOf(request.request.plan)
    const record = buildRefusedPlanRecord({
      reason,
      ...(missionId === undefined ? {} : { missionId }),
      plannerMode: request.plannerMode,
    })

    return this.#evidence.writePlan(request.runId, formatRefusedPlanRecord(record))
  }

  /**
   * Write the verification report, and say whether it was written.
   *
   * A report that could not be kept is reported as not kept: the run says so
   * rather than leaving the report pointing at a file that was never written
   * (rule 7).
   */
  async #writeVerification(
    runId: string,
    verification: VerificationReport | undefined,
    stopReason: StopReason,
  ): Promise<{ saved: boolean; path?: string; reason?: string }> {
    if (this.#evidence === undefined) {
      return {
        saved: false,
        reason: 'the run kept no evidence store, so it wrote no verification report',
      }
    }

    if (verification === undefined) {
      return {
        saved: false,
        reason: `the run stopped before it could be verified (${stopReason})`,
      }
    }

    const record = buildVerificationRecord(verification)
    return this.#evidence.writeVerification(runId, formatVerificationRecord(record))
  }
}

/** What an error says, in one line. */
function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * The mission a plan was meant for, when it said so.
 *
 * A plan that was refused because it is not a plan may not have said — and
 * the answer is `undefined` rather than a made-up name, because a run that
 * cannot say which mission it was for cannot claim one.
 */
function targetUrlOf(plan: TestPlan): string {
  const origin: unknown = (plan as { target?: { origin?: unknown } }).target?.origin
  return typeof origin === 'string' ? origin : ''
}

function missionIdOf(plan: TestPlan): string | undefined {
  const missionId: unknown = (plan as { missionId?: unknown }).missionId
  return typeof missionId === 'string' && missionId.trim() !== '' ? missionId : undefined
}
