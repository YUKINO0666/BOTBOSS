import { effectiveRisk, type PlanStep, type RiskClass } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import type { BudgetSpend, RunBudget } from '@/domain/runs/budget'
import { checkPath, checkUrlShape, type TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * What an Explorer or a Chaos Tester may propose, and what it may not.
 *
 * Spec §6 stage 3 is the whole of the exploration stage:
 *
 * > The Explorer and Chaos Tester may suggest additional tests based on
 * > evidence. New actions must:
 * > - Stay within the authorized scope.
 * > - Respect the remaining action budget.
 * > - Avoid destructive operations.
 * > - Be validated before execution.
 * > - Require human confirmation when the action is ambiguous or risky.
 *
 * This module is that list, as a **judgement** rather than as a paragraph. The
 * five rules are checks a person can read the answer to, and the answer is
 * always one of: *"this may run, and here is what it needs"*, or *"this may
 * not run, and here is why"*.
 *
 * ## Why a suggestion is not a plan
 *
 * A suggestion is a **proposal**, and it comes from outside — from a model,
 * or from a file. So it is not trusted: it arrives as `unknown`, and it is
 * validated here before anything else looks at it. The validation is the
 * project's own (`parseTestPlan`), so a suggestion's steps and checks follow
 * exactly the same rules a plan's do, and the two cannot drift apart.
 *
 * What is *different* about a suggestion is that it is **additional**: it
 * follows a run, and it is bounded by what that run left behind. That is why
 * the budget is part of the judgement and not part of the runner.
 *
 * ## The order of the rules, and why it is that order
 *
 * The order is the order in which the answers stop being useful:
 *
 * 1. **Is it a suggestion at all?** A malformed one cannot be talked about.
 * 2. **Does it understate what it does?** A false claim about a step is
 *    refused rather than corrected: correcting it would make this module a
 *    second planner, and D-043 says the planner repairs and everybody else
 *    refuses.
 * 3. **Does a step that changes the target say why?** The same rule the gate
 *    applies to a plan, caught here so that a person is never asked to
 *    approve a step nobody can explain.
 * 4. **Does it stay inside the authorized scope?** A suggestion that leaves
 *    the target is not a suggestion; it is an escape.
 * 5. **Is it destructive?** Nothing destructive happens because a proposer
 *    asked for it. The plan's own `authorisesDestructive` switch is the
 *    person's, and a suggestion does not get to carry it.
 * 6. **Does it fit in the budget that is left?** A suggestion that does not
 *    fit is refused, and the refusal says how many actions are left.
 * 7. **What confirmation does it need?** This is an answer, not a refusal.
 *
 * ## The budget is the run's, not a new one
 *
 * The PM's decision (2026-10-26): a suggestion is bounded by **the budget the
 * run had left**. The mission plans use 11, 25, 22, 28 and 11 of the 30
 * actions, so what a suggestion may do depends on the mission — and on the
 * run, because a run that stopped early left more behind. A suggestion is
 * therefore refused for `BUDGET_EXHAUSTED` when it needs more actions than
 * are left, and the run that follows it is given the same number as its
 * budget: the bound is not a promise, it is the limit the runner enforces.
 *
 * Pure: no I/O, no framework, no clock. The caller hands in what the run
 * spent and what the budget is, so a decision can be tested by handing it
 * numbers.
 */

/** Who is proposing. */
export const SUGGESTION_ORIGINS = ['explorer', 'chaos'] as const

export type SuggestionOrigin = (typeof SUGGESTION_ORIGINS)[number]

/**
 * A proposed addition to what the run already did.
 *
 * The steps are the project's own `PlanStep` — an action, the risk it really
 * carries and why it is there — so a suggestion that is accepted becomes a
 * plan without anything being rewritten.
 */
export type ExplorationSuggestion = {
  /** Who proposed it. */
  origin: SuggestionOrigin
  /**
   * What it proposes, in one line.
   *
   * The headline a person reads before they read anything else, and the thing
   * the arena's list is sorted by. Required for the same reason `why` is: a
   * suggestion nobody can name is a suggestion nobody can approve.
   */
  title: string
  /**
   * Why this follows from the evidence.
   *
   * Required: a suggestion nobody can read the reason for is a suggestion
   * nobody can approve.
   */
  why: string
  /**
   * Whether the proposer is sure what it means.
   *
   * A suggestion that says it is not sure is asking a person to decide, not
   * asking a runner to guess — and it is one of the two things that make a
   * confirmation *explicit* rather than ordinary.
   */
  ambiguous: boolean
  /** The actions it proposes. */
  steps: readonly PlanStep[]
  /** What it expects to find. */
  checks: readonly PlanCheck[]
}

/** Why a suggestion was refused. */
export type SuggestionRefusalCode =
  /** The suggestion is not shaped like one, or carries an action nobody wrote. */
  | 'INVALID_SUGGESTION'
  /** A step calls itself less risky than its action can be. */
  | 'RISK_TOO_LOW'
  /** A step goes somewhere the target did not say a run may go. */
  | 'OUT_OF_SCOPE'
  /** The suggestion asks for something destructive. */
  | 'DESTRUCTIVE'
  /** The suggestion does not fit in the budget the run had left. */
  | 'BUDGET_EXHAUSTED'

/**
 * How much confirmation a suggestion needs.
 *
 * - `standard` — the person confirms it as shown.
 * - `explicit` — the suggestion is ambiguous, or it may change the target's
 *   state, so the person confirms it *knowing that*, and says why.
 */
export type SuggestionConfirmation = 'standard' | 'explicit'

/** What the judgement decided. */
export type SuggestionVerdict =
  | {
      ok: true
      /** The suggestion, whole and validated. */
      suggestion: ExplorationSuggestion
      /** What had to be filled in to make it whole, in words. */
      repaired: readonly string[]
      /** How many actions it will use. */
      actions: number
      /** How many actions the run had left. */
      remainingActions: number
      /** The confirmation it needs. */
      confirmation: SuggestionConfirmation
      /** Why it needs that one, in words. */
      needs: readonly string[]
    }
  | {
      ok: false
      code: SuggestionRefusalCode
      /** Why, in words a person can be shown. */
      reason: string
    }

/** What the judgement is given. */
export type SuggestionRequest = {
  /** The suggestion, not yet trusted. */
  suggestion: unknown
  /** The target a run may touch. */
  target: TargetDeclaration
  /** What the run has spent so far. */
  spend: BudgetSpend
  /** The limits the run works inside. */
  budget: RunBudget
}

/** The fields a suggestion has, and nothing else. */
const SUGGESTION_FIELDS: readonly string[] = [
  'origin',
  'title',
  'why',
  'ambiguous',
  'steps',
  'checks',
]

/**
 * Judge a suggestion.
 *
 * Returns a result rather than throwing: a suggestion that is wrong is a
 * **suggestion** problem, and the arena reports it as such — it never guesses
 * what was meant and it never executes the nearest thing it recognises.
 */
export function judgeSuggestion(request: SuggestionRequest): SuggestionVerdict {
  const parsed = parseSuggestion(request.suggestion, request.target)
  if (!parsed.ok) {
    return { ok: false, code: parsed.code, reason: parsed.reason }
  }

  const suggestion = parsed.suggestion

  // 2. A step that understates what it does.
  //
  // The plan's gate refuses this too (D-035, `RISK_TOO_LOW`), and it is
  // refused here as well so that a person is never asked to approve a
  // suggestion that the gate would turn down afterwards. It is **not**
  // repaired: a step that says it is read-only and is not is a false claim,
  // and correcting a false claim is the planner's job (D-043).
  const low = findUnderstatedRisk(suggestion)
  if (low !== undefined) {
    return {
      ok: false,
      code: 'RISK_TOO_LOW',
      reason: `step ${low.index} is a "${low.action.type}", which may change the target's state, but the suggestion calls it "${low.declared}"`,
    }
  }

  // 3. A step that may change the target has to say why — the same rule the
  // gate applies to a plan, caught here so that a person is never asked to
  // approve a step nobody can explain.
  const unexplained = suggestion.steps.findIndex(
    (step) => effectiveRisk(step) !== 'read' && (step.why === undefined || step.why.trim() === ''),
  )
  if (unexplained !== -1) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: `step ${unexplained} may change the target's state, but the suggestion does not say why`,
    }
  }

  // 4. The scope.
  const outside = findOutOfScope(suggestion, request.target)
  if (outside !== undefined) {
    return { ok: false, code: 'OUT_OF_SCOPE', reason: outside.reason }
  }

  // 5. Destructive operations.
  const destructive = suggestion.steps.findIndex((step) => effectiveRisk(step) === 'destructive')
  if (destructive !== -1) {
    return {
      ok: false,
      code: 'DESTRUCTIVE',
      reason: `step ${destructive} may destroy something, and a suggestion may not ask for that — the plan's own permission is the only thing that allows it`,
    }
  }

  // 6. The budget the run had left.
  const remainingActions = request.budget.maxActions - request.spend.actionsUsed
  if (remainingActions <= 0) {
    return {
      ok: false,
      code: 'BUDGET_EXHAUSTED',
      reason: `the run used all ${request.budget.maxActions} of its actions, so there is nothing left for a suggestion`,
    }
  }
  if (suggestion.steps.length > remainingActions) {
    return {
      ok: false,
      code: 'BUDGET_EXHAUSTED',
      reason: `the suggestion needs ${suggestion.steps.length} actions and the run has ${remainingActions} left of its ${request.budget.maxActions}`,
    }
  }

  // 7. The confirmation it needs.
  const needs: string[] = []
  if (suggestion.ambiguous) {
    needs.push('the proposer says it is not sure what this means')
  }
  const writes = suggestion.steps.filter((step) => effectiveRisk(step) === 'write').length
  if (writes > 0) {
    needs.push(
      `${writes} of its step${writes === 1 ? '' : 's'} may change the target's state`,
    )
  }

  return {
    ok: true,
    suggestion,
    repaired: parsed.repaired,
    actions: suggestion.steps.length,
    remainingActions,
    confirmation: needs.length === 0 ? 'standard' : 'explicit',
    needs,
  }
}

