import { z } from 'zod'

/**
 * How a test result is classified.
 *
 * Spec §6 stage 5 is explicit: "A failed browser action is not automatically
 * a product bug." This module is the single place where that distinction is
 * encoded, so a crash can never be reported as a confirmed defect.
 *
 * Deliberately framework-free.
 */

export const RESULT_CLASSIFICATIONS = [
  'confirmed_failure',
  'suspected_defect',
  'infrastructure_failure',
  'blocked',
  'inconclusive',
] as const

export const ResultClassificationSchema = z.enum(RESULT_CLASSIFICATIONS)
export type ResultClassification = z.infer<typeof ResultClassificationSchema>

/**
 * Classifications that may be presented to the user as a confirmed bug.
 *
 * Only `confirmed_failure` qualifies. `suspected_defect` must always be shown
 * as needing verification (spec §5.F: "Never label an issue as confirmed when
 * evidence is insufficient").
 */
const CONFIRMED: readonly ResultClassification[] = ['confirmed_failure']

export function isConfirmed(classification: ResultClassification): boolean {
  return CONFIRMED.includes(classification)
}

/**
 * Minimum confidence before an issue may be labelled confirmed.
 * Below this the result is downgraded to a suspected defect.
 */
export const CONFIDENCE_THRESHOLD_FOR_CONFIRMED = 0.8

/**
 * The confidence a failed **rule** carries.
 *
 * A rule is a relation between the target's own facts, so a failure of one
 * means the target contradicts itself: the evidence is the target's own, and
 * nothing outside the target can make it false. The confidence is complete.
 */
export const RULE_CONFIDENCE = 1

/**
 * The confidence a failed **value** carries.
 *
 * A value compares what was read with something the plan wrote down, and the
 * plan may be wrong. So the confidence sits deliberately **under** the bar for
 * `confirmed_failure`: the finding needs a person, and the person is the
 * reviewer (spec §5.F: never label an issue as confirmed when the evidence is
 * insufficient).
 */
export const VALUE_CONFIDENCE = CONFIDENCE_THRESHOLD_FOR_CONFIRMED - 0.01

/**
 * How a finding stands with the human reviewer.
 *
 * `blocked` is included because a blocked test is a distinct outcome from an
 * unverified one (spec §6.5): nobody looked at it, rather than looking and
 * not being sure.
 */
export const VerificationStatusSchema = z.enum([
  'unverified',
  'needs_review',
  'verified',
  'rejected',
  'blocked',
])
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>

export const SeveritySchema = z.enum(['low', 'medium', 'high', 'critical'])
export type Severity = z.infer<typeof SeveritySchema>

/**
 * There is no failure to classify.
 *
 * The vocabulary of §6 stage 5 is a vocabulary of **failures**: a confirmed
 * failure, a suspected defect, a test infrastructure failure, a blocked test,
 * an inconclusive result. A run whose assertions all passed has none of those
 * — it is not a confirmed failure, and calling it one would report a bug that
 * was never found (spec §9 rule 3: never fabricate test results).
 *
 * So the function refuses rather than guessing. A caller that has nothing to
 * classify says so with its own shape — the verification report answers
 * "no finding" — rather than borrowing a word that means something else.
 */
export class NoFailureToClassifyError extends Error {
  constructor() {
    super('a run whose assertions passed has no failure to classify')
    this.name = 'NoFailureToClassifyError'
  }
}

/**
 * Decides the classification for a test outcome.
 *
 * `crashed` means the browser or the automation itself failed. That is never
 * a product defect, regardless of how the run appeared to be going.
 *
 * A run whose assertions passed is refused: there is no failure to classify,
 * and the vocabulary has no word for "everything was fine" (see
 * `NoFailureToClassifyError`).
 */
export function classifyOutcome(input: {
  assertionsPassed: boolean
  evidenceCount: number
  confidence: number
  crashed: boolean
  blocked: boolean
}): ResultClassification {
  if (input.blocked) return 'blocked'
  if (input.crashed) return 'infrastructure_failure'
  if (input.assertionsPassed) throw new NoFailureToClassifyError()
  // A failure with no evidence cannot be presented as confirmed.
  if (input.evidenceCount === 0) return 'inconclusive'
  return input.confidence >= CONFIDENCE_THRESHOLD_FOR_CONFIRMED
    ? 'confirmed_failure'
    : 'suspected_defect'
}

/** Verification status implied by a classification. */
export function verificationStatusFor(
  classification: ResultClassification,
): VerificationStatus {
  switch (classification) {
    case 'confirmed_failure':
      return 'verified'
    case 'suspected_defect':
      return 'needs_review'
    case 'blocked':
      return 'blocked'
    case 'infrastructure_failure':
    case 'inconclusive':
      return 'unverified'
  }
}