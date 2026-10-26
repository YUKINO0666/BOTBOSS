import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { riskFloor, type TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import type { PlanCheck } from '@/domain/verification/checks'
import { verifyPlan, type VerificationReport } from '@/domain/verification/verifier'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The security check catalogue (M3-T5, D-049).
 *
 * Every kind is tested **twice**: once where it holds and once where it does
 * not. A check that has only ever been seen pass is a check nobody knows can
 * fail (rule 9) — and a security catalogue whose checks cannot fail is a
 * catalogue that reports a clean scan of a broken target.
 *
 * Three things this file pins down beyond "pass and fail":
 *
 * 1. **The split between a rule and a value.** Exactly one check is a rule —
 *    `cookie_secure_on_https` — because both sides of its comparison are the
 *    target's own: the scheme it served on and the flags it put on its own
 *    cookie. A failure of it is the target contradicting *itself*, so it is a
 *    `confirmed_failure`. Every other check compares what was read with
 *    something the plan wrote down, so it is a `suspected_defect` — the plan
 *    may be the thing that is wrong (D-041, D-045, D-049).
 * 2. **The cases that have no answer.** A response that was not over https, a
 *    response that set no cookie, a document that was cut short, a cookie that
 *    is not in the jar — each of these is `inconclusive`, never a pass. A
 *    check that quietly passed because it could not look would be a false
 *    all-clear, and a false all-clear on a scan is the worst thing a scan can
 *    do.
 * 3. **The refusal of a plan that could never be judged.** A header check
 *    about a step that reads text, a cookie check about a step that navigates,
 *    a document check about a read that looked around a needle — the plan is
 *    refused while it can still be fixed, rather than ending the run
 *    `inconclusive` over a plan nobody can fix by running it again.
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

/** A step that reads a response. */
function readResponse(): Action {
  return { type: 'read_response' }
}

/** A step that reads the cookie jar. */
function readCookies(): Action {
  return { type: 'read_cookies' }
}

/** A step that reads the document. */
function readSource(): Action {
  return { type: 'read_source' }
}

/** A step that reads the document around a needle. */
function readSourceAround(needle: string): Action {
  return { type: 'read_source', contains: needle }
}

/** A step that navigates. */
function navigate(url = 'http://127.0.0.1:3101/'): Action {
  return { type: 'navigate', url }
}

/** The outcome of a step that read a response. */
function responseOk(
  options: {
    url?: string
    status?: number
    headers?: Record<string, string>
  } = {},
): ActionOutcome {
  return {
    status: 'ok',
    result: {
      type: 'read_response',
      of: 'navigation',
      url: options.url ?? 'https://shop.example/',
      status: options.status ?? 200,
      statusText: '',
      headers: options.headers ?? {},
    },
  }
}

/** The outcome of a step that read the cookie jar. */
function cookiesOk(
  cookies: readonly {
    name: string
    httpOnly?: boolean
    secure?: boolean
    sameSite?: string
  }[],
): ActionOutcome {
  return {
    status: 'ok',
    result: {
      type: 'read_cookies',
      cookies: cookies.map((cookie) => ({
        name: cookie.name,
        domain: 'shop.example',
        path: '/',
        httpOnly: cookie.httpOnly ?? false,
        secure: cookie.secure ?? false,
        ...(cookie.sameSite === undefined ? {} : { sameSite: cookie.sameSite }),
        expires: -1,
        valueFingerprint: 'deadbeefdeadbeef',
      })),
    },
  }
}

/** The outcome of a step that read the document. */
function sourceOk(text: string, truncated = false): ActionOutcome {
  return {
    status: 'ok',
    result: { type: 'read_source', length: text.length, truncated, text },
  }
}

/** The outcome of a step that read the document around a needle. */
function sourceAroundOk(text: string, found: boolean): ActionOutcome {
  return {
    status: 'ok',
    result: { type: 'read_source', length: text.length, truncated: false, text, found },
  }
}

/** The outcome of a step that navigated along a chain. */
function navigateOk(hops: readonly string[], finalUrl?: string): ActionOutcome {
  return {
    status: 'ok',
    result: {
      type: 'navigate',
      url: hops[0] ?? 'http://127.0.0.1:3101/',
      finalUrl: finalUrl ?? hops[hops.length - 1] ?? 'http://127.0.0.1:3101/',
      hops: [...hops],
    },
  }
}

/** The verdict of one check. */
function verdictOf(report: VerificationReport, index = 0) {
  const result = report.checks[index]
  if (result === undefined) throw new Error(`the report has no check ${index}`)
  return result.verdict
}

describe('the security check catalogue', () => {
  describe('a header that has to be there', () => {
    const check: PlanCheck = { kind: 'header_present', step: 0, header: 'x-content-type-options' }

    it('passes when the response carried it', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ headers: { 'x-content-type-options': 'nosniff' } })],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the response did not', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ headers: { 'content-type': 'text/html' } })],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('x-content-type-options')
    })

    it('finds the header whatever case the plan wrote it in', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [
          { kind: 'header_present', step: 0, header: 'X-Frame-Options' },
        ]),
        outcomes: [responseOk({ headers: { 'x-frame-options': 'DENY' } })],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('does not quote the header’s value, which could be anything', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [{ kind: 'header_absent', step: 0, header: 'x-api-key' }]),
        outcomes: [responseOk({ headers: { 'x-api-key': 'sk-ant-super-secret-value' } })],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).not.toContain('sk-ant-super-secret-value')
    })
  })

  describe('a header that must not be there', () => {
    const check: PlanCheck = { kind: 'header_absent', step: 0, header: 'server' }

    it('passes when the response did not carry it', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ headers: { 'content-type': 'text/html' } })],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the response named itself', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ headers: { server: 'nginx/1.18.0' } })],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('server')
    })
  })

  describe('the status a response answered with', () => {
    const check: PlanCheck = { kind: 'status_is', step: 0, status: 404 }

    it('passes when the status was the one expected', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ status: 404 })],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when it was another one', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ status: 200 })],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('200')
      expect(verdict.reason).toContain('404')
    })
  })

  describe('a redirect that has to stay inside the origin', () => {
    const check: PlanCheck = {
      kind: 'location_within_origin',
      step: 0,
      origin: 'http://127.0.0.1:3101',
    }

    it('passes when the chain stayed inside it', () => {
      const report = verifyPlan({
        plan: planOf([navigate()], [check]),
        outcomes: [navigateOk(['http://127.0.0.1:3101/login', 'http://127.0.0.1:3101/cart'])],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when a hop left it', () => {
      const report = verifyPlan({
        plan: planOf([navigate()], [check]),
        outcomes: [
          navigateOk(['http://127.0.0.1:3101/login', 'http://127.0.0.1:9999/elsewhere']),
        ],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('127.0.0.1:9999')
    })

    it('says nothing when the step never navigated', () => {
      const report = verifyPlan({
        plan: planOf([navigate()], [check]),
        outcomes: [
          {
            status: 'failed',
            actionType: 'navigate',
            code: 'BLOCKED',
            reason: 'the request to http://elsewhere.example/ was refused',
          },
        ],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })

    it('fails when the guard refused a hop that left the origin', () => {
      // The guard stops an off-origin hop *before* the browser requests it
      // (D-033), so the open redirect is never followed — the refused chain
      // is where it shows up. A check that only looked at the redirects that
      // were allowed would never see it.
      const report = verifyPlan({
        plan: planOf([navigate()], [check]),
        outcomes: [
          {
            status: 'failed',
            actionType: 'navigate',
            code: 'BLOCKED',
            reason:
              'the navigation to http://elsewhere.example/ was refused: http://elsewhere.example/ is not the declared target',
            chain: ['http://127.0.0.1:3101/login', 'http://elsewhere.example/'],
          },
        ],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('elsewhere.example')
    })
  })

  describe('the one rule: Secure over https', () => {
    const check: PlanCheck = { kind: 'cookie_secure_on_https', step: 0 }

    it('passes when every cookie the response set is marked Secure', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [
          responseOk({
            headers: { 'set-cookie': 'session=<redacted>; HttpOnly; Secure; SameSite=Lax' },
          }),
        ],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when one of them is not — and that is a confirmed failure', () => {
      // The target served over https and set a cookie that may travel in the
      // clear. Both sides of that comparison are the target's own, so the
      // target contradicts itself: the finding is a `confirmed_failure`
      // (D-049), and no plan can promote it into one — the strength is a
      // property of the kind, looked up in code.
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [
          responseOk({
            headers: { 'set-cookie': 'session=<redacted>; HttpOnly; SameSite=Lax' },
          }),
        ],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      expect(report.outcome).toBe('finding')
      expect(report.classification).toBe('confirmed_failure')
      expect(report.checks[0]?.strength).toBe('rule')
    })

    it('says nothing when the response was not over https', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [
          responseOk({
            url: 'http://shop.example/',
            headers: { 'set-cookie': 'session=<redacted>; HttpOnly' },
          }),
        ],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })

    it('says nothing when the response set no cookie', () => {
      const report = verifyPlan({
        plan: planOf([readResponse()], [check]),
        outcomes: [responseOk({ headers: { 'content-type': 'text/html' } })],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })
  })

  describe('a cookie the browser holds', () => {
    const check: PlanCheck = { kind: 'cookie_flagged', step: 0, cookie: 'session', flag: 'HttpOnly' }

    it('passes when the cookie carries the flag', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [check]),
        outcomes: [cookiesOk([{ name: 'session', httpOnly: true }])],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when it does not', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [check]),
        outcomes: [cookiesOk([{ name: 'session', httpOnly: false }])],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('session')
      expect(verdict.reason).toContain('HttpOnly')
    })

    it('says nothing when the browser holds no such cookie', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [check]),
        outcomes: [cookiesOk([{ name: 'other' }])],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })

    it('checks the flag the plan named, not the other one', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [
          { kind: 'cookie_flagged', step: 0, cookie: 'session', flag: 'Secure' },
        ]),
        outcomes: [cookiesOk([{ name: 'session', httpOnly: true, secure: false }])],
      })

      expect(verdictOf(report).verdict).toBe('fail')
    })
  })

  describe("a cookie's SameSite", () => {
    const check: PlanCheck = { kind: 'cookie_samesite', step: 0, cookie: 'session', sameSite: 'Lax' }

    it('passes when the cookie says it', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [check]),
        outcomes: [cookiesOk([{ name: 'session', sameSite: 'Lax' }])],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the cookie says something else', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [check]),
        outcomes: [cookiesOk([{ name: 'session', sameSite: 'None' }])],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('SameSite=None')
    })

    it('fails when the cookie says nothing at all', () => {
      const report = verifyPlan({
        plan: planOf([readCookies()], [check]),
        outcomes: [cookiesOk([{ name: 'session' }])],
      })

      expect(verdictOf(report).verdict).toBe('fail')
    })
  })

  describe('a document that must not hold a text', () => {
    const check: PlanCheck = { kind: 'source_lacks', step: 0, text: 'at Object.<anonymous>' }

    it('passes when the document does not hold it', () => {
      const report = verifyPlan({
        plan: planOf([readSource()], [check]),
        outcomes: [sourceOk('<html><body>Not found</body></html>')],
      })

      expect(verdictOf(report).verdict).toBe('pass')
    })

    it('fails when the document does — and quotes what it found', () => {
      const report = verifyPlan({
        plan: planOf([readSource()], [check]),
        outcomes: [sourceOk('<pre>Error: boom\n    at Object.<anonymous> (/app/index.js:1:1)</pre>')],
      })

      const verdict = verdictOf(report)
      expect(verdict.verdict).toBe('fail')
      if (verdict.verdict !== 'fail') return
      expect(verdict.reason).toContain('at Object.<anonymous>')
    })

    it('says nothing when the document was cut short', () => {
      // A truncated document cannot say what the rest of it holds. A pass here
      // would be a false all-clear.
      const report = verifyPlan({
        plan: planOf([readSource()], [check]),
        outcomes: [sourceOk('<html><body>Not found</body></html>', true)],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })

    it('says nothing when the read looked around a needle', () => {
      const report = verifyPlan({
        plan: planOf([readSource()], [check]),
        outcomes: [sourceAroundOk('at Object.<anonymous>', true)],
      })

      expect(verdictOf(report).verdict).toBe('inconclusive')
    })
  })

  describe('the strength of each kind', () => {
    it('makes the rule a rule and everything else a value', () => {
      // The classification of a failed check is decided in code, by the kind —
      // a plan cannot promote its own guess into a confirmed bug (D-041).
      const rule = verifyPlan({
        plan: planOf([readResponse()], [{ kind: 'cookie_secure_on_https', step: 0 }]),
        outcomes: [
          responseOk({ headers: { 'set-cookie': 'session=<redacted>; HttpOnly' } }),
        ],
      })
      expect(rule.classification).toBe('confirmed_failure')

      const value = verifyPlan({
        plan: planOf([readResponse()], [
          { kind: 'header_present', step: 0, header: 'x-content-type-options' },
        ]),
        outcomes: [responseOk({ headers: {} })],
      })
      expect(value.classification).toBe('suspected_defect')
    })
  })
})

