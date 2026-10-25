import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanStep, TestPlan } from '@/domain/plans/plan'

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

  return { missionId, target, steps }
}
