import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanStep, TestPlan } from '@/domain/plans/plan'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * The plans the project ships.
 *
 * D-035 says the plan is shown to the user before anything runs, and a plan
 * that is never confirmed does not run at all. That needs a plan to show — and
 * for the M2 gate, the one plan that has to exist is the one that proves the
 * runner works end to end: **a predefined mission, walked against the demo.**
 *
 * These plans are **scripted** (rule 8): they are written down in the source,
 * not produced by a model, and every run that uses one says so. The scripted
 * planner of M3-T2 will produce plans the same shape — a list of steps with
 * what each one may do — so the gate and the runner do not have to be changed
 * when the planner arrives.
 *
 * Pure: the target comes in as an argument, so this module knows nothing about
 * addresses, ports or browsers. The plan is built from the origin the target
 * declared, which is also what the navigation guard checks the URL against.
 */

/** The missions the project ships a plan for. */
export const MISSION_PLAN_IDS = ['m1-price-check'] as const

export type MissionPlanId = (typeof MISSION_PLAN_IDS)[number]

/** Is there a shipped plan for this mission? */
export function hasMissionPlan(missionId: string): boolean {
  return (MISSION_PLAN_IDS as readonly string[]).includes(missionId)
}

/**
 * The plan for a mission, or `undefined` when the project ships none.
 *
 * `undefined` is the honest answer for a mission without a plan: the run is
 * not blocked by policy, it simply has nothing to do, and the caller says so
 * rather than improvising a plan.
 */
export function missionPlan(
  missionId: string,
  target: TargetDeclaration,
): TestPlan | undefined {
  if (missionId === 'm1-price-check') return priceCheckPlan(missionId, target)
  return undefined
}

/**
 * The shop's own card: the form that puts one product in the basket.
 *
 * The selector names the product by the id the shop itself renders into the
 * form, so a plan that says "add the ฿420 coffee" says which coffee. The
 * `:has()` is what makes it one button rather than every button on the page.
 */
function addToCart(productId: string): string {
  return `form[action="/cart/add"]:has(input[name="productId"][value="${productId}"]) button`
}

/**
 * One line of the order summary.
 *
 * `:has-text()` matches the row that carries the label, and `.num` is the
 * money cell in it. The plan reads **every** line, because the mission says to
 * compare every line and not just the bottom one — and because the seeded
 * defect is only visible when the shipping line is compared with the total.
 */
function summaryLine(label: string): string {
  return `tr:has-text("${label}") td.num`
}

/**
 * The total row.
 *
 * Not `summaryLine('Total')`: `:has-text()` matches a *substring*, and
 * "Subtotal" contains "Total" — so that selector would match two rows and
 * the read would fail on a page that is perfectly correct. The total row is
 * the one the shop marks with a class.
 */
const TOTAL_LINE = 'tr.total td.num'

/**
 * The index of the step that reads the given selector.
 *
 * **Found, not counted.** A check that names a step by number is a check that
 * silently points at the wrong line the moment a step is added above it — and
 * a check pointing at the wrong line is worse than no check, because it fails
 * for a reason that has nothing to do with the product. So the plan looks the
 * step up by what it reads.
 *
 * A plan that cannot find the step it names is a bug in the plan, and it is
 * caught here rather than during a run.
 */
function indexOfRead(steps: readonly PlanStep[], selector: string): number {
  const index = steps.findIndex(
    (step) => step.action.type === 'read_text' && step.action.selector === selector,
  )
  if (index < 0) throw new Error(`the plan has no step that reads ${selector}`)
  return index
}

/**
 * "The Price is Right" — the mission that asks whether the total shown is the
 * total owed.
 *
 * The mission objective says: *"Add two products to the cart and check whether
 * the total you are shown is the total you would actually pay. Compare every
 * line, not just the bottom one."* So the plan does exactly that, and in the
 * order a player would:
 *
 * 1. open the shop,
 * 2. put the ฿420 coffee in the basket,
 * 3. go back for a second product,
 * 4. put it in too,
 * 5. open the basket and read **every** line of the order summary,
 * 6. take a picture of the summary, so the report has the page itself.
 *
 * The two products are chosen so the basket is **under ฿2,000** — the shop
 * waives shipping above that line, and a basket that ships for free cannot
 * show a total that forgot the shipping. ฿420 + ฿350 = ฿770, so ฿50 of
 * shipping is charged and the summary has all five lines to disagree about.
 *
 * Two of the steps are **writes**: they change the target's state by putting
 * things in the basket. They say so, because a step that changes the target
 * has to justify itself before the user confirms the plan (D-035).
 *
 * And the plan says **what it expects to find**: the total must equal the
 * lines above it. That is the shop's own rule — *"the total equals subtotal,
 * minus discount, plus shipping, plus VAT"* — so the check is a comparison
 * between the shop's own numbers and the shop's own rule, and the plan that
 * was confirmed is the plan that carries it.
 */
function priceCheckPlan(missionId: string, target: TargetDeclaration): TestPlan {
  const origin = target.origin

  const steps: PlanStep[] = [
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('doi-tang-kolo') },
      risk: 'write',
      why: 'put the ฿420 coffee in the basket, so the summary has a subtotal to check',
    },
    { action: { type: 'navigate', url: `${origin}/` }, risk: 'read' },
    {
      action: { type: 'click', selector: addToCart('midnight-assembly') },
      risk: 'write',
      why: 'put a second product in the basket, because the mission asks for two of them',
    },
    { action: { type: 'navigate', url: `${origin}/cart` }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Subtotal') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Discount') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('Shipping') }, risk: 'read' },
    { action: { type: 'read_text', selector: summaryLine('VAT 7%') }, risk: 'read' },
    { action: { type: 'read_text', selector: TOTAL_LINE }, risk: 'read' },
    { action: { type: 'screenshot', label: 'the order summary' }, risk: 'read' },
  ]

  const checks: PlanCheck[] = [
    {
      kind: 'amounts_match',
      terms: [
        { step: indexOfRead(steps, summaryLine('Subtotal')), sign: 1 },
        { step: indexOfRead(steps, summaryLine('Discount')), sign: -1 },
        { step: indexOfRead(steps, summaryLine('Shipping')), sign: 1 },
        { step: indexOfRead(steps, summaryLine('VAT 7%')), sign: 1 },
      ],
      total: indexOfRead(steps, TOTAL_LINE),
      // A cent. The shop rounds every line to two decimals and rounds the
      // total again, so the lines and the total may differ by half a cent and
      // no more. Anything bigger is a real disagreement, not rounding.
      tolerance: 0.01,
    },
  ]

  return { missionId, target, steps, checks }
}
