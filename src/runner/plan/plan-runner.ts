import type { Action } from '@/domain/actions/action-schema'
import { parseAction } from '@/domain/actions/action-schema'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import {
  summariseAction,
  summariseOutcome,
  summariseUnparsedAction,
  type ActionLogEntry,
  type Fingerprint,
} from '@/domain/evidence/action-log'
import {
  decideNextAction,
  DEFAULT_RUN_BUDGET,
  spendAction,
  spendFreeAction,
  type BudgetSpend,
  type RunBudget,
  type StopReason,
} from '@/domain/runs/budget'
import { judgeFailure } from '@/domain/runs/failure'
import { judgePlan } from '@/domain/plans/plan-gate'
import { judgeStepAuthorisation } from '@/domain/plans/step-authorisation'
import type { PlanRequest } from '@/domain/plans/plan'
import { difficultyOf, factsOf } from '@/domain/rogue/item/facts'
import {
  effectRecord,
  offerEffect,
  type EffectLedger,
  type EffectOffer,
  type ItemEffectRecord,
} from '@/domain/rogue/item/effect-ledger'
import type { PublicItem } from '@/domain/rogue/item/public-item'
import { ActionExecutor, type ExecutorOptions } from '@/runner/executor/executor'
import type { RunContext } from '@/runner/browser/run-context'
import { fingerprint } from '@/runner/evidence/digest'
import type { EvidenceStore } from '@/runner/evidence/evidence-store'

/**
 * The half of a plan run that has to hold a browser.
 *
 * The executor performs one action. The plan runner performs a *plan*, inside
 * a budget, and stops when the budget is gone.
 *
 * The stop is hard. When the action budget is spent the next action is not
 * performed — not attempted, not started, not performed "in a hurry". When the
 * wall clock is spent the action that is running is cut short, because an
 * action that is allowed to outlive the run is how a run outlives its welcome.
 *
 * Three things this runner deliberately does **not** do:
 *
 * 1. It does not stop on a failed action. A plan whose third step clicked the
 *    wrong thing still has six steps that may be worth taking; the evidence
 *    is what the verification stage judges. The budget is the bound on how
 *    much of a bad plan may be run, and it is enough.
 * 2. It does not repair a plan, reorder it, or invent actions. It runs the
 *    actions it was given, in order, until one of them runs out.
 * 3. It does not run a plan that was not confirmed, or one that understates
 *    what it does. The gate is checked here, before the first action, and a
 *    plan that fails it does not run at all (D-035).
 *
 * The **evidence** is written as the run goes, not afterwards: one line of the
 * action log per action, the console messages as they arrive, and the
 * screenshots where the plan asked for them (D-036).
 *
 * Server-only, like everything in `src/runner/`.
 */

/**
 * The part of the executor a plan run needs.
 *
 * A port, not the class, so that the rules above can be tested against a
 * runner that does not need a browser — and so that the real executor can be
 * proved to satisfy it.
 */
export type ActionRunner = {
  execute(action: Action, options?: { timeoutCapMs?: number }): Promise<ActionOutcome>
}

/**
 * Where a run's action log goes.
 *
 * A port, so the plan runner can be tested without a disk, and so the store
 * that owns the quota does not have to know about plans.
 */
export type ActionLogWriter = {
  /** Write one line of the log. Returns whether it was written. */
  write(entry: ActionLogEntry): Promise<boolean>
}

/** How a plan run is set up. */
export type PlanRunOptions = {
  /** The limits the run works inside. */
  budget?: RunBudget
  /**
   * The clock. Injected so that a test can decide what "time ran out" means
   * without waiting for time to run out.
   */
  now?: () => number
  /** When the run began. Defaults to the moment the runner is built. */
  startedAt?: number
  /** How the executor is set up — the target, the screenshot sink. */
  executor?: ExecutorOptions
  /** Where the action log goes. Without one, the run keeps no action log. */
  actionLog?: ActionLogWriter
  /**
   * Told about each action as it happens.
   *
   * The hook is how the arena shows a run **while it is running** (M4-T3): the
   * panel needs the actions in the order they happened, and the run is the
   * only thing that knows that. The hook is called after the line is written,
   * so the panel never shows an action the log does not hold.
   *
   * It is a **notification, not a store**: a hook that throws is swallowed,
   * because a panel that cannot be drawn is not a reason for a run to fail.
   */
  onAction?: (entry: ActionLogEntry) => void
  /**
   * Told about each console message as it happens.
   *
   * The same rule as `onAction`: a notification, and never a reason for a run
   * to fail.
   */
  onConsole?: (message: { type: string; text: string }) => void
  /**
   * Whether this run may change the target's state at all.
   *
   * **The default is no.** Spec §4: *"The default plan is read-only."* So a
   * run that has not been given this permission refuses every step that may
   * change the target, and says why — the read-only default is enforced by
   * the runner, not only announced by it.
   *
   * The orchestrator sets it when the gate said the confirmed plan may change
   * the target, so a person who approved the plan is what lets the plan
   * change anything.
   */
  authorisesStateChanges?: boolean
  /**
   * Where the evidence goes.
   *
   * With a store, the run writes its screenshots, its console messages and
   * its action log into it, and the store's quota decides what survives.
   */
  evidence?: EvidenceStore
  /** The digest used to stand in for what the runner typed. */
  fingerprint?: Fingerprint
  /**
   * The item the run carries (M9-T15, D-073 §3).
   *
   * The item is **the server's**: the plan names it by its id, and the arena
   * resolves it here. The runner never invents one, and — the rule the whole
   * task turns on — **the item never widens the permitted action set**
   * (D-035): it changes how one of the plan's *own* actions is paid for, or
   * lets one of them be tried again, and it adds nothing the plan did not
   * already say.
   */
  item?: PublicItem
}

