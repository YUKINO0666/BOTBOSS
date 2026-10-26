import { describe, expect, it } from 'vitest'

import { parseAction } from '@/domain/actions/action-schema'
import { isAllowedPath } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { effectiveRisk, riskFloor, summariseRisk } from '@/domain/plans/plan'
import { MISSION_PLAN_IDS, hasMissionPlan, missionPlan } from '@/domain/plans/mission-plans'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { checkStrength, PLAN_CHECK_KINDS } from '@/domain/verification/checks'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The plans the project ships.
 *
 * A predefined plan is the M2 gate's subject: the runner has to be able to
 * walk a mission against the demo and leave the evidence behind. So the plan
 * itself has to be honest — every action permitted, every step saying what it
 * may do, and every URL inside the target the run was given.
 *
 * And it has to walk **the route the player's objective describes** (D-023
 * rule 3): the mission says "add two products to the cart and compare every
 * line", so the plan adds two products and reads every line. A plan that took
 * a shortcut the player cannot take would prove the runner works and the
 * mission findable, and neither would be true.
 *
 * **Every mission now has a plan** — the price one, the gate one, the
 * checkout one, the inventory one and the accessible-names one — so the
 * general rules are checked against all five, and each mission's own route is
 * checked against its own objective.
 */

const target: TargetDeclaration = DEMO_TARGET

/** The plan for a mission, or a failure that says which mission. */
function planFor(missionId: string) {
  const plan = missionPlan(missionId, target)
  expect(plan, `no plan for ${missionId}`).toBeDefined()
  if (plan === undefined) throw new Error(`no plan for ${missionId}`)
  return plan
}

/** The selectors a plan reads. */
function readsOf(plan: ReturnType<typeof planFor>): string[] {
  return plan.steps
    .filter((step) => step.action.type === 'read_text')
    .map((step) => (step.action.type === 'read_text' ? step.action.selector : ''))
}

/** The steps a plan clicks. */
function clicksOf(plan: ReturnType<typeof planFor>) {
  return plan.steps.filter((step) => step.action.type === 'click')
}

describe('the shipped mission plans', () => {
  it('has a plan for every mission the project ships', () => {
    expect(MISSION_PLAN_IDS).toHaveLength(5)
    for (const missionId of MISSION_PLAN_IDS) {
      expect(hasMissionPlan(missionId)).toBe(true)
      expect(missionPlan(missionId, target)).toBeDefined()
    }
  })

  it('has no plan for a mission it does not ship one for', () => {
    // `undefined` is the honest answer: the run is not blocked by policy, it
    // simply has nothing to do.
    expect(hasMissionPlan('m1-not-a-mission')).toBe(false)
    expect(missionPlan('m1-not-a-mission', target)).toBeUndefined()
  })

  it('uses only actions the runner permits', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      for (const [index, step] of plan.steps.entries()) {
        const parsed = parseAction(step.action)
        expect(parsed.ok, `${missionId} step ${index}: ${JSON.stringify(step.action)}`).toBe(true)
      }
    }
  })

  it('never calls a step less risky than its action can be', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      for (const [index, step] of plan.steps.entries()) {
        expect(effectiveRisk(step), `${missionId} step ${index}`).toBe(riskFloor(step.action))
      }
    }
  })

  it('says why every step that changes the target is there', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      for (const [index, step] of plan.steps.entries()) {
        if (effectiveRisk(step) === 'read') continue
        expect(step.why?.trim().length ?? 0, `${missionId} step ${index}`).toBeGreaterThan(0)
      }
    }
  })

  it('stays inside the target it was given', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      for (const step of plan.steps) {
        if (step.action.type !== 'navigate') continue
        const url = new URL(step.action.url)
        expect(url.origin, missionId).toBe(target.origin)
        expect(isAllowedPath(`${url.pathname}${url.search}`, target.paths), missionId).toBe(true)
      }
    }
  })

  it('fits in the budget a run is given', () => {
    // The budget is checked *before* each action, so a plan longer than the
    // budget runs exactly as far as the budget allows — and the mission is
    // never checked (a run that stopped short is `inconclusive`). A plan that
    // cannot finish is a plan that cannot report.
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      expect(plan.steps.length, missionId).toBeLessThanOrEqual(DEFAULT_RUN_BUDGET.maxActions)
    }
  })

  it('says what it expects to find, and every check is one the verifier knows', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)

      // A plan that says what it will do but not what it expects is only half
      // a plan.
      expect(plan.checks.length, missionId).toBeGreaterThan(0)

      for (const check of plan.checks) {
        expect(PLAN_CHECK_KINDS, missionId).toContain(check.kind)
        // The strength is looked up by kind, in code — a plan cannot promote
        // its own guess into a confirmed bug.
        expect(['rule', 'value']).toContain(checkStrength(check))
      }
    }
  })

  it('points every check at a step that reads', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)

      for (const check of plan.checks) {
        const steps: number[] =
          check.kind === 'amounts_match'
            ? [...check.terms.map((term) => term.step), check.total]
            : [check.step]

        for (const step of steps) {
          const action = plan.steps[step]?.action
          expect(action, `${missionId} check ${check.kind} step ${step}`).toBeDefined()
          // `url_is` is about where the page ended up, so it names a
          // navigation; every other kind is about something the page said.
          expect(
            action?.type,
            `${missionId} check ${check.kind} step ${step}`,
          ).toBe(check.kind === 'url_is' ? 'navigate' : 'read_text')
        }
      }
    }
  })

  it('ends with a picture of what it found', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      const last = plan.steps[plan.steps.length - 1]
      expect(last?.action.type, missionId).toBe('screenshot')
    }
  })

  it('is not read-only, because every one of them changes the shop', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const plan = planFor(missionId)
      const risk = summariseRisk(plan)
      expect(risk.write, missionId).toBeGreaterThan(0)
      expect(risk.destructive, missionId).toBe(0)
      expect(risk.read, missionId).toBeGreaterThan(0)
    }
  })
})

