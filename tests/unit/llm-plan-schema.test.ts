import { describe, expect, it } from 'vitest'

import { modelPlanToPlan } from '@/llm/plan-schema'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The model's answer, and the plan it becomes.
 *
 * The rule this file exists to keep: **a wrong combination is refused, not
 * repaired.** The model is asked for a flat answer — one object per step,
 * with every field it could need — and this module turns that into real
 * actions and real checks, and lets the project's own strict schemas have
 * the last word.
 *
 * So a step that carries a field its action does not have is refused, a
 * check that carries a field its kind does not have is refused, and a click
 * called `read` is refused. Nothing is tidied up: a plan that says "click
 * this, and also go there" is not a plan a person can be shown.
 *
 * The one thing that *is* repaired is an **omission**: a step with no risk
 * class gets the least its action can carry, and never less (D-043). A
 * refusal is a different thing — a false claim, not a missing field.
 */

const context = { missionId: 'm1-price-check', target: DEMO_TARGET }

/** An answer the model could plausibly write. */
function answer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    steps: [
      { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start at the shop' },
      { type: 'read_text', selector: 'tr.total td.num', why: 'to read the total' },
    ],
    checks: [{ kind: 'text_contains', step: 1, text: '฿' }],
    ...overrides,
  }
}

describe("a model's answer", () => {
  it('becomes a plan', () => {
    const mapped = modelPlanToPlan(answer(), context)

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return

    expect(mapped.plan.missionId).toBe('m1-price-check')
    expect(mapped.plan.steps).toHaveLength(2)
    expect(mapped.plan.steps[0]?.action.type).toBe('navigate')
    expect(mapped.plan.steps[0]?.why).toBe('to start at the shop')
    expect(mapped.plan.checks).toHaveLength(1)
  })

  it('is refused when it is not the shape at all', () => {
    const mapped = modelPlanToPlan({ steps: 'a lot of steps', checks: [] }, context)

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('not a plan')
  })

  it('is refused when a step carries a field its action does not have', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: [
          { type: 'click', selector: 'button', url: 'http://127.0.0.1:3101/', why: 'to click' },
        ],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('"url"')
    expect(mapped.reason).toContain('click')
    // The mapping's own words: the field is dropped when the step is built,
    // so without this refusal the plan would be *accepted* — with the field
    // quietly missing.
    expect(mapped.reason).toContain('which that action does not have')
  })

  it('is refused when a step is missing a field its action needs', () => {
    const mapped = modelPlanToPlan(
      answer({ steps: [{ type: 'click', why: 'to click' }] }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('step 0')
    // The mapping's own refusal, not the plan validator's: the model's step
    // is named here, and the complaint it is given back says which field is
    // missing. The validator would refuse the same plan, but later and in
    // words the model cannot act on.
    expect(mapped.reason).not.toContain('the plan is not a plan the runner can run')
  })

  it('is refused when a step has no reason', () => {
    const mapped = modelPlanToPlan(
      answer({ steps: [{ type: 'read_text', selector: 'tr.total td.num', why: '   ' }] }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('no reason')
  })

  it('is refused when a click is called read', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: [
          { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start' },
          { type: 'click', selector: 'button', why: 'to click', risk: 'read' },
        ],
        // No checks. A check about a step that clicks would be refused by the
        // answerability rule instead, and this test is about the risk floor
        // and about nothing else: a click called "read" is a **false claim**
        // about what the step does, and a false claim is refused rather than
        // quietly fixed.
        checks: [],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('may change the target')
    expect(mapped.reason).toContain('"read"')
  })

  it('is refused when a step asks to be destructive', () => {
    // Only a person can authorise destroying something, and a plan a model
    // wrote cannot carry that permission.
    const mapped = modelPlanToPlan(
      answer({
        steps: [
          { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start' },
          {
            type: 'click',
            selector: 'button',
            why: 'to destroy',
            risk: 'destructive',
          },
        ],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('destructive')
  })

  it('is refused when a check carries a field its kind does not have', () => {
    const mapped = modelPlanToPlan(
      answer({ checks: [{ kind: 'text_is', step: 1, text: 'x', amount: 5 }] }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('"amount"')
    // The mapping's own words: the field is dropped when the check is
    // built, so without this refusal the plan would be *accepted* — with
    // the field quietly missing.
    expect(mapped.reason).toContain('which that kind does not have')
  })

  it('is refused when a term has a sign that is neither added nor taken away', () => {
    const mapped = modelPlanToPlan(
      answer({
        checks: [
          { kind: 'amounts_match', terms: [{ step: 1, sign: 0 }], total: 1, tolerance: 0.01 },
        ],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    // The project's own check schema refuses a bad sign as well, so this
    // assertion names **this** refusal: without it, the plan would still be
    // refused — but by the other layer, and this test would pass for a
    // reason that is not the one it was written for.
    expect(mapped.reason).toContain('a term is either added (1) or taken away (-1)')
  })

  it('is refused when a check is about a step that could never answer it', () => {
    // A text check needs a step that read. The plan validator refuses it
    // while it can still be fixed.
    const mapped = modelPlanToPlan(
      answer({ checks: [{ kind: 'text_contains', step: 0, text: '฿' }] }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('read')
  })

  it('has a step with no risk class given the least its action can carry', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: [
          { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start' },
          { type: 'click', selector: 'button', why: 'to click' },
        ],
        checks: [],
      }),
      context,
    )

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    // A click is a write whatever the plan says.
    expect(mapped.plan.steps[1]?.risk).toBe('write')
    expect(mapped.repaired.join(' ')).toContain('risk class')
  })

  it('keeps a risk the model raised', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: [
          { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start' },
          { type: 'click', selector: 'button', why: 'to click', risk: 'write' },
        ],
        checks: [],
      }),
      context,
    )

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.plan.steps[1]?.risk).toBe('write')
  })
})

/**
 * The security catalogue, over the wire.
 *
 * A model may write a security check, and the mapping has to hold the same
 * line it holds for every other kind: a check that carries a field its kind
 * does not have is **refused**, not tidied up, and a check whose step could
 * never answer it is refused by the plan validator (while the plan can still
 * be fixed).
 */
describe("a model's security checks", () => {
  /** The steps a security scan needs: a page, its response, its cookies. */
  const scanSteps = [
    { type: 'navigate', url: 'http://127.0.0.1:3101/', why: 'to start at the shop' },
    { type: 'read_response', of: 'navigation', why: 'to read the response' },
    { type: 'read_cookies', why: 'to read the cookies' },
    { type: 'read_source', why: 'to read the document' },
  ]

  it('becomes a plan', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: scanSteps,
        checks: [
          { kind: 'header_present', step: 1, header: 'x-content-type-options' },
          { kind: 'header_absent', step: 1, header: 'server' },
          { kind: 'status_is', step: 1, status: 200 },
          { kind: 'cookie_flagged', step: 2, cookie: 'session', flag: 'HttpOnly' },
          { kind: 'cookie_samesite', step: 2, cookie: 'session', sameSite: 'Lax' },
          { kind: 'source_lacks', step: 3, text: 'at Object.<anonymous>' },
          {
            kind: 'location_within_origin',
            step: 0,
            origin: 'http://127.0.0.1:3101',
          },
        ],
      }),
      context,
    )

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.plan.checks).toHaveLength(7)
    expect(mapped.plan.checks[0]?.kind).toBe('header_present')
    expect(mapped.plan.checks[4]?.kind).toBe('cookie_samesite')
    // And the names the checks are about survive the mapping: a header
    // check without its header names nothing, and a cookie check without
    // its cookie name checks nothing.
    expect(mapped.plan.checks[0]).toMatchObject({
      header: 'x-content-type-options',
    })
    expect(mapped.plan.checks[3]).toMatchObject({
      cookie: 'session',
      flag: 'HttpOnly',
    })
  })

  it('is refused when a check carries a field its kind does not have', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: scanSteps,
        checks: [{ kind: 'header_present', step: 1, header: 'x-frame-options', text: 'boom' }],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('"text"')
    expect(mapped.reason).toContain('header_present')
  })

  it('is refused when a check is about a step that could never answer it', () => {
    // A header check needs a step that read a response. The plan validator
    // refuses it while the plan can still be fixed.
    const mapped = modelPlanToPlan(
      answer({
        steps: scanSteps,
        checks: [{ kind: 'header_present', step: 0, header: 'x-frame-options' }],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('read')
  })

  it('is refused when a check names a flag that is not one', () => {
    const mapped = modelPlanToPlan(
      answer({
        steps: scanSteps,
        checks: [{ kind: 'cookie_flagged', step: 2, cookie: 'session', flag: 'SameSite' }],
      }),
      context,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('not a plan')
  })
})
