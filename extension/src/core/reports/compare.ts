import type { StoredRun, StoredStep } from '../../store/records'

import { runStatusFor } from './build-report'

/**
 * The **comparison** (E4-T4).
 *
 * > **Comparison** — two runs of the same project, side by side: what changed
 * > in the statuses, not just in the output.
 *
 * ## What a comparison is
 *
 * **Two runs, side by side, and the statuses in two columns.** The thing a
 * person wants to know is *"did this get worse?"* — and the answer is not in
 * the output (two runs' outputs are pages of text, and a diff of them says
 * nothing about whether the project is healthier). The answer is in the
 * **statuses**: a step that passed and now fails, a step that was not
 * verified and now is.
 *
 * So the comparison is a **pure function over two runs' rows** — and it says
 * **what changed in the statuses** ✅ and nothing else ✅.
 *
 * ## The steps are matched by what they are, never by counting
 *
 * **A step is identified by its command and the directory it ran in** — the
 * pair a person would name it by. **Not by its number**: the arena's rule is
 * the extension's rule here too, because a comparison that matched step 2 of
 * one run with step 2 of another would compare two different commands the
 * moment a step was added, and it would say "unchanged" while showing two
 * unrelated checks ✅.
 *
 * **A step that is in one run and not the other is said so** — `only-before`
 * and `only-after` — because a plan that grew a step is a change in the
 * statuses too, and a comparison that silently dropped it would look like a
 * run that did less.
 *
 * ## What it refuses
 *
 * - **Two different projects** — the runs' own `project_root` must agree.
 *   Two projects' runs have nothing to compare, and a comparison that
 *   pretended otherwise would show two columns of unrelated statuses.
 * - **The same run twice** — a run compared with itself says nothing.
 *
 * ## The order is the runs' own
 *
 * **The earlier run is the "before" column** — by the time it started, not by
 * the order the person picked them — because a comparison whose columns could
 * swap would be a comparison whose "before" is not a before.
 */

/** One run, as the comparison sees it: the row, and the steps it wrote down. */
export type ComparedRun = {
  /** The run's own row. */
  readonly run: StoredRun
  /** The run's steps, in order. */
  readonly steps: readonly StoredStep[]
}

/** What happened to one step between the two runs. */
export type StepChange = 'unchanged' | 'changed' | 'only-before' | 'only-after'

/** One step, in both columns. */
export type ComparedStep = {
  /** The step as a person reads it. */
  readonly label: string
  /** The directory it ran in — the package it belongs to. */
  readonly cwd?: string
  /** The status in the earlier run, when the step was in it. */
  readonly before?: string
  /** The status in the later run, when the step was in it. */
  readonly after?: string
  /** What changed. */
  readonly change: StepChange
}

/** One side of the comparison. */
export type ComparedSide = {
  /** The run's own id. */
  readonly runId: string
  /** What the plan was, in words. */
  readonly summary: string
  /** The run's own status. */
  readonly status: string
  /** When it started. */
  readonly startedAt: number
}

/** The whole comparison. */
export type RunComparison = {
  /** The earlier run. */
  readonly before: ComparedSide
  /** The later run. */
  readonly after: ComparedSide
  /** Every step either run had, in the earlier run's order first. */
  readonly steps: readonly ComparedStep[]
  /** How many steps changed their status. */
  readonly changed: number
  /** The comparison in one sentence. */
  readonly phrase: string
}

/**
 * Compare two runs.
 *
 * **Pure** — the rows come in and the comparison comes out, and nothing is
 * read, written or guessed.
 */
