import { describe, expect, it } from 'vitest'

import { judgeSuggestion, type ExplorationSuggestion } from '@/domain/exploration/suggestion'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The judgement a suggestion has to pass.
 *
 * Spec §6 stage 3 lists what a new action must do — stay inside the
 * authorized scope, respect the remaining budget, avoid destructive
 * operations, be validated before execution, and require human confirmation
 * when the action is ambiguous or risky. This file is that list, tested.
 *
 * The order the rules are applied in matters and is part of what is being
 * tested: a suggestion that is *also* over budget is still reported as
 * over budget, but a suggestion that is not a suggestion at all is reported
 * as that — before anything else is said about it.
 */

/** A suggestion with whatever the test wants changed about it. */
function suggestionWith(overrides: Partial<ExplorationSuggestion> = {}): ExplorationSuggestion {
  return {
    origin: 'explorer',
    title: 'A suggestion',
    why: 'because the run found something worth looking at',
    ambiguous: false,
    steps: [
      { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
      { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
    ],
    checks: [{ kind: 'element_present', step: 1 }],
    ...overrides,
  }
}

/** Judge a suggestion with the default budget and nothing spent yet. */
function judge(suggestion: unknown, actionsUsed = 0) {
  return judgeSuggestion({
    suggestion,
    target: DEMO_TARGET,
    spend: { actionsUsed, elapsedMs: 0 },
    budget: DEFAULT_RUN_BUDGET,
  })
}

describe('a suggestion', () => {
  it('is allowed when it is whole, in scope and within the budget', () => {
    const verdict = judge(suggestionWith())

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.actions).toBe(2)
    expect(verdict.remainingActions).toBe(DEFAULT_RUN_BUDGET.maxActions)
    expect(verdict.confirmation).toBe('standard')
  })

  it('is refused when it is not a suggestion at all', () => {
    const verdict = judge({ ...suggestionWith(), extra: 'a field a suggestion does not have' })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
    expect(verdict.reason).toContain('extra')
  })

  it('is refused when it has no steps', () => {
    const verdict = judge(suggestionWith({ steps: [] }))

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
  })

  it('is refused when it expects nothing', () => {
    const verdict = judge(suggestionWith({ checks: [] }))

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
    expect(verdict.reason).toContain('expects nothing')
  })

  it('is refused when it does not say what it proposes', () => {
    const verdict = judge(suggestionWith({ title: '   ' }))

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
  })

  it('is refused when it does not say why', () => {
    const verdict = judge(suggestionWith({ why: '' }))

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
    expect(verdict.reason).toContain('why')
  })

  it('is refused when a step calls a click read-only', () => {
    const verdict = judge(
      suggestionWith({
        steps: [
          { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
          {
            action: { type: 'click', selector: '#buy' },
            risk: 'read',
            why: 'put something in the basket',
          },
          { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
        ],
        checks: [{ kind: 'element_present', step: 2 }],
      }),
    )

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('RISK_TOO_LOW')
  })

  it('is refused when a step that changes the target does not say why', () => {
    const verdict = judge(
      suggestionWith({
        steps: [
          { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
          { action: { type: 'click', selector: '#buy' }, risk: 'write' },
          { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
        ],
        checks: [{ kind: 'element_present', step: 2 }],
      }),
    )

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
    expect(verdict.reason).toContain('does not say why')
  })

  it('is refused when it goes somewhere the target did not allow', () => {
    const verdict = judge(
      suggestionWith({
        steps: [
          { action: { type: 'navigate', url: 'http://127.0.0.1:3101/__test__/reset' }, risk: 'read' },
          { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
        ],
        checks: [{ kind: 'element_present', step: 1 }],
      }),
    )

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('OUT_OF_SCOPE')
    expect(verdict.reason).toContain('/__test__/reset')
  })

  it('is refused when it goes to another host entirely', () => {
    const verdict = judge(
      suggestionWith({
        steps: [
          { action: { type: 'navigate', url: 'http://example.com/' }, risk: 'read' },
          { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
        ],
        checks: [{ kind: 'element_present', step: 1 }],
      }),
    )

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('OUT_OF_SCOPE')
  })

  it('is refused when it asks for something destructive', () => {
    const verdict = judge(
      suggestionWith({
        steps: [
          { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
          {
            action: { type: 'click', selector: '#buy' },
            risk: 'destructive',
            why: 'take the whole shop down',
          },
          { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
        ],
        checks: [{ kind: 'element_present', step: 2 }],
      }),
    )

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
  })

  // The named verification of M3-T4:
  // "Unit: a suggestion exceeding budget is refused".
  it('is refused when it needs more actions than the run has left', () => {
    const verdict = judge(suggestionWith(), DEFAULT_RUN_BUDGET.maxActions - 1)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('BUDGET_EXHAUSTED')
    expect(verdict.reason).toContain('2 actions')
    expect(verdict.reason).toContain('1 left')
  })

  it('is refused when the run used every action it had', () => {
    const verdict = judge(suggestionWith(), DEFAULT_RUN_BUDGET.maxActions)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('BUDGET_EXHAUSTED')
    expect(verdict.reason).toContain('nothing left')
  })

  it('fits exactly when it uses every action the run has left', () => {
    const verdict = judge(suggestionWith(), DEFAULT_RUN_BUDGET.maxActions - 2)

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.remainingActions).toBe(2)
  })

  it('needs an explicit confirmation when it may change the target', () => {
    const verdict = judge(
      suggestionWith({
        steps: [
          { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
          {
            action: { type: 'click', selector: '#buy' },
            risk: 'write',
            why: 'put something in the basket',
          },
          { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
        ],
        checks: [{ kind: 'element_present', step: 2 }],
      }),
    )

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.confirmation).toBe('explicit')
    expect(verdict.needs.join(' ')).toContain('state')
  })

  it('needs an explicit confirmation when the proposer is not sure', () => {
    const verdict = judge(suggestionWith({ ambiguous: true }))

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.confirmation).toBe('explicit')
    expect(verdict.needs.join(' ')).toContain('not sure')
  })

  it('is refused when a check is about a step that could never answer it', () => {
    const verdict = judge(
      suggestionWith({
        steps: [{ action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' }],
        checks: [{ kind: 'text_contains', step: 0, text: 'anything' }],
      }),
    )

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('INVALID_SUGGESTION')
  })
})
