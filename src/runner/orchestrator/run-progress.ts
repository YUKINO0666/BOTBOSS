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
 * them has its own run in flight.
 *
 * **And the scope says whose screen it is** (M8-T5, D-071). A screen belongs to
 * a **person**, and in the room two people may have the same mission open at
 * the same time — so a scope that named only the mission would be **one
 * screen shared by everybody**, and the evidence panel of one person would show
 * the other person's run. The scope is therefore a **value** — a person, a kind
 * of screen and an id — and the key it is held under is built from all three.
 * A caller cannot invent a scope that another caller will not find, and two
 * people cannot collide on one.
 *
 * ## And now a team may be watching the same screen (M7, D-061)
 *
 * The team's **second** agent runs on the same screen as the first — the
 * Chaos Tester works on the mission door, where the Explorer's run was. So
 * the screen's scope cannot also be the run's key: the second run would
 * overwrite the first, and the panel would show one agent's actions under the
 * other agent's name.
 *
 * So the registry holds **two** maps: the runs, keyed by **their own id**, and
 * the screens, keyed by scope, saying which run each is watching. A run that
 * begins takes over the screen it is on; a run that ends gives the screen
 * back **only if the screen was still watching it** — so a run that ends after
 * another has begun does not take the screen away from the one that is
 * happening.
 *
 * ## Nothing here decides what the panel shows
 *
 * The registry holds the facts; `src/domain/arena/evidence-view.ts` decides
 * what the panel says. So the panel's wording is testable without a browser,
 * and the registry has no opinion about it.
 */

/**
 * The scope of a screen.
 *
 * **Whose it is, and which one.** The person is part of the scope because the
 * room has more than one person in it, and two people may have the same
 * mission open at the same time: the mission door is not one screen, it is one
 * screen **per person**.
 */
export type ScreenScope = {
  /** The person whose screen this is. */
  personId: string
  /**
   * Which screen: a mission's door, the hunt, the level's door (M9-T10), or
   * **the objective door** (M11-T1).
   */
  kind: 'mission' | 'campaign' | 'level' | 'objective'
  /** The mission's id, the campaign's, or the level's. */
  id: string
}

/**
 * The key the registry holds a screen under.
 *
 * Built from all three parts of the scope, so two people on the same mission
 * are **two keys** and not one.
 */
export function screenKey(scope: ScreenScope): string {
  return `${scope.kind}:${scope.personId}:${scope.id}`
}

/** The scope of a mission's door, for one person. */
export function missionScope(personId: string, missionId: string): ScreenScope {
  return { personId, kind: 'mission', id: missionId }
}

/** The scope of the hunt, for one person. */
export function campaignScope(personId: string, campaignId: string): ScreenScope {
  return { personId, kind: 'campaign', id: campaignId }
}

/**
 * The scope of the **level's door**, for one person (M9-T10).
 *
 * The third door beside the mission door and the hunt door. It is a scope of
 * its own because a screen is one screen **per person** — two people in the
 * room may have the same level open at the same time, and a scope that named
 * only the level would be one screen shared by everybody.
 */
export function levelScope(personId: string, levelId: string): ScreenScope {
  return { personId, kind: 'level', id: levelId }
}

/**
 * The scope of the **objective door**, for one person (M11-T1).
 *
 * The fourth door beside the mission door, the hunt and the level's door. It
 * is a scope of its own because a screen is one screen **per person** — two
 * people in the room may each have their own objective open at the same time,
 * and a scope that named only the objective would be one screen shared by
 * everybody.
 *
 * **The id is `own`** — a person has **one** objective door ✅ (the question
 * they are asking right now ✅), and the question itself is never part of a
 * scope ✅: the scope is a **key** ✅, and a key made of the person's words
 * would put their question in a map, in a log, and in a URL ✅ ⚠️ ✅.
 */
