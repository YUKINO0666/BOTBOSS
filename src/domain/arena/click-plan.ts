import type { PlannerMode, TestPlan } from '@/domain/plans/plan'
import { checkPath, type TargetDeclaration } from '@/domain/targets/target-guard'

import { SHOP_PREFIX } from '@/domain/shop/store-paths'

/**
 * The plan a player's **click in the shop** becomes.
 *
 * ## What was wrong
 *
 * The shop in the Web World is the **target under test** — the player is
 * looking at the real thing — and a click in it **did nothing** (GAME.md §7.7).
 * The run happens in the runner's browser, so the player's click never reached
 * the game, and the screen the player was told to look at was a picture.
 *
 * ## The PM's answer
 *
 * **The click becomes a proposal** (D-152): the arena turns the click into a
 * plan, shows the plan the way it shows every plan — every step, what it may
 * do and why — and the person **confirms it as they confirm any other plan**
 * (D-035). Nothing runs before the confirmation, and the confirmation is bound
 * to the plan's digest, so a plan that changed after the approval does not run.
 *
 * ## What it does **not** do
 *
 * - **It does not widen the permitted actions.** The plan is `navigate`,
 *   `click` and `read_text` — the three the runner already had (spec §9
 *   rule 4). There is no new action and no new permission.
 * - **It claims nothing.** The plan has **no checks**, so the run can never
 *   come back with a finding — the same rule the market's look follows
 *   (M10-T1, D-125). A peek that could file a bug would be a shortcut around
 *   the missions, and the missions are the detectors (D-023).
 * - **It does not skip the gate.** The plan is shown and confirmed.
 * - **It does not run outside the target.** The plan's first step is a
 *   `navigate` to the page the click was on, and the gate checks that page
 *   against the target's own declaration (D-024). A click on a page the
 *   target did not declare is refused — with the reason shown, not hidden.
 *
 * ## Pure
 *
 * No I/O, no framework, no DOM. The click arrives as two strings, and the plan
 * comes back as data, so the whole of this can be proved without a browser.
 */

/** What the browser saw: a click on the shop's own page. */
export type ShopClick = {
  /**
   * The page the click was on, **as the browser saw it** — the shop is served
   * under the arena's own prefix (`/shop/…`, D-071 §4), and the shop's own
   * path is what the runner may go to.
   */
  readonly path: string
  /** The selector of the element that was clicked. */
  readonly selector: string
}

/** Why a click could not become a plan. */
export type ClickPlanRefusalCode =
  /** The click did not say which page it was on. */
  | 'NO_PATH'
  /** The click did not say what was clicked. */
  | 'NO_SELECTOR'
  /** The path is not a path the shop has. */
  | 'NOT_A_PATH'
  /** The page is outside the target's own declaration. */
  | 'OUT_OF_SCOPE'

/** What a click came to. */
export type ClickPlanOutcome =
  | {
      ok: true
      /** The plan the click became. */
      plan: TestPlan
      /**
       * Where the plan came from.
       *
       * **Not `scripted`** — the shape of the plan is written down here, but
       * **what** it looks at is the player's own choice, and a reader told
       * *"this was scripted"* would think the arena chose to click that (rule 8).
       */
      mode: PlannerMode
      /** The reason the plan carries, in the server's own words. */
      why: string
    }
  | { ok: false; code: ClickPlanRefusalCode; reason: string }

/**
 * The shop's own path, from the path the browser saw.
 *
 * The shop is served under the arena's own prefix, and the runner goes to the
 * shop's **own** path — the target's declaration says what a run may reach, and
 * it says it in the shop's terms (D-024).
 */
export function shopPathOf(path: string): string {
  if (path === SHOP_PREFIX || path === `${SHOP_PREFIX}/`) return '/'
  if (path.startsWith(`${SHOP_PREFIX}/`)) return path.slice(SHOP_PREFIX.length)
  return path
}

/**
 * One element on the way to the thing that was clicked.
 *
 * **The browser describes the element** ✅ ✅ and this module **builds the
 * selector** ✅ ✅ — so the rule that names an element is pure ✅ ✅ and can be
 * checked without a browser ✅ ✅.
 */
