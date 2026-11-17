import type { DiffSummary } from '../git/diff-reader'
import type { ImpactAnalysis } from '../impact/radius'

/**
 * The change reader — the seam the model path reads the change through.
 *
 * ## Why this is a file of its own
 *
 * **The seam is not the maker.** `model-planner.ts` is a plan-maker, and the
 * lint rule `extension/one-plan-maker` says that only the planner factory may
 * import one — because a second place that builds a plan is a second place a
 * fallback could hide (E3-T7, rule 8).
 *
 * But the **type** of the seam is needed by the factory, by the journey and
 * by the headless — and those are not plan-makers. So the shape lives here,
 * and the rule can be about the *maker* rather than about a file that also
 * happened to hold a type.
 *
 * **It is a type, not an implementation.** The reader is the caller's: a
 * test hands the planner a change it wrote, and the planner never learns
 * where the change came from.
 */

/** How the change is read. */
export type ChangeReader = () => Promise<{
  readonly diff: DiffSummary
  readonly impact: ImpactAnalysis
}>