/**
 * The suggestion, validated.
 *
 * The steps and the checks are handed to the project's own plan validator, so
 * a suggestion's actions are the permitted ones, its checks are of a kind
 * somebody wrote, and every check is about a step of the suggestion that
 * could answer it. What the validator cannot see — the suggestion's own
 * fields, and the rules a plan does not have — is checked here.
 */
function parseSuggestion(
  input: unknown,
  target: TargetDeclaration,
): {
  ok: true
  suggestion: ExplorationSuggestion
  repaired: readonly string[]
} | { ok: false; code: SuggestionRefusalCode; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: `a suggestion must be an object, not ${describe(input)}`,
    }
  }

  const raw = input as Record<string, unknown>

  const extra = Object.keys(raw).filter((key) => !SUGGESTION_FIELDS.includes(key))
  if (extra.length > 0) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: `the suggestion carries ${extra.map(quoteKey).join(' and ')}, which a suggestion does not have`,
    }
  }

  const origin = raw.origin
  if (typeof origin !== 'string' || !(SUGGESTION_ORIGINS as readonly string[]).includes(origin)) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: `a suggestion comes from the ${SUGGESTION_ORIGINS.join(' or the ')}, and this one says "${String(origin)}"`,
    }
  }

  const title = raw.title
  if (typeof title !== 'string' || title.trim() === '') {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: 'the suggestion does not say what it proposes',
    }
  }

  const why = raw.why
  if (typeof why !== 'string' || why.trim() === '') {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: 'the suggestion does not say why it follows from the evidence',
    }
  }

  const ambiguous = raw.ambiguous
  if (typeof ambiguous !== 'boolean') {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: 'the suggestion does not say whether it is sure what it means',
    }
  }

  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: 'the suggestion has no steps',
    }
  }

  if (!Array.isArray(raw.checks) || raw.checks.length === 0) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason:
        'the suggestion does not say what it expects to find, and a run that expects nothing comes back with nothing',
    }
  }

  // The steps and the checks go through the project's own validator.
  const validation = parseTestPlan({
    missionId: 'suggestion',
    target,
    steps: raw.steps,
    checks: raw.checks,
  })
  if (!validation.ok) {
    return {
      ok: false,
      code: 'INVALID_SUGGESTION',
      reason: `the suggestion is not a set of actions this runner can run: ${validation.reason}`,
    }
  }

  const steps = validation.plan.steps

  return {
    ok: true,
    suggestion: {
      origin: origin as SuggestionOrigin,
      title,
      why,
      ambiguous,
      steps,
      checks: validation.plan.checks,
    },
    repaired: validation.repaired,
  }
}

