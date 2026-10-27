/**
 * Finding the **proof** of a card.
 *
 * A card is a failed check. To mark it confirmed, a person needs a **second
 * run** of the same check, from a clean shop, that failed again. That second
 * run is the *proof*, and this module is where the arena finds it among the
 * rows.
 *
 * ## Why the proof is not simply "the next run"
 *
 * The hunt is a chain: every wave names the wave it follows, and a
 * re-verification names the run whose finding it is proving. So a run's
 * `parentRunId` alone does not say which kind of follower it is — a wave and a
 * proof both point back at a run.
 *
 * The proof is told apart by **its shape**, and the shape is a fact about the
 * plan rather than about the rows:
 *
 * - A re-verification runs the **prefix** of the original plan that reaches
 *   the check, and it carries **that check alone** (`replanForCheck`). So a
 *   proof's budget is the length of that prefix — a number the catalogue can
 *   compute again — and it makes exactly one check.
 * - Its check is the **same kind** as the one being proved, because it *is*
 *   that check, run again.
 *
 * So the proof of a card is the child run whose budget equals the prefix's
 * length and whose single check is of the card's kind. Two checks that share a
 * kind *and* a step would produce the same prefix, so a proof of one is a
 * proof of the other — and the ambiguity is harmless, because the evidence is
 * the same evidence.
 *
 * ## The latest proof is the one that counts
 *
 * A player may prove a card more than once. The **latest** proof is the one
 * that says what is true now: a finding that reproduced once and then did not
 * reproduce is not a finding this arena may confirm, and the second proof is
 * the word on it.
 *
 * Pure: rows in, a proof out.
 */

/** A run, as the proof search sees it. */
export type ProofRun = {
  /** The run's own name. */
  id: string
  /** The run this one follows. */
  parentRunId?: string
  /** The probe the run used. */
  leadId?: string
  /** How many actions the run was allowed — the length of its plan. */
  maxActions: number
  /** When the run started. */
  startedAt: number
  /** Who approved the run's plan. */
  confirmedBy?: string
}

/** A check, as the proof search sees it. */
export type ProofCheck = {
  /** The run that made the check. */
  runId: string
  /** What kind of check it was. */
  kind: string
  /** What came of it. */
  verdict: string
}

/** The proof of a card. */
export type Proof = {
  /** The run that proved it. */
  runId: string
  /** What the proof found — `fail` when it reproduced. */
  verdict: string
  /** Who approved the proof's plan. */
  confirmedBy?: string
}

/**
 * The proof of a card, when there is one.
 *
 * `expectedSteps` is the length of the plan's prefix that reaches the card's
 * check, and `expectedKind` is that check's kind — both computed by the
 * caller from the catalogue, because the arena rebuilds the plan rather than
 * keeping it (D-036: the text a plan types is never written down).
 */
export function findProof(input: {
  /** The run whose finding is being proved. */
  runId: string
  /** How many actions the proof's plan must have had. */
  expectedSteps: number
  /** What kind of check the proof must have made. */
  expectedKind: string
  /** The campaign's runs. */
  runs: readonly ProofRun[]
  /** The campaign's checks. */
  checks: readonly ProofCheck[]
}): Proof | undefined {
  const candidates = input.runs
    .filter((run) => run.parentRunId === input.runId && run.maxActions === input.expectedSteps)
    .sort((a, b) => b.startedAt - a.startedAt)

  for (const candidate of candidates) {
    const own = input.checks.filter((check) => check.runId === candidate.id)
    // A proof carries the one check it is about, and nothing else.
    if (own.length !== 1) continue
    const check = own[0]
    if (check === undefined) continue
    if (check.kind !== input.expectedKind) continue

    return {
      runId: candidate.id,
      verdict: check.verdict,
      ...(candidate.confirmedBy === undefined ? {} : { confirmedBy: candidate.confirmedBy }),
    }
  }

  return undefined
}
