import { z } from 'zod'

import { SUGGESTION_ORIGINS, type ExplorationSuggestion } from '@/domain/exploration/suggestion'
import type { PlanStep } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'

import { buildModelCheck, buildModelStep, ModelCheckWireSchema, ModelStepWireSchema } from '@/llm/plan-schema'

/**
 * The shape of a model's suggestion, and how it becomes one.
 *
 * ## The same rules as a plan, on purpose
 *
 * A suggestion's steps are the project's **own** steps and its checks are the
 * project's **own** checks. So the mapping here reuses the plan path's builder
 * (`buildModelStep`, `buildModelCheck`) rather than writing a second set of
 * rules: a click called `read` is refused here exactly as it is there, a step
 * with a field its action does not have is refused, and an omitted risk class
 * is filled in **upwards** with the least the action can carry (D-043).
 *
 * Two paths that each had their own rules would drift, and the drift would
 * show up as a suggestion the arena showed and the runner refused.
 *
 * ## What the model may not do
 *
 * - **It may not ask for a destructive step.** `buildModelStep` refuses one,
 *   and `judgeSuggestion` refuses one again on the far side. A suggestion is a
 *   proposal; the permission to destroy something is the plan's own, and the
 *   plan's own is the person's.
 * - **It may not say why in place of the evidence.** The suggestion's `why` is
 *   shown to the person who approves it, so it has to be words — and the
 *   prompt never hands the model the answer (D-023 rule 3, D-046).
 * - **It may not promise a check about a step that could never answer it.**
 *   `parseTestPlan` has the last word, and says which step is the problem.
 *
 * ## The answer is a list
 *
 * The arena shows the Explorer and the Chaos Tester side by side, so the model
 * is asked for both in one answer and each one says which role it is. One
 * request, one answer, two roles — and one refusal covers the whole answer,
 * because a suggestion that half-worked is not something a person should be
 * asked to approve.
 *
 * Server-only by folder (`src/llm/`).
 */

/** One suggestion, as the model is asked to write it. */
export const ModelSuggestionWireSchema = z
  .object({
    /** Which role is proposing. */
    origin: z.enum(SUGGESTION_ORIGINS),
    /** What it proposes, in one line. */
    title: z.string(),
    /** Why it follows from what the run saw. */
    why: z.string(),
    /** Whether the proposer is sure what it means. */
    ambiguous: z.boolean(),
    /** The steps it would run. */
    steps: z.array(ModelStepWireSchema),
    /** What it expects to find. */
    checks: z.array(ModelCheckWireSchema),
  })
  .strict()

/** The whole answer, as the model is asked to write it. */
export const ModelSuggestionsWireSchema = z
  .object({
    /** The suggestions, one after another. */
    suggestions: z.array(ModelSuggestionWireSchema),
  })
  .strict()

export type ModelSuggestionWire = z.infer<typeof ModelSuggestionWireSchema>

/** What the mapping decided. */
export type ModelSuggestionMapping =
  | {
      ok: true
      /** The suggestions, whole. */
      suggestions: readonly ExplorationSuggestion[]
      /** What had to be filled in to make them whole, in words. */
      repaired: readonly string[]
    }
  | {
      ok: false
      /** Why, in words a person can be shown. */
      reason: string
    }

/**
 * Turn a model's answer into suggestions.
 *
 * The suggestions go through the project's own validator at the end, so the
 * last word belongs to `parseTestPlan` — the same validator every plan in this
 * project goes through.
 */
export function modelSuggestionsToSuggestions(
  input: unknown,
  context: { missionId: string; target: TargetDeclaration },
): ModelSuggestionMapping {
  const wire = ModelSuggestionsWireSchema.safeParse(input)
  if (!wire.success) {
    return {
      ok: false,
      reason: `the answer is not a set of suggestions: ${wire.error.issues
        .map((issue) => `${issue.path.join('.') || '(the answer itself)'} ${issue.message}`)
        .join('; ')}`,
    }
  }

  if (wire.data.suggestions.length === 0) {
    return {
      ok: false,
      reason: 'the answer holds no suggestions, and an empty answer is not an answer',
    }
  }

  const repaired: string[] = []
  const suggestions: ExplorationSuggestion[] = []

  for (const [index, candidate] of wire.data.suggestions.entries()) {
    const built = buildSuggestion(candidate, index, context, repaired)
    if (!built.ok) return { ok: false, reason: built.reason }
    suggestions.push(built.suggestion)
  }

  return { ok: true, suggestions, repaired }
}

/** One suggestion: its title, its reason, its steps and its checks. */
function buildSuggestion(
  candidate: ModelSuggestionWire,
  index: number,
  context: { missionId: string; target: TargetDeclaration },
  repaired: string[],
): { ok: true; suggestion: ExplorationSuggestion } | { ok: false; reason: string } {
  const title = candidate.title.trim()
  if (title === '') {
    return {
      ok: false,
      reason: `suggestion ${index} does not say what it proposes, and a suggestion nobody can name is not one to approve`,
    }
  }

  const why = candidate.why.trim()
  if (why === '') {
    return {
      ok: false,
      reason: `suggestion ${index} does not say why it follows from the evidence, and a suggestion nobody can read the reason for is not one to approve`,
    }
  }

  const steps: PlanStep[] = []
  for (const [stepIndex, step] of candidate.steps.entries()) {
    const built = buildModelStep(step, stepIndex, repaired)
    if (!built.ok) {
      return { ok: false, reason: `suggestion ${index}: ${built.reason}` }
    }
    steps.push(built.step)
  }

  if (steps.length === 0) {
    return { ok: false, reason: `suggestion ${index} has no steps` }
  }

  const checks: PlanCheck[] = []
  for (const [checkIndex, check] of candidate.checks.entries()) {
    const built = buildModelCheck(check, checkIndex)
    if (!built.ok) {
      return { ok: false, reason: `suggestion ${index}: ${built.reason}` }
    }
    checks.push(built.check as PlanCheck)
  }

  if (checks.length === 0) {
    return {
      ok: false,
      reason: `suggestion ${index} does not say what it expects to find, and a run that expects nothing comes back with nothing`,
    }
  }

  // The project's own validator has the last word: the steps are permitted
  // actions, the checks are of a kind somebody wrote, and every check is
  // about a step that could answer it.
  const validation = parseTestPlan({
    missionId: context.missionId,
    target: context.target,
    steps,
    checks,
  })
  if (!validation.ok) {
    return {
      ok: false,
      reason: `suggestion ${index} is not a set of actions this runner can run: ${validation.reason}`,
    }
  }
  repaired.push(...validation.repaired)

  return {
    ok: true,
    suggestion: {
      origin: candidate.origin,
      title,
      why,
      ambiguous: candidate.ambiguous,
      steps: validation.plan.steps,
      checks: validation.plan.checks,
    },
  }
}
