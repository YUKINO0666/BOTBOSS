/**
 * When the second agent may start.
 *
 * M7-T2 is *"the team's two runs, in order"*, and the order is not a
 * convention — it is the reason the team is two runs and not two processes
 * (D-061). The demo store is **one world per visitor** now (D-079): a run
 * that stands in the same world as another reads that other's writes — the
 * Chaos Tester's basket would hold the Explorer's items, and the price the
 * Explorer saw would be a price the Chaos Tester had moved. That manufactures
 * false negatives out of a shared fixture, and a false negative in a test
 * arena is a defect report about nothing.
 *
 * **The order is what keeps one world to one run at a time.** The team's own
 * follow-up **inherits its parent's world** (D-079 §7) — the Chaos Tester is
 * meant to walk into the shop the Explorer left — so the Explorer has to be
 * finished before the Chaos Tester steps in. Two runs in one world at the
 * same time would read each other's writes; two runs in two worlds would not,
 * but the team's rule is the stricter one, and it is the rule the PM signed
 * off (D-061, M7).
 *
 * So the second run waits for the first, and this module says when it may go.
 *
 * ## Three facts, three refusals, in a fixed order
 *
 * The order matters, because the reason a reader sees is the reason they can
 * act on:
 *
 * 1. **The parent must be known.** A suggestion follows a run, and it was
 *    judged against the actions that run had left. If the server no longer
 *    remembers the run, that number is gone — and a bound nobody can count is
 *    not a bound. So the run is refused: `PARENT_UNKNOWN`.
 * 2. **The parent must have finished.** This is the order the team runs in.
 *    A suggestion whose run is still going is refused: `PARENT_RUNNING`.
 * 3. **Nobody else may be in the shop.** A run that is in the shop right now —
 *    on this mission, whatever it is — is the other half of the same rule: the
 *    team works one world at a time. So it is refused: `A_RUN_IS_IN_FLIGHT`.
 *
 * ## Why this is a pure function
 *
 * The facts come from the server (the run record, the live-run registry) and
 * this module only judges them. So the policy can be read without a browser,
 * and — more to the point — it can be **broken on purpose** and shown to go
 * red (rule 9, D-047). A guard that cannot fail is not a guard.
 */

/** Why the second run may not start yet. */
export type TeamOrderRefusalCode =
  /** The run the suggestion follows is not on the server any more. */
  | 'PARENT_UNKNOWN'
  /** The run the suggestion follows has not finished. */
  | 'PARENT_RUNNING'
  /** Another run is in the shop right now. */
  | 'A_RUN_IS_IN_FLIGHT'

/** What the server knows about the order. */
export type TeamOrderFacts = {
  /** The run the suggestion follows. */
  parentRunId: string
  /** Whether the server still remembers that run. */
  parentKnown: boolean
  /** Whether that run is still going. */
  parentRunning: boolean
  /** Whether another run is in the shop on this mission right now. */
  anotherInFlight: boolean
}

/** What came of the judgement. */
export type TeamOrderVerdict =
  | { ok: true }
  | { ok: false; code: TeamOrderRefusalCode; reason: string }

/**
 * Say whether the shop is free for a run.
 *
 * The same rule the team's order ends on, on its own: **one world, one run at
 * a time.** Any run may ask — the first agent, a follow-up, a second plan a
 * person starts by hand — and the answer is the same, because a follow-up
 * stands in the **same world** as the run it follows (D-079), so two runs in
 * one world would read each other's writes.
 */
export function judgeShopFree(facts: { anotherInFlight: boolean }): {
  ok: true
} | { ok: false; code: 'A_RUN_IS_IN_FLIGHT'; reason: string } {
  if (facts.anotherInFlight) {
    return {
      ok: false,
      code: 'A_RUN_IS_IN_FLIGHT',
      reason:
        'another run is in the shop right now, and the team works one world at a time — a follow-up stands in the same world as the run it follows, so the second waits for the first to finish',
    }
  }

  return { ok: true }
}

/**
 * Say whether the second run may start.
 *
 * The refusals are in a fixed order, and each one names the thing that is
 * wrong — so the person reading it knows what to do next.
 */
export function judgeTeamOrder(facts: TeamOrderFacts): TeamOrderVerdict {
  if (!facts.parentKnown) {
    return {
      ok: false,
      code: 'PARENT_UNKNOWN',
      reason:
        'the run this suggestion follows is not on the server any more, so the actions it had left cannot be counted — and a bound nobody can count is not a bound',
    }
  }

  if (facts.parentRunning) {
    return {
      ok: false,
      code: 'PARENT_RUNNING',
      reason:
        'the run this suggestion follows is still going, and the team runs one after the other — the follow-up stands in the same world, so two runs in one world would read each other’s writes',
    }
  }

  const shop = judgeShopFree({ anotherInFlight: facts.anotherInFlight })
  if (!shop.ok) {
    return { ok: false, code: shop.code, reason: shop.reason }
  }

  return { ok: true }
}
