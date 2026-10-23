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
 * Decides the classification for a test outcome.
 *
 * `crashed` means the browser or the automation itself failed. That is never
 * a product defect, regardless of how the run appeared to be going.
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
  if (!input.assertionsPassed) {
    // A failure with no evidence cannot be presented as confirmed.
    if (input.evidenceCount === 0) return 'inconclusive'
    return input.confidence >= CONFIDENCE_THRESHOLD_FOR_CONFIRMED
      ? 'confirmed_failure'
      : 'suspected_defect'
  }
  return 'confirmed_failure'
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