import type { Db } from '@/db/database'
import type { StoredCheck } from '@/domain/reports/records'

/**
 * The repository for the checks a run made (migration v2).
 *
 * The checks are **the words of the finding**: a check's `reason` says what
 * the run saw, in the target's own words, and that reason is what the report
 * quotes. So the checks are stored as rows of their own rather than as a
 * blob inside the run — the report is built from them, and a blob would have
 * to be unpacked to be read.
 *
 * The `strength` column is the rule/value distinction (D-041, D-045): a
 * **rule** is a relation between the target's own facts, and a **value**
 * compares what was read with something the plan wrote down. The report has
 * to carry that difference to the reader in words, so it is stored rather than
 * recomputed.
 */

/** Write a run's checks. */
export function saveChecks(db: Db, checks: readonly StoredCheck[]): void {
  for (const check of checks) {
    db.run(
      `INSERT INTO verification_checks (
         id, run_id, check_index, kind, strength, verdict, reason, evidence_count, says
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         check_index = excluded.check_index,
         kind = excluded.kind,
         strength = excluded.strength,
         verdict = excluded.verdict,
         reason = excluded.reason,
         evidence_count = excluded.evidence_count,
         says = excluded.says`,
      [
        check.id,
        check.runId,
        check.index,
        check.kind,
        check.strength,
        check.verdict,
        check.reason,
        check.evidenceCount,
        check.says ?? null,
      ],
    )
  }
}

/** A run's checks, in the order the plan declared them. */
export function listChecks(db: Db, runId: string): StoredCheck[] {
  return db
    .all<CheckRow>(
      'SELECT * FROM verification_checks WHERE run_id = ? ORDER BY check_index, id',
      [runId],
    )
    .map(toCheck)
}

/** The checks that failed, in the order the plan declared them. */
export function listFailedChecks(db: Db, runId: string): StoredCheck[] {
  return listChecks(db, runId).filter((check) => check.verdict === 'fail')
}

type CheckRow = {
  id: string
  run_id: string
  check_index: number
  kind: string
  strength: string
  verdict: string
  reason: string
  evidence_count: number
  says: string | null
}

function toCheck(row: CheckRow): StoredCheck {
  return {
    id: row.id,
    runId: row.run_id,
    index: row.check_index,
    kind: row.kind,
    strength: row.strength,
    verdict: row.verdict,
    reason: row.reason,
    evidenceCount: row.evidence_count,
    ...(row.says === null ? {} : { says: row.says }),
  }
}