/**
 * What a plan run did.
 *
 * `stop.reason` says *why the run stopped*, not whether the work succeeded:
 * `plan_complete` means "there were no more actions to run", and whether
 * those actions worked is in `outcomes`.
 */
export type PlanRunResult = {
  /** One outcome per action the run actually performed. */
  outcomes: readonly ActionOutcome[]
  /** Why the run stopped. */
  stop: { reason: StopReason; detail: string }
  /** How many actions were performed. */
  actionsUsed: number
  /**
   * How many of the performed actions were **free** (M9-T15).
   *
   * A free action was performed and was not paid for: the hunt's pool keeps
   * it. Absent means none — a run with no item pays for everything it did.
   */
  actionsFree: number
  /**
   * What the item's effect did, when it did something (M9-T15, D-073 §5).
   *
   * Absent when the run carried no item, or when the item's condition was not
   * met — and the report says so rather than saying nothing (D-073 §3).
   */
  itemEffect?: ItemEffectRecord
  /** How long the run took, in milliseconds. */
  elapsedMs: number
  /** What the evidence store was told. */
  evidence: {
    /** How many lines of the action log were written. */
    logged: number
    /** How many lines of the action log were refused. */
    refused: number
  }
  /**
   * What could not be closed, when something could not be closed.
   *
   * A run whose browser fell over still has to give its context back, and a
   * context that cannot be closed is worth saying out loud rather than
   * swallowing: a swallowed failure here is a run that leaves a browser
   * behind and claims it did not.
   */
  cleanup: { failures: readonly string[] }
}

/**
 * Runs a plan inside a budget.
 *
 * Built with `new PlanRunner(runner, options)`; the executor is the runner it
 * is given, and the budget is the one it is given.
 */
export class PlanRunner {
  readonly #runner: ActionRunner
  readonly #budget: RunBudget
  readonly #now: () => number
  readonly #startedAt: number
  readonly #actionLog: ActionLogWriter | undefined
  readonly #onAction: ((entry: ActionLogEntry) => void) | undefined
  readonly #fingerprint: Fingerprint
  readonly #authorisesStateChanges: boolean
  readonly #item: PublicItem | undefined
  #logged = 0
  #refused = 0

  constructor(runner: ActionRunner, options: PlanRunOptions = {}) {
    this.#runner = runner
    this.#budget = options.budget ?? DEFAULT_RUN_BUDGET
    this.#now = options.now ?? Date.now
    this.#startedAt = options.startedAt ?? this.#now()
    this.#actionLog = options.actionLog
    this.#onAction = options.onAction
    this.#fingerprint = options.fingerprint ?? fingerprint
    // The default is read-only: a run changes nothing until somebody says it
    // may (spec §4).
    this.#authorisesStateChanges = options.authorisesStateChanges ?? false
    this.#item = options.item
  }

  /** The limits this run works inside. */
  get budget(): RunBudget {
    return this.#budget
  }

