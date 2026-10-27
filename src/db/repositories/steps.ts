import type { Db } from '@/db/database'
import type { StoredStep } from '@/domain/reports/records'

/**
 * The TestStep repository (spec §7).
 *
 * The steps are the **reproduction steps** of the report — so they are
 * written down as they happened, in order, and never re-ordered afterwards.
 * A report whose steps were sorted would be a report nobody could follow.
 *
 * The input a step ran is stored **sanitised**: a step that typed something
 * keeps a length and a digest of it rather than the text (D-036). The
 * sanitising happens before the row is written, in the code that builds the
 * row — this repository does not decide what may be kept, it only writes what
 * it is given.
 */

/** Write a run's steps. */
export function saveSteps(db: Db, steps: readonly StoredStep[]): void {
  for (const step of steps) {
    db.run(
      `INSERT INTO test_steps (
         id, run_id, sequence, agent_role, action_type, sanitized_action_input,
         status, expected_outcome, actual_outcome, error_message, duration_ms
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         sequence = excluded.sequence,
         agent_role = excluded.agent_role,
         action_type = excluded.action_type,
         sanitized_action_input = excluded.sanitized_action_input,
         status = excluded.status,
         expected_outcome = excluded.expected_outcome,
         actual_outcome = excluded.actual_outcome,
         error_message = excluded.error_message,
         duration_ms = excluded.duration_ms`,
      [
        step.id,
        step.runId,
        step.sequence,
        step.agentRole,
        step.actionType,
        step.sanitizedActionInput,
        step.status,
        step.expectedOutcome ?? null,
        step.actualOutcome ?? null,
        step.errorMessage ?? null,
        step.durationMs ?? null,
      ],
    )
  }
}

/** A run's steps, in the order they were performed. */
export function listSteps(db: Db, runId: string): StoredStep[] {
  return db
    .all<StepRow>(
      'SELECT * FROM test_steps WHERE run_id = ? ORDER BY sequence, id',
      [runId],
    )
    .map(toStep)
}

/** How many steps a run performed. */
export function countSteps(db: Db, runId: string): number {
  const row = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM test_steps WHERE run_id = ?', [
    runId,
  ])
  return row?.count ?? 0
}

type StepRow = {
  id: string
  run_id: string
  sequence: number
  agent_role: string
  action_type: string
  sanitized_action_input: string
  status: string
  expected_outcome: string | null
  actual_outcome: string | null
  error_message: string | null
  duration_ms: number | null
}

function toStep(row: StepRow): StoredStep {
  return {
    id: row.id,
    runId: row.run_id,
    sequence: row.sequence,
    agentRole: row.agent_role,
    actionType: row.action_type,
    sanitizedActionInput: row.sanitized_action_input,
    status: row.status,
    ...(row.expected_outcome === null ? {} : { expectedOutcome: row.expected_outcome }),
    ...(row.actual_outcome === null ? {} : { actualOutcome: row.actual_outcome }),
    ...(row.error_message === null ? {} : { errorMessage: row.error_message }),
    ...(row.duration_ms === null ? {} : { durationMs: row.duration_ms }),
  }
}