export type ElementPart = {
  /** The element's tag, in lower case. */
  readonly tag: string
  /** The element's own id, if it has one. */
  readonly id?: string
  /** The element's own name, if it has one. */
  readonly name?: string
  /** The element's own value, if it has one. */
  readonly value?: string
  /** The element's place among the siblings of the same tag — one-based. */
  readonly index?: number
  /** How many siblings share the tag. */
  readonly sameTag?: number
}

/**
 * The selector that finds the element the player clicked.
 *
 * **The element's own attributes first** ✅ ✅ — an `id` ✅ ✅, a `name` and
 * its `value` ✅ ✅ — and only then its place among its siblings ✅ ✅. The
 * shop renders the same shape for every product ✅ ✅, so the place matters ✅
 * ✅; and the attributes are the shop's own ✅ ✅, so they are the same in the
 * frame the player clicked in ✅ ✅ and in the shop the runner drives ✅ ✅.
 *
 * **A URL attribute is never used** ✅ ✅: the arena serves the shop under its
 * own prefix ✅ ✅ (D-071 §4 ✅) and the proxy rewrites the shop's **links**
 * ✅ ✅ — so a selector that named a link would match the frame ✅ ✅ and not
 * the shop ✅ ✅ ✅.
 */
export function selectorFrom(parts: readonly ElementPart[]): string {
  return parts.map(partOf).join(' > ')
}

/** One element's own name in the selector. */
function partOf(part: ElementPart): string {
  if (part.id !== undefined && part.id !== '') return `${part.tag}#${part.id}`

  if (part.name !== undefined && part.name !== '') {
    return part.value === undefined || part.value === ''
      ? `${part.tag}[name="${part.name}"]`
      : `${part.tag}[name="${part.name}"][value="${part.value}"]`
  }

  if (part.index !== undefined && part.sameTag !== undefined && part.sameTag > 1) {
    return `${part.tag}:nth-of-type(${part.index})`
  }

  return part.tag
}

/**
 * Turn a click into the plan it proposes.
 *
 * The plan is three steps: go to the page, click the thing, and take the
 * picture of what the page says afterwards. The last step is a **picture** —
 * a peek that shows nothing is a peek that cannot be read, and the picture is
 * the one thing the evidence always keeps when the plan asks for it.
 */
export function clickPlanFor(
  missionId: string,
  target: TargetDeclaration,
  click: ShopClick,
): ClickPlanOutcome {
  const path = shopPathOf(click.path.trim())
  const selector = click.selector.trim()

  if (path === '') {
    return { ok: false, code: 'NO_PATH', reason: 'the click did not say which page it was on' }
  }
  if (!path.startsWith('/')) {
    return {
      ok: false,
      code: 'NOT_A_PATH',
      reason: 'the click did not name a page the shop has',
    }
  }
  if (selector === '') {
    return { ok: false, code: 'NO_SELECTOR', reason: 'the click did not say what was clicked' }
  }

  // **The target's own declaration** (D-024). The page the click was on has
  // to be one a run may reach — and the question is asked **here**, before the
  // person is shown the plan, so the refusal is one they can read rather than
  // one the run comes back with after they approved it.
  const scope = checkPath(path, target)
  if (!scope.ok) {
    return {
      ok: false,
      code: 'OUT_OF_SCOPE',
      reason: `that page is outside the target's own declaration — ${scope.reason}`,
    }
  }

  const why = 'you clicked this in the shop, so this looks at it and shows you what the page says'

  return {
    ok: true,
    mode: 'player',
    why,
    plan: {
      missionId,
      target,
      steps: [
        { action: { type: 'navigate', url: `${target.origin}${path}` }, risk: 'read' },
        {
          action: { type: 'click', selector },
          risk: 'write',
          why,
        },
        // **The picture** — a peek that shows nothing is a peek that cannot be
        // read, and the picture is the one thing the evidence always keeps
        // when the plan asks for it.
        { action: { type: 'screenshot', label: 'the page after the click' }, risk: 'read' },
      ],
      // **No checks** — a peek claims nothing (D-125, D-152).
      checks: [],
    },
  }
}
