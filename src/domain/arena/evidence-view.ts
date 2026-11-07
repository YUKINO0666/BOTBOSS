import type { ActionLogEntry } from '@/domain/evidence/action-log'
import type { PreparedCheck, PreparedStep, RunSummary } from '@/domain/plans/plan-view'

/**
 * The evidence panel, as the arena shows it (spec §5 D).
 *
 * The panel shows seven things: the **current browser action**, the
 * **screenshot**, the **action history**, the **console or execution errors**,
 * the **expected outcome** against the **actual outcome**, and the **evidence
 * supporting the conclusion**. This module is where those are decided, so the
 * panel cannot show a history that does not match the run.
 *
 * ## The current action is real
 *
 * During a run the arena knows two things: the **plan**, whose steps are the
 * actions in order, and the **action log**, which holds the actions that have
 * finished. So the action the browser is on is the plan's next step — and
 * when the plan says nothing about what comes next, the panel says that
 * rather than guessing.
 *
 * ## Nothing here is reconstructed
 *
 * Every line came out of the run: the actions from the log the runner wrote,
 * the checks from the verification the runner made, the artefacts from the
 * store the runner filled. A panel that showed a plausible action that never
 * happened would be a panel of fiction (rule 7).
 *
 * Pure: facts in, a panel out.
 */

/** One action the run performed, or is performing. */
export type EvidenceAction = {
  /** The action's place in the run, counted from one. */
  index: number
  /** The action's type, e.g. `navigate`, `click`, `read_text`. */
  type: string
  /** What the action acted on. */
  target?: string
  /** Whether it did what it was asked to do. */
  status: 'ok' | 'failed' | 'running'
  /** Why it failed, when it failed. */
  reason?: string
}

/** One message the page printed. */
export type EvidenceConsoleLine = {
  /** The kind of message — `error`, `warning`, `log`. */
  type: string
  /** The message itself. */
  text: string
}

/**
 * The last action, when the player asked to look at it.
 *
 * It is a **fact about the run** — the last thing the browser did, and what
 * came back — and it is the same shape on both screens, so the mission door
 * and the hunt cannot show the same action differently.
 */
export type InspectedAction = {
  /** Its place in the run, counted from one. */
  index: number
  /** The action's type. */
  action: string
  /** What the action acted on. */
  target?: string
  /** Whether it did what it was asked to do. */
  status: string
  /** Why it failed, when it failed. */
  reason?: string
}

/** What the run is doing right now, as the arena can see it. */
export type LiveProgress = {
  /** The run in flight. */
  runId: string
  /** The actions that have finished, in order. */
  actions: readonly EvidenceAction[]
  /** The page's own console messages, in the order they came. */
  console: readonly EvidenceConsoleLine[]
  /** Where the picture is, when the run has taken one. */
  screenshot?: string
  /**
   * How many actions the run is allowed.
   *
   * Absent when the run has not said. The arena then cannot say how much of
   * its budget is left, and a gauge drawn from a number nobody published would
   * be a guess.
   */
  maxActions?: number
}

/** What the panel shows. */
export type EvidenceView = {
  /** The action the browser is on, when it is known. */
  current?: EvidenceAction
  /** Every action, in order. */
  history: readonly EvidenceAction[]
  /** The actions that failed, and why. */
  errors: readonly { index: number; reason: string }[]
  /** The page's console messages. */
  console: readonly EvidenceConsoleLine[]
  /** What the plan expected to find. */
  expected: readonly { index: number; says: string; strength: string }[]
  /** What actually happened. */
  actual: readonly { index: number; verdict: string; reason: string }[]
  /** The artefacts the store holds for this run. */
  artefacts: readonly { kind: string; path: string }[]
  /** Where the picture is, when there is one. */
  screenshot?: string
}

/** Where the run is. */
export type EvidencePhase = 'idle' | 'preparing' | 'prepared' | 'running' | 'done' | 'failed'