export function compareRuns(
  first: ComparedRun,
  second: ComparedRun,
): { ok: true; readonly comparison: RunComparison } | { ok: false; readonly reason: string } {
  if (first.run.projectRoot !== second.run.projectRoot) {
    return {
      ok: false,
      reason:
        'these two runs are of different projects, and a comparison across two projects would compare two unrelated commands',
    }
  }

  if (first.run.id === second.run.id) {
    return {
      ok: false,
      reason: 'these are the same run, and a run compared with itself says nothing',
    }
  }

  // **The earlier run is the "before" column** — by the time it started.
  const [before, after] =
    first.run.startedAt <= second.run.startedAt ? [first, second] : [second, first]

  const beforeSteps = stepsByIdentity(before.steps)
  const afterSteps = stepsByIdentity(after.steps)

  const identities = [...new Set([...beforeSteps.keys(), ...afterSteps.keys()])]
  const steps: ComparedStep[] = []

  for (const key of identities) {
    const beforeEntry = beforeSteps.get(key)
    const afterEntry = afterSteps.get(key)
    const label = beforeEntry?.label ?? afterEntry?.label ?? ''
    const cwd = beforeEntry?.cwd ?? afterEntry?.cwd
    const beforeStatuses = beforeEntry?.statuses ?? []
    const afterStatuses = afterEntry?.statuses ?? []
    const length = Math.max(beforeStatuses.length, afterStatuses.length)

    for (let index = 0; index < length; index += 1) {
      const beforeStatus = beforeStatuses[index]
      const afterStatus = afterStatuses[index]
      const change = changeOf(beforeStatus, afterStatus)
      steps.push({
        label,
        ...(cwd === undefined ? {} : { cwd }),
        ...(beforeStatus === undefined ? {} : { before: beforeStatus }),
        ...(afterStatus === undefined ? {} : { after: afterStatus }),
        change,
      })
    }
  }

  const changed = steps.filter((step) => step.change !== 'unchanged').length

  return {
    ok: true,
    comparison: {
      before: sideOf(before),
      after: sideOf(after),
      steps,
      changed,
      phrase: phraseFor(steps.length, changed),
    },
  }
}

/**
 * A step's identity — **what it is**, not where it sat in the plan.
 *
 * **The command and the directory it ran in.** Two packages of one monorepo
 * can run the very same command, and they are two different steps ✅ — so
 * the directory is part of the identity, and a comparison that ignored it
 * would show one step where there were two.
 */
type StepIdentity = {
  readonly key: string
  readonly label: string
  readonly cwd: string | undefined
}

function stepsByIdentity(
  steps: readonly StoredStep[],
): Map<string, { label: string; cwd: string | undefined; statuses: string[] }> {
  const grouped = new Map<string, { label: string; cwd: string | undefined; statuses: string[] }>()

  for (const step of steps) {
    const identity = identityOf(step)
    const entry = grouped.get(identity.key) ?? {
      label: identity.label,
      cwd: identity.cwd,
      statuses: [],
    }
    entry.statuses.push(step.status)
    grouped.set(identity.key, entry)
  }

  return grouped
}

/** The identity of one step. */
function identityOf(step: StoredStep): StepIdentity {
  const label = step.label
  const cwd = step.cwd
  return {
    key: `${cwd ?? ''}\u0000${label}`,
    label,
    cwd,
  }
}

/** What changed between the two statuses. */
function changeOf(
  before: string | undefined,
  after: string | undefined,
): StepChange {
  if (before === undefined) return 'only-after'
  if (after === undefined) return 'only-before'
  return before === after ? 'unchanged' : 'changed'
}

/** One side of the comparison. */
function sideOf(run: ComparedRun): ComparedSide {
  return {
    runId: run.run.id,
    summary: run.run.summary,
    status: runStatusFor(run.steps),
    startedAt: run.run.startedAt,
  }
}

/**
 * The comparison in one sentence.
 *
 * **Counted, not written** — the number of steps that changed is the fact,
 * and the sentence is the shape the arena's reports use ✅.
 */
function phraseFor(total: number, changed: number): string {
  if (total === 0) return 'neither run had a step to compare'
  if (changed === 0) return `no step changed its status — all ${total} stayed the same`
  return `${changed} of ${total} steps changed their status`
}