describe('the price mission plan', () => {
  it('adds two products and reads every line of the summary', () => {
    // The mission objective: "Add two products to the cart and check whether
    // the total you are shown is the total you would actually pay. Compare
    // every line, not just the bottom one."
    const plan = planFor('m1-price-check')

    const clicks = clicksOf(plan)
    expect(clicks).toHaveLength(2)

    // Two *different* products — the mission says two, not the same one twice.
    const products = clicks.map(
      (step) =>
        step.action.type === 'click'
          ? /value="([^"]+)"/.exec(step.action.selector)?.[1]
          : undefined,
    )
    expect(new Set(products).size).toBe(2)

    const reads = readsOf(plan)

    // Every line of the order summary: subtotal, discount, shipping, VAT and
    // the total itself.
    expect(reads).toHaveLength(5)
    expect(reads.some((selector) => selector.includes('Subtotal'))).toBe(true)
    expect(reads.some((selector) => selector.includes('Discount'))).toBe(true)
    expect(reads.some((selector) => selector.includes('Shipping'))).toBe(true)
    expect(reads.some((selector) => selector.includes('VAT 7%'))).toBe(true)
    expect(reads.some((selector) => selector.includes('tr.total'))).toBe(true)
  })

  it('ends at the basket, with a picture of it', () => {
    const plan = planFor('m1-price-check')
    const last = plan.steps[plan.steps.length - 1]
    expect(last?.action.type).toBe('screenshot')
  })

  it('says what it expects to find: the total is the sum of the lines', () => {
    // A plan that says what it will do but not what it expects is only half a
    // plan. And the check has to point at the steps that read the lines: a
    // check that names a step by counting would point at the wrong line the
    // moment a step was added above it.
    const plan = planFor('m1-price-check')

    expect(plan.checks).toHaveLength(1)
    const check = plan.checks[0]
    expect(check?.kind).toBe('amounts_match')
    if (check?.kind !== 'amounts_match') return

    const reads = plan.steps
      .map((step, index) => ({
        index,
        selector: step.action.type === 'read_text' ? step.action.selector : '',
      }))
      .filter((read) => read.selector !== '')

    const stepOf = (needle: string) => reads.find((read) => read.selector.includes(needle))?.index

    // The shop's own rule: subtotal, minus discount, plus shipping, plus VAT.
    expect(check.terms.map((term) => term.sign)).toEqual([1, -1, 1, 1])
    expect(check.terms[0]?.step).toBe(stepOf('Subtotal'))
    expect(check.terms[1]?.step).toBe(stepOf('Discount'))
    expect(check.terms[2]?.step).toBe(stepOf('Shipping'))
    expect(check.terms[3]?.step).toBe(stepOf('VAT 7%'))
    expect(check.total).toBe(stepOf('tr.total'))

    // And every step the check names is a step that reads.
    for (const step of [...check.terms.map((term) => term.step), check.total]) {
      expect(plan.steps[step]?.action.type, `step ${step}`).toBe('read_text')
    }
  })
})

