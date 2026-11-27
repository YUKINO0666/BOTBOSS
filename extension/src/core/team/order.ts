/**
 * The team's order (E7-T3).
 *
 * **One agent at a time, and one run of a project at a time.**
 *
 * The Chaos Tester works over the Explorer's evidence, so it may only start
 * when the Explorer's run has finished — and two runs of the same project at
 * once fight over the same working tree. The rehearsal found that the hard
 * way: two runs pressed the same button and **two runs then fought over the
 * same ports** (the panel bridge's own comment says so).
 *
 * ## The judgement is pure
 *
 * The facts come from the records and from the live registry; this module
 * only judges them. So the rule can be read without an editor, and — more to
 * the point — it can be **broken on purpose** and shown to go red (rule 9,
 * D-047). A guard that cannot fail is not a guard.
 */

/** Why a second agent may not start yet. */
export type TeamOrderRefusalCode =
  /** The run this agent's work follows is not in the records any more. */
  | 'PARENT_UNKNOWN'
  /** The run this agent's work follows has not finished. */
  | 'PARENT_RUNNING'
  /** Another run of this project is in flight right now. */
  | 'A_RUN_IS_IN_FLIGHT'

/** What the records know about the order. */
export type TeamOrderFacts = {
  /** The run this agent's work follows — `null` when it starts a team. */
  readonly parentRunId: string | null
  /** Whether the records still remember that run. */
  readonly parentKnown: boolean
  /** Whether that run is still going. */
  readonly parentRunning: boolean
  /** Whether another run of this project is in flight right now. */
  readonly anotherInFlight: boolean
}

/** What came of the judgement. */
export type TeamOrderVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: TeamOrderRefusalCode; readonly reason: string }

/**
 * Say whether the second agent may start.
 *
 * **The refusals are in a fixed order**, and each one names the thing that is
 * wrong — so the person reading it knows what to do next.
 */
export function judgeTeamOrder(facts: TeamOrderFacts): TeamOrderVerdict {
  if (facts.parentRunId !== null && !facts.parentKnown) {
    return {
      ok: false,
      code: 'PARENT_UNKNOWN',
      reason:
        'the run this agent follows is not in the records any more, so what it found cannot be read — and a second agent with nothing to work from is a second agent that guesses',
    }
  }

  if (facts.parentRunning) {
    return {
      ok: false,
      code: 'PARENT_RUNNING',
      reason:
        'the run this agent follows is still going, and the team works one after the other — the second agent would read a working tree that is still changing',
    }
  }

  if (facts.anotherInFlight) {
    return {
      ok: false,
      code: 'A_RUN_IS_IN_FLIGHT',
      reason:
        'another run of this project is in flight right now, and two runs of one project fight over the same working tree — so the second waits for the first to finish',
    }
  }

  return { ok: true }
}
