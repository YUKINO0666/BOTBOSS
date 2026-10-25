import { describe, expect, it } from 'vitest'

import { parseTestPlan, type PlanValidation } from '@/domain/plans/plan-schema'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The plan validator (M3-T3).
 *
 * *"Planner → validated plan (steps + expected assertions + risk class);
 * invalid plans rejected and repaired, never executed raw."*
 *
 * The task's own verification says *"5 malformed model outputs → all
 * rejected, 0 executed"*, and that is what the table at the bottom of this
 * file is: five plans a model could plausibly produce, each one refused, and
 * a sixth that is refused for a reason the first five do not cover.
 *
 * **A check that cannot fail is not a check** (rule 9). Every guard here is
 * exercised against an input that is broken on purpose, so removing the
 * guard makes the test go red — the assertion is on the *refusal*, not on the
 * absence of a crash.
 *
 * The repair is tested separately, because a repair that is not what it says
 * it is is worse than no repair: a step that silently became a `read` when it
 * should have been a `write` would have broken the read-only default
 * (D-035) without anybody noticing.
 */

/** A whole plan, as raw data. */
function wholePlan(): Record<string, unknown> {
  return {
    missionId: 'm1-price-check',
    target: {
      origin: 'http://127.0.0.1:3101',
      addresses: ['127.0.0.1'],
      paths: { allowed: ['/', '/cart'] },
    },
    steps: [
      { action: { type: 'navigate', url: 'http://127.0.0.1:3101/' }, risk: 'read' },
      {
        action: { type: 'click', selector: '#buy' },
        risk: 'write',
        why: 'put a product in the basket',
      },
      { action: { type: 'read_text', selector: 'tr.total td.num' }, risk: 'read' },
    ],
    checks: [{ kind: 'text_is', step: 2, text: '฿50.00' }],
  }
}

/** The validation's reason, when it refused. */
function reasonOf(result: PlanValidation): string {
  if (result.ok) throw new Error('the plan was accepted, and the test expected a refusal')
  return result.reason
}

describe('a plan that is a plan', () => {
  it('is accepted, and nothing is repaired', () => {
    const result = parseTestPlan(wholePlan())

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.repaired).toEqual([])
    expect(result.plan.missionId).toBe('m1-price-check')
    expect(result.plan.steps).toHaveLength(3)
    expect(result.plan.checks).toHaveLength(1)
  })

  it('keeps the target it was given', () => {
    const result = parseTestPlan(wholePlan())
    if (!result.ok) throw new Error(reasonOf(result))

    expect(result.plan.target.origin).toBe('http://127.0.0.1:3101')
    expect(result.plan.target.addresses).toEqual(['127.0.0.1'])
    expect(result.plan.target.paths.allowed).toEqual(['/', '/cart'])
  })

  it('fills in the defaults a check leaves out', () => {
    // The sign of a term and the tolerance of a check are the schema's
    // business, and a plan that leaves them out is a plan that wants the
    // usual thing.
    const plan = wholePlan()
    plan.checks = [{ kind: 'amounts_match', terms: [{ step: 2 }], total: 2 }]

    const result = parseTestPlan(plan)
    if (!result.ok) throw new Error(reasonOf(result))

    const check = result.plan.checks[0]
    expect(check?.kind).toBe('amounts_match')
    if (check?.kind !== 'amounts_match') return
    expect(check.terms[0]?.sign).toBe(1)
    expect(check.tolerance).toBe(0.01)
  })
})

