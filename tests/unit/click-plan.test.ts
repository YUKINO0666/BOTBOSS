import { describe, expect, it } from 'vitest'

import {
  clickPlanFor,
  selectorFrom,
  shopPathOf,
  type ElementPart,
} from '@/domain/arena/click-plan'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The plan a **click in the shop** becomes (D-152, GAME.md §7.7).
 *
 * The shop in the Web World is the target under test, and a click in it used
 * to do nothing. The PM's answer: **the click becomes a proposal** — the
 * arena builds a plan from the click, shows it the way it shows every plan,
 * and the person confirms it before anything runs (D-035).
 *
 * ## What this file proves
 *
 * 1. **The plan says what the click was** — the page, the element, and a
 *    reason that says a person asked for it.
 * 2. **It claims nothing** — there are no checks, so a peek can never come
 *    back with a finding (the market's look follows the same rule, D-125).
 * 3. **It says where it came from** — `player`, and not `scripted`, because a
 *    reader told *"this was scripted"* would think the arena chose to click
 *    that (rule 8).
 * 4. **The permitted actions do not widen** — `navigate`, `click` and
 *    `screenshot`, all three of which the runner already had (spec §9 rule 4).
 * 5. **The shop's own path is the path** — the arena serves the shop under
 *    its own prefix (D-071 §4), and the runner goes to the shop's own path
 *    (D-024).
 * 6. **A click outside the target's own declaration is refused**, with the
 *    reason, before anybody is shown a plan.
 * 7. **The selector names the element** — by its own attributes first, and
 *    only then by its place in the page.
 *
 * Pure: no browser, no DOM, no I/O.
 */

/** A click on the shop's front page. */
const CLICK = { path: '/shop/', selector: 'button[type="submit"]' }

describe("the plan a click in the shop becomes", () => {
  it('goes to the page, clicks the thing, and takes the picture', () => {
    const outcome = clickPlanFor('m1-price-check', DEMO_TARGET, CLICK)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.plan.steps.map((step) => step.action.type)).toEqual([
      'navigate',
      'click',
      'screenshot',
    ])
    // **The shop's own path** — the arena serves the shop under a prefix,
    // and the runner goes to the shop's own address (D-024, D-071 §4).
    expect(outcome.plan.steps[0]?.action).toEqual({
      type: 'navigate',
      url: `${DEMO_TARGET.origin}/`,
    })
    // **The element the player clicked** — the selector the browser built.
    expect(outcome.plan.steps[1]?.action).toEqual({
      type: 'click',
      selector: 'button[type="submit"]',
    })
  })

  it('claims nothing, so a peek can never come back with a finding', () => {
    const outcome = clickPlanFor('m1-price-check', DEMO_TARGET, CLICK)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // **No checks** — the market's look follows the same rule (D-125).
    expect(outcome.plan.checks).toEqual([])
  })

  it('says a person asked for it, and not that the arena wrote it down', () => {
    const outcome = clickPlanFor('m1-price-check', DEMO_TARGET, CLICK)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // **Rule 8** — a label that can lie is worse than no label.
    expect(outcome.mode).toBe('player')
    expect(outcome.mode).not.toBe('scripted')
    // **And the step says why it is there** — a step that may change the
    // target has to say so (D-035, the gate).
    expect(outcome.plan.steps[1]?.why).toBe(outcome.why)
    expect(outcome.why.length).toBeGreaterThan(0)
  })

  it('does not widen the permitted actions', () => {
    const outcome = clickPlanFor('m1-price-check', DEMO_TARGET, CLICK)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // **Three actions, all of them the runner already had** (spec §9 rule 4).
    const types = new Set(outcome.plan.steps.map((step) => step.action.type))
    expect([...types].sort()).toEqual(['click', 'navigate', 'screenshot'])
  })

  it('goes to the shop\'s own path, not the one the frame was served under', () => {
    // **The frame is served under the arena's prefix** (D-071 §4) ✅ ✅ and
    // the runner goes to the shop's own address ✅ ✅ (D-024 ✅ ✅).
    expect(shopPathOf('/shop/')).toBe('/')
    expect(shopPathOf('/shop')).toBe('/')
    expect(shopPathOf('/shop/product/doi-tang-kolo')).toBe('/product/doi-tang-kolo')
    expect(shopPathOf('/cart')).toBe('/cart')
  })

  it('refuses a click that did not say enough', () => {
    const noPath = clickPlanFor('m1-price-check', DEMO_TARGET, { path: '', selector: '#a' })
    expect(noPath.ok).toBe(false)
    if (noPath.ok) return
    expect(noPath.code).toBe('NO_PATH')

    const noSelector = clickPlanFor('m1-price-check', DEMO_TARGET, { path: '/shop/', selector: '  ' })
    expect(noSelector.ok).toBe(false)
    if (noSelector.ok) return
    expect(noSelector.code).toBe('NO_SELECTOR')

    const notAPath = clickPlanFor('m1-price-check', DEMO_TARGET, {
      path: 'shop/',
      selector: '#a',
    })
    expect(notAPath.ok).toBe(false)
    if (notAPath.ok) return
    expect(notAPath.code).toBe('NOT_A_PATH')
  })

  it('refuses a click on a page the target did not declare, and says why', () => {
    // **The target's own declaration** (D-024) — and the question is asked
    // **before** anybody is shown a plan.
    const outcome = clickPlanFor('m1-price-check', DEMO_TARGET, {
      path: '/shop/__test__/reset',
      selector: '#a',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('OUT_OF_SCOPE')
    expect(outcome.reason.length).toBeGreaterThan(0)
  })
})

describe('the selector that names what the player clicked', () => {
  it('names an element by its own id first', () => {
    const parts: ElementPart[] = [{ tag: 'select', id: 'weight' }]
    expect(selectorFrom(parts)).toBe('select#weight')
  })

  it('names an element by its own name and value when it has no id', () => {
    const parts: ElementPart[] = [
      { tag: 'input', name: 'productId', value: 'doi-tang-kolo' },
    ]
    expect(selectorFrom(parts)).toBe('input[name="productId"][value="doi-tang-kolo"]')
  })

  it('names an element by its place among its siblings when it has neither', () => {
    const parts: ElementPart[] = [{ tag: 'button', index: 3, sameTag: 5 }]
    expect(selectorFrom(parts)).toBe('button:nth-of-type(3)')
  })

  it('joins the path from the top of the page down', () => {
    const parts: ElementPart[] = [
      { tag: 'form' },
      { tag: 'input', name: 'productId', value: 'x' },
      { tag: 'button' },
    ]
    expect(selectorFrom(parts)).toBe(
      'form > input[name="productId"][value="x"] > button',
    )
  })

  it('never names a URL, because the proxy rewrites the shop\'s links', () => {
    // **A URL attribute would match the frame and not the shop** (D-071 §4) —
    // so the selector may not use one.
    const parts: ElementPart[] = [{ tag: 'a' }]
    expect(selectorFrom(parts)).not.toContain('/shop')
    expect(selectorFrom(parts)).not.toContain('http')
  })
})
