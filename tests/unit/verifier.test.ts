import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { riskFloor, type TestPlan } from '@/domain/plans/plan'
import type { PlanCheck } from '@/domain/verification/checks'
import { verifyPlan, type VerificationReport } from '@/domain/verification/verifier'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The verification stage.
 *
 * Every kind of check is tested **twice**: once where it holds and once where
 * it does not. A check that has only ever been seen pass is a check nobody
 * knows can fail (rule 9), and a verifier whose checks cannot fail would
 * report a clean run for a broken shop.
 *
 * The third case matters as much: a check that could not be judged at all.
 * The stage has to tell *"the target broke this rule"* apart from *"nobody
 * looked"*, because one of them is a finding and the other is nothing.
 */

/** A plan whose steps and checks the test chooses. */
function planOf(steps: readonly Action[], checks: readonly PlanCheck[]): TestPlan {
  return {
    missionId: 'test-mission',
    target: DEMO_TARGET,
    steps: steps.map((action) => ({
      action,
      risk: riskFloor(action),
      why: undefined,
    })),
    checks,
  }
}

/** A step that reads something. */
function read(selector = '#line'): Action {
  return { type: 'read_text', selector }
}

/** The outcome of a step that read something. */
function readOk(text: string, selector = '#line'): ActionOutcome {
  return { status: 'ok', result: { type: 'read_text', selector, text } }
}

/** The outcome of a step that found nothing. */
function readNotFound(selector = '#line'): ActionOutcome {
  return {
    status: 'failed',
    actionType: 'read_text',
    code: 'NOT_FOUND',
    reason: `nothing on the page matches "${selector}"`,
  }
}

/** The outcome of a step that timed out. */
function readTimedOut(): ActionOutcome {
  return {
    status: 'failed',
    actionType: 'read_text',
    code: 'TIMED_OUT',
    reason: 'the read did not finish within its timeout',
  }
}

/** The outcome of a step that navigated. */
function navigateOk(finalUrl: string): ActionOutcome {
  return {
    status: 'ok',
    result: { type: 'navigate', url: finalUrl, finalUrl, hops: [finalUrl] },
  }
}

/** The verdict of one check. */
function verdictOf(report: VerificationReport, index = 0) {
  const result = report.checks[index]
  if (result === undefined) throw new Error(`the report has no check ${index}`)
  return result.verdict
}

