import type { PlannerMode } from '@/domain/plans/plan'
import {
  describeActionTarget,
  describeCheckForApproval,
  type PreparedCheck,
  type PreparedStep,
} from '@/domain/plans/plan-view'
import { effectiveRisk, summariseRisk } from '@/domain/plans/plan'
import type {
  ExplorationSuggestion,
  SuggestionConfirmation,
  SuggestionOrigin,
} from '@/domain/exploration/suggestion'

/**
 * A suggestion, as a person is shown it before they approve it.
 *
 * The plan has a view (`src/domain/plans/plan-view.ts`) and a suggestion needs
 * the same thing: the person who approves it has to see **what it would do**
 * and **what it expects to find**, or the approval is a formality (D-035).
 *
 * ## What the browser is not shown
 *
 * **The text a suggestion types.** A suggestion may sign in — the gate
 * suggestion fills a password field — and the same rule that keeps the typed
 * text out of the evidence (D-036) keeps it out of this view. The step shows
 * its field and says the text is not shown, because the view travels to the
 * browser and the thing a suggestion types into a login form is a password.
 *
 * The suggestion's own `why` **is** shown: it is the proposer's reasoning, it
 * is written for a person, and a person who cannot read why a suggestion was
 * made cannot judge it.
 */

/** A suggestion, ready to be shown and approved. */
export type PreparedSuggestion = {
  /** The suggestion's id — the handle the approval comes back with. */
  id: string
  /** Which mission it follows. */
  missionId: string
  /** Who proposed it. */
  origin: SuggestionOrigin
  /** What it proposes, in one line. */
  title: string
  /** Why it follows from the run's evidence. */
  why: string
  /** Whether the proposer is sure what it means. */
  ambiguous: boolean
  /** Where the suggestion came from (rule 8). */
  mode: PlannerMode
  /** The confirmation this suggestion needs. */
  confirmation: SuggestionConfirmation
  /** Why it needs that one, in words. */
  needs: string[]
  /** How many actions it will use. */
  actions: number
  /** How many actions the run it follows had left. */
  remainingActions: number
  /** The steps it would run. */
  steps: PreparedStep[]
  /** The checks it expects to make. */
  checks: PreparedCheck[]
  /** Whether the suggestion can change the target's state at all. */
  readOnly: boolean
}

/**
 * A suggestion that may not run, and why.
 *
 * Shown beside the ones that may. A suggestion that was refused for a reason
 * the person can read is more useful than a suggestion that quietly did not
 * appear: the refusal says what the rules are, and a person who reads it
 * learns what a suggestion is allowed to be.
 */
export type RefusedSuggestion = {
  /** What it proposed, if it said. */
  title: string
  /** Which role proposed it. */
  origin: SuggestionOrigin
  /** Why it may not run. */
  code: string
  /** Why, in words a person can be shown. */
  reason: string
}

/**
 * Describe a suggestion for the person who has to approve it.
 *
 * The `id` and the `mode` come from the caller: the id is the handle the
 * approval comes back with, and the mode is a fact about *this* suggestion
 * (rule 8) rather than about the suggestion's shape.
 */
export function describeSuggestionForApproval(
  suggestion: ExplorationSuggestion,
  facts: {
    id: string
    missionId: string
    mode: PlannerMode
    confirmation: SuggestionConfirmation
    needs: readonly string[]
    actions: number
    remainingActions: number
  },
): PreparedSuggestion {
  const plan = { steps: suggestion.steps }

  return {
    id: facts.id,
    missionId: facts.missionId,
    origin: suggestion.origin,
    title: suggestion.title,
    why: suggestion.why,
    ambiguous: suggestion.ambiguous,
    mode: facts.mode,
    confirmation: facts.confirmation,
    needs: [...facts.needs],
    actions: facts.actions,
    remainingActions: facts.remainingActions,
    steps: suggestion.steps.map((step, index) => ({
      index,
      action: step.action.type,
      ...describeActionTarget(step.action),
      risk: effectiveRisk(step),
      ...(step.why === undefined ? {} : { why: step.why }),
    })),
    checks: suggestion.checks.map((check, index) => describeCheckForApproval(check, index)),
    readOnly:
      summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,
  }
}