  /**
   * Run the plan, until it ends or the budget stops it.
   *
   * The check happens *before* each action, so a plan that is longer than the
   * budget runs exactly as far as the budget allows and no further. The
   * action that is running when the wall clock runs out is cut short by the
   * cap it is given — the remaining time is the most it may take.
   *
   * **The gate comes before the first action.** A plan that was not confirmed,
   * or one that calls a click read-only, or one that changed after it was
   * confirmed, does not run at all: the run is `blocked`, with nothing
   * performed and nothing written (D-035).
   */
  async run(request: PlanRequest): Promise<PlanRunResult> {
    const gate = judgePlan(request, this.#fingerprint)
    if (!gate.ok) {
      return {
        outcomes: [],
        stop: { reason: 'blocked', detail: gate.reason },
        actionsUsed: 0,
        actionsFree: 0,
        elapsedMs: this.#now() - this.#startedAt,
        evidence: { logged: 0, refused: 0 },
        cleanup: { failures: [] },
      }
    }

    const outcomes: ActionOutcome[] = []
    let spend: BudgetSpend = { actionsUsed: 0, elapsedMs: this.#now() - this.#startedAt }
    // **The item's ledger** (M9-T15): what it gave and how much of it is
    // left. It is the run's own record of the item's benefit, and it is the
    // only place the benefit is counted.
    let ledger: EffectLedger | undefined = undefined
    let hasFailedAction = false
    let isBlocked = false
    const difficulty = difficultyOf(request.plan.missionId)

    for (const [index, step] of request.plan.steps.entries()) {
      const action = step.action

      // The read-only default, enforced here as well as at the gate.
      //
      // The gate asks "may this plan run?" and answers before the browser is
      // opened. This asks "may *this step* change the target?" and answers
      // before the action is performed — so a plan whose permission and whose
      // run's permission disagree is stopped at the step that would have
      // changed something (D-035, spec §4).
      const authorisation = judgeStepAuthorisation(request.plan, index, {
        stateChangesAllowed: this.#authorisesStateChanges,
      })
      if (!authorisation.ok) {
        return {
          outcomes,
          stop: { reason: 'blocked', detail: authorisation.reason },
          actionsUsed: spend.actionsUsed,
          actionsFree: spend.actionsFree ?? 0,
          elapsedMs: this.#now() - this.#startedAt,
          evidence: { logged: this.#logged, refused: this.#refused },
          cleanup: { failures: [] },
        }
      }

      const decision = decideNextAction(spend, this.#budget)

      if (!decision.allowed) {
        return {
          outcomes,
          stop: { reason: decision.reason, detail: decision.detail },
          actionsUsed: spend.actionsUsed,
          actionsFree: spend.actionsFree ?? 0,
          elapsedMs: this.#now() - this.#startedAt,
          evidence: { logged: this.#logged, refused: this.#refused },
          cleanup: { failures: [] },
        }
      }

      // **The item may make this action free** (M9-T15, D-073 §2).
      //
      // The offer is made *before* the action, because "free" is about the
      // action and not about how it went — and only a `read_source` step can
      // be free, because that is the action the effect names. The action the
      // plan already contains is performed; the item only says the hunt does
      // not pay for it. **No new action is invented** (this runner never
      // invents one), the permitted action set is untouched (D-035), and the
      // run's own budget still counts the action — the run really did it
      // (D-034).
      const peek: EffectOffer | undefined =
        action.type === 'read_source'
          ? offerEffect({
              item: this.#item,
              facts: factsOf({
                actionsPerformed: spend.actionsUsed,
                budgetLeft: decision.remainingActions,
                findings: 0,
                checksPassed: 0,
                levelDifficulty: difficulty,
                hasFailedAction,
                isBlocked,
              }),
              ledger,
              kind: 'freeSourcePeek',
              moment: 'during',
            })
          : undefined
      const free = peek !== undefined && peek.ok
      if (peek !== undefined && peek.ok) ledger = peek.ledger

      const outcome = await this.#runner.execute(action, {
        timeoutCapMs: decision.remainingMs,
      })
      outcomes.push(outcome)
      await this.#log(action, outcome)

      // The action was performed, so it is counted — whether the hunt paid
      // for it or not (D-034, M9-T15).
      spend = {
        ...(free ? spendFreeAction(spend) : spendAction(spend)),
        elapsedMs: this.#now() - this.#startedAt,
      }

      // A failure of the machinery ends the run. A browser that fell over or a
      // target that never answered would fail every action after it the same
      // way, and each of those failures would be written into the log as if
      // the product had failed — which is how a run invents findings.
      if (outcome.status === 'failed') {
        const verdict = judgeFailure({ code: outcome.code, reason: outcome.reason })
        if (verdict.fatal) {
          return {
            outcomes,
            stop: { reason: 'infra_failure', detail: verdict.detail },
            actionsUsed: spend.actionsUsed,
            actionsFree: spend.actionsFree ?? 0,
            elapsedMs: this.#now() - this.#startedAt,
            evidence: { logged: this.#logged, refused: this.#refused },
            cleanup: { failures: [] },
          }
        }

        hasFailedAction = true
        if (outcome.code === 'BLOCKED') isBlocked = true

        // **The item may let this step be tried again** (M9-T15, D-073 §2).
        //
        // The *same* action is performed once more, and **its outcome
        // replaces the failed one** — so the plan's steps and the run's
        // outcomes stay in step with each other, and a check still reads the
        // step it is about. The evidence log keeps **both** attempts: the log
        // is the truth about what happened, and the outcome is the step's
        // last word.
        //
        // The retry **spends** an action — the item does not refund what was
        // spent (D-073 §2) — and it is only offered when the budget can pay
        // for it, so the ledger never says the item fired when nothing was
        // retried.
        const retry = offerEffect({
          item: this.#item,
          facts: factsOf({
            actionsPerformed: spend.actionsUsed,
            budgetLeft: this.#budget.maxActions - spend.actionsUsed,
            findings: 0,
            checksPassed: 0,
            levelDifficulty: difficulty,
            hasFailedAction,
            isBlocked,
          }),
          ledger,
          kind: 'retryFailedAction',
          moment: 'during',
        })

        if (retry.ok) {
          const retryDecision = decideNextAction(spend, this.#budget)
          if (retryDecision.allowed) {
            const retryOutcome = await this.#runner.execute(action, {
              timeoutCapMs: retryDecision.remainingMs,
            })
            outcomes[outcomes.length - 1] = retryOutcome
            await this.#log(action, retryOutcome)
            ledger = retry.ledger
            spend = { ...spendAction(spend), elapsedMs: this.#now() - this.#startedAt }

            // A retry that brings the machinery down ends the run the same
            // way the first failure would have.
            if (retryOutcome.status === 'failed') {
              const retryVerdict = judgeFailure({
                code: retryOutcome.code,
                reason: retryOutcome.reason,
              })
              if (retryVerdict.fatal) {
                return {
                  outcomes,
                  stop: { reason: 'infra_failure', detail: retryVerdict.detail },
                  actionsUsed: spend.actionsUsed,
                  actionsFree: spend.actionsFree ?? 0,
                  elapsedMs: this.#now() - this.#startedAt,
                  evidence: { logged: this.#logged, refused: this.#refused },
                  cleanup: { failures: [] },
                }
              }
            }
          }
        }
      }
    }

    return {
      outcomes,
      stop: {
        reason: 'plan_complete',
        detail: `the plan ran out of actions after ${spend.actionsUsed}`,
      },
      actionsUsed: spend.actionsUsed,
      actionsFree: spend.actionsFree ?? 0,
      itemEffect: effectRecord(ledger),
      elapsedMs: this.#now() - this.#startedAt,
      evidence: { logged: this.#logged, refused: this.#refused },
      cleanup: { failures: [] },
    }
  }

  /**
   * Write one line of the action log.
   *
   * The line is written *after* the action, so it carries what actually
   * happened rather than what was meant. A refused line is counted, not
   * dropped in silence: a log with a hole in it and no note is a log that
   * lies about the run.
   */
  async #log(action: Action, outcome: ActionOutcome): Promise<void> {
    if (this.#actionLog === undefined) return

    const parsed = parseAction(action)
    const entry: ActionLogEntry = {
      at: this.#now(),
      action: parsed.ok
        ? summariseAction(parsed.action, this.#fingerprint)
        : summariseUnparsedAction(parsed.attemptedType),
      outcome: summariseOutcome(outcome, this.#fingerprint),
    }

    const written = await this.#actionLog.write(entry)
    if (written) this.#logged += 1
    else this.#refused += 1

    // The panel is told after the line is written, so what it shows is a line
    // the log really holds. A hook that throws is swallowed: a panel that
    // cannot be drawn is not a reason for a run to fail.
    try {
      this.#onAction?.(entry)
    } catch {
      // The run does not stop because the panel could not be told.
    }
  }
}

/**
 * Run a plan in a run's browser context, and close the context afterwards.
 *
 * The context is closed whatever happens: a run that stopped because it ran out
 * of budget must still give its browser back, and a run whose browser fell
 * over must not leave one behind. This is the boundary of a run — the one place
 * where a context's lifetime is decided (D-032).
 *
 * **The cleanup never throws.** Closing a dead browser fails — `unroute()`
 * talks to a browser that is not there — and a throw here would replace the
 * run's result with an exception. A run whose browser fell over still has a
 * result: an `infra_failure` that says what happened and what could not be
 * closed (D-037).
 *
 * With an evidence store, the run writes three things: the **screenshots**
 * the plan asked for, the **console messages** the page printed, and one line
 * of the **action log** per action. The store's quota decides what survives
 * (D-036).
 *
 * **The gate comes first.** A plan that was not confirmed — or one that
 * changed after it was confirmed, or one that calls a click read-only — is
 * refused here, before the executor is opened, so a plan the user never
 * approved does not even get a browser (D-035).
 */
export async function runPlan(
  run: RunContext,
  request: PlanRequest,
  options: PlanRunOptions = {},
): Promise<PlanRunResult> {
  const now = options.now ?? Date.now
  const startedAt = options.startedAt ?? now()
  const store = options.evidence
  const cleanupFailures: string[] = []
  const fingerprintFn = options.fingerprint ?? fingerprint

  // The gate, before anything is opened. The plan's own target is part of
  // what the confirmation covers, so the executor is given the plan's target
  // and not a default one.
  const gate = judgePlan(request, fingerprintFn)
  if (!gate.ok) {
    // The context is the caller's to give back: a plan that was refused must
    // not leave a browser behind either.
    const failures: string[] = []
    await run.close().catch((error: unknown) => {
      failures.push(`the browser context could not be closed: ${describeError(error)}`)
    })
    return {
      outcomes: [],
      stop: { reason: 'blocked', detail: gate.reason },
      actionsUsed: 0,
      actionsFree: 0,
      elapsedMs: now() - startedAt,
      evidence: { logged: 0, refused: 0 },
      cleanup: { failures },
    }
  }

  // The console messages are written in the order the browser printed them,
  // so the writes are chained rather than fired at once.
  let consoleChain: Promise<unknown> = Promise.resolve()

  const executorOptions: ExecutorOptions = {
    ...options.executor,
    target: options.executor?.target ?? request.plan.target,
  }

  if (store !== undefined) {
    executorOptions.saveScreenshot = async (label, bytes) =>
      store.writeScreenshot(run.runId, label, bytes)
    executorOptions.onConsole = (message) => {
      consoleChain = consoleChain.then(() => store.appendConsole(run.runId, message))
      // The panel hears about the message too, and it hears about it after
      // the store was told — so the panel never shows a message the log does
      // not hold.
      void consoleChain.then(() => {
        try {
          options.onConsole?.(message)
        } catch {
          // The run does not stop because the panel could not be told.
        }
      })
    }
  } else if (options.onConsole !== undefined) {
    executorOptions.onConsole = (message) => {
      try {
        options.onConsole?.(message)
      } catch {
        // The run does not stop because the panel could not be told.
      }
    }
  }

  const actionLog: ActionLogWriter | undefined =
    store === undefined
      ? options.actionLog
      : { write: (entry) => store.appendAction(run.runId, entry) }

  let result: PlanRunResult | undefined

  try {
    const executor = await ActionExecutor.open(run.context, executorOptions)
    try {
      const runner = new PlanRunner(executor, {
        budget: options.budget,
        now,
        startedAt,
        executor: executorOptions,
        actionLog,
        fingerprint: fingerprintFn,
        authorisesStateChanges: options.authorisesStateChanges,
        ...(options.item === undefined ? {} : { item: options.item }),
      })
      result = await runner.run(request)
    } finally {
      await executor.close()
      cleanupFailures.push(...executor.cleanupFailures)
    }
  } catch (error) {
    // The browser could not even be given a page. The run never started, so
    // nothing about the target was tested — and saying so is more useful than
    // throwing: the caller gets a run it can record, and the reason is in the
    // detail.
    result = {
      outcomes: [],
      stop: {
        reason: 'infra_failure',
        detail: `the browser could not be opened: ${describeError(error)}`,
      },
      actionsUsed: 0,
      actionsFree: 0,
      elapsedMs: now() - startedAt,
      evidence: { logged: 0, refused: 0 },
      cleanup: { failures: [] },
    }
  }

  // The console first, so the last message is written before the store writes
  // down how many it dropped.
  await consoleChain.catch((error: unknown) => {
    cleanupFailures.push(`the console log could not be written: ${describeError(error)}`)
  })
  if (store !== undefined) {
    await store.close().catch((error: unknown) => {
      cleanupFailures.push(`the evidence store could not be closed: ${describeError(error)}`)
    })
  }
  await run.close().catch((error: unknown) => {
    cleanupFailures.push(`the browser context could not be closed: ${describeError(error)}`)
  })

  if (result === undefined) {
    // Unreachable: the try either produced a result or threw, and the throw
    // was turned into a result above. It is here so that the function's
    // return type is honest.
    throw new Error('the plan run ended without a result and without a reason')
  }

  return { ...result, cleanup: { failures: cleanupFailures } }
}

/** What an error says, in one line. */
function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
