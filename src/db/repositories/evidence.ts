import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import type { PersonScope } from '@/domain/people/scope'
import { isCarriableEvidenceKind, type ReportEvidenceInput } from '@/domain/reports/evidence-content'
import type { StoredEvidence } from '@/domain/reports/records'
import { DEFAULT_EVIDENCE_ROOT } from '@/runner/evidence/evidence-store'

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
 *
 * ## The read names its person (M8-T2, D-071)
 *
 * The evidence rows have **no owner of their own** — the owner is the run's
 * — so the scope is asked of the **run** in the **same statement** that
 * reads the evidence. A join, not a second query: two queries would be two
 * answers, and the one that disagreed in the permissive direction would be a
 * leak nobody could see.
 *
 * So a person in the room cannot read another person's evidence **even by
 * naming its run**: the id is not the question, the owner is.
 *
 * ## And the words are read back (the gap in LIMITATIONS §3.3)
 *
 * The report used to **name** the evidence and the reader **opened the
 * files**. Now the report carries the artefact's own words — so the words are
 * read back here, and only for the kinds that have any: **a picture's bytes
 * are never read, and never carried**.
 *
 * The read is **synchronous**, because the report is: the report is built
 * from rows, and every other repository read is synchronous too.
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

/**
 * A run's evidence, oldest first — the scope's own rows, with the words of
 * the text artefacts read back.
 *
 * The **scope is a required argument** (M8-T2): a call that does not say
 * whose rows it wants does not compile, so a repository read that forgets it
 * is a type error rather than a leak.
 *
 * The words are read back for the **text** artefacts only. A screenshot is a
 * picture: its bytes are never read here, and the report never carries them.
 */
export function listEvidence(
  db: Db,
  runId: string,
  scope: PersonScope,
  options: { root?: string } = {},
): ReportEvidenceInput[] {
  const where = personPredicate(scope, 'r.person_id')
  const rows = db.all<EvidenceRow>(
    `SELECT e.* FROM evidence e
       JOIN test_runs r ON r.id = e.run_id
      WHERE e.run_id = ? AND ${where.sql}
      ORDER BY e.created_at, e.id`,
    [runId, ...where.params],
  )

  const root = options.root ?? evidenceStoreRoot()
  return rows.map((row) => {
    const evidence = toEvidence(row)
    const text = readArtefactText(evidence, root)
    return text === undefined ? evidence : { ...evidence, text }
  })
}

/** How many pieces of evidence a run kept. */
export function countEvidence(db: Db, runId: string): number {
  const row = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM evidence WHERE run_id = ?', [
    runId,
  ])
  return row?.count ?? 0
}

/**
 * Where the evidence store lives.
 *
 * The **same place the store itself resolves it** (`EvidenceStore.open`), so
 * a report and the store agree about where a file is. Two copies of one rule
 * are held together by a **test**, not by a comment.
 *
 * `turbopackIgnore`: the bundler's static analysis reads a path built from a
 * runtime value as "this may reach anywhere on the filesystem", and traces
 * every source file into the server build to be sure. The path is inside the
 * store's own root, which is checked again by `resolveInside`.
 */
export function evidenceStoreRoot(): string {
  return path.resolve(
    /*turbopackIgnore: true*/ path.join(process.cwd(), DEFAULT_EVIDENCE_ROOT),
  )
}

/**
 * An artefact's text, read back — or nothing at all.
 *
 * Three refusals, and each one is a reason:
 *
 * - **a kind that has no words** — a screenshot's bytes are never read;
 * - **a path that leaves the store** — the store's own rule, kept here;
 * - **a file that is not there** — the store prunes the oldest run first.
 */
function readArtefactText(evidence: StoredEvidence, root: string): string | undefined {
  if (!isCarriableEvidenceKind(evidence.type)) return undefined

  const full = resolveInside(root, evidence.relativePath)
  if (full === null) return undefined

  try {
    return readFileSync(/*turbopackIgnore: true*/ full, 'utf8')
  } catch {
    // A file that is not there is not evidence.
    return undefined
  }
}

/**
 * A path inside the store's root, or nothing.
 *
 * **The store's own rule**: the resolved path must be under the root, so a
 * name cannot walk out of the store. A test holds this to the store's own
 * resolution — the two are the same rule, and the test is what makes them
 * one.
 */
export function resolveInside(root: string, relative: string): string | null {
  const full = path.resolve(root, relative)
  const withSeparator = root.endsWith(path.sep) ? root : root + path.sep
  if (!full.startsWith(withSeparator)) return null
  return full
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
