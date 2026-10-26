import type { PlannerMode } from '@/domain/plans/plan'
import type { ExplorationSuggestion, SuggestionOrigin } from '@/domain/exploration/suggestion'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * Who writes the suggestions, and what they are shown.
 *
 * M3-T4 is *"Explorer + Chaos Tester suggestions, bounded by scope + budget +
 * human confirmation for ambiguous actions"*, and the bounding is the domain
 * layer's job (`src/domain/exploration/suggestion.ts`). This module is the
 * other half: **who proposes**, and **what the proposer is shown**.
 *
 * ## The seam is narrow on purpose
 *
 * A source is asked for suggestions and answers with either some suggestions
 * or a reason. It does not judge them, it does not decide whether they may
 * run, and it does not know what the budget is — the judgement is the same
 * for every source, so a scripted suggestion and a model's suggestion are
 * held to the same rules (spec §6 stage 3 lists them as rules for *new
 * actions*, not for one kind of proposer).
 *
 * ## The mode is a fact, not a choice
 *
 * Rule 8: every run says where its plan came from. A follow-up run is a run,
 * so it says where its suggestion came from too — `scripted` for the ones the
 * project ships, `llm` for the ones a model wrote. A source that cannot
 * produce a suggestion **refuses**; it never falls back to the scripted ones
 * and calls itself `llm`.
 *
 * ## What the proposer is shown
 *
 * The proposer is shown the mission's brief, the target's declaration and the
 * run's evidence — and **never the defect ids and never the mission's Thai
 * hint** (D-023 rule 3, D-046). A proposer handed the answer would not be
 * looking for anything.
 *
 * Pure: no I/O, no framework. The model source lives in `src/llm/`
 * (server-only); this module only names the shape it has.
 */

/** What one of the run's checks came to, as a proposer is shown it. */
export type SuggestionCheckEvidence = {
  /** The kind of check it was. */
  kind: string
  /** What it said, in words. */
  says: string
  /** What came of it: `pass`, `fail` or `inconclusive`. */
  verdict: string
  /** Why it came out that way. */
  reason: string
}

/**
 * What the run saw, as a proposer is shown it.
 *
 * The evidence a suggestion follows from. It is the run's **own** words — the
 * checks it made and what came of them — and not the run's conclusion, so a
 * proposer is not handed a finding it did not make.
 *
 * The pages the run walked are in it too: the point of a suggestion is the
 * **next** question, so a proposer has to know which questions have already
 * been asked.
 */
export type SuggestionEvidence = {
  /** Which mission the run was for. */
  missionId: string
  /** What the run checked, and what came of it. */
  checks: readonly SuggestionCheckEvidence[]
  /** Where the run stopped, and why. */
  stop: { reason: string; detail: string }
  /** How many actions the run used, and how many it was allowed. */
  actionsUsed: number
  maxActions: number
  /** The pages the run walked, in order. */
  visited: readonly string[]
}

/** What a source is asked for. */
export type SuggestionSourceRequest = {
  /** Which mission the run was for. */
  missionId: string
  /** The target the suggestions may go to. */
  target: TargetDeclaration
  /** What the run saw. */
  evidence: SuggestionEvidence
  /**
   * Which role is being asked, when the caller wants one.
   *
   * Absent means "either": the arena asks for both and shows them side by
   * side. The two roles look for different things — the Explorer follows the
   * evidence, the Chaos Tester tries a bounded edge case — and a caller may
   * want one of them on its own.
   */
  origin?: SuggestionOrigin
}

/** Why a source could not produce a suggestion. */
export type SuggestionSourceRefusalCode =
  /** The source has nothing to suggest for this mission. */
  | 'NO_SUGGESTION'
  /** There is no model to ask, or the model could not be reached. */
  | 'NO_MODEL'
  /** The target could not be read, so nothing could be suggested against it. */
  | 'TARGET_UNREACHABLE'
  /** What came back is not a suggestion. */
  | 'INVALID_SUGGESTION'

/** What a source answered. */
export type SuggestionSourceOutcome =
  | {
      ok: true
      /** Where the suggestions came from (rule 8). */
      mode: PlannerMode
      /**
       * The suggestions, as the source wrote them.
       *
       * They are **not** trusted here: the judgement validates every one of
       * them again, so a source cannot hand over a suggestion that skips the
       * rules.
       */
      suggestions: readonly ExplorationSuggestion[]
    }
  | {
      ok: false
      code: SuggestionSourceRefusalCode
      /** Why, in words a person can be shown. */
      reason: string
    }

/**
 * A source of suggestions.
 *
 * The method is async because the model source has to wait for a network; the
 * scripted one answers immediately and says so.
 */
export type SuggestionSource = {
  /** Where this source's suggestions come from. */
  mode: PlannerMode
  /** Suggest something, given what the run saw. */
  suggest(request: SuggestionSourceRequest): Promise<SuggestionSourceOutcome>
}
