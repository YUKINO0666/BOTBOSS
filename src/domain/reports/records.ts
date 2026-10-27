/**
 * The records, as they are stored.
 *
 * Spec §7 lists the data model — Mission, TestRun, TestStep, Evidence,
 * BugReport — and this module is what those look like once they are **rows**.
 * It is pure: no SQLite, no I/O, no framework. The repositories in
 * `src/db/repositories/` read and write these; the report builder reads them
 * and says what a run found.
 *
 * ## Why the stored shape is not the domain shape
 *
 * A row is flat: a column is a string, a number or nothing at all. The
 * domain's shapes are richer — a `TestStep` in the domain knows the action it
 * ran, while a row knows the action's **type** and a **sanitised** account of
 * its input. So the row is deliberately the smaller thing: it is what may be
 * written down and read back later, and it never carries a credential.
 *
 * The fields `status`, `kind`, `strength` and friends are plain strings
 * rather than unions on purpose: a row may hold a value this version of the
 * code does not know, and a reader that refused to show it would be a reader
 * that hides history. The report builder is where those strings are judged.
 */

/** A mission, as it is stored. */
export type StoredMission = {
  id: string
  title: string
  description: string
  objective: string
  targetType: string
  difficulty: string
  createdAt: number
}

/** A run, as it is stored. */
export type StoredRun = {
  id: string
  /** Absent when the plan was refused before it named a mission. */
  missionId?: string
  targetUrl: string
  /** Where the run got to: `verifying`, `inconclusive`, `infra_failure`, … */
  status: string
  startedAt: number
  completedAt?: number
  actionCount: number
  /** One sentence a reader can quote: what the run found. */
  resultSummary: string
  /** `scripted` or `llm` — rule 8: a run says where its plan came from. */
  plannerMode: string
  stopReason: string
  stopDetail: string
  maxActions: number
  elapsedMs: number
  /** Who approved the plan. A name, never a credential. */
  confirmedBy?: string
}

/** A step, as it is stored. */
export type StoredStep = {
  id: string
  runId: string
  /** The step's place in the plan, counted from 1. */
  sequence: number
  /** Which agent ran it. */
  agentRole: string
  actionType: string
  /**
   * The action, as it may be written down.
   *
   * A step that typed something keeps a **length and a digest** of it, never
   * the text (D-036). The shape is the action's own, with the typed text
   * replaced.
   */
  sanitizedActionInput: string
  status: string
  /** What the step was for, when the plan said so. */
  expectedOutcome?: string
  /** What the step brought back — the target's own words. */
  actualOutcome?: string
  errorMessage?: string
  durationMs?: number
}

/** A check, as it is stored. */
export type StoredCheck = {
  id: string
  runId: string
  /** The check's place in the plan's list of checks, counted from 1. */
  index: number
  /** Which kind of check it was. */
  kind: string
  /** `rule` or `value` — whether a failure means the target contradicts itself. */
  strength: string
  /** `pass`, `fail` or `inconclusive`. */
  verdict: string
  /** What the check found, in words a report can quote. */
  reason: string
  /** How many observations the verdict was drawn from. */
  evidenceCount: number
}

/** A piece of evidence, as it is stored. */
export type StoredEvidence = {
  id: string
  runId: string
  /** Which step the evidence belongs to, when it belongs to one. */
  stepId?: string
  type: string
  /** Where the file is, relative to the evidence store's root. */
  relativePath: string
  description: string
  createdAt: number
}

/** A bug report, as it is stored (spec §7). */
export type StoredBugReport = {
  id: string
  runId: string
  title: string
  description: string
  /** `low`, `medium`, `high` or `critical`. */
  severity: string
  /** How sure the verdict is, from 0 to 1. */
  confidence: number
  /** `unverified`, `needs_review`, `verified`, `rejected` or `blocked`. */
  verificationStatus: string
  /** The steps a reader can follow, one per line. */
  reproductionSteps: readonly string[]
  expectedBehavior: string
  actualBehavior: string
  /** The evidence this report leans on. */
  evidenceIds: readonly string[]
  createdAt: number
}
