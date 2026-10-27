import type { Db } from '@/db/database'
import type { StoredEvidence } from '@/domain/reports/records'

/**
 * The Evidence repository (spec §7).
 *
 * The evidence itself — the screenshot, the action log — stays in the
 * **evidence store** on disk, under its quota (D-036). What the database
 * holds is the **index**: where each artefact is, what it is, and which step
 * it belongs to. The report quotes the index, and the reader follows the path
 * into the store.
 *
 * The path is stored **relative to the store's root**, never absolute: an
 * absolute path would name a machine, and the store's own rule is that every
 * path it hands out is inside its root (D-036).
 */

/** Write a run's evidence index. */
export function saveEvidence(db: Db, evidence: readonly StoredEvidence[]): void {
  for (const item of evidence) {
    db.run(
      `INSERT INTO evidence (
         id, run_id, step_id, type, relative_path, description, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         step_id = excluded.step_id,
         type = excluded.type,
         relative_path = excluded.relative_path,
         description = excluded.description,
         created_at = excluded.created_at`,
      [
        item.id,
        item.runId,
        item.stepId ?? null,
        item.type,
        item.relativePath,
        item.description,
        item.createdAt,
      ],
    )
  }
}

/** A run's evidence, oldest first. */
export function listEvidence(db: Db, runId: string): StoredEvidence[] {
  return db
    .all<EvidenceRow>(
      'SELECT * FROM evidence WHERE run_id = ? ORDER BY created_at, id',
      [runId],
    )
    .map(toEvidence)
}

/** How many pieces of evidence a run kept. */
export function countEvidence(db: Db, runId: string): number {
  const row = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM evidence WHERE run_id = ?', [
    runId,
  ])
  return row?.count ?? 0
}

type EvidenceRow = {
  id: string
  run_id: string
  step_id: string | null
  type: string
  relative_path: string
  description: string
  created_at: number
}

function toEvidence(row: EvidenceRow): StoredEvidence {
  return {
    id: row.id,
    runId: row.run_id,
    ...(row.step_id === null ? {} : { stepId: row.step_id }),
    type: row.type,
    relativePath: row.relative_path,
    description: row.description,
    createdAt: row.created_at,
  }
}