/** What the panel is built from. */
export type EvidenceViewInput = {
  /** Where the run is. */
  phase: EvidencePhase
  /**
   * The plan — the actions in order, and what it expects to find.
   *
   * Only those two parts are needed, so the panel can be built from the full
   * plan the arena prepared **or** from the two lists the progress route
   * publishes while the run is going.
   */
  plan?: { steps: readonly PreparedStep[]; checks: readonly PreparedCheck[] }
  /** What is happening right now, while the run is happening. */
  live?: LiveProgress
  /** The run, once it is over. */
  run?: RunSummary
}

/**
 * The panel, from what the run knows.
 *
 * The **history** comes from the live log while the run is going and from the
 * run's own steps once it is over — the same actions, counted the same way.
 */
export function buildEvidenceView(input: EvidenceViewInput): EvidenceView {
  const history =
    input.live !== undefined
      ? [...input.live.actions]
      : (input.run?.steps ?? []).map((step, index): EvidenceAction => ({
          index: index + 1,
          type: step.action,
          ...(step.target === undefined ? {} : { target: step.target }),
          status: step.status === 'failed' ? 'failed' : 'ok',
          ...(step.reason === undefined ? {} : { reason: step.reason }),
        }))

  const errors = history
    .filter((action) => action.status === 'failed')
    .map((action) => ({ index: action.index, reason: action.reason ?? 'the action failed' }))

  const current = currentAction(input, history)

  const expected = (input.plan?.checks ?? []).map((check) => ({
    index: check.index + 1,
    says: check.says,
    strength: check.strength,
  }))

  const actual = (input.run?.checks ?? []).map((check) => ({
    index: check.index + 1,
    verdict: check.verdict,
    reason: check.reason,
  }))

  const artefacts = (input.run?.evidence.items ?? []).map((item) => ({
    kind: item.kind,
    path: item.path,
  }))

  const screenshot =
    input.live?.screenshot ?? artefacts.find((item) => item.kind === 'screenshot')?.path

  return {
    ...(current === undefined ? {} : { current }),
    history,
    errors,
    console: input.live?.console ?? [],
    expected,
    actual,
    artefacts,
    ...(screenshot === undefined ? {} : { screenshot }),
  }
}

/**
 * The action the browser is on.
 *
 * While the run is going, that is the plan's **next** step: the plan says what
 * the actions are, in order, and the log says how many have finished. Once the
 * run is over it is the **last** action, because there is no next one.
 */
function currentAction(
  input: EvidenceViewInput,
  history: readonly EvidenceAction[],
): EvidenceAction | undefined {
  if (input.phase === 'running') {
    const next = input.plan?.steps[history.length]
    if (next !== undefined) {
      return {
        index: history.length + 1,
        type: next.action,
        ...(next.target === undefined ? {} : { target: next.target }),
        status: 'running',
      }
    }
  }

  const last = history[history.length - 1]
  if (last === undefined) return undefined
  return { ...last, status: last.status === 'failed' ? 'failed' : 'ok' }
}

/**
 * The actions from the log the runner wrote.
 *
 * The log is the run's own account of what it did, so the panel's history is
 * the run's history and not a reconstruction of it. A line that cannot be
 * read is skipped rather than guessed at: a log line that does not parse is a
 * line the panel does not know about, and saying so is better than inventing
 * an action.
 */
export function actionsFromLog(lines: readonly string[]): EvidenceAction[] {
  const entries: ActionLogEntry[] = []

  for (const line of lines) {
    const entry = parseEntry(line)
    if (entry === undefined) continue
    entries.push(entry)
  }

  return actionsFromEntries(entries)
}

/**
 * The actions, from the entries the runner already reported.
 *
 * The runner holds the entries in memory as it goes, so the panel does not
 * have to re-read the log to know what has happened. The counting is the
 * same either way: the first action the run performed is number one.
 */
export function actionsFromEntries(entries: readonly ActionLogEntry[]): EvidenceAction[] {
  return entries.map((entry, index) => actionFromEntry(entry, index + 1))
}

/**
 * The console messages from the log the runner wrote.
 *
 * The same rule as the action log: a line that does not parse is a line the
 * panel does not know about.
 */