describe('a plan whose checks could never be judged', () => {
  /** Parse a plan, and say whether it was refused. */
  function refuse(steps: readonly Action[], checks: readonly PlanCheck[]): string | undefined {
    const parsed = parseTestPlan({
      missionId: 'test-mission',
      target: DEMO_TARGET,
      steps: steps.map((action) => ({ action, risk: riskFloor(action) })),
      checks,
    })
    return parsed.ok ? undefined : parsed.reason
  }

  it('refuses a header check about a step that reads text', () => {
    const reason = refuse([{ type: 'read_text', selector: 'h1' }], [
      { kind: 'header_present', step: 0, header: 'x-frame-options' },
    ])

    expect(reason).toBeDefined()
    expect(reason).toContain('only a step that reads a response')
  })

  it('refuses a cookie check about a step that navigates', () => {
    const reason = refuse([navigate()], [
      { kind: 'cookie_flagged', step: 0, cookie: 'session', flag: 'HttpOnly' },
    ])

    expect(reason).toBeDefined()
    expect(reason).toContain('only a step that reads the cookie jar')
  })

  it('refuses a document check about a read that looked around a needle', () => {
    const reason = refuse([readSourceAround('boom')], [
      { kind: 'source_lacks', step: 0, text: 'boom' },
    ])

    expect(reason).toBeDefined()
    expect(reason).toContain('around a needle')
  })

  it('refuses a redirect check about a step that reads', () => {
    const reason = refuse([{ type: 'read_text', selector: 'h1' }], [
      { kind: 'location_within_origin', step: 0, origin: 'http://127.0.0.1:3101' },
    ])

    expect(reason).toBeDefined()
    expect(reason).toContain('only a step that navigates')
  })

  it('accepts the plans that could be judged', () => {
    expect(
      refuse([readResponse()], [{ kind: 'status_is', step: 0, status: 200 }]),
    ).toBeUndefined()
    expect(
      refuse([readSource()], [{ kind: 'source_lacks', step: 0, text: 'boom' }]),
    ).toBeUndefined()
  })
})