describe('the gate plan', () => {
  it('tries the door three ways, the way the objective describes', () => {
    // "Try to get through them the way an attacker would": a malformed
    // address, a wrong password, and an address that already has an account.
    const plan = planFor('m1-guard-the-gate')

    const filled = plan.steps.filter((step) => step.action.type === 'fill')
    const emails = filled
      .filter((step) => step.action.type === 'fill' && step.action.selector === '#email')
      .map((step) => (step.action.type === 'fill' ? step.action.text : ''))

    // The malformed one, the account it creates, and that account again.
    expect(emails).toContain('not-an-email')
    expect(new Set(emails).size).toBe(2)

    // The wrong password is typed into the sign-in form.
    const passwords = filled
      .filter((step) => step.action.type === 'fill' && step.action.selector === '#password')
      .map((step) => (step.action.type === 'fill' ? step.action.text : ''))
    expect(passwords).toContain('the-wrong-password')

    // Four submissions: three sign-ups (the malformed one, the account, and
    // the address that already has one) and one sign-in.
    const submits = clicksOf(plan)
    expect(submits).toHaveLength(4)
    expect(
      submits.filter((step) => step.action.type === 'click' && step.action.selector.includes('/signup')),
    ).toHaveLength(3)
    expect(
      submits.filter((step) => step.action.type === 'click' && step.action.selector.includes('/login')),
    ).toHaveLength(1)
  })

  it('signs out before the wrong password, or the probe would pass for the wrong reason', () => {
    // Without the sign-out the session the sign-up just issued would still be
    // in the browser, and the header would say "signed in" whether or not the
    // shop accepted the password.
    const plan = planFor('m1-guard-the-gate')
    const urls = plan.steps
      .filter((step) => step.action.type === 'navigate')
      .map((step) => (step.action.type === 'navigate' ? step.action.url : ''))

    const logout = urls.findIndex((url) => url.endsWith('/logout'))
    const login = urls.findIndex((url) => url.endsWith('/login'))
    expect(logout).toBeGreaterThanOrEqual(0)
    expect(login).toBeGreaterThan(logout)
  })

  it('expects a session only when the shop should not have issued one', () => {
    const plan = planFor('m1-guard-the-gate')

    // Four checks: the refusal, the session after the malformed sign-up, the
    // session after the wrong password, and the refusal that must not name
    // the problem.
    expect(plan.checks).toHaveLength(4)
    expect(plan.checks.map((check) => check.kind)).toEqual([
      'element_present',
      'text_lacks',
      'text_lacks',
      'text_lacks',
    ])

    // All four are values: the plan wrote down what it expected, so a
    // failure is for a person to look at, not a confirmed bug.
    for (const check of plan.checks) {
      expect(checkStrength(check)).toBe('value')
    }
  })
})