export function consoleFromLog(lines: readonly string[]): EvidenceConsoleLine[] {
  const messages: EvidenceConsoleLine[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed === '') continue

    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (typeof parsed !== 'object' || parsed === null) continue
      const holder = parsed as { type?: unknown; text?: unknown }
      if (typeof holder.type !== 'string' || typeof holder.text !== 'string') continue
      messages.push({ type: holder.type, text: holder.text })
    } catch {
      continue
    }
  }

  return messages
}

/**
 * The console messages, from the ones the runner already reported.
 */
export function consoleFromEntries(
  messages: readonly { type: string; text: string }[],
): EvidenceConsoleLine[] {
  return messages.map((message) => ({ type: message.type, text: message.text }))
}

/**
 * Where the last picture is.
 *
 * The run's own action log says where each screenshot was saved, so the panel
 * does not have to guess at a file name — and a screenshot the store refused
 * is not in the log at all, so the panel does not show a picture that does not
 * exist (rule 7).
 */
export function screenshotFromLog(lines: readonly string[]): string | undefined {
  const entries: ActionLogEntry[] = []

  for (const line of lines) {
    const entry = parseEntry(line)
    if (entry === undefined) continue
    entries.push(entry)
  }

  return screenshotFromEntries(entries)
}

/**
 * Where the last picture is, from the entries the runner already reported.
 *
 * The **last** one wins: the panel shows the most recent view of the target,
 * which is the one that says where the browser is now.
 */
export function screenshotFromEntries(entries: readonly ActionLogEntry[]): string | undefined {
  let found: string | undefined

  for (const entry of entries) {
    if (entry.outcome.status !== 'ok') continue
    if (entry.outcome.result.type !== 'screenshot') continue
    if (entry.outcome.result.savedAs !== undefined) found = entry.outcome.result.savedAs
  }

  return found
}

/** One line of the action log, read. */
function parseEntry(line: string): ActionLogEntry | undefined {
  const trimmed = line.trim()
  if (trimmed === '') return undefined

  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (typeof parsed !== 'object' || parsed === null) return undefined
    const holder = parsed as { action?: unknown; outcome?: unknown }
    if (typeof holder.action !== 'object' || holder.action === null) return undefined
    if (typeof holder.outcome !== 'object' || holder.outcome === null) return undefined
    return parsed as ActionLogEntry
  } catch {
    return undefined
  }
}

/** One entry of the log, as the panel shows it. */
function actionFromEntry(entry: ActionLogEntry, index: number): EvidenceAction {
  const type = String((entry.action as { type?: unknown }).type ?? 'an action')
  const target = targetOf(entry.action)

  if (entry.outcome.status === 'failed') {
    return {
      index,
      type,
      ...(target === undefined ? {} : { target }),
      status: 'failed',
      reason: entry.outcome.reason,
    }
  }

  return {
    index,
    type,
    ...(target === undefined ? {} : { target }),
    status: 'ok',
  }
}

/** What an action acted on, from the log's own record of it. */
function targetOf(action: unknown): string | undefined {
  if (typeof action !== 'object' || action === null) return undefined
  const holder = action as {
    url?: unknown
    selector?: unknown
    label?: unknown
    value?: unknown
    contains?: unknown
  }

  if (typeof holder.url === 'string') return holder.url
  if (typeof holder.selector === 'string') return holder.selector
  if (typeof holder.label === 'string') return holder.label
  // **Never a `value`.** A value may be the text a plan typed — a password in
  // a login form — and the panel is a public page (D-036). The runner redacts
  // the text it writes, so a line with a value in it is a line this route
  // cannot vouch for; it is shown without a target rather than shown with the
  // secret in it. Every action that carries a value also carries a selector,
  // and the selector is what the panel shows.
  // A `read_source` names its needle by its length and its digest — never the
  // needle itself (D-036). The panel shows the shape, not the secret.
  if (typeof holder.contains === 'object' && holder.contains !== null) {
    const needle = holder.contains as { length?: unknown }
    return `a needle of ${String(needle.length ?? 0)} characters`
  }
  return undefined
}
