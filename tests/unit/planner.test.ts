import { describe, expect, it } from 'vitest'

import { missionPlan } from '@/domain/plans/mission-plans'
import { defaultPlanner, modelPlanner, scriptedPlanner } from '@/domain/plans/planner'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The planner seam (M3-T2).
 *
 * *"Without any API key, a full mission plan is produced; `plannerMode ===
 * 'scripted'`."*
 *
 * Two things are checked here, and they are the two halves of that sentence:
 *
 * - the planner produces a **full** plan — steps with their risk, and the
 *   checks the plan expects — without a key, without a network and without a
 *   browser;
 * - the plan it produces is **validated** (M3-T3), so a shipped plan that has
 *   been broken is refused at the door rather than in the middle of a run.
 *
 * The model planner is here too, because the seam has to be honest about
 * what it does not have: until M3-T1 exists, `mode: 'llm'` must refuse
 * rather than quietly produce a scripted plan and label it `llm` (rule 8).
 */

describe('the scripted planner — the no-key path', () => {
  it('says it is scripted', () => {
    expect(scriptedPlanner().mode).toBe('scripted')
    expect(defaultPlanner().mode).toBe('scripted')
  })

  it('produces a full mission plan without a key', async () => {
    const planner = scriptedPlanner()
    const outcome = await planner.plan({ missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.mode).toBe('scripted')
    expect(outcome.plan.missionId).toBe('m1-price-check')
    // Steps, with their risk and their reason.
    expect(outcome.plan.steps.length).toBeGreaterThan(0)
    for (const step of outcome.plan.steps) {
      expect(['read', 'write', 'destructive']).toContain(step.risk)
    }
    // The expectations it will be judged against.
    expect(outcome.plan.checks.length).toBeGreaterThan(0)
  })

  it('produces a plan that is already whole, so nothing is repaired', async () => {
    const outcome = await scriptedPlanner().plan({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.repaired).toEqual([])
  })

  it('produces a plan the validator accepts', async () => {
    // The two are the same check seen from both sides: the planner validates
    // on the way out, and the validator agrees on the way in.
    const outcome = await scriptedPlanner().plan({
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
    })
    if (!outcome.ok) throw new Error(outcome.reason)

    const validation = parseTestPlan(outcome.plan)
    expect(validation.ok).toBe(true)
  })

  it('says so when the project ships no plan for a mission', async () => {
    const outcome = await scriptedPlanner().plan({
      missionId: 'm1-guard-the-gate',
      target: DEMO_TARGET,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(outcome.reason).toContain('m1-guard-the-gate')
  })
})

describe('the model planner — not built yet', () => {
  it('refuses, and says why', async () => {
    const outcome = await modelPlanner().plan({ missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toContain('M3-T1')
  })

  it('does not fall back to the scripted plan', async () => {
    // Rule 8: every run says where its plan came from. A planner that quietly
    // produced the scripted plan and called itself "llm" would make the label
    // a lie.
    const outcome = await modelPlanner().plan({ missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
  })
})

describe('the shipped plans', () => {
  it('are all whole — every one of them passes the validator unrepaired', () => {
    const plan = missionPlan('m1-price-check', DEMO_TARGET)
    if (plan === undefined) throw new Error('the project ships no plan for m1-price-check')

    const validation = parseTestPlan(plan)
    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    expect(validation.repaired).toEqual([])
  })
})