/** The first step whose declared risk is below what its action can carry. */
function findUnderstatedRisk(
  suggestion: ExplorationSuggestion,
): { index: number; action: { type: string }; declared: RiskClass } | undefined {
  for (const [index, step] of suggestion.steps.entries()) {
    if (effectiveRisk(step) === step.risk) continue
    return { index, action: step.action, declared: step.risk }
  }
  return undefined
}

/**
 * The first step that goes somewhere a run may not go.
 *
 * Only a step that *names* a URL can be checked here. A click that turns out
 * to navigate is judged when it runs, by the guard, and a navigation the guard
 * refused fails the action (D-040) — so a suggestion cannot smuggle a
 * journey past this check.
 */
function findOutOfScope(
  suggestion: ExplorationSuggestion,
  target: TargetDeclaration,
): { index: number; reason: string } | undefined {
  for (const [index, step] of suggestion.steps.entries()) {
    if (step.action.type !== 'navigate') continue

    const shape = checkUrlShape(step.action.url, target)
    if (!shape.ok) {
      return {
        index,
        reason: `step ${index} goes to ${step.action.url}, and ${shape.reason}`,
      }
    }

    const parsed = new URL(step.action.url)
    const path = `${parsed.pathname}${parsed.search}`
    const permitted = checkPath(path, target)
    if (!permitted.ok) {
      return {
        index,
        reason: `step ${index} goes to ${path}, and the target does not allow a run to go there`,
      }
    }
  }

  return undefined
}

/** A value, named. */
function describe(input: unknown): string {
  if (input === null) return 'null'
  if (Array.isArray(input)) return 'a list'
  return `a ${typeof input}`
}

/** A key, named. */
function quoteKey(key: string): string {
  return `"${key}"`
}
