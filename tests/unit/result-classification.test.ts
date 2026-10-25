import { describe, expect, it } from 'vitest'

import {
  classifyOutcome,
  isConfirmed,
  verificationStatusFor,
  CONFIDENCE_THRESHOLD_FOR_CONFIRMED,
  NoFailureToClassifyError,
} from '@/domain/verification/result-classification'

describe('result classification (spec §6.5)', () => {
  it('never reports a crashed browser as a product bug', () => {
    const classification = classifyOutcome({
      assertionsPassed: false,
      evidenceCount: 10,
      confidence: 1,
      crashed: true,
      blocked: false,
    })
    expect(classification).toBe('infrastructure_failure')
    expect(isConfirmed(classification)).toBe(false)
  })

  it('returns inconclusive when a failure has no supporting evidence', () => {
    expect(
      classifyOutcome({
        assertionsPassed: false,
        evidenceCount: 0,
        confidence: 1,
        crashed: false,
        blocked: false,
      }),
    ).toBe('inconclusive')
  })

  it('downgrades a low-confidence failure to a suspected defect', () => {
    expect(
      classifyOutcome({
        assertionsPassed: false,
        evidenceCount: 3,
        confidence: CONFIDENCE_THRESHOLD_FOR_CONFIRMED - 0.01,
        crashed: false,
        blocked: false,
      }),
    ).toBe('suspected_defect')
  })

  it('confirms a failure only with evidence and sufficient confidence', () => {
    expect(
      classifyOutcome({
        assertionsPassed: false,
        evidenceCount: 3,
        confidence: CONFIDENCE_THRESHOLD_FOR_CONFIRMED,
        crashed: false,
        blocked: false,
      }),
    ).toBe('confirmed_failure')
  })

  it('reports a blocked run as blocked regardless of anything else', () => {
    expect(
      classifyOutcome({
        assertionsPassed: true,
        evidenceCount: 5,
        confidence: 1,
        crashed: false,
        blocked: true,
      }),
    ).toBe('blocked')
  })

  it('requires review for anything that is not a confirmed failure', () => {
    expect(verificationStatusFor('suspected_defect')).toBe('needs_review')
    expect(verificationStatusFor('confirmed_failure')).toBe('verified')
    expect(verificationStatusFor('inconclusive')).toBe('unverified')
  })

  it('refuses to call a run whose assertions passed a confirmed failure', () => {
    // The vocabulary of §6 stage 5 is a vocabulary of failures. A run that
    // passed has none of them, and calling it a confirmed failure would
    // report a bug that was never found.
    expect(() =>
      classifyOutcome({
        assertionsPassed: true,
        evidenceCount: 5,
        confidence: 1,
        crashed: false,
        blocked: false,
      }),
    ).toThrow(NoFailureToClassifyError)
  })
})