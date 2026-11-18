import { compareRuns, type ComparedRun, type RunComparison } from '../core/reports/compare'
import type { ArenaPanel } from '../ui/panel'

/**
 * The command — **compare two runs** (E4-T4).
 *
 * > **Comparison** — two runs of the same project, side by side: what changed
 * > in the statuses, not just in the output.
 *
 * ## What it does
 *
 * **It shows two runs side by side, and it says what changed in the
 * statuses.** The history is the project's own ✅ — every run the extension
 * has recorded for this checkout ✅ — and the person chooses two of them ✅.
 *
 * **The order is the runs' own** ✅ — the earlier run is the *before* column
 * ✅ — so a comparison whose columns could swap would be a comparison whose
 * "before" is not a before ✅.
 *
 * ## What it refuses
 *
 * - **Fewer than two runs** — there is nothing to compare ✅, and the person
 *   is told how many there are ✅ (not "none" ✅ — a number ✅).
 * - **Anything but two runs** — a comparison of one run is not a
 *   comparison ✅.
 * - **A run that is not in this project's history** — the ids come from the
 *   editor ✅ and the editor is a surface the extension does not control ✅.
 * - **Two different projects** — refused by the comparison itself ✅, with
 *   its own reason ✅.
 */

/** One run, as the person sees it in the picker. */
export type RunChoice = {
  /** The run's own id. */
  readonly id: string
  /** The run, in one line. */
  readonly label: string
  /** What the plan was, and when it ran. */
  readonly detail: string
}

/**
 * The editor, as this module needs it.
 *
 * **A port, on purpose** ✅ — the same shape as the other command's ✅, so a
 * test can drive the whole command without an editor ✅.
 */
export type CompareEditorPort = {
  /** Something went well. */
  showInformation(message: string): void
  /** Something was refused, and the person should know why. */
  showWarning(message: string): void
  /** Something broke. */
  showError(message: string): void
  /** Let the person choose the two runs to compare. */
  chooseRuns(choices: readonly RunChoice[]): Promise<readonly string[]>
}

/** What the command did. */
export type CompareOutcome =
  /** The project has fewer than two runs, so there is nothing to compare. */
  | { readonly status: 'not-enough-runs'; readonly count: number }
  /** The person chose something that is not a comparison. */
  | { readonly status: 'refused'; readonly reason: string }
  /** The two runs were compared, and the panel shows them side by side. */
  | { readonly status: 'compared'; readonly comparison: RunComparison }

/** The choices, as the picker shows them. */
function choicesOf(history: readonly ComparedRun[]): RunChoice[] {
  return history.map((run) => ({
    id: run.run.id,
    label: run.run.id,
    detail: `${run.run.summary} — ${new Date(run.run.startedAt).toISOString()}`,
  }))
}

/**
 * Compare two runs, and show them side by side.
 *
 * **The order is the runs' own** — the earlier run is the "before" column —
 * and the comparison says so in its own words.
 */
export async function compareRunsCommand(input: {
  /** The editor, as a port. */
  readonly editor: CompareEditorPort
  /** The panel the comparison is shown in. */
  readonly panel: ArenaPanel
  /** The project's root — the history's key (the spec's Q4). */
  readonly workspaceRoot: string
  /** The runs of this project, newest first. */
  readonly history: readonly ComparedRun[]
}): Promise<CompareOutcome> {
  const { editor, history } = input

  if (history.length < 2) {
    const reason = `this project has ${history.length} run${history.length === 1 ? '' : 's'} so far, and a comparison needs two`
    editor.showWarning(`BOT BOSS ARENA: ${reason}`)
    return { status: 'not-enough-runs', count: history.length }
  }

  const chosen = await editor.chooseRuns(choicesOf(history))

  if (chosen.length !== 2) {
    const reason = `a comparison needs two runs, and ${chosen.length} ${chosen.length === 1 ? 'was' : 'were'} chosen`
    editor.showWarning(`BOT BOSS ARENA: ${reason}`)
    return { status: 'refused', reason }
  }

  const first = history.find((run) => run.run.id === chosen[0])
  const second = history.find((run) => run.run.id === chosen[1])

  if (first === undefined || second === undefined) {
    // **An id that is not in this project's history is refused** — the ids
    // come from the editor, and the editor is a surface the extension does
    // not control.
    const reason = 'one of the runs that was chosen is not in this project\'s history'
    editor.showWarning(`BOT BOSS ARENA: ${reason}`)
    return { status: 'refused', reason }
  }

  const compared = compareRuns(first, second)

  if (!compared.ok) {
    editor.showWarning(`BOT BOSS ARENA: ${compared.reason}`)
    return { status: 'refused', reason: compared.reason }
  }

  input.panel.post({
    type: 'comparison',
    before: compared.comparison.before,
    after: compared.comparison.after,
    steps: compared.comparison.steps,
    changed: compared.comparison.changed,
    phrase: compared.comparison.phrase,
  })

  editor.showInformation(
    `BOT BOSS ARENA: ${compared.comparison.before.runId} and ${compared.comparison.after.runId} — ${compared.comparison.phrase}.`,
  )

  return { status: 'compared', comparison: compared.comparison }
}