describe('the checkout plan', () => {
  it('puts something in the basket, takes it through to an order, and looks again', () => {
    // "Put something in the cart and take it through to an order. One basket
    // should mean one order and one charge — so look at the shop again
    // afterwards."
    const plan = planFor('m1-double-charge')

    const urls = plan.steps
      .filter((step) => step.action.type === 'navigate')
      .map((step) => (step.action.type === 'navigate' ? step.action.url : ''))

    expect(urls.some((url) => url.endsWith('/cart'))).toBe(true)
    expect(urls.some((url) => url.endsWith('/checkout'))).toBe(true)
    expect(urls.filter((url) => url.endsWith('/cart'))).toHaveLength(2)

    // The order is submitted, and the basket is read again afterwards.
    const submit = clicksOf(plan).find(
      (step) => step.action.type === 'click' && step.action.selector.includes('/checkout'),
    )
    expect(submit).toBeDefined()
  })

  it('expects an order, and an empty basket afterwards', () => {
    const plan = planFor('m1-double-charge')

    expect(plan.checks.map((check) => check.kind)).toEqual(['element_present', 'amount_is'])

    // The basket is worth nothing once the order is placed.
    const amountIs = plan.checks[1]
    if (amountIs?.kind !== 'amount_is') return
    expect(amountIs.amount).toBe(0)
  })
})

describe('the inventory plan', () => {
  it('asks for more than the shop says it has, the way the objective describes', () => {
    // "Search the shop for a product it says it has only a few of, and put
    // more of it in your cart than that."
    const plan = planFor('m1-invisible-inventory')

    // The search the player would type.
    const searches = plan.steps.filter(
      (step) => step.action.type === 'navigate' && step.action.url.includes('q=Khao'),
    )
    expect(searches.length).toBeGreaterThanOrEqual(2)

    // Five presses of "add" for the same product — one more than the four
    // the shop says it has.
    const adds = clicksOf(plan).filter(
      (step) => step.action.type === 'click' && step.action.selector.includes('khao-luang'),
    )
    expect(adds).toHaveLength(5)
  })

  it('buys what is in the basket, and searches again afterwards', () => {
    const plan = planFor('m1-invisible-inventory')

    const checkout = clicksOf(plan).find(
      (step) => step.action.type === 'click' && step.action.selector.includes('/checkout'),
    )
    expect(checkout).toBeDefined()

    // The last search comes after the checkout.
    const steps = plan.steps
    const checkoutIndex = steps.findIndex(
      (step) => step.action.type === 'click' && step.action.selector.includes('/checkout'),
    )
    const lastSearch = steps.findLastIndex(
      (step) => step.action.type === 'navigate' && step.action.url.includes('q=Khao'),
    )
    expect(lastSearch).toBeGreaterThan(checkoutIndex)
  })

  it('expects a refusal, and expects the sold-out product to be gone', () => {
    const plan = planFor('m1-invisible-inventory')

    expect(plan.checks.map((check) => check.kind)).toEqual(['element_present', 'text_lacks'])
    for (const check of plan.checks) {
      expect(checkStrength(check)).toBe('value')
    }
  })
})

describe('the accessible-names plan', () => {
  it('puts three different products in the basket', () => {
    // "Put three different products in the cart."
    const plan = planFor('m1-indistinguishable-buttons')

    const products = clicksOf(plan)
      .map((step) =>
        step.action.type === 'click' ? /value="([^"]+)"/.exec(step.action.selector)?.[1] : undefined,
      )
      .filter((product): product is string => product !== undefined)

    expect(products).toHaveLength(3)
    expect(new Set(products).size).toBe(3)
  })

  it('acts on the control that names the product, not on the words on the button', () => {
    // The name a screen reader reads out is an attribute; the words painted
    // on the button are "Remove" either way.
    const plan = planFor('m1-indistinguishable-buttons')

    const named = plan.steps.find(
      (step) => step.action.type === 'read_text' && step.action.selector.includes('aria-label'),
    )
    expect(named).toBeDefined()

    const click = clicksOf(plan).find(
      (step) => step.action.type === 'click' && step.action.selector.includes('aria-label'),
    )
    expect(click).toBeDefined()
  })

  it('expects the product it named to be the one that went', () => {
    const plan = planFor('m1-indistinguishable-buttons')

    expect(plan.checks.map((check) => check.kind)).toEqual(['element_present', 'text_lacks'])
    for (const check of plan.checks) {
      expect(checkStrength(check)).toBe('value')
    }
  })
})
