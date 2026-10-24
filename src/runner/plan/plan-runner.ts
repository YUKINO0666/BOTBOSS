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
  type BudgetSpend,
  type RunBudget,
  type StopReason,
} from '@/domain/runs/budget'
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
 * Two things this runner deliberately does **not** do:
 *
 * 1. It does not stop on a failed action. A plan whose third step clicked the
 *    wrong thing still has six steps that may be worth taking; the evidence
 *    is what the verification stage judges. The budget is the bound on how
 *    much of a bad plan may be run, and it is enough.
 * 2. It does not repair a plan, reorder it, or invent actions. It runs the
 *    actions it was given, in order, until one of them runs out.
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
   * Where the evidence goes.
   *
   * With a store, the run writes its screenshots, its console messages and
   * its action log into it, and the store's quota decides what survives.
   */
  evidence?: EvidenceStore
  /** The digest used to stand in for what the runner typed. */
  fingerprint?: Fingerprint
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
  /** How long the run took, in milliseconds. */
  elapsedMs: number
  /** What the evidence store was told. */
  evidence: {
    /** How many lines of the action log were written. */
    logged: number
    /** How many lines of the action log were refused. */
    refused: number
  }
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
  readonly #fingerprint: Fingerprint
  #logged = 0
  #refused = 0

  constructor(runner: ActionRunner, options: PlanRunOptions = {}) {
    this.#runner = runner
    this.#budget = options.budget ?? DEFAULT_RUN_BUDGET
    this.#now = options.now ?? Date.now
    this.#startedAt = options.startedAt ?? this.#now()
    this.#actionLog = options.actionLog
    this.#fingerprint = options.fingerprint ?? fingerprint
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
   */
  async run(actions: readonly Action[]): Promise<PlanRunResult> {
    const outcomes: ActionOutcome[] = []
    let spend: BudgetSpend = { actionsUsed: 0, elapsedMs: this.#now() - this.#startedAt }

    for (const action of actions) {
      const decision = decideNextAction(spend, this.#budget)

      if (!decision.allowed) {
        return {
          outcomes,
          stop: { reason: decision.reason, detail: decision.detail },
          actionsUsed: spend.actionsUsed,
          elapsedMs: this.#now() - this.#startedAt,
          evidence: { logged: this.#logged, refused: this.#refused },
        }
      }

      const outcome = await this.#runner.execute(action, {
        timeoutCapMs: decision.remainingMs,
      })
      outcomes.push(outcome)
      await this.#log(action, outcome)

      spend = { ...spendAction(spend), elapsedMs: this.#now() - this.#startedAt }
    }

    return {
      outcomes,
      stop: {
        reason: 'plan_complete',
        detail: `the plan ran out of actions after ${spend.actionsUsed}`,
      },
      actionsUsed: spend.actionsUsed,
      elapsedMs: this.#now() - this.#startedAt,
      evidence: { logged: this.#logged, refused: this.#refused },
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
  }
}

/**
 * Run a plan in a run's browser context, and close the context afterwards.
 *
 * The context is closed in a `finally`: a run that stopped because it ran out
 * of budget must still give its browser back, and a run that threw must not
 * leave one behind. This is the boundary of a run — the one place where a
 * context's lifetime is decided (D-032).
 *
 * With an evidence store, the run writes three things: the **screenshots**
 * the plan asked for, the **console messages** the page printed, and one line
 * of the **action log** per action. The store's quota decides what survives
 * (D-036).
 */
export async function runPlan(
  run: RunContext,
  actions: readonly Action[],
  options: PlanRunOptions = {},
): Promise<PlanRunResult> {
  const now = options.now ?? Date.now
  const startedAt = options.startedAt ?? now()
  const store = options.evidence

  // The console messages are written in the order the browser printed them,
  // so the writes are chained rather than fired at once.
  let consoleChain: Promise<unknown> = Promise.resolve()

  const executorOptions: ExecutorOptions = { ...options.executor }

  if (store !== undefined) {
    executorOptions.saveScreenshot = async (label, bytes) =>
      store.writeScreenshot(run.runId, label, bytes)
    executorOptions.onConsole = (message) => {
      consoleChain = consoleChain.then(() => store.appendConsole(run.runId, message))
    }
  }

  const actionLog: ActionLogWriter | undefined =
    store === undefined
      ? options.actionLog
      : { write: (entry) => store.appendAction(run.runId, entry) }

  const executor = await ActionExecutor.open(run.context, executorOptions)
  try {
    const runner = new PlanRunner(executor, {
      budget: options.budget,
      now,
      startedAt,
      executor: executorOptions,
      actionLog,
      fingerprint: options.fingerprint,
    })
    return await runner.run(actions)
  } finally {
    // The console first, so the last message is written before the store
    // writes down how many it dropped.
    await consoleChain
    if (store !== undefined) await store.close()
    await executor.close()
    await run.close()
  }
}
