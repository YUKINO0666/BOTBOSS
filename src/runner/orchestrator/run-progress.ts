import type { ActionLogEntry } from '@/domain/evidence/action-log'
import {
  actionsFromEntries,
  consoleFromEntries,
  screenshotFromEntries,
} from '@/domain/arena/evidence-view'
import type { EvidenceAction, EvidenceConsoleLine } from '@/domain/arena/evidence-view'
import type { PreparedCheck, PreparedStep } from '@/domain/plans/plan-view'

/**
 * The run that is happening right now.
 *
 * M4-T3 wants the evidence panel to show the **current browser action** while
 * the run is going. That needs two facts the run holds and nothing else
 * holds: the **plan** (so the panel knows what comes next) and the **actions
 * that have happened** (so the panel knows where the browser is).
 *
 * ## Why a registry and not a re-read of the log
 *
 * The action log on disk is written as the run goes, so it *could* be re-read
 * while the run is in flight. But the registry is better in three ways:
 *
 * 1. It is what the **run itself** published. The panel is not a reader
 *    guessing at a file that a writer is still appending to; it is a reader of
 *    what the runner said, in the order the runner said it.
 * 2. It carries the **plan's steps**, which the panel needs to know what the
 *    browser is about to do, and which no log line holds.
 * 3. It is **in memory**, so a poll costs nothing and cannot be fooled by a
 *    file that a run has already closed.
 *
 * ## The scope
 *
 * A registry holds one run per **scope**, and the scope says whose run it is:
 * the mission door and the campaign page are different screens, and each of
 * them has its own run in flight. The scope is a plain string, and the two
 * that exist are made by the functions below — so a caller cannot invent a
 * scope that another caller will not find.
 *
 * ## Nothing here decides what the panel shows
 *
 * The registry holds the facts; `src/domain/arena/evidence-view.ts` decides
 * what the panel says. So the panel's wording is testable without a browser,
 * and the registry has no opinion about it.
 */

/** The scope of a mission's run. */
export function missionScope(missionId: string): string {
  return `mission:${missionId}`
}

/** The scope of a campaign's run. */
export function campaignScope(campaignId: string): string {
  return `campaign:${campaignId}`
}

/** A run in flight. */
export type RunInFlight = {
  /** The run's own name. */
  runId: string
  /** The mission the run is for. */
  missionId: string
  /** When the run started. */
  startedAt: number
  /** The plan's steps, in order — what the browser is about to do. */
  steps: PreparedStep[]
  /** The plan's checks — what the run expects to find. */
  checks: PreparedCheck[]
  /**
   * How many actions the run is allowed.
   *
   * The budget is a hard bound (D-034) and the panel shows it, so a reader
   * can see the run spending it. A plan that is longer than the budget runs
   * exactly as far as the budget allows — so the budget is what the panel
   * shows, not the plan's length.
   */
  maxActions: number
}

/** What the registry knows about one scope. */
type LiveRun = {
  run: RunInFlight
  /** The actions that have happened, as the runner reported them. */
  actions: ActionLogEntry[]
  /** The console messages the page printed. */
  console: { type: string; text: string }[]
}

/** The runs in flight, by scope. */
const live = new Map<string, LiveRun>()

/**
 * Say that a run has started.
 *
 * A second run in the same scope **replaces** the first: the panel shows the
 * run that is happening now, and a run that is over is not happening now.
 */
export function beginRun(scope: string, run: RunInFlight): void {
  live.set(scope, { run, actions: [], console: [] })
}

/** Tell the registry about an action, as it happens. */
export function publishAction(scope: string, entry: ActionLogEntry): void {
  const current = live.get(scope)
  if (current === undefined) return
  current.actions.push(entry)
}

/** Tell the registry about a console message, as it happens. */
export function publishConsole(
  scope: string,
  message: { type: string; text: string },
): void {
  const current = live.get(scope)
  if (current === undefined) return
  current.console.push(message)
}

/**
 * Say that a run is over.
 *
 * The entry is **kept**: the panel still shows what the run did after it has
 * finished, and the page reads the run's own summary for the rest. Only the
 * "in flight" part ends — a scope with no run in it says so plainly.
 */
export function endRun(scope: string): void {
  const current = live.get(scope)
  if (current === undefined) return
  live.delete(scope)
}

/** The run in flight for a scope, when there is one. */
export function runInFlight(scope: string): RunInFlight | undefined {
  return live.get(scope)?.run
}

/** The actions that have happened, as the panel shows them. */
export function actionsInFlight(scope: string): EvidenceAction[] {
  const current = live.get(scope)
  if (current === undefined) return []
  return actionsFromEntries(current.actions)
}

/** The page's console messages, as the panel shows them. */
export function consoleInFlight(scope: string): EvidenceConsoleLine[] {
  const current = live.get(scope)
  if (current === undefined) return []
  return consoleFromEntries(current.console)
}

/**
 * Where the run's last picture is.
 *
 * `undefined` when the run has not taken one, or when the store refused to
 * save it — a picture that does not exist is not shown (rule 7).
 */
export function screenshotInFlight(scope: string): string | undefined {
  const current = live.get(scope)
  if (current === undefined) return undefined
  return screenshotFromEntries(current.actions)
}

/** Forget everything. For a test, and for a fresh process. */
export function clearRuns(): void {
  live.clear()
}
