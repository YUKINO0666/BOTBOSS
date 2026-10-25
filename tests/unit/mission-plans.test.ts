import { describe, expect, it } from 'vitest'

import { parseAction } from '@/domain/actions/action-schema'
import { isAllowedPath } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { effectiveRisk, riskFloor, summariseRisk } from '@/domain/plans/plan'
import { hasMissionPlan, missionPlan } from '@/domain/plans/mission-plans'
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
 */

const target: TargetDeclaration = DEMO_TARGET

describe('the shipped mission plans', () => {
  it('has a plan for the price-check mission and says so', () => {
    expect(hasMissionPlan('m1-price-check')).toBe(true)
    expect(missionPlan('m1-price-check', target)).toBeDefined()
  })

  it('has no plan for a mission it does not ship one for', () => {
    // `undefined` is the honest answer: the run is not blocked by policy, it
    // simply has nothing to do.
    expect(hasMissionPlan('m1-guard-the-gate')).toBe(false)
    expect(missionPlan('m1-guard-the-gate', target)).toBeUndefined()
  })

  it('uses only actions the runner permits', () => {
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    for (const [index, step] of plan.steps.entries()) {
      const parsed = parseAction(step.action)
      expect(parsed.ok, `step ${index}: ${JSON.stringify(step.action)}`).toBe(true)
    }
  })

  it('never calls a step less risky than its action can be', () => {
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    for (const [index, step] of plan.steps.entries()) {
      expect(effectiveRisk(step), `step ${index}`).toBe(riskFloor(step.action))
    }
  })

  it('says why every step that changes the target is there', () => {
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    for (const [index, step] of plan.steps.entries()) {
      if (effectiveRisk(step) === 'read') continue
      expect(step.why?.trim().length ?? 0, `step ${index}`).toBeGreaterThan(0)
    }
  })

  it('stays inside the target it was given', () => {
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    for (const step of plan.steps) {
      if (step.action.type !== 'navigate') continue
      const url = new URL(step.action.url)
      expect(url.origin).toBe(target.origin)
      expect(isAllowedPath(`${url.pathname}${url.search}`, target.paths)).toBe(true)
    }
  })

  it('is not read-only, because it puts things in the basket', () => {
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    const risk = summariseRisk(plan)
    expect(risk.write).toBe(2)
    expect(risk.destructive).toBe(0)
    expect(risk.read).toBeGreaterThan(0)
  })

  it('adds two products and reads every line of the summary', () => {
    // The mission objective: "Add two products to the cart and check whether
    // the total you are shown is the total you would actually pay. Compare
    // every line, not just the bottom one."
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    const clicks = plan.steps.filter((step) => step.action.type === 'click')
    expect(clicks).toHaveLength(2)

    // Two *different* products — the mission says two, not the same one twice.
    const products = clicks.map(
      (step) =>
        step.action.type === 'click'
          ? /value="([^"]+)"/.exec(step.action.selector)?.[1]
          : undefined,
    )
    expect(new Set(products).size).toBe(2)

    const reads = plan.steps
      .filter((step) => step.action.type === 'read_text')
      .map((step) => (step.action.type === 'read_text' ? step.action.selector : ''))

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
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

    const last = plan.steps[plan.steps.length - 1]
    expect(last?.action.type).toBe('screenshot')
  })

  it('says what it expects to find: the total is the sum of the lines', () => {
    // A plan that says what it will do but not what it expects is only half a
    // plan. And the check has to point at the steps that read the lines: a
    // check that names a step by counting would point at the wrong line the
    // moment a step was added above it.
    const plan = missionPlan('m1-price-check', target)
    expect(plan).toBeDefined()
    if (plan === undefined) return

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
