/**
 * Comparing two verdicts on the same check.
 *
 * The re-verify asks the arena to prove a failed check **again**, from a
 * clean shop. The answer is not "it failed" or "it passed" — it is **the two
 * verdicts, side by side**:
 *
 * - failed then failed → **reproduced**. The shop did it twice, from a clean
 *   shop each time, so the finding stands.
 * - failed then passed → **not reproduced**. The shop did not do it the
 *   second time, and a finding that cannot be repeated is not a finding yet.
 * - failed then inconclusive → **still inconclusive**. The second run could
 *   not judge the check either, and "we do not know" is not "it did not
 *   happen".
 *
 * The third case is the one that is easy to get wrong. A run that was
 * **blocked**, or whose browser fell over, or whose page never loaded, says
 * nothing about the shop — and treating that as "not reproduced" would throw
 * away a finding because the machinery broke, which is exactly what the
 * project's classification rules exist to prevent (D-037, D-041).
 *
 * Pure: two verdicts in, one answer out.
 */

/** How the second run came to. */
export type ReverifyStatus = 'reproduced' | 'not_reproduced' | 'inconclusive'

/** What the comparison came to. */
export type ReverifyComparison = {
  /** The answer. */
  status: ReverifyStatus
  /** The answer, in words a player can read. */
  reason: string
  /** The verdict the first run came to. */
  before: string
  /** The verdict the second run came to. */
  after: string
}

/**
 * Compare the first run's verdict with the second's.
 *
 * The first verdict is expected to be `fail` — a card is only made for a
 * failed check — but the function does not assume it: a first verdict that
 * was not a failure cannot be reproduced by a failure, and it says so.
 */
export function compareVerdicts(before: string, after: string): ReverifyComparison {
  if (before !== 'fail') {
    return {
      status: 'inconclusive',
      reason: `the first run did not fail this check — it came out "${before}" — so there is nothing to prove again`,
      before,
      after,
    }
  }

  if (after === 'fail') {
    return {
      status: 'reproduced',
      reason: 'the check failed again, from a clean shop — the shop did it twice',
      before,
      after,
    }
  }

  if (after === 'pass') {
    return {
      status: 'not_reproduced',
      reason: 'the check passed this time, from a clean shop — what the first run saw did not happen again',
      before,
      after,
    }
  }

  return {
    status: 'inconclusive',
    reason: 'the check could not be judged this time either — nothing was established, either way',
    before,
    after,
  }
}
