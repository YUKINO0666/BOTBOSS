import { describe, expect, it } from 'vitest'

import { judgeSuggestion } from '@/domain/exploration/suggestion'
import { missionSuggestions } from '@/domain/exploration/mission-suggestions'
import { missionPlan, MISSION_PLAN_IDS } from '@/domain/plans/mission-plans'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The suggestions the project ships.
 *
 * Two things are being proved here:
 *
 * 1. **Every shipped suggestion is a valid one** — it survives the judgement in
 *    `src/domain/exploration/suggestion.ts`: whole, in scope, not destructive,
 *    and within the budget the mission's own run leaves behind.
 * 2. **The bound is real** — the budget is the run's *remaining* budget, so a
 *    mission whose plan uses most of the 30 actions has little left, and a
 *    suggestion that needs more than that is refused.
 *
 * The suggestion *runs* against the real demo in
 * `tests/unit/mission-suggestion-runs.test.ts`, and each check is proved able
 * to fail there.
 */

/** What a mission's own run leaves behind. */
function remainingAfter(missionId: string): number {
  const plan = missionPlan(missionId, DEMO_TARGET)
  expect(plan).toBeDefined()
  if (plan === undefined) return 0
  return DEFAULT_RUN_BUDGET.maxActions - plan.steps.length
}

describe('the shipped suggestions', () => {
  it('ships an explorer and a chaos suggestion for every mission', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const suggestions = missionSuggestions(missionId, DEMO_TARGET)

      expect(suggestions.map((s) => s.suggestion.origin)).toEqual(['explorer', 'chaos'])
    }
  })

  it('ships nothing for a mission the project does not have', () => {
    expect(missionSuggestions('m1-not-a-mission', DEMO_TARGET)).toEqual([])
  })

  it('gives every suggestion a stable id of its own', () => {
    const ids: string[] = []

    for (const missionId of MISSION_PLAN_IDS) {
      for (const suggestion of missionSuggestions(missionId, DEMO_TARGET)) {
        ids.push(suggestion.id)
        expect(suggestion.id).toContain(missionId)
      }
    }

    expect(new Set(ids).size).toBe(ids.length)
  })

  it('passes the judgement, within the budget the run leaves behind', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      const remaining = remainingAfter(missionId)

      for (const suggestion of missionSuggestions(missionId, DEMO_TARGET)) {
        const verdict = judgeSuggestion({
          suggestion: suggestion.suggestion,
          target: DEMO_TARGET,
          spend: { actionsUsed: DEFAULT_RUN_BUDGET.maxActions - remaining, elapsedMs: 0 },
          budget: DEFAULT_RUN_BUDGET,
        })

        expect(
          verdict.ok,
          `${suggestion.id} was refused: ${verdict.ok ? '' : verdict.reason}`,
        ).toBe(true)
        if (!verdict.ok) continue
        expect(verdict.actions).toBeLessThanOrEqual(remaining)
        expect(verdict.remainingActions).toBe(remaining)
      }
    }
  })

  it('is refused when the run has already spent the budget it had left', () => {
    const suggestions = missionSuggestions('m1-price-check', DEMO_TARGET)
    const suggestion = suggestions[0]
    expect(suggestion).toBeDefined()
    if (suggestion === undefined) return

    const verdict = judgeSuggestion({
      suggestion: suggestion.suggestion,
      target: DEMO_TARGET,
      spend: { actionsUsed: DEFAULT_RUN_BUDGET.maxActions, elapsedMs: 0 },
      budget: DEFAULT_RUN_BUDGET,
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('BUDGET_EXHAUSTED')
  })

  it('leaves the inventory mission exactly the two actions it has left', () => {
    expect(remainingAfter('m1-invisible-inventory')).toBe(2)

    for (const suggestion of missionSuggestions('m1-invisible-inventory', DEMO_TARGET)) {
      expect(suggestion.suggestion.steps.length).toBe(2)
    }
  })

  it('says why every suggestion follows from the run', () => {
    for (const missionId of MISSION_PLAN_IDS) {
      for (const suggestion of missionSuggestions(missionId, DEMO_TARGET)) {
        expect(suggestion.suggestion.why.trim().length).toBeGreaterThan(0)
        expect(suggestion.suggestion.title.trim().length).toBeGreaterThan(0)
      }
    }
  })
})
