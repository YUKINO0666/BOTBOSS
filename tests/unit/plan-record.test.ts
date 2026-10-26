import { describe, expect, it } from 'vitest'

import { buildPlanRecord } from '@/domain/evidence/plan-record'
import { riskFloor, type TestPlan } from '@/domain/plans/plan'
import type { PlanCheck } from '@/domain/verification/checks'
import { fingerprint } from '@/runner/evidence/digest'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The plan, as it is written down.
 *
 * The rule this file exists to keep is D-036's: **what the runner typed is
 * never written down**, and neither is what a check named.
 *
 * A check may name a secret on purpose — *"the page must not contain the
 * password I just typed"* is one of the most valuable checks a security scan
 * can make — so a check's expected text is described by its length and a
 * digest, exactly as a typed action's are. The names a check carries (a
 * header's name, a cookie's name, an origin) are **not** secrets: they are
 * the shape of the check, and a report cannot say what it found without them.
 */

const options = { fingerprint, plannerMode: 'scripted' as const }

/** A plan whose checks the test chooses. */
function planOf(checks: readonly PlanCheck[]): TestPlan {
  return {
    missionId: 'test-mission',
    target: DEMO_TARGET,
    steps: [
      {
        action: { type: 'read_text', selector: '#line' },
        risk: riskFloor({ type: 'read_text', selector: '#line' }),
        why: undefined,
      },
    ],
    checks,
  }
}

describe('the plan record', () => {
  it('describes a check’s text by its length and a digest, and not by its words', () => {
    const secret = 'hunter2-the-password'

    const record = buildPlanRecord(planOf([{ kind: 'text_lacks', step: 0, text: secret }]), options)

    const check = record.checks[0]
    expect(check?.kind).toBe('text_lacks')
    expect(check?.text?.length).toBe(secret.length)
    expect(check?.text?.fingerprint).toBeTruthy()
    // The words themselves are nowhere in the record.
    expect(JSON.stringify(record)).not.toContain(secret)
  })

  it('does the same for the text of a document check', () => {
    // `source_lacks` is the check that names a stack trace — and, in a scan
    // that looks for a leaked credential, the check that names the credential.
    // The same rule applies to it as to every other text.
    const secret = 'at Object.<anonymous>'

    const record = buildPlanRecord(planOf([{ kind: 'source_lacks', step: 0, text: secret }]), options)

    const check = record.checks[0]
    expect(check?.kind).toBe('source_lacks')
    expect(check?.text?.length).toBe(secret.length)
    expect(JSON.stringify(record)).not.toContain(secret)
  })

  it('keeps the names a check carries, because they are not secrets', () => {
    const record = buildPlanRecord(
      planOf([
        { kind: 'header_present', step: 0, header: 'x-content-type-options' },
        { kind: 'header_absent', step: 0, header: 'server' },
        { kind: 'status_is', step: 0, status: 404 },
        { kind: 'location_within_origin', step: 0, origin: 'http://127.0.0.1:3101' },
        { kind: 'cookie_flagged', step: 0, cookie: 'session', flag: 'HttpOnly' },
        { kind: 'cookie_samesite', step: 0, cookie: 'session', sameSite: 'Lax' },
        { kind: 'cookie_secure_on_https', step: 0 },
      ]),
      options,
    )

    expect(record.checks[0]?.header).toBe('x-content-type-options')
    expect(record.checks[1]?.header).toBe('server')
    expect(record.checks[2]?.status).toBe(404)
    expect(record.checks[3]?.origin).toBe('http://127.0.0.1:3101')
    expect(record.checks[4]?.cookie).toBe('session')
    expect(record.checks[4]?.flag).toBe('HttpOnly')
    expect(record.checks[5]?.sameSite).toBe('Lax')
    expect(record.checks[6]?.kind).toBe('cookie_secure_on_https')
  })

  it('does not write down the text a step typed', () => {
    const password = 'the-password-typed'

    const record = buildPlanRecord(
      {
        missionId: 'test-mission',
        target: DEMO_TARGET,
        steps: [
          {
            action: { type: 'fill', selector: '#password', text: password },
            risk: 'read',
            why: 'to sign in',
          },
        ],
        checks: [],
      },
      options,
    )

    expect(JSON.stringify(record)).not.toContain(password)
  })
})
