import type { StoredHypothesis } from '../../store/records'

import type { RiskHypothesis } from '../planning/model-hypothesis-schema'

/**
 * The rows a set of risk hypotheses becomes (E3-T3).
 *
 * > **The report is a function of the stored rows** — and a hypothesis the
 * > report read from anywhere else would be a hypothesis the database does
 * > not hold.
 *
 * ## Why this is a module of its own
 *
 * **There is exactly one place where a hypothesis becomes a row.** The
 * mapping is small, but a mapping written twice is a mapping that can differ
 * — and the difference would show up as a report that says something the
 * database does not hold.
 *
 * **Nothing is invented here.** The rank, the reason, the evidence reference,
 * the unknowns and the step are the model's own; the id is the run's own id
 * with the rank on the end; and **`radius_measured` is the fact the model
 * planner measured** — carried through, never recomputed.
 */
export function hypothesisRows(
  runId: string,
  hypotheses: readonly RiskHypothesis[],
): StoredHypothesis[] {
  return hypotheses.map((hypothesis) => ({
    id: `${runId}-hypothesis-${hypothesis.rank}`,
    runId,
    rank: hypothesis.rank,
    reason: hypothesis.reason,
    evidencePath: hypothesis.evidencePath,
    ...(hypothesis.evidenceSymbol === undefined
      ? {}
      : { evidenceSymbol: hypothesis.evidenceSymbol }),
    unknowns: hypothesis.unknowns,
    ...(hypothesis.addressesStepId === undefined
      ? {}
      : { addressesStep: hypothesis.addressesStepId }),
    radiusMeasured: hypothesis.radiusMeasured,
  }))
}