export function objectiveScope(personId: string): ScreenScope {
  return { personId, kind: 'objective', id: 'own' }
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

/** What the registry knows about one run. */
type LiveRun = {
  /** The screen the run is on, and whose screen it is. */
  scope: ScreenScope
  run: RunInFlight
  /** The actions that have happened, as the runner reported them. */
  actions: ActionLogEntry[]
  /** The console messages the page printed. */
  console: { type: string; text: string }[]
}

/** The runs in flight, by their own ids. */
const live = new Map<string, LiveRun>()

/** Which run each screen is watching. */
const watching = new Map<string, string>()

/**
 * Say that a run has started.
 *
 * The run takes over the scope it is on — the panel shows the run that is
 * happening now, and a run that is over is not happening now. The run's own
 * entry is kept under **its** id, so a second run on the same screen does not
 * overwrite the first one's actions.
 */
export function beginRun(scope: ScreenScope, run: RunInFlight): void {
  live.set(run.runId, { scope, run, actions: [], console: [] })
  watching.set(screenKey(scope), run.runId)
}

/** Tell the registry about an action, as it happens. */
export function publishAction(runId: string, entry: ActionLogEntry): void {
  const current = live.get(runId)
  if (current === undefined) return
  current.actions.push(entry)
}

/** Tell the registry about a console message, as it happens. */
export function publishConsole(
  runId: string,
  message: { type: string; text: string },
): void {
  const current = live.get(runId)
  if (current === undefined) return
  current.console.push(message)
}

/**
 * Say that a run is over.
 *
 * The entry is **removed**: nothing is in flight any more, and the screen
 * that was watching it says so plainly — the progress route answers 404 and
 * the client stops asking. What the run did is not lost: the client already
 * holds the run's summary, and the records are on disk (M5).
 *
 * The screen gives the run back **only if it is still watching it**. A run
 * that ends after another has begun on the same screen does not take the
 * screen away from the one that is happening now.
 */
export function endRun(runId: string): void {
  live.delete(runId)
  for (const [scope, watchingRunId] of watching) {
    if (watchingRunId === runId) watching.delete(scope)
  }
}

/** The run in flight for a scope, when there is one. */
export function runInFlight(scope: ScreenScope): RunInFlight | undefined {
  const runId = watching.get(screenKey(scope))
  if (runId === undefined) return undefined
  return live.get(runId)?.run
}

/**
 * The person whose screen the run is on — while the run is in flight.
 *
 * The run's row is written **after** the run is over, so a picture taken while
 * the run is going has no row to be checked against: the registry is what says
 * whose run it is. `undefined` means the run is not in flight, and the rows
 * are then the authority (M8-T5).
 */
export function ownerOfRun(runId: string): string | undefined {
  return live.get(runId)?.scope.personId
}

/**
 * Whether a run is still going.
 *
 * Asked by name, because the team's order is about **a run** and not about a
 * screen: the Chaos Tester waits for the Explorer, and the Explorer is known
 * by the id the suggestion names (D-061).
 */
export function isRunInFlight(runId: string): boolean {
  return live.has(runId)
}

/** The actions that have happened, as the panel shows them. */
export function actionsInFlight(scope: ScreenScope): EvidenceAction[] {
  const current = currentRun(scope)
  if (current === undefined) return []
  return actionsFromEntries(current.actions)
}

/**
 * A **run's own** actions, whoever is watching.
 *
 * The scope's actions are the ones the panel shows, and a screen shows the
 * run that is happening now. But a team has two runs, and the first one's
 * actions are still the first one's: asking for them **by the run's id** is
 * how the Explorer's card keeps its own history while the Chaos Tester works.
 */
export function actionsOfRun(runId: string): EvidenceAction[] {
  const current = live.get(runId)
  if (current === undefined) return []
  return actionsFromEntries(current.actions)
}

/** The page's console messages, as the panel shows them. */
export function consoleInFlight(scope: ScreenScope): EvidenceConsoleLine[] {
  const current = currentRun(scope)
  if (current === undefined) return []
  return consoleFromEntries(current.console)
}

/**
 * Where the run's last picture is.
 *
 * `undefined` when the run has not taken one, or when the store refused to
 * save it — a picture that does not exist is not shown (rule 7).
 */
export function screenshotInFlight(scope: ScreenScope): string | undefined {
  const current = currentRun(scope)
  if (current === undefined) return undefined
  return screenshotFromEntries(current.actions)
}

/** The run the scope is watching. */
function currentRun(scope: ScreenScope): LiveRun | undefined {
  const runId = watching.get(screenKey(scope))
  if (runId === undefined) return undefined
  return live.get(runId)
}

/** Forget everything. For a test, and for a fresh process. */
export function clearRuns(): void {
  live.clear()
  watching.clear()
}
