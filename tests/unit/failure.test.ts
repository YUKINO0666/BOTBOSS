import { describe, expect, it } from 'vitest'

import type { ActionFailureCode } from '@/domain/actions/action-outcome'
import { isFatalFailure, judgeFailure } from '@/domain/runs/failure'
import { statusForStop } from '@/domain/runs/budget'
import { canTransition } from '@/domain/runs/run-status'

/**
 * Whose failure it is.
 *
 * The rule this file exists to hold up: **a failure of the machinery is never
 * a defect of the product**, and no failure is ever a confirmed defect.
 */

/** Every failure code the runner can produce. */
const ALL_CODES: readonly ActionFailureCode[] = [
  'NOT_FOUND',
  'TIMED_OUT',
  'TARGET_UNREACHABLE',
  'BROWSER_CRASHED',
  'BLOCKED',
  'UNSUPPORTED_ACTION',
  'FAILED',
]

describe('the failure rules', () => {
  it('calls a crashed browser the infrastructure’s fault', () => {
    const verdict = judgeFailure({ code: 'BROWSER_CRASHED', reason: 'the browser has been closed' })

    expect(verdict.kind).toBe('browser_crashed')
    expect(verdict.attribution).toBe('infrastructure')
    expect(verdict.classification).toBe('infrastructure_failure')
    expect(verdict.status).toBe('infra_failure')
    expect(verdict.fatal).toBe(true)
  })

  it('calls an unreachable target the infrastructure’s fault', () => {
    const verdict = judgeFailure({
      code: 'TARGET_UNREACHABLE',
      reason: 'net::ERR_CONNECTION_REFUSED',
    })

    expect(verdict.kind).toBe('target_unreachable')
    expect(verdict.attribution).toBe('infrastructure')
    expect(verdict.classification).toBe('infrastructure_failure')
    expect(verdict.status).toBe('infra_failure')
    expect(verdict.fatal).toBe(true)
  })

  it('calls a timeout the target’s fault, once the target has answered', () => {
    // The PM's rule: the split is on whether the target answered, not on
    // whether the action ran out of time. A page that is there and does not do
    // what it was asked is a fact about the page.
    const verdict = judgeFailure({
      code: 'TIMED_OUT',
      reason: 'locator.waitFor: Timeout 800ms exceeded.',
    })

    expect(verdict.kind).toBe('page_timeout')
    expect(verdict.attribution).toBe('target')
    expect(verdict.classification).toBe('suspected_defect')
    expect(verdict.fatal).toBe(false)
  })

  it('calls a missing element a suspected defect, and not a confirmed one', () => {
    const verdict = judgeFailure({
      code: 'NOT_FOUND',
      reason: 'nothing on the page matches "#buy"',
    })

    expect(verdict.attribution).toBe('target')
    expect(verdict.classification).toBe('suspected_defect')
    expect(verdict.classification).not.toBe('confirmed_failure')
    expect(verdict.fatal).toBe(false)
  })

  it('calls a refused URL blocked, and not a defect', () => {
    const verdict = judgeFailure({
      code: 'BLOCKED',
      reason: 'the navigation to /__test__/reset was refused',
    })

    expect(verdict.kind).toBe('navigation_refused')
    expect(verdict.attribution).toBe('guard')
    expect(verdict.classification).toBe('blocked')
    expect(verdict.status).toBe('blocked')
  })

  it('calls an action outside the permitted set blocked, and not a defect', () => {
    const verdict = judgeFailure({ code: 'UNSUPPORTED_ACTION' })

    expect(verdict.attribution).toBe('runner')
    expect(verdict.classification).toBe('blocked')
  })

  it('says it does not know when it does not know', () => {
    const verdict = judgeFailure({ code: 'FAILED', reason: 'something else went wrong' })

    expect(verdict.kind).toBe('unknown')
    expect(verdict.attribution).toBe('unknown')
    expect(verdict.classification).toBe('inconclusive')
    expect(verdict.fatal).toBe(false)
  })

  it('never calls any failure a confirmed failure', () => {
    // The one property that must hold for every code, present and future: a
    // failure the runner saw is not a defect it can prove.
    for (const code of ALL_CODES) {
      const verdict = judgeFailure({ code })
      expect(verdict.classification).not.toBe('confirmed_failure')
    }
  })

  it('never calls a failure of the machinery a defect of the target', () => {
    for (const code of ALL_CODES) {
      const verdict = judgeFailure({ code })
      if (verdict.attribution === 'infrastructure') {
        expect(verdict.classification).not.toBe('suspected_defect')
        expect(verdict.classification).not.toBe('confirmed_failure')
      }
    }
  })

  it('quotes the reason, so a report can show it', () => {
    const verdict = judgeFailure({
      code: 'TARGET_UNREACHABLE',
      reason: 'net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3999/',
    })

    expect(verdict.detail).toContain('the target did not answer')
    expect(verdict.detail).toContain('net::ERR_CONNECTION_REFUSED')
  })

  it('still says something when there is no reason to quote', () => {
    const verdict = judgeFailure({ code: 'BROWSER_CRASHED' })

    expect(verdict.detail.length).toBeGreaterThan(0)
  })

  it('agrees with itself about which failures are fatal', () => {
    for (const code of ALL_CODES) {
      expect(isFatalFailure({ code })).toBe(judgeFailure({ code }).fatal)
    }
  })
})

describe('the run status an infrastructure failure implies', () => {
  it('is infra_failure', () => {
    expect(statusForStop('infra_failure')).toBe('infra_failure')
  })

  it('is a status a running run may reach', () => {
    expect(canTransition('running', statusForStop('infra_failure'))).toBe(true)
  })

  it('is not a status a finished run may reach', () => {
    // A run that already reported cannot be re-reported as broken.
    expect(canTransition('completed', statusForStop('infra_failure'))).toBe(false)
    expect(canTransition('failed', statusForStop('infra_failure'))).toBe(false)
  })
})
