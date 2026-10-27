import type { Db } from '@/db/database'
import type { StoredBugReport } from '@/domain/reports/records'

/**
 * The BugReport repository (spec §7).
 *
 * **A run that found nothing gets no report row.** The vocabulary of spec §6
 * stage 5 is a vocabulary of *failures* — a confirmed failure, a suspected
 * defect, an infrastructure failure, a blocked test, an inconclusive result —
 * and a clean run has none of them. So the report is written when there is a
 * finding, and the run's own row says "no finding" when there is not.
 *
 * The two lists — `reproduction_steps` and `evidence_ids` — are stored as
 * JSON text, because they are lists of strings and the schema of spec §7
 * calls them single fields. They are read back as lists and written as lists;
 * a reader that got something else is a reader that would show a report
 * saying "undefined".
 */

/** Write a bug report. */
export function saveBugReport(db: Db, report: StoredBugReport): void {
  db.run(
    `INSERT INTO bug_reports (
       id, run_id, title, description, severity, confidence, verification_status,
       reproduction_steps, expected_behavior, actual_behavior, evidence_ids, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       description = excluded.description,
       severity = excluded.severity,
       confidence = excluded.confidence,
       verification_status = excluded.verification_status,
       reproduction_steps = excluded.reproduction_steps,
       expected_behavior = excluded.expected_behavior,
       actual_behavior = excluded.actual_behavior,
       evidence_ids = excluded.evidence_ids,
       created_at = excluded.created_at`,
    [
      report.id,
      report.runId,
      report.title,
      report.description,
      report.severity,
      report.confidence,
      report.verificationStatus,
      JSON.stringify(report.reproductionSteps),
      report.expectedBehavior,
      report.actualBehavior,
      JSON.stringify(report.evidenceIds),
      report.createdAt,
    ],
  )
}

/** The report for a run, when there is one. */
export function findBugReport(db: Db, runId: string): StoredBugReport | undefined {
  const row = db.get<ReportRow>(
    'SELECT * FROM bug_reports WHERE run_id = ? ORDER BY created_at DESC LIMIT 1',
    [runId],
  )
  return row === undefined ? undefined : toReport(row)
}

/** Every report, newest first. */
export function listBugReports(db: Db, limit = 50): StoredBugReport[] {
  return db
    .all<ReportRow>('SELECT * FROM bug_reports ORDER BY created_at DESC, id DESC LIMIT ?', [limit])
    .map(toReport)
}

/** How many reports are stored. */
export function countBugReports(db: Db): number {
  const row = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM bug_reports')
  return row?.count ?? 0
}

type ReportRow = {
  id: string
  run_id: string
  title: string
  description: string
  severity: string
  confidence: number
  verification_status: string
  reproduction_steps: string
  expected_behavior: string
  actual_behavior: string
  evidence_ids: string
  created_at: number
}

function toReport(row: ReportRow): StoredBugReport {
  return {
    id: row.id,
    runId: row.run_id,
    title: row.title,
    description: row.description,
    severity: row.severity,
    confidence: row.confidence,
    verificationStatus: row.verification_status,
    reproductionSteps: readList(row.reproduction_steps),
    expectedBehavior: row.expected_behavior,
    actualBehavior: row.actual_behavior,
    evidenceIds: readList(row.evidence_ids),
    createdAt: row.created_at,
  }
}

/**
 * Read a list back.
 *
 * A row that holds something else is read as an empty list rather than as a
 * crash: a report whose step list cannot be read is still a report, and a
 * report is more useful than an error page.
 */
function readList(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}
