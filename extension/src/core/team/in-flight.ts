/**
 * The runs that are in flight right now (E9-T2).
 *
 * > the Chaos Tester may not start while a run is in flight
 *
 * ## Why there is a registry at all
 *
 * **The order is judged against facts, and one of the facts is a fact about
 * *now*.** The records say what *happened*; they cannot say what is happening
 * at this moment — and the rule that matters is about this moment: a second
 * run of the same project must not start while the first is still going.
 *
 * **The arena has the same thing** (`src/runner/orchestrator/run-ownership.ts`),
 * and the same reason: two runs of one project fight over the same working
 * tree, and the rehearsal found that the hard way.
 *
 * ## It is a registry of **projects**, not of runs
 *
 * **The question is "is a run of *this* project going?"** — so the answer is
 * per project ✔ — and the run ids are kept so a reader can say *which* run ✔.
 *
 * ## It is process-wide, and that is honest
 *
 * The extension is **one process** ✔ — one editor, one set of panels — so a
 * module-level registry is the whole truth about what is going ✔. A hook
 * outside the editor has its own process and its own truth ✔.
 */

/** One run that is going right now. */
export type InFlightRun = {
  /** The run's own id. */
  readonly runId: string
  /** The project it is running in. */
  readonly projectRoot: string
}

/** The registry of the runs that are going right now. */
export type InFlightRegistry = {
  /** Say that a run has started. */
  begin(projectRoot: string, runId: string): void
  /** Say that a run has finished — and that is all it says. */
  end(runId: string): void
  /** Is that run going right now? */
  isRunning(runId: string): boolean
  /** Is any run of that project going right now? */
  isAnyInFlight(projectRoot: string): boolean
  /** The runs that are going, newest last. */
  list(): readonly InFlightRun[]
}

/**
 * A registry of its own.
 *
 * **Its own instance** — so a test can have one, and two registries cannot
 * see each other ✔ — and the module keeps **one** for the extension ✔.
 */
export function createInFlightRegistry(): InFlightRegistry {
  const running = new Map<string, InFlightRun>()

  return {
    begin(projectRoot: string, runId: string): void {
      running.set(runId, { runId, projectRoot })
    },
    end(runId: string): void {
      running.delete(runId)
    },
    isRunning(runId: string): boolean {
      return running.has(runId)
    },
    isAnyInFlight(projectRoot: string): boolean {
      for (const entry of running.values()) {
        if (entry.projectRoot === projectRoot) return true
      }
      return false
    },
    list(): readonly InFlightRun[] {
      return [...running.values()]
    },
  }
}

/**
 * The extension's own registry.
 *
 * **One process, one registry** ✔ — and the panel bridge and the headless
 * walk the same road, so they see the same runs ✔.
 */
let theRegistry: InFlightRegistry | undefined

/** The extension's registry — the one every door asks. */
export function inFlight(): InFlightRegistry {
  if (theRegistry === undefined) theRegistry = createInFlightRegistry()
  return theRegistry
}

/** Forget the registry — for a test that wants a clean one. */
export function forgetInFlight(): void {
  theRegistry = undefined
}