describe('the verification stage', () => {
  describe('the arithmetic rule', () => {
    const terms: PlanCheck = {
      kind: 'amounts_match',
      terms: [
        { step: 0, sign: 1 },
        { step: 1, sign: -1 },
        { step: 2, sign: 1 },
        { step: 3, sign: 1 },
      ],
      total: 4,
      tolerance: 0.01,
    }

    const steps = [read(), read(), read(), read(), read()]

    it('passes when the total is the sum of the lines above it', () => {
      const report = verifyPlan({
        plan: planOf(steps, [terms]),
        outcomes: [
          readOk('฿770'),
          readOk('฿0'),
          readOk('฿50'),
          readOk('฿53.90'),
          readOk('฿873.90'),
        ],
      })

      expect(verdictOf(report).verdict).toBe('pass')
      expect(report.outcome).toBe('no_finding')
      // Nothing was found, so there is nothing to classify: the vocabulary of
      // §6 stage 5 is a vocabulary of failures.
      expect(report.classification).toBeUndefined()
    })

    it('fails when the total forgot a line, and says how far apart they are', () => {
      const report = verifyPlan({
        plan: planOf(steps, [terms]),
        outcomes: [
          readOk('฿770'),
          readOk('฿0'),
          readOk('฿50'),
          readOk('฿53.90'),
          readOk('฿823.90'),
        ],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return

      expect(verdict.reason).toContain('฿823.90')
      expect(verdict.reason).toContain('฿873.90')
      expect(verdict.reason).toContain('฿50.00 apart')
      // The difference is exactly the shipping line, and the reason says which
      // line it is — the numbers are the target's own.
      expect(verdict.reason).toContain('index 2')
    })

    it('calls a broken rule a confirmed failure, because the shop broke it', () => {
      // The rule is the shop's own ("the total equals subtotal, minus
      // discount, plus shipping, plus VAT"), and the numbers are the shop's
      // own: the shop contradicted itself. Nothing outside the shop has to be
      // right about anything for this to be a confirmed failure.
      const report = verifyPlan({
        plan: planOf(steps, [terms]),
        outcomes: [
          readOk('฿770'),
          readOk('฿0'),
          readOk('฿50'),
          readOk('฿53.90'),
          readOk('฿823.90'),
        ],
      })

      expect(report.outcome).toBe('finding')
      expect(report.classification).toBe('confirmed_failure')
    })

    it('is inconclusive when the run never reached a line', () => {
      const report = verifyPlan({
        plan: planOf(steps, [terms]),
        // The run stopped after two steps.
        outcomes: [readOk('฿770'), readOk('฿0')],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('inconclusive')
      if (verdict.verdict !== 'inconclusive') return
      expect(verdict.reason).toContain('never reached step 2')
      expect(report.outcome).toBe('inconclusive')
    })

    it('is inconclusive when a line printed no amount at all', () => {
      const report = verifyPlan({
        plan: planOf(steps, [terms]),
        outcomes: [
          readOk('฿770'),
          readOk('no discount'),
          readOk('฿50'),
          readOk('฿53.90'),
          readOk('฿823.90'),
        ],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('inconclusive')
      if (verdict.verdict !== 'inconclusive') return
      expect(verdict.reason).toContain('holds no amount')
    })

    it('reads the thousands separator as part of the number', () => {
      const report = verifyPlan({
        plan: planOf(steps, [terms]),
        outcomes: [
          readOk('฿1,520.50'),
          readOk('฿0'),
          readOk('฿50'),
          readOk('฿53.90'),
          readOk('฿1,624.40'),
        ],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })
  })

  describe('the text checks', () => {
    it('passes when the text is exactly what the plan expected', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_is', step: 0, text: 'Order confirmed' }]),
        outcomes: [readOk('Order confirmed')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the text is something else, and calls it a suspicion', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_is', step: 0, text: 'Order confirmed' }]),
        outcomes: [readOk('Order pending')],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      // The target's words are quoted; the plan's expectation is not, because
      // a check may name a secret on purpose.
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('Order pending')
      expect(verdict.reason).not.toContain('Order confirmed')

      // A value the plan wrote down may be the thing that is wrong, so this is
      // a suspicion and not a confirmed failure.
      expect(report.outcome).toBe('finding')
      expect(report.classification).toBe('suspected_defect')
    })

    it('passes when the text contains what the plan expected', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_contains', step: 0, text: 'confirmed' }]),
        outcomes: [readOk('Order confirmed')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the text does not contain it', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_contains', step: 0, text: 'confirmed' }]),
        outcomes: [readOk('Order pending')],
      })

      expect(verdictOf(report).verdict).toBe('fail')
    })

    it('passes when the text does not contain what it must not contain', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_lacks', step: 0, text: 'hunter2' }]),
        outcomes: [readOk('Order confirmed')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the text contains what it must not contain', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_lacks', step: 0, text: 'hunter2' }]),
        outcomes: [readOk('the password is hunter2')],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      // The page's own words are kept, and the reason says what happened
      // without echoing the plan's expectation as a string of its own.
      expect(verdict.reason).toContain('the password is hunter2')
      expect(verdict.reason).toContain('the text the plan must not contain')
    })

    it('is inconclusive when the read found nothing', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_is', step: 0, text: 'Order confirmed' }]),
        outcomes: [readNotFound()],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('inconclusive')
      if (verdict.verdict !== 'inconclusive') return
      expect(verdict.reason).toContain('did not read anything')
    })
  })

  describe('the amount check', () => {
    it('passes when the amount is the one expected', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'amount_is', step: 0, amount: 823.9, tolerance: 0.01 }]),
        outcomes: [readOk('฿823.90')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the amount is another one', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'amount_is', step: 0, amount: 873.9, tolerance: 0.01 }]),
        outcomes: [readOk('฿823.90')],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('฿823.90')
      expect(verdict.reason).toContain('฿873.90')
    })
  })

  describe('the URL check', () => {
    const navigate: Action = { type: 'navigate', url: 'http://127.0.0.1:3000/orders' }

    it('passes when the page ended up where the plan expected', () => {
      const report = verifyPlan({
        plan: planOf([navigate], [{ kind: 'url_is', step: 0, url: 'http://127.0.0.1:3000/orders' }]),
        outcomes: [navigateOk('http://127.0.0.1:3000/orders')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when it ended up somewhere else', () => {
      const report = verifyPlan({
        plan: planOf([navigate], [{ kind: 'url_is', step: 0, url: 'http://127.0.0.1:3000/orders' }]),
        outcomes: [navigateOk('http://127.0.0.1:3000/login')],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('/login')
    })
  })

  describe('the element check', () => {
    it('passes when the step found the element it named', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'element_present', step: 0 }]),
        outcomes: [readOk('Order confirmed')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the page did not have the element, and calls it a suspicion', () => {
      // The spec says so: "the page was there and did not have the element
      // the action named — the product — suspected defect". The selector may
      // be the thing that was wrong.
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'element_present', step: 0 }]),
        outcomes: [readNotFound()],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('#line')
      expect(report.classification).toBe('suspected_defect')
    })

    it('is inconclusive when the step failed before it could look', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'element_present', step: 0 }]),
        outcomes: [readTimedOut()],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })
  })

  describe('the run as a whole', () => {
    it('says nothing was found when every check passed', () => {
      const report = verifyPlan({
        plan: planOf([read()], [{ kind: 'text_is', step: 0, text: 'Order confirmed' }]),
        outcomes: [readOk('Order confirmed')],
      })

      expect(report.outcome).toBe('no_finding')
      expect(report.classification).toBeUndefined()
      expect(report.summary).toContain('all 1 checks passed')
    })

    it('is inconclusive when the plan declared no checks at all', () => {
      // A plan with nothing to verify has nothing to say. It is not a pass:
      // nobody looked.
      const report = verifyPlan({
        plan: planOf([read()], []),
        outcomes: [readOk('Order confirmed')],
      })

      expect(report.outcome).toBe('inconclusive')
      expect(report.classification).toBe('inconclusive')
      expect(report.summary).toContain('no checks')
    })

    it('is inconclusive when a check could not be judged, even though the others passed', () => {
      const report = verifyPlan({
        plan: planOf([read(), read()], [
          { kind: 'text_is', step: 0, text: 'Order confirmed' },
          { kind: 'text_is', step: 1, text: 'Order confirmed' },
        ]),
        outcomes: [readOk('Order confirmed')],
      })

      expect(report.outcome).toBe('inconclusive')
      expect(report.summary).toContain('1 could not be judged')
    })

    it('keeps the finding when one check failed and another could not be judged', () => {
      const report = verifyPlan({
        plan: planOf([read(), read()], [
          { kind: 'text_is', step: 0, text: 'Order confirmed' },
          { kind: 'text_is', step: 1, text: 'Order confirmed' },
        ]),
        outcomes: [readOk('Order pending')],
      })

      expect(report.outcome).toBe('finding')
      expect(report.classification).toBe('suspected_defect')
    })

    it('takes the strongest finding when several checks failed', () => {
      const report = verifyPlan({
        plan: planOf([read(), read(), read(), read(), read()], [
          { kind: 'text_is', step: 0, text: 'Order confirmed' },
          {
            kind: 'amounts_match',
            terms: [
              { step: 1, sign: 1 },
              { step: 2, sign: 1 },
            ],
            total: 3,
            tolerance: 0.01,
          },
        ]),
        outcomes: [
          readOk('Order pending'),
          readOk('฿100'),
          readOk('฿50'),
          readOk('฿100'),
        ],
      })

      expect(report.outcome).toBe('finding')
      expect(report.classification).toBe('confirmed_failure')
    })
  })
})
