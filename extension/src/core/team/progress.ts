/**
 * What the team is doing, and how long the person is left waiting (E7-T4).
 *
 * > *the loading process must show the user how long they will wait, and
 * > there is an animation of what each agent is working on*
 *
 * ## The estimate is an estimate, and says so
 *
 * **A run's own history is the only thing that can say how long a step
 * takes** — the durations of the steps that have already run, in this run, in
 * this project. So the estimate is **the steps left, times what the steps
 * measured so far** — and before the first step has finished **there is
 * nothing to measure**, so the answer is *"the first step has not finished,
 * so there is nothing to measure yet"*, never a made-up number.
 *
 * **The ceiling is a fact.** Each command is killed after the executor's
 * timeout, so the steps left **cannot** take longer than that, times their
 * number. That bound is not an estimate and is not presented as one.
 *
 * ## Nothing here invents a sentence
 *
 * Every word is **looked up in this module** and every number is **computed
 * from the run's own rows** — the panel renders the data and writes nothing of
 * its own.
 */

import { AGENT_STATE_PHRASES, teamActivity, type AgentActivity, type AgentRole, type AgentState } from './roles'

/**
 * The team's own words.
 *
 * **The placeholders are the pattern the house uses** — a phrase is looked up,
 * and the numbers are substituted into it (the arena's `room-copy.ts` does the
 * same). Nothing here is assembled by the panel.
 */
export const TEAM_PHRASES = {
  /** The estimate — "about" is the word that keeps it honest. */
  about: 'about {time} left',
  /** The bound — the words say *at most*, because it is a bound. */
  atMost: 'at most {time}',
  /** How many steps have not run yet. */
  stepsLeft: '{count} of {total} steps left',
  /** Nothing to measure yet. */
  nothingMeasured: 'the first step has not finished, so there is nothing to measure yet — at most {time}',
  /** The heading the panel gives the team's activity. */
  theTeam: 'The team',
  /** The heading the panel gives the time. */
  theTimeLeft: 'The time left',
} as const

/** The units a duration is written in. */
export const DURATION_UNITS = {
  millisecond: '{value} ms',
  second: '{value} s',
  minute: '{value} min',
  hour: '{value} h',
} as const

/**
 * A duration, in the words this product uses.
 *
 * **The largest unit that fits, and the remainder beside it** — so a person
 * reads "2 min 5 s" rather than "125000 ms". The units are looked up in
 * `DURATION_UNITS`, and the module composes nothing else.
 */
export function durationOf(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return DURATION_UNITS.millisecond.replace('{value}', '0')
  if (milliseconds < 1000) {
    return DURATION_UNITS.millisecond.replace('{value}', String(Math.round(milliseconds)))
  }
  const seconds = Math.floor(milliseconds / 1000)
  if (seconds < 60) {
    return DURATION_UNITS.second.replace('{value}', String(seconds))
  }
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) {
    const restSeconds = seconds % 60
    const minutesText = DURATION_UNITS.minute.replace('{value}', String(minutes))
    if (restSeconds === 0) return minutesText
    return `${minutesText} ${DURATION_UNITS.second.replace('{value}', String(restSeconds))}`
  }
  const hours = Math.floor(minutes / 60)
  const restMinutes = minutes % 60
  const hoursText = DURATION_UNITS.hour.replace('{value}', String(hours))
  if (restMinutes === 0) return hoursText
  return `${hoursText} ${DURATION_UNITS.minute.replace('{value}', String(restMinutes))}`
}

/** How long is left — what the person is told, and what it is based on. */
export type Remaining = {
  /** How many steps have not run yet. */
  readonly stepsLeft: number
  /** How many steps the plan had in all. */
  readonly stepsTotal: number
  /**
   * **The estimate** — `null` when there is nothing to measure yet.
   *
   * **It is an estimate and the phrase says so** ("about"), because it is
   * built from the steps that happened to run so far.
   */
  readonly estimateMs: number | null
  /** The bound: the timeout, times the steps left. */
  readonly ceilingMs: number
}

/**
 * How long is left.
 *
 * **The measurements are this run's own step durations** — the ones that
 * finished. A run whose first step has not finished has **nothing** to
 * measure, and the answer says that instead of guessing.
 */
export function estimateRemaining(input: {
  /** How many steps the plan had in all. */
  readonly stepsTotal: number
  /** How many steps have not run yet. */
  readonly stepsLeft: number
  /** How long each finished step took, in milliseconds. */
  readonly measuredMs: readonly number[]
  /** The executor's timeout for one command — the bound per step. */
  readonly stepTimeoutMs: number
}): Remaining {
  const measured = input.measuredMs.filter((value) => Number.isFinite(value) && value >= 0)
  const ceilingMs = Math.max(0, input.stepsLeft) * Math.max(0, input.stepTimeoutMs)

  if (measured.length === 0) {
    return {
      stepsLeft: Math.max(0, input.stepsLeft),
      stepsTotal: Math.max(0, input.stepsTotal),
      estimateMs: null,
      ceilingMs,
    }
  }

  const total = measured.reduce((sum, value) => sum + value, 0)
  const average = total / measured.length

  return {
    stepsLeft: Math.max(0, input.stepsLeft),
    stepsTotal: Math.max(0, input.stepsTotal),
    estimateMs: Math.round(average * Math.max(0, input.stepsLeft)),
    ceilingMs,
  }
}

/**
 * The time left, in words — **looked up, and the numbers substituted**.
 *
 * **The estimate and the bound are two different sentences** — "about" and
 * "at most" — because they are two different kinds of claim.
 */
export function remainingWords(remaining: Remaining): readonly { readonly label: string; readonly value: string }[] {
  const ceiling = durationOf(remaining.ceilingMs)
  const rows: { label: string; value: string }[] = [
    {
      label: TEAM_PHRASES.stepsLeft
        .replace('{count}', String(remaining.stepsLeft))
        .replace('{total}', String(remaining.stepsTotal)),
      value: TEAM_PHRASES.atMost.replace('{time}', ceiling),
    },
  ]

  if (remaining.estimateMs === null) {
    rows.push({
      label: TEAM_PHRASES.theTimeLeft,
      value: TEAM_PHRASES.nothingMeasured.replace('{time}', ceiling),
    })
    return rows
  }

  rows.push({
    label: TEAM_PHRASES.theTimeLeft,
    value: TEAM_PHRASES.about.replace('{time}', durationOf(remaining.estimateMs)),
  })
  return rows
}

/**
 * What the panel is told about the team while a run is in flight.
 *
 * **Every agent is here, always** — the ones that are waiting as much as the
 * one that is working — because a person watching a team needs to see that
 * three of them are waiting for the fourth.
 */
export type TeamProgress = {
  /** The four agents, in the order they are shown. */
  readonly agents: readonly AgentActivity[]
  /** The time left. */
  readonly remaining: Remaining
}

/**
 * The team's progress, from what the run knows.
 *
 * **The roles' names and the states' words are looked up**, and **what an
 * agent is working on is the step's own label** — so the panel renders data
 * and writes nothing of its own.
 */
export function buildTeamProgress(input: {
  /** What each agent is doing — a role may be absent (never asked). */
  readonly activity: Readonly<Partial<Record<AgentRole, { readonly state: AgentState; readonly workingOn?: string | null }>>>
  /** The time left. */
  readonly remaining: Remaining
}): TeamProgress {
  return { agents: teamActivity({ activity: input.activity }), remaining: input.remaining }
}

/**
 * The state a phrase is looked up by — **the panel never assembles one**.
 */
export function statePhrase(state: AgentState): string {
  return AGENT_STATE_PHRASES[state]
}
