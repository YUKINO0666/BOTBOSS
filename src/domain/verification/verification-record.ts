import type { PlanCheck } from '@/domain/verification/checks'
import type { ResultClassification } from '@/domain/verification/result-classification'
import type { VerificationReport } from '@/domain/verification/verifier'

/**
 * The verification report, as it is written down.
 *
 * The report is the run's **conclusion**: what the checks found, how strong a
 * finding it is, and why. It is the thing the reporting stage reads, so it is
 * written down like everything else the run keeps (D-036).
 *
 * One thing is held back from it, and the reason is the same one the action
 * log holds back the text a plan typed: **a check may name a secret on
 * purpose.** A check of the shape *"the page must not contain the password I
 * just typed"* carries that password in its expectation, so the record keeps
 * the check's **kind**, its **steps** and its **verdict** — and not the
 * expectation itself. The reasons are kept whole, because a reason quotes the
 * *target's* words, and the target's words are the evidence.
 *
 * Pure: it reads a report and writes nothing.
 */

/** One check, as it is written down. */
export type LoggedVerificationCheck = {
  /** The check's index in the plan's list of checks. */
  index: number
  /** Which kind of check it was. */
  kind: PlanCheck['kind']
  /** Whether a failure of this check is a rule or a value. */
  strength: 'rule' | 'value'
  /** What the check found. */
  verdict: 'pass' | 'fail' | 'inconclusive'
  /** What the check found, in words a report can quote. */
  reason: string
  /** How many observations the verdict was drawn from. */
  evidenceCount: number
}

/** The verification report, as it is written down. */
export type VerificationRecord = {
  /** What the run found. */
  outcome: 'no_finding' | 'finding' | 'inconclusive'
  /** The classification, when there is one. */
  classification?: ResultClassification
  /** One sentence a report can quote. */
  summary: string
  /** One entry per check, in the order the plan declared them. */
  checks: readonly LoggedVerificationCheck[]
}

/**
 * Describe a verification report for the record.
 *
 * The check's own expectation is dropped and its kind kept, so the record
 * says what was checked without saying what the plan expected — which is the
 * one part of a check that may be a secret.
 */
export function buildVerificationRecord(report: VerificationReport): VerificationRecord {
  return {
    outcome: report.outcome,
    ...(report.classification === undefined ? {} : { classification: report.classification }),
    summary: report.summary,
    checks: report.checks.map((check) => ({
      index: check.index,
      kind: check.check.kind,
      strength: check.strength,
      verdict: check.verdict.verdict,
      reason: check.verdict.reason,
      evidenceCount: check.evidenceCount,
    })),
  }
}

/** The record, as text. */
export function formatVerificationRecord(record: VerificationRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