describe('a plan that is not a plan', () => {
  it('refuses a plan that is not an object', () => {
    expect(reasonOf(parseTestPlan('a plan'))).toContain('must be an object')
  })

  it('refuses a plan with no steps', () => {
    const plan = wholePlan()
    plan.steps = []

    expect(reasonOf(parseTestPlan(plan))).toContain('no steps')
  })

  it('refuses a plan that does not say what it expects to find', () => {
    const plan = wholePlan()
    delete plan.checks

    expect(reasonOf(parseTestPlan(plan))).toContain('what it expects to find')
  })

  it('refuses a plan that carries a field it does not have', () => {
    const plan = wholePlan()
    ;(plan as Record<string, unknown>).sneaky = 'something'

    expect(reasonOf(parseTestPlan(plan))).toContain('"sneaky"')
  })

  it('refuses a step that carries a field it does not have', () => {
    const plan = wholePlan()
    const steps = plan.steps as Record<string, unknown>[]
    steps[0] = { ...steps[0], script: 'alert(1)' }

    expect(reasonOf(parseTestPlan(plan))).toContain('"script"')
  })

  it('refuses a mission with no name', () => {
    const plan = wholePlan()
    plan.missionId = '  '

    expect(reasonOf(parseTestPlan(plan))).toContain('which mission')
  })

  it('refuses a target that is not an http address', () => {
    const plan = wholePlan()
    plan.target = { origin: 'file:///etc/passwd', addresses: ['127.0.0.1'], paths: { allowed: [] } }

    expect(reasonOf(parseTestPlan(plan))).toContain('http or https')
  })

  it('refuses a target that does not say where it lives', () => {
    const plan = wholePlan()
    plan.target = { origin: 'http://127.0.0.1:3101', addresses: [], paths: { allowed: [] } }

    expect(reasonOf(parseTestPlan(plan))).toContain('which addresses')
  })
})

describe('a step that is not a step', () => {
  it('refuses an action nobody wrote', () => {
    const plan = wholePlan()
    const steps = plan.steps as Record<string, unknown>[]
    steps[0] = { action: { type: 'evaluate', code: 'alert(1)' }, risk: 'read' }

    const reason = reasonOf(parseTestPlan(plan))
    expect(reason).toContain('step 0')
    expect(reason).toContain('evaluate')
  })

  it('refuses a step whose action carries a field it does not have', () => {
    const plan = wholePlan()
    const steps = plan.steps as Record<string, unknown>[]
    steps[0] = { action: { type: 'navigate', url: 'http://127.0.0.1:3101/', script: 'x' }, risk: 'read' }

    expect(reasonOf(parseTestPlan(plan))).toContain('step 0')
  })

  it('refuses a risk class that is not a risk class', () => {
    const plan = wholePlan()
    const steps = plan.steps as Record<string, unknown>[]
    steps[0] = { action: { type: 'navigate', url: 'http://127.0.0.1:3101/' }, risk: 'harmless' }

    expect(reasonOf(parseTestPlan(plan))).toContain('"harmless"')
  })
})

describe('a check that cannot be judged', () => {
  it('refuses a check of a kind nobody wrote', () => {
    const plan = wholePlan()
    plan.checks = [{ kind: 'the_page_feels_wrong', step: 2 }]

    const reason = reasonOf(parseTestPlan(plan))
    expect(reason).toContain('the_page_feels_wrong')
    expect(reason).toContain('amounts_match')
  })

  it('refuses a check about a step the plan does not have', () => {
    const plan = wholePlan()
    plan.checks = [{ kind: 'text_is', step: 9, text: '฿50.00' }]

    const reason = reasonOf(parseTestPlan(plan))
    expect(reason).toContain('step 9')
    expect(reason).toContain('3 steps')
  })

  it('refuses a text check about a step that navigates', () => {
    // The verifier reads a text check out of a read. About a navigation it
    // could only say "inconclusive" — which is true, and useless, because no
    // amount of running again would change the answer.
    const plan = wholePlan()
    plan.checks = [{ kind: 'text_is', step: 0, text: '฿50.00' }]

    const reason = reasonOf(parseTestPlan(plan))
    expect(reason).toContain('step 0')
    expect(reason).toContain('navigates')
  })

  it('refuses a URL check about a step that reads', () => {
    const plan = wholePlan()
    plan.checks = [{ kind: 'url_is', step: 2, url: 'http://127.0.0.1:3101/cart' }]

    const reason = reasonOf(parseTestPlan(plan))
    expect(reason).toContain('step 2')
    expect(reason).toContain('reads')
  })

  it('refuses an arithmetic check about a step that does not read', () => {
    const plan = wholePlan()
    plan.checks = [
      {
        kind: 'amounts_match',
        terms: [{ step: 0, sign: 1 }],
        total: 2,
        tolerance: 0.01,
      },
    ]

    expect(reasonOf(parseTestPlan(plan))).toContain('step 0')
  })

  it('refuses a check that carries a field it does not have', () => {
    const plan = wholePlan()
    plan.checks = [{ kind: 'text_is', step: 2, text: '฿50.00', severity: 'high' }]

    expect(reasonOf(parseTestPlan(plan))).toContain('check 0')
  })
})

