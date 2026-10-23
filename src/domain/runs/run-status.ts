import { z } from 'zod'

/**
 * Test-run lifecycle.
 *
 * Spec §6 describes a controlled five-stage workflow (planning → execution →
 * exploration → verification → reporting). This module encodes that lifecycle
 * as data so the UI, the runner and the reporter cannot disagree about what
 * state a run is in.
 *
 * Deliberately framework-free: no Next.js, no Playwright, no I/O.
 */

export const RUN_STATUSES = [
  'planned',
  'running',
  'verifying',
  'reporting',
  'completed',
  'failed',
  'blocked',
  'inconclusive',
  'infra_failure',
  'cancelled',
] as const

export const RunStatusSchema = z.enum(RUN_STATUSES)
export type RunStatus = z.infer<typeof RunStatusSchema>

/** Statuses from which no further transition is possible. */
export const TERMINAL_STATUSES: readonly RunStatus[] = [
  'completed',
  'failed',
  'blocked',
  'inconclusive',
  'infra_failure',
  'cancelled',
]

/**
 * Legal transitions. Anything not listed here is refused.
 *
 * `running` reaches the terminal failure states directly because a browser
 * crash or an exhausted action budget must be recordable from any stage
 * without pretending the run finished normally.
 */
const TRANSITIONS: Readonly<Record<RunStatus, readonly RunStatus[]>> = {
  planned: ['running', 'blocked', 'cancelled'],
  running: ['verifying', 'reporting', 'blocked', 'inconclusive', 'infra_failure', 'failed', 'cancelled'],
  verifying: ['reporting', 'inconclusive', 'infra_failure', 'blocked', 'cancelled'],
  reporting: ['completed', 'failed', 'inconclusive', 'blocked', 'cancelled'],
  completed: [],
  failed: [],
  blocked: [],
  inconclusive: [],
  infra_failure: [],
  cancelled: [],
}

export function isTerminal(status: RunStatus): boolean {
  return TERMINAL_STATUSES.includes(status)
}

/** True when `to` is a legal next status for a run currently at `from`. */
export function canTransition(from: RunStatus, to: RunStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

/** Every status reachable from `from`, for UI affordances and tests. */
export function allowedTransitions(from: RunStatus): readonly RunStatus[] {
  return TRANSITIONS[from]
}

/**
 * Validates a transition and returns the next status.
 *
 * Throws rather than silently accepting: an illegal transition means the
 * orchestration layer has a bug, and quietly coercing it would corrupt the
 * run record (spec §9.11).
 */
export function transition(from: RunStatus, to: RunStatus): RunStatus {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal run transition: ${from} → ${to}`)
  }
  return to
}

export class IllegalTransitionError extends Error {
  constructor(
    readonly from: RunStatus,
    readonly to: RunStatus,
  ) {
    super(`Illegal run transition: ${from} → ${to}`)
    this.name = 'IllegalTransitionError'
  }
}