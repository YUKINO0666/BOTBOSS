import type { TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import {
  DISCOUNT_LABEL,
  SHIPPING_LABEL,
  SUBTOTAL_LABEL,
} from '@/domain/plans/shop-pages'
import { faultFamily } from '@/domain/rogue/fault-grammar'
import { SHOP_ID, ShopScenarioSchema, type ShopScenario } from '@/domain/rogue/apps/shop'
import { appOf, levelRouteOf } from '@/domain/rogue/level-app'
import { levelTarget } from '@/domain/rogue/level-allowlist'
import type { Level } from '@/domain/rogue/level'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import {
  resolveCheck,
  type LevelAccount,
  type LevelWalkTable,
} from './walk'
import { shopWalkContext, shopWalkTable, SHOP_EMAIL_SHAPE, SHOP_MINIMUM_PASSWORD } from './shop-walks'

/**
 * The **level's plan** (M9-T11).
 *
 * ## What this is
 *
 * A level is **data** (D-072 §3): a family, a variant, a catalogue and a
 * route. A run cannot walk a description — it needs a **plan**: the steps, in
 * order, and the checks that judge what the steps found.
 *
 * So this module is where a level becomes a plan. It is the last step before
 * the gate (D-035), and it is **pure**: no browser, no clock, no socket. The
 * door arms the shop and shows the plan; this module decides what the plan
 * says.
 *
 * ## Where the plan comes from
 *
 * From the **shop's own vocabulary**:
 *
 * - the **steps** come from the walk of the level's family — the pages a
 *   player would go to, in the order they would go to them (`walk.ts`,
 *   `shop-walks.ts`);
 * - the **numbers the checks compare** come from the level's own catalogue and
 *   the level's own rules — the price the level drew, the postage the level's
 *   rules say, the tax the level's own rate gives;
 * - the **check** comes from the family itself: the catalogue says which kind
 *   of check can tell whether the fault is there, and the plan may not use
 *   another kind.
 *
 * ## The three refusals that carry the weight
 *
 * 1. **A check that could never be answered by its own step.** The walk's
 *    check names the selector it reads, and the step is looked up from that
 *    (`resolveCheck`). A walk that does not read what its check names is
 *    **refused** — the check would be about a step that is not there, the
 *    verifier could never judge it, and the run would end `inconclusive` over a
 *    plan nobody can fix by running it again. This is the task's acceptance
 *    criterion, and the walk table is a **parameter**, so a test can hand in a
 *    walk that reads something else and watch the refusal fire (rule 9).
 * 2. **A check of the wrong kind.** The catalogue says which kind judges the
 *    family; a plan that judged it with another kind would be a plan that
 *    promoted its own guess into a finding — the thing D-041 exists to stop.
 * 3. **A level whose own numbers cannot show the boss.** A basket above the
 *    free-postage threshold is charged no postage, so a boss about the postage
 *    has nothing to say; a catalogue whose names are alike cannot be asked for
 *    by name, so a boss about an accessible name has nothing to say. Every one
 *    of those is refused **in words**, because the person who is about to play
 *    the level has to be told why it cannot be played.
 *
 * ## What this module does not do
 *
 * It does not open a browser, it does not arm the shop, and it does not decide
 * **which** level a run walks. The door (M9-T10) does those.
 */

/** What a level's plan needs to be built. */
export type LevelPlanRequest = {
  /**
   * The scenario the shop is armed with.
   *
   * The **scenario** is the source of the numbers, not the level's content:
   * the scenario is what the shop will actually serve — the catalogue and the
   * rules its quotes are computed from — so the amounts a check compares are
   * the amounts the shop will print.
   */
  readonly scenario: ShopScenario
  /**
   * The account the walk signs up with.
   *
   * **Supplied by the door** and never derived from the world's name: the
   * world's name is a capability (D-079), and a capability is not an email
   * address.
   */
  readonly account: LevelAccount
  /**
   * The walks, by family.
   *
   * A **parameter**, so that the refusals can be proved to fail: a test hands
   * in a walk that reads something else, or one that judges the family with
   * the wrong kind of check, and watches the plan be refused (rule 9).
   */
  readonly table?: LevelWalkTable
  /** The budget the run will have. The plan has to fit inside it. */
  readonly budget?: RunBudget
}

/** What the level's plan turned out to be. */
export type LevelPlanResult =
  | { ok: true; plan: TestPlan }
  | { ok: false; reason: string }

/**
 * The shop's own **line labels** — the words the summary's rows carry.
 *
 * A product whose **name** contains one of these would put the word into the
 * basket's own rows, and a page that carried it would print that line twice:
 * the summary's row and the basket's row would both match the selector, the
 * read would fail on a page that is perfectly correct, and the check would be
 * **inconclusive** — a check that cannot fail.
 *
 * The tax label carries the level's own rate, because the label does: the
 * shop prints `VAT 7%` because its rate is 7%.
 */
export function shopLineLabels(vatRate: number): readonly string[] {
  return [SUBTOTAL_LABEL, DISCOUNT_LABEL, SHIPPING_LABEL, `VAT ${Math.round(vatRate * 100)}%`]
}

/**
 * Everything wrong with the level's **product names**, in words.
 *
 * Four things, and each of them is a way a page that is perfectly correct
 * would break a read:
 *
 * 1. a name that carries one of the shop's own line labels (above);
 * 2. a name that carries a quote or a backslash — the selector that names a
 *    control by its accessible name would not parse;
 * 3. a name that carries a control character — the same;
 * 4. two names that are alike — one inside the other — because a control
 *    named after the shorter one would name both, and a search for the shorter
 *    one would find the longer one.
 */
export function levelNameProblems(names: readonly string[], vatRate: number): string[] {
  const problems: string[] = []
  const labels = shopLineLabels(vatRate)

  for (const name of names) {
    const lower = name.toLowerCase()

    for (const label of labels) {
      if (lower.includes(label.toLowerCase())) {
        problems.push(
          `the product "${name}" carries the word "${label}", which is a line of the shop's own summary — the page would print that line twice and every read of it would fail`,
        )
      }
    }

    if (name.includes('"') || name.includes('\\')) {
      problems.push(
        `the product "${name}" carries a quote or a backslash, which would break the selector that names it`,
      )
    }

    // A control character is exactly what is being looked for — the rule that
    // forbids one in a regular expression is not enabled in this project, so
    // the directive that used to stand here silenced nothing and ESLint said so.
    if (/[\u0000-\u001f]/.test(name)) {
      problems.push(
        `the product "${name}" carries a control character, which would break the selector that names it`,
      )
    }
  }

  for (let first = 0; first < names.length; first += 1) {
    for (let second = first + 1; second < names.length; second += 1) {
      const a = names[first] ?? ''
      const b = names[second] ?? ''
      const lowerA = a.toLowerCase()
      const lowerB = b.toLowerCase()
      if (lowerA === lowerB) {
        problems.push(
          `two products are called "${a}", so a control that names one of them would name both`,
        )
      } else if (lowerA.includes(lowerB) || lowerB.includes(lowerA)) {
        problems.push(
          `the products "${a}" and "${b}" are alike — one name is inside the other, so a control that names one of them would name both`,
        )
      }
    }
  }

  return problems
}

/**
 * The account the walk signs up with — is it one the shop would accept?
 *
 * The shop's own rules: an address has to look like an address, and a
 * password has to be at least eight characters. An account the shop would
 * refuse is an account whose sign-up is refused **for the wrong reason** — and
 * a walk that meant to be refused for its address would then be refused for
 * its password, and the check would pass with the fault on.
 *
 * So this is refused here, and not discovered in a run.
 */
export function levelAccountProblems(account: LevelAccount): string[] {
  const problems: string[] = []

  if (!SHOP_EMAIL_SHAPE.test(account.email)) {
    problems.push(
      `the account "${account.email}" is not an address the shop would accept, so the sign-up would be refused for the wrong reason`,
    )
  }

  if (account.password.length < SHOP_MINIMUM_PASSWORD) {
    problems.push(
      `the account's password is shorter than the ${SHOP_MINIMUM_PASSWORD} characters the shop insists on, so the sign-up would be refused for the wrong reason`,
    )
  }

  return problems
}

/**
 * The mission id a level's plan carries.
 *
 * A level is not a mission — it is a level, and it has a seed. So the id says
 * both, and the seed is in it because a record that names a seed must mean
 * one level and not several.
 */
export function levelMissionId(level: Level): string {
  return `level:${level.seed}`
}

/**
 * Build the plan for a level — or say why the level cannot be played.
 *
 * Every refusal is a **sentence**, because the reader is a person: the one
 * about to be told "this level cannot be played" is the player, and a code
 * would tell them nothing.
 */
export function levelPlan(
  level: Level,
  baseTarget: TargetDeclaration,
  request: LevelPlanRequest,
): LevelPlanResult {
  // --- the family the level hides ------------------------------------------
  //
  // The **level** is judged before the **scenario**: a level of an app that has
  // no walks is not a plan that could not be built from this scenario, and a
  // boss of another app is not a scenario's fault. So the two refusals that
  // are about the level come first, and the scenario is parsed after them.
  const family = faultFamily(level.boss.familyId)
  if (family === undefined) {
    return { ok: false, reason: `there is no fault family called "${level.boss.familyId}"` }
  }
  if (family.app !== level.app) {
    return {
      ok: false,
      reason: `the boss is a fault of the ${family.app}, and this level is a level of the ${level.app}`,
    }
  }

  const variant = family.variants.find((candidate) => candidate.id === level.boss.variant)
  if (variant === undefined) {
    return { ok: false, reason: `"${family.id}" has no variant called "${level.boss.variant}"` }
  }

  // Only the shop has walks today. The other three apps are real (D-097) and
  // they are **not** playable yet, and this says so rather than pretending.
  if (level.app !== SHOP_ID) {
    return {
      ok: false,
      reason: `the ${level.app} has no walks yet — only the shop has a plan the run can walk`,
    }
  }

  // --- the scenario the shop is armed with ---------------------------------
  const scenario = ShopScenarioSchema.safeParse(request.scenario)
  if (!scenario.success) {
    const issues = scenario.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the shop is not armed with a scenario it can serve: ${issues}` }
  }

  // --- the walk of the family ----------------------------------------------
  const table = request.table ?? shopWalkTable()
  const build = table[family.id]
  if (build === undefined) {
    return { ok: false, reason: `there is no walk for the fault family "${family.id}"` }
  }

  // --- the catalogue the shop serves is the level's own --------------------
  const levelIds = new Set(
    scenario.data.products.map((product) => product.id),
  )
  const contentIds = new Set(
    level.content
      .map((item) => (typeof item === 'object' && item !== null ? (item as { id?: unknown }).id : undefined))
      .filter((id): id is string => typeof id === 'string'),
  )
  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {
    return {
      ok: false,
      reason: 'the shop is armed with a catalogue that is not the level\'s own',
    }
  }

  // --- the names ------------------------------------------------------------
  const names = scenario.data.products.map((product) => product.name)
  const nameProblems = levelNameProblems(names, scenario.data.rules.vatRate)
  if (nameProblems.length > 0) {
    return { ok: false, reason: nameProblems.join('; ') }
  }

  // --- the account ----------------------------------------------------------
  const accountProblems = levelAccountProblems(request.account)
  if (accountProblems.length > 0) {
    return { ok: false, reason: accountProblems.join('; ') }
  }

  // --- the walk's own context ----------------------------------------------
  const context = shopWalkContext(
    baseTarget.origin,
    request.account,
    scenario.data,
    variant.id,
  )
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }

  // --- the walk --------------------------------------------------------------
  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }
  const { steps, check: draft } = walked.walk

  // --- the check, bound to its own step --------------------------------------
  //
  // This is the acceptance criterion. A walk that does not read what its
  // check names is refused here, while the plan can still be fixed.
  const resolved = resolveCheck(draft, steps)
  if (!resolved.ok) {
    return { ok: false, reason: resolved.reason }
  }
  const check = resolved.check

  // --- the check of the right kind --------------------------------------------
  //
  // The catalogue says which kind of check can tell whether this family is
  // there. A plan that judged it with another kind would be judging the boss
  // with a tool the catalogue did not name — and, worse, would be a plan that
  // chose its own way to promote a guess into a finding (D-041).
  if (check.kind !== family.judge.kind) {
    return {
      ok: false,
      reason: `the walk judges "${family.id}" with a ${check.kind}, and the catalogue says a ${family.judge.kind} is what judges it`,
    }
  }

  // --- the target the run is held to ------------------------------------------
  const app = appOf(level.app)
  const route = levelRouteOf(app, level.route, level.content)
  const target = levelTarget(baseTarget, route)
  if (!target.ok) {
    return { ok: false, reason: target.reason }
  }

  // --- the budget --------------------------------------------------------------
  const budget = request.budget ?? DEFAULT_RUN_BUDGET
  if (steps.length > budget.maxActions) {
    return {
      ok: false,
      reason: `the walk takes ${steps.length} actions, and the run has ${budget.maxActions}`,
    }
  }

  // --- the plan, validated -------------------------------------------------------
  const validated = parseTestPlan({
    missionId: levelMissionId(level),
    target: target.target,
    steps,
    checks: [check],
    authorisesDestructive: false,
  })
  if (!validated.ok) {
    return { ok: false, reason: validated.reason }
  }
  if (validated.repaired.length > 0) {
    return {
      ok: false,
      reason: `the plan was not whole: ${validated.repaired.join('; ')}`,
    }
  }

  return { ok: true, plan: validated.plan }
}