describe('the repair', () => {
  it('gives a step with no risk class the least its action can carry', () => {
    const plan = wholePlan()
    const steps = plan.steps as Record<string, unknown>[]
    steps[1] = { action: { type: 'click', selector: '#buy' }, why: 'put a product in the basket' }

    const result = parseTestPlan(plan)
    if (!result.ok) throw new Error(reasonOf(result))

    expect(result.plan.steps[1]?.risk).toBe('write')
    expect(result.repaired).toHaveLength(1)
    expect(result.repaired[0]).toContain('step 1')
    expect(result.repaired[0]).toContain('"write"')
  })

  it('never lowers a risk below the floor', () => {
    // A click is a write whatever a plan says, so the repair may only ever
    // fill a risk in *upwards*. A click that called itself "read" is not an
    // omission — it is a claim, and the gate refuses claims like that
    // (D-035). The validator must not quietly "fix" it into a write, because
    // that would hide the claim from the person who has to approve it.
    const plan = wholePlan()
    const steps = plan.steps as Record<string, unknown>[]
    steps[1] = { action: { type: 'click', selector: '#buy' }, risk: 'read', why: 'x' }

    const result = parseTestPlan(plan)
    if (!result.ok) throw new Error(reasonOf(result))

    expect(result.plan.steps[1]?.risk).toBe('read')
    expect(result.repaired).toEqual([])
  })
})

describe('the malformed plans a model could produce', () => {
  // M3-T3's own verification: "5 malformed model outputs → all rejected,
  // 0 executed". Each entry is a plan that breaks in exactly one way.
  const malformed: { name: string; plan: unknown; says: string }[] = [
    {
      name: 'an action nobody wrote',
      plan: {
        missionId: 'm1-price-check',
        target: DEMO_TARGET,
        steps: [{ action: { type: 'run_script', code: 'rm -rf /' }, risk: 'read' }],
        checks: [],
      },
      says: 'run_script',
    },
    {
      name: 'a check of a kind nobody wrote',
      plan: {
        missionId: 'm1-price-check',
        target: DEMO_TARGET,
        steps: [{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }],
        checks: [{ kind: 'vibes', step: 0 }],
      },
      says: 'vibes',
    },
    {
      name: 'a check about a step that does not exist',
      plan: {
        missionId: 'm1-price-check',
        target: DEMO_TARGET,
        steps: [{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }],
        checks: [{ kind: 'text_is', step: 4, text: 'hello' }],
      },
      says: 'step 4',
    },
    {
      name: 'a payload riding along with a valid action',
      plan: {
        missionId: 'm1-price-check',
        target: DEMO_TARGET,
        steps: [
          {
            action: { type: 'read_text', selector: 'h1', javascript: 'alert(1)' },
            risk: 'read',
          },
        ],
        checks: [],
      },
      says: 'step 0',
    },
    {
      name: 'a plan for no mission at all',
      plan: {
        target: DEMO_TARGET,
        steps: [{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }],
        checks: [],
      },
      says: 'which mission',
    },
  ]

  for (const entry of malformed) {
    it(`refuses ${entry.name}`, () => {
      const reason = reasonOf(parseTestPlan(entry.plan))
      expect(reason).toContain(entry.says)
    })
  }

  it('refuses all of them, and accepts none', () => {
    const accepted = malformed.filter((entry) => parseTestPlan(entry.plan).ok)
    expect(accepted).toEqual([])
  })
})
