import { describe, expect, it } from 'vitest'

import { missionPlan } from '@/domain/plans/mission-plans'
import { defaultPlanner, scriptedPlanner } from '@/domain/plans/planner'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { modelPlanner } from '@/llm/model-planner'
import type { LlmProvider } from '@/llm/provider'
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
    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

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
      kind: 'mission',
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
      kind: 'mission',
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
    })
    if (!outcome.ok) throw new Error(outcome.reason)

    const validation = parseTestPlan(outcome.plan)
    expect(validation.ok).toBe(true)
  })

  it('refuses an objective the person wrote (M11-T1)', async () => {
    // **The scripted planner answers for the project's five missions** ✅ ✅
    // and for nothing else ✅ ✅. An objective someone wrote has **no shipped
    // plan** ✅ ✅, and a scripted plan wearing the label of another one would
    // be a lie the report would carry ✅ ✅ (rule 8 ✅ ✅).
    const outcome = await scriptedPlanner().plan({
      kind: 'objective',
      brief: { objective: 'the discount code is not applied to my basket', expectations: [] },
      target: DEMO_TARGET,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(outcome.reason).toContain('objective')
  })

  it('says so when the project ships no plan for a mission', async () => {
    const outcome = await scriptedPlanner().plan({
      kind: 'mission',
      missionId: 'm1-not-a-mission',
      target: DEMO_TARGET,
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(outcome.reason).toContain('m1-not-a-mission')
  })
})

/**
 * The model planner (M3-T1).
 *
 * The model planner now exists — it lives in `src/llm/`, because it holds a
 * credential and talks to a network, and this module stays pure. What is
 * checked here is the part of it that is about the **seam** rather than about
 * the model: it says it is `llm`, it refuses rather than falling back to the
 * scripted plan, and its refusal says why.
 *
 * The planner's own behaviour — the prompt, the answer, the mapping — is in
 * `tests/unit/llm-model-planner.test.ts`.
 */

/** A provider that cannot answer. */
const silentProvider: LlmProvider = {
  name: 'silent',
  async complete() {
    return { ok: false as const, code: 'NETWORK' as const, reason: 'the provider is not there' }
  },
}

/** A page reader with one page to show. */
const onePage = async () => ({
  pages: [{ url: 'http://127.0.0.1:3101/', status: 200, body: '<html></html>', truncated: false }],
  refused: [],
})

/** A page reader that has nothing to read. */
const noPages = async () => ({ pages: [], refused: [] })

describe('the model planner', () => {
  it('says it is llm', () => {
    expect(modelPlanner({ provider: silentProvider, readPages: onePage }).mode).toBe('llm')
  })

  it('refuses, and says why, when the model cannot be reached', async () => {
    const planner = modelPlanner({ provider: silentProvider, readPages: onePage })
    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toContain('the provider is not there')
  })

  it('refuses to write a plan from the brief alone', async () => {
    // The model's only look at the target is the pages it is given. Without
    // them a plan would carry selectors nobody has seen, and the person
    // would be asked to approve a page full of guesses.
    const planner = modelPlanner({ provider: silentProvider, readPages: noPages })
    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('TARGET_UNREACHABLE')
    expect(outcome.reason).toContain('guess')
  })

  it('does not fall back to the scripted plan', async () => {
    // Rule 8: every run says where its plan came from. A planner that quietly
    // produced the scripted plan and called itself "llm" would make the label
    // a lie.
    const planner = modelPlanner({ provider: silentProvider, readPages: onePage })
    const outcome = await planner.plan({ kind: 'mission', missionId: 'm1-price-check', target: DEMO_TARGET })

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
