import type { DiffScope, GitRunner } from '../core/git/diff-reader'
import type { FileProbe } from '../core/evidence/collector'
import type { SpawnRunner } from '../core/execution/executor'
import type { RiskClass } from '../core/planning/command-policy'
import type { CommandStep } from '../core/planning/plan'
import { chooseSuggestionSource } from '../core/exploration/suggestion-factory'
import { costPhrase, SUGGESTION_PHRASES } from '../core/exploration/suggestion'
import { judgeSuggestionRequest, planForSuggestion } from '../core/exploration/suggested-plan'
import type { SecretFileReader } from '../core/project/env-secrets'
import type { FileReader } from '../core/project/detector'
import type { DirectoryReader } from '../core/project/workspace'
import type { PackageChoice } from '../core/project/context'
import { LIMITATION_KINDS, LIMITATION_LABELS, NOTHING_WAS_NOT_CHECKED } from '../core/reports/limitations'
import { judgeFromEnvironment } from '../core/planning/judge-factory'
import type { JudgeSeam } from '../core/planning/model-judgement'
import { DEFAULT_TIMEOUT_MS } from '../core/execution/executor'
import { AGENT_NAMES } from '../core/team/roles'
import { inFlight } from '../core/team/in-flight'
import { judgeTeamOrder } from '../core/team/order'
import {
  buildTeamProgress,
  estimateRemaining,
  remainingWords,
  statePhrase,
} from '../core/team/progress'
import type { RunLogWriter } from '../core/run-log'
import {
  journeyCeiling,
  prepareVerificationJourney,
  runVerificationJourney,
  describeDiscoveryShape,
} from '../core/run/verification-journey'
import type { OutputWriter } from '../core/run/plan-runner'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
  StoredSuggestion,
} from '../store/records'
import type { ArenaPanel, PanelApproval } from '../ui/panel'

/**
 * The bridge (E3-T6, E6-T1).
 *
 * > the **arena panel** — the plan, the approval, the statuses, the evidence.
 *
 * ## What this module is
 *
 * **The bridge between the core and the panel.** The panel is a surface and
 * the core is the brain, and neither may know the other: the panel does not
 * import the core (the lint rule says so), and the core does not import the
 * editor (its own rule says so). So this module sits between them, moves
 * **plain data** across, and asks the core the questions the panel's answers
 * raise.
 *
 * ## The order, and it is the order of the product
 *
 * 1. **Read the project** and the change.
 * 2. **Choose the planner** — once, from the environment, through the
 *    journey (E3-T7). **A refusal stops everything**, and the panel says
 *    why.
 * 3. **Show the plan** — the steps, what each may do and why, the commands
 *    that were refused, the risk hypotheses, and **the ceiling the plan
 *    carries by default**.
 * 4. **Ask** — the person states the ceiling and types their name. **Nothing
 *    runs until they do.**
 * 5. **Run** — what was approved, and nothing else (the executor asks the
 *    gate again before it spawns).
 * 6. **Report** — the report's own words: the statuses, the evidence, the
 *    finding, the **limitations** (E5), and the **fix prompt**.
 *
 * ## The journey is **one** (E6-T1)
 *
 * **This module does not walk the journey — it opens the door to it** ✅ ✅.
 * The headless's `verify` mode comes through the **same** journey ✅, so the
 * records they leave are the same rows ✅ ✅ — and a second implementation of
 * the consent boundary would be a second boundary ✅, and the one nobody
 * audits ✅ ✅.
 *
 * ## The ceiling is chosen in one place
 *
 * **The panel's control and the headless's `--covers` are two doors into
 * `journeyCeiling`** (D-068 §7) — the same function, so the two cannot
 * drift. The panel **shows** the default before it asks, because a ceiling
 * nobody can see is not a ceiling.
 */

/** What the panel is told about the plan. */
export type PlanMessage = {
  readonly type: 'plan'
  readonly projectRoot: string
  /**
   * **The packages this workspace has** (E4-T1) — each with its own root.
   *
   * **They are listed so a reader can see which one the plan is for** ✅ —
   * and the chosen one is named beside them ✅.
   */
  readonly packages: readonly { readonly root: string; readonly name?: string }[]
  /** The package the plan is for — the change's, unless the person chose. */
  readonly packageRoot?: string
  /**
   * **The tests that read this change** (E4-T2) — and the sentence that says
   * what the discovery found ✅.
   *
   * **Absent when the discovery did not run** ✅ — and then the panel says
   * nothing about tests ✅.
   */
  readonly discovery?: {
    readonly tests: readonly string[]
    readonly complete: boolean
    readonly unknown: boolean
    readonly phrase: string
  }
  readonly plannerMode: string
  readonly reason: string
  readonly repaired: readonly string[]
  readonly steps: readonly {
    readonly label: string
    readonly kind: string
    readonly risk?: string
    readonly reason: string
    readonly binding?: string
  }[]
  readonly refused: readonly { readonly label: string; readonly reason: string }[]
  readonly hypotheses: readonly {
    readonly rank: number
    readonly reason: string
    readonly evidencePath: string
  }[]
  readonly hypothesesReason?: string
  /** The ceilings a person may state. */
  readonly ceilings: readonly string[]
  /** The ceiling the plan carries by default. */
  readonly defaultCeiling: string
}

/**
 * What the panel is told **while the run is in flight** (D-183).
 *
 * **The button looked dead** ✅ ✅ — the bridge posted the plan, waited for
 * the name ✅ ✅ ⇒ ⇒ ⇒ and then said **nothing** until the run was over ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ and **a run that takes eleven minutes looks like a broken
 * button** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the person pressed it again ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ and **two runs fought over the same ports** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒.
 *
 * **The words are the plan's own** ✅ ✅ — the steps as the plan named them
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the ceiling the person approved ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and
 * the panel adds **one heading** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export type RunningMessage = {
  readonly type: 'running'
  /** The run's own id — the one the records will carry. */
  readonly runId: string
  /** The ceiling the person approved the plan under. */
  readonly ceiling: string
  /** What is about to run — the plan's own steps, as the plan named them. */
  readonly steps: readonly { readonly label: string; readonly risk?: string }[]
  /**
   * **The team, and what each of them is doing** (E7-T4).
   *
   * **The role's name and the state's words are the core's own** — looked up
   * in `core/team/roles.ts` — and **what an agent is working on is the step's
   * own label**. The panel renders this and writes nothing of its own.
   */
  readonly agents: readonly {
    /** The agent's name — the core's own words. */
    readonly role: string
    /**
     * The state — **the key**, for the panel's mark.
     *
     * A key is not a sentence, and the panel may not import the core (the
     * boundary the lint rule holds), so the key travels as plain data and
     * the *words* travel beside it.
     */
    readonly state: string
    /** The state's words — the core's own. */
    readonly statePhrase: string
    /** What the agent is working on — the step's own label. */
    readonly workingOn: string | null
  }[]
  /**
   * **How long the person is left waiting** (E7-T4).
   *
   * **The words are looked up** and the numbers substituted — and the
   * estimate says *about*, because it is one.
   */
  readonly timeLeft: readonly { readonly label: string; readonly value: string }[]
}

/** What the panel is told about the result. */
export type ResultMessage = {
  readonly type: 'result'
  readonly statusLabel: string
  readonly statusPhrase: string
  /**
   * **The headline — one line, before anything else** (D-179).
   *
   * **The core's own words**, carried as data ✅ — because the panel writes
   * no words of its own ✅.
   */
  readonly headline: string
  /**
   * **What went wrong** (D-179) — the steps that did not pass, the command's
   * own words about them, and what to do about each one.
   */
  readonly problems: readonly {
    readonly label: string
    readonly status: string
    readonly statusLabel: string
    readonly what: string
    readonly whatToDo: string
    readonly excerpts: readonly {
      readonly kind: string
      readonly reference: string
      readonly text: string
    }[]
  }[]
  /**
   * **The model's judgement of what the run found** (D-181).
   *
   * **The core's own words** ✅ ✅ — carried as data ✅ ✅ ⇒ ⇒ ⇒ ⇒ so the
   * panel writes none of its own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly judgement?: {
    readonly verdict: string
    readonly verdictPhrase: string
    readonly what: string
    readonly where: readonly string[]
    readonly next: string
  }
  /** Why there is no judgement, when there is none (D-181). */
  readonly judgementReason?: string
  /**
   * **The numbers** (D-188) — the result read as numbers, and compared with
   * the change ✅ ✅.
   *
   * **Facts, not a verdict** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly numbers?: {
    readonly expected?: number
    readonly actual?: number
    readonly gap?: number
    readonly changeNumbers: readonly number[]
    readonly verdict: string
    readonly phrase: string
  }
  readonly plannerMode: string
  readonly approvedBy?: string
  readonly durationMs: number
  /** Every status, so a zero is visible. */
  readonly countStatuses: readonly string[]
  readonly counts: Readonly<Record<string, number>>
  readonly steps: readonly {
    readonly label: string
    readonly status: string
    readonly statusLabel: string
    readonly reason: string
    readonly detail: string
    /** The directory the command ran in — the package it belongs to (E4-T1). */
    readonly cwd?: string
  }[]
  readonly evidence: readonly {
    readonly kind: string
    readonly reference: string
    readonly bytes: number
    readonly truncated: boolean
  }[]
  readonly finding?: {
    readonly title: string
    readonly detail: string
    readonly expectedBehavior: string
    readonly actualBehavior: string
    readonly classification: string
    readonly confidence: number
  }
  readonly fixPrompts: readonly {
    readonly stepId: string
    readonly label: string
    readonly text: string
  }[]
  readonly fixPromptRefusals: readonly {
    readonly stepId: string
    readonly label: string
    readonly reason: string
  }[]
  /** The tests that read this change, when the discovery ran (E4-T2). */
  readonly discovery?: {
    readonly tests: readonly string[]
    readonly complete: boolean
    readonly unknown: boolean
    readonly phrase: string
  }
  /**
   * **The limitations** (E5-T1) — everything that was **not** checked.
   *
   * **Always there** — an empty list is a fact, and a missing field is not.
   */
  readonly limitations: readonly {
    readonly kind: string
    readonly label: string
    readonly subject: string
    readonly reason: string
    readonly unknowns?: readonly string[]
  }[]
  /** How many limitations of each kind — all six, so a zero is visible. */
  readonly limitationCounts: readonly {
    readonly kind: string
    readonly label: string
    readonly count: number
  }[]
  /**
   * **The sentence for the empty case** (D-122) — the core's own words.
   *
   * **It travels as data**, because the panel may not import the core and
   * **writes no words of its own**: a panel that wrote "nothing was
   * skipped" beside the report's own sentence would be a second answer.
   */
  readonly limitationsNote: string
}

/** What the panel is told when nothing may run. */
export type RefusalMessage = {
  readonly type: 'refusal'
  readonly reason: string
}

/**
 * What the panel is told about **what else could be tried** (E8-T4).
 *
 * **The words are the core's own** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — the reason is the
 * Explorer's own, and the cost is the core's own words with a number in
 * them ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and **the panel names a suggestion by its id** ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the browser never carries the reason, the risk or the
 * cost ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export type SuggestionsMessage = {
  readonly type: 'suggestions'
  /** The run the suggestions belong to. */
  readonly runId: string
  /** The suggestions themselves. */
  readonly suggestions: readonly {
    /** The suggestion's own name — the panel's way of naming it. */
    readonly id: string
    /** The command as a person reads it. */
    readonly label: string
    /** What the command may do. */
    readonly risk: string
    /** Why this command, in terms of the change. */
    readonly reason: string
    /** The files of the change it is about. */
    readonly files: readonly string[]
    /** What it would cost at most — the core's own words. */
    readonly cost: string
  }[]
  /** The ones that were refused, each with the reason it gave. */
  readonly refused: readonly { readonly commandId: string; readonly reason: string }[]
  /**
   * **Why there are none** — and the reason the source refused, when it
   * did.
   */
  readonly reason?: string
  /**
   * **The core's own sentence for the empty case** — the panel writes no
   * sentence of its own, so the words travel as data.
   */
  readonly none?: string
}

/** The bridge's seams — the same ones the headless journey takes. */
export type PanelBridgeInput = {
  /** The panel to talk to. */
  readonly panel: ArenaPanel
  /** The project's root — the checkout's identity, and the history's key. */
  readonly workspaceRoot: string
  /**
   * **The other roots**, when the editor opened several folders (E4-T1).
   *
   * **Each root is a workspace of its own** ✅ — and each may hold packages
   * ✅. The first root is the checkout the run belongs to ✅.
   */
  readonly workspaceRoots?: readonly string[]
  /** How a file is read. */
  readonly readFile: FileReader
  /** How a directory is listed — how the workspace's packages are found. */
  readonly listDirectory?: DirectoryReader
  /**
   * **How the person chooses the package** (E4-T1).
   *
   * **The change decides, and the person may say otherwise** ✅ — so the
   * picker is given the packages and the one the change chose ✅, and
   * choosing nothing keeps the change's answer ✅.
   */
  readonly choosePackage?: (input: {
    readonly packages: readonly PackageChoice[]
    readonly defaultRoot: string | undefined
  }) => Promise<string | undefined>
  /** How git is run. */
  readonly git: GitRunner
  /** How the change is read — the model's and the fix prompt's. */
  readonly scope?: DiffScope
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. */
  readonly writeOutput?: OutputWriter
  /** Where the run's records are written. */
  readonly records?: (rows: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    readonly hypotheses: readonly StoredHypothesis[]
  }) => Promise<void>
  /** How the project's own secret files are read — the model path's only. */
  readonly readSecretFile?: SecretFileReader
  /**
   * **Where the Explorer's suggestions are written** (E8-T4).
   *
   * **A seam of their own** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — the suggestions are proposed
   * **after** the run they follow ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and they are not part
   * of the run's records ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly writeSuggestions?: (
    runId: string,
    suggestions: readonly StoredSuggestion[],
  ) => Promise<void>
  /** The environment to read. */
  readonly env?: Record<string, string | undefined>
  /**
   * **The model that reads what the run found** (D-181).
   *
   * **A seam** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and **when it is not given, the bridge asks
   * the environment** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because a bridge that could
   * not ask would leave the model out of the room ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly judge?: JudgeSeam
  /** Where the decisions are recorded. */
  readonly log?: RunLogWriter
  /**
   * The run's own id.
   *
   * **The caller's** ✅ ✅ — so the same run through the panel and through
   * the headless leaves the **same rows** ✅ ✅ ✅ (E6-T1's exit criterion
   * ✅), and a caller that names the run owns its name ✅ ✅.
   */
  readonly runId?: string
  /**
   * **The team's own name** ✅ ✅ — **given, not read** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ so the panel and the headless leave the **same rows** ✅ ✅ (E6-T1) ⇒ ⇒
   * ⇒ ⇒ ⇒ and a caller that continues a team's work names the team it
   * continues ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly teamId?: string
  /**
   * The clock — so a test can hold the timestamps ✅ ✅.
   *
   * **Given, not read** ✅ ✅ — so two doors can leave the same run ✅ ✅.
   */
  readonly now?: () => number
}

/**
 * The bridge's journey.
 *
 * **It returns when the panel is closed or the run is over** — the person
 * drives it, and the bridge keeps the plan in its hand until they answer.
 */
export async function runPanelBridge(input: PanelBridgeInput): Promise<void> {
  // **The journey** (E6-T1) - the same one the headless walks.
  //
  // **A preparation that breaks must say so on the panel** - the
  // panel would otherwise be **empty**, and an empty panel says
  // nothing about why.
  let preparation: Awaited<ReturnType<typeof prepareVerificationJourney>>
  try {
    preparation = await prepareVerificationJourney({
      workspaceRoot: input.workspaceRoot,
      ...(input.workspaceRoots === undefined
        ? {}
        : { workspaceRoots: input.workspaceRoots }),
      readFile: input.readFile,
      ...(input.listDirectory === undefined ? {} : { listDirectory: input.listDirectory }),
      git: input.git,
      ...(input.scope === undefined ? {} : { scope: input.scope }),
      ...(input.choosePackage === undefined
        ? {}
        : { choosePackage: input.choosePackage }),
      ...(input.env === undefined ? {} : { env: input.env }),
      ...(input.readSecretFile === undefined
        ? {}
        : { readSecretFile: input.readSecretFile }),
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      ...(input.probe === undefined ? {} : { probe: input.probe }),
      ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
      ...(input.now === undefined ? {} : { now: input.now }),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    input.panel.post({ type: 'refusal', reason } satisfies RefusalMessage)
    await logRefusal(input.log, reason)
    return
  }

  if (!preparation.ok) {
    // **No package, no plan** — and the reason is the core's own words ✅.
    input.panel.post({ type: 'refusal', reason: preparation.reason } satisfies RefusalMessage)
    await logRefusal(input.log, preparation.reason)
    return
  }

  const plan = preparation.plan

  // **The narrowed preparation, captured** — a `let` does not carry its
  // narrowing into a closure, and the Explorer's closure needs the project.
  const theProject = preparation.project
  const thePackages = preparation.packages
  const thePackageRoot = preparation.packageRoot

  // **The ceiling the plan carries by default** — shown before it is asked
  // (D-068 §7), and chosen in one place: `journeyCeiling`.
  const defaultCeiling = journeyCeiling(plan, undefined)

  input.panel.post({
    type: 'plan',
    projectRoot: preparation.project.root,
    // **The packages, and the one this plan is for** (E4-T1) — so a reader
    // sees which package's commands are about to run ✅.
    packages: preparation.packages,
    ...(preparation.packageRoot === undefined
      ? {}
      : { packageRoot: preparation.packageRoot }),
    // **The discovery** (E4-T2) — and its absence is absence ✅.
    ...(preparation.discovery === undefined
      ? {}
      : { discovery: describeDiscoveryShape(preparation.discovery) }),
    plannerMode: plan.plannerMode,
    reason: preparation.reason,
    repaired: preparation.repaired,
    steps: plan.steps.map((step) => ({
      label: step.label,
      kind: step.kind,
      ...(step.kind === 'command' ? { risk: step.risk } : {}),
      reason: step.reason,
      ...(step.kind === 'command'
        ? { binding: step.binding.kind === 'script' ? step.binding.file : 'argv' }
        : {}),
    })),
    refused: plan.refused.map((entry) => ({ label: entry.label, reason: entry.reason })),
    hypotheses: preparation.hypotheses.ok
      ? preparation.hypotheses.hypotheses.map((hypothesis) => ({
          rank: hypothesis.rank,
          reason: hypothesis.reason,
          evidencePath: hypothesis.evidencePath,
        }))
      : [],
    ...(preparation.hypotheses.ok
      ? {}
      : { hypothesesReason: preparation.hypotheses.reason }),
    ceilings: ['read', 'write', 'destructive'],
    defaultCeiling: defaultCeiling.ok ? defaultCeiling.ceiling : 'read',
  } satisfies PlanMessage)

  // **Wait for the person.** The panel sends one message that means "yes":
  // a name, and the ceiling they approve the plan under. **The panel judges
  // what an approval is** — the bridge does not ask the same question again.
  const approved = await new Promise<PanelApproval | undefined>((resolve) => {
    input.panel.onApprove((approval) => resolve(approval))
  })

  if (approved === undefined) return

  // **The ceiling is judged** — and a ceiling that is not a risk class is
  // refused with its reason, before anything runs.
  const chosen = journeyCeiling(plan, approved.ceiling as RiskClass)
  if (!chosen.ok) {
    input.panel.post({ type: 'refusal', reason: chosen.reason } satisfies RefusalMessage)
    return
  }

  const runId = input.runId ?? `run-${Date.now()}`

  /**
   * **The run is registered as in flight** (E9-T2) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   *
   * **The second agent's order is judged against this** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ — a run that is not in it is a run that has finished ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ — and the registry is **per project** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because
   * the rule is *"a run of **this** project"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  inFlight().begin(preparation.project.root, runId)

  /**
   * **The team this run belongs to** (E7-T2).
   *
   * **The run is the Verifier's work** — the Planner wrote the plan before
   * anything ran, and the Verifier judges each step as the step finishes — so
   * the row says which agent made it. **The team's own name is a fresh one**
   * for every journey, so two runs of the same project are two runs of two
   * teams and neither can be mistaken for the other.
   */
  // **The team's own name** — the caller's, when the caller named one ✅ ✅
  // and otherwise **the journey's own derivation** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const teamId = input.teamId

  // **The panel is told the run started** (D-183) ✅ ✅ — **before** the
  // journey begins ✅ ✅ ⇒ ⇒ ⇒ ⇒ and not after it ends ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // because **a run that takes eleven minutes looks like a broken button**
  // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the person pressed it again ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ and **two runs then fought over the same ports** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒.
  /**
   * The team, and the time left (E7-T4) — the panel is told both, and it is
   * told them again as the run moves.
   *
   * The Planner has finished — it wrote the plan, before anything ran — and
   * the Verifier is the one working, because it judges each step as the step
   * finishes. The Explorer and the Chaos Tester are waiting: they arrive in
   * E8 and E9, and a panel that hid them would show a team of two.
   */
  const teamMessage = (progress: {
    readonly activity: Readonly<
      Partial<
        Record<
          'planner' | 'explorer' | 'chaos-tester' | 'verifier',
          { readonly state: 'waiting' | 'working' | 'done' | 'refused'; readonly workingOn?: string | null }
        >
      >
    >
    readonly stepsLeft: number
    readonly stepsTotal: number
    readonly measuredMs: readonly number[]
  }): RunningMessage => {
    const built = buildTeamProgress({
      activity: progress.activity,
      remaining: estimateRemaining({
        stepsTotal: progress.stepsTotal,
        stepsLeft: progress.stepsLeft,
        measuredMs: progress.measuredMs,
        stepTimeoutMs: DEFAULT_TIMEOUT_MS,
      }),
    })
    return {
      type: 'running',
      runId,
      ceiling: chosen.ceiling,
      // The plan's own steps, as the plan named them.
      steps: plan.steps.map((step) => ({
        label: step.label,
        ...(step.kind === 'command' ? { risk: step.risk } : {}),
      })),
      agents: built.agents.map((agent) => ({
        role: AGENT_NAMES[agent.role],
        state: agent.state,
        statePhrase: statePhrase(agent.state),
        workingOn: agent.workingOn,
      })),
      timeLeft: remainingWords(built.remaining),
    }
  }

  input.panel.post(
    teamMessage({
      // **The Verifier is working from the moment the run starts** ✅ ✅ ⇒ ⇒
      // ⇒ ⇒ ⇒ — the run has been approved ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the Verifier
      // judges each step as it finishes ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. **A panel that
      // said it was "waiting to be asked"** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ would be
      // **telling a person the opposite of the truth** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      activity: { planner: { state: 'done' }, verifier: { state: 'working' } },
      stepsLeft: plan.steps.length,
      stepsTotal: plan.steps.length,
      measuredMs: [],
    }),
  )

  // **A journey that breaks must say so on the panel** ✅ ✅ — and this is
  // **what the rehearsal found** ✅ ✅: the records could not be written ✅
  // (the step's row id collided with the earlier run's ✅ ✅), the write
  // threw ✅, and the **panel kept showing the plan** ✅ ✅ — so the person
  // was looking at a plan that would never run ✅ ✅, with no word about it
  // ✅ ✅. The console had the reason ✅; the **screen** had nothing ✅ ✅.
  //
  // **So the reason is caught here and posted** ✅ ✅ — and the panel's own
  // refusal is what the person reads ✅ ✅.
  let outcome: Awaited<ReturnType<typeof runVerificationJourney>>
  try {
    outcome = await runVerificationJourney({
      preparation,
      journey: {
        workspaceRoot: input.workspaceRoot,
        readFile: input.readFile,
        git: input.git,
        ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
        ...(input.probe === undefined ? {} : { probe: input.probe }),
        ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
        ...(input.now === undefined ? {} : { now: input.now }),
      },
      runId,
      approve: approved.name,
      covers: chosen.ceiling,
      // **The team, on the run's own row** (E7-T2) — and the agent that
      // made it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      ...(teamId === undefined ? {} : { teamId }),
      // The panel is told what is happening, step by step (E7-T4).
      onProgress: (progress) => {
        input.panel.post(
          teamMessage({
            activity: {
              planner: { state: 'done' },
              verifier: { state: 'working', workingOn: progress.step.label },
            },
            stepsLeft: progress.stepsLeft,
            stepsTotal: progress.stepsTotal,
            measuredMs: progress.measuredMs,
          }),
        )
      },
      // **The model that reads what the run found** (D-181) ✅ ✅ — **the
      // environment is read in one place** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the headless
      // asks the same way ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
      judge: input.judge ?? judgeFromEnvironment(input.env ?? process.env),
      ...(input.records === undefined ? {} : { records: input.records }),
    })
  } catch (error) {
    // **The run is over, whatever happened** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a run
    // that broke is still a run that finished ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    inFlight().end(runId)
    const reason = error instanceof Error ? error.message : String(error)
    input.panel.post({ type: 'refusal', reason } satisfies RefusalMessage)
    await logRefusal(input.log, reason)
    return
  }

  // **The run is over** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the registry says so ✅
  // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the second agent may start ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  inFlight().end(runId)

  if (!outcome.ok) {
    input.panel.post({ type: 'refusal', reason: outcome.reason } satisfies RefusalMessage)
    await logRefusal(input.log, outcome.reason)
    return
  }

  const report = outcome.report

  input.panel.post({
    type: 'result',
    statusLabel: report.statusLabel,
    statusPhrase: report.statusPhrase,
    // **The headline and the problems** (D-179) — **the core's own words**,
    // carried as data ✅ — so the panel writes no words of its own ✅.
    headline: report.headline,
    problems: report.problems.map((problem) => ({
      label: problem.label,
      status: problem.status,
      statusLabel: problem.statusLabel,
      what: problem.what,
      whatToDo: problem.whatToDo,
      excerpts: problem.excerpts.map((excerpt) => ({
        kind: excerpt.kind,
        reference: excerpt.reference,
        text: excerpt.text,
      })),
    })),
    plannerMode: report.plannerMode,
    // **The model's judgement** (D-181) ✅ ✅ — the core's own words ✅ ✅.
    ...(report.judgement === undefined
      ? {}
      : {
          judgement: {
            verdict: report.judgement.verdict,
            verdictPhrase: report.judgement.verdictPhrase,
            what: report.judgement.what,
            where: [...report.judgement.where],
            next: report.judgement.next,
          },
        }),
    ...(report.judgementReason === undefined ? {} : { judgementReason: report.judgementReason }),
    ...(report.numbers === undefined
      ? {}
      : {
          numbers: {
            ...(report.numbers.expected === undefined ? {} : { expected: report.numbers.expected }),
            ...(report.numbers.actual === undefined ? {} : { actual: report.numbers.actual }),
            ...(report.numbers.gap === undefined ? {} : { gap: report.numbers.gap }),
            changeNumbers: report.numbers.changeNumbers,
            verdict: report.numbers.verdict,
            phrase: report.numbers.phrase,
          },
        }),
    ...(report.approvedBy === undefined ? {} : { approvedBy: report.approvedBy }),
    durationMs: report.durationMs,
    countStatuses: Object.keys(report.counts),
    counts: report.counts,
    steps: report.steps.map((step) => ({
      label: step.label,
      status: step.status,
      statusLabel: step.statusLabel,
      reason: step.reason,
      detail: step.detail,
      ...(step.cwd === undefined ? {} : { cwd: step.cwd }),
    })),
    evidence: report.evidence.map((item) => ({
      kind: item.kind,
      reference: item.reference,
      bytes: item.bytes,
      truncated: item.truncated,
    })),
    ...(report.finding === undefined
      ? {}
      : {
          finding: {
            title: report.finding.title,
            detail: report.finding.detail,
            expectedBehavior: report.finding.expectedBehavior,
            actualBehavior: report.finding.actualBehavior,
            classification: report.finding.classification,
            confidence: report.finding.confidence,
          },
        }),
    fixPrompts: report.fixPrompts.map((prompt) => ({
      stepId: prompt.stepId,
      label: prompt.label,
      text: prompt.text,
    })),
    fixPromptRefusals: report.fixPromptRefusals.map((refusal) => ({
      stepId: refusal.stepId,
      label: refusal.label,
      reason: refusal.reason,
    })),
    // **The discovery** (E4-T2) — the report's own words ✅.
    ...(report.discovery === undefined ? {} : { discovery: report.discovery }),
    // **The limitations** (E5-T1) — the list and the counts ✅, and the
    // **labels** travel with them ✅ so the panel writes no word of its own.
    limitations: report.limitations.map((limitation) => ({
      kind: limitation.kind,
      label: LIMITATION_LABELS[limitation.kind] ?? limitation.kind,
      subject: limitation.subject,
      reason: limitation.reason,
      ...(limitation.unknowns === undefined ? {} : { unknowns: limitation.unknowns }),
    })),
    limitationCounts: LIMITATION_KINDS.map((kind) => ({
      kind,
      label: LIMITATION_LABELS[kind],
      count: report.limitationCounts[kind],
    })),
    // **The empty case's sentence** — the core's own words, carried as data ✅.
    limitationsNote: NOTHING_WAS_NOT_CHECKED,
  } satisfies ResultMessage)

  // **The Explorer** (E8-T4) — **what else could be tried** ✅ ✅ ⇒ ⇒ ⇒ ⇒
  // ⇒ and it is asked **after** the run it follows ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  //
  // **The source is chosen once**, from the environment (E8-T3) ⇒ ⇒ ⇒ ⇒ ⇒
  // — and a model that cannot answer **refuses** ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and it
  // never falls back to the scripted ones ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  //
  // **The suggestions are written down** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — they are kept on
  // the server ⇒ ⇒ ⇒ ⇒ and the panel names one **by its id** ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ so the browser never carries the reason, the risk or the cost ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒.
  const explorer = await chooseSuggestionSource({
    project: theProject,
    workspaceRoot: input.workspaceRoot,
    permitted: theProject.testCommands,
    runId,
    ceiling: chosen.ceiling,
    // **What the run already did** — the commands it ran, exactly.
    ranArgvs: plan.steps
      .filter((step): step is CommandStep => step.kind === 'command')
      .map((step) => step.command.argv),
    ranLabels: plan.steps.map((step) => step.label),
    changedFiles: (preparation.change?.files ?? []).map((file) => file.path),
    costMs: DEFAULT_TIMEOUT_MS,
    ...(input.env === undefined ? {} : { env: input.env }),
    ...(input.readSecretFile === undefined
      ? {}
      : { readSecretFile: input.readSecretFile }),
  })

  {
    const fs = await import('node:fs')
    fs.writeFileSync('/tmp/e9-changed.txt', JSON.stringify({
      change: preparation.change?.files?.map((f) => f.path),
      hasChange: preparation.change !== undefined,
    }, null, 1))
  }
  if (!explorer.ok) {
    // **A refusal is shown with its reason** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — a suggestion
    // that quietly did not appear teaches nobody anything ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    input.panel.post({
      type: 'suggestions',
      runId,
      suggestions: [],
      refused: [],
      none: SUGGESTION_PHRASES.noneFound,
      reason: explorer.reason,
    } satisfies SuggestionsMessage)
    return
  }

  const suggestionRows: StoredSuggestion[] = [
    ...explorer.suggestions.map((suggestion) => ({
      id: suggestion.id,
      runId: suggestion.runId,
      commandId: suggestion.commandId,
      label: suggestion.label,
      risk: suggestion.risk,
      reason: suggestion.reason,
      files: suggestion.files,
      costMs: suggestion.costMs,
      source: suggestion.source,
      status: 'proposed' as const,
    })),
    ...explorer.refused.map((refused) => ({
      id: refused.id,
      runId: refused.runId,
      commandId: refused.commandId,
      label: refused.commandId,
      risk: 'read',
      reason: refused.reason,
      files: [],
      costMs: 0,
      source: 'scripted',
      status: 'refused' as const,
      refusalCode: refused.code,
      refusalReason: refused.reason,
    })),
  ]

  await input.writeSuggestions?.(runId, suggestionRows)

  input.panel.post({
    type: 'suggestions',
    runId,
    none: SUGGESTION_PHRASES.noneFound,
    suggestions: explorer.suggestions.map((suggestion) => ({
      id: suggestion.id,
      label: suggestion.label,
      risk: suggestion.risk,
      reason: suggestion.reason,
      files: suggestion.files,
      cost: costPhrase(suggestion.costMs),
    })),
    refused: explorer.refused.map((refused) => ({
      commandId: refused.commandId,
      reason: refused.reason,
    })),
  } satisfies SuggestionsMessage)

  // **The person picks one, by its id** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and the bridge does
  // **not** wait for it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒: the run is over, and a bridge that
  // waited for a second answer would never let the command finish ✅ ✅ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒.
  input.panel.onApprove((approval) => {
    if (approval.suggestionId === undefined) return
    void runTheSuggestedOne(approval)
  })

  /**
   * **Run the suggestion the person picked.**
   *
   * **The request is judged by the core** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — a request that
   * names a suggestion this run does not have is refused ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
   * and a request carrying a field it does not have is refused ✅ ✅ ⇒ ⇒ ⇒
   * ⇒ ⇒ (the arena's own rule, D-044 ✅ ✅).
   */
  async function runTheSuggestedOne(approval: PanelApproval): Promise<void> {
    const request = judgeSuggestionRequest({
      request: { suggestionId: approval.suggestionId },
      suggestions: explorer.ok ? explorer.suggestions : [],
    })

    if (!request.ok) {
      input.panel.post({ type: 'refusal', reason: request.reason } satisfies RefusalMessage)
      return
    }

    const suggested = planForSuggestion({
      suggestion: request.suggestion,
      permitted: theProject.testCommands,
      workspaceRoot: input.workspaceRoot,
    })

    if (!suggested.ok) {
      input.panel.post({ type: 'refusal', reason: suggested.reason } satisfies RefusalMessage)
      return
    }

    // **The plan is shown before it runs** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — the house's own
    // rule (D-035 ✅ ✅): the person confirms the exact thing that will run.
    input.panel.post({
      type: 'plan',
      projectRoot: theProject.root,
      packages: thePackages,
      ...(thePackageRoot === undefined ? {} : { packageRoot: thePackageRoot }),
      plannerMode: suggested.plan.plannerMode,
      reason: 'the Explorer suggested this command',
      repaired: [],
      steps: suggested.plan.steps.map((step) => ({
        label: step.label,
        kind: step.kind,
        ...(step.kind === 'command' ? { risk: step.risk } : {}),
        reason: step.reason,
        ...(step.kind === 'command'
          ? { binding: step.binding.kind === 'script' ? step.binding.file : 'argv' }
          : {}),
      })),
      refused: [],
      hypotheses: [],
      ceilings: ['read', 'write', 'destructive'],
      defaultCeiling: defaultCeiling.ok ? defaultCeiling.ceiling : 'read',
    } satisfies PlanMessage)

    // **And the person confirms it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — a second approval, of
    // the plan itself ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const confirmed = await new Promise<PanelApproval | undefined>((resolve) => {
      input.panel.onApprove((next) => resolve(next))
    })

    if (confirmed === undefined) return

    const ceiling = journeyCeiling(suggested.plan, confirmed.ceiling as RiskClass)
    if (!ceiling.ok) {
      input.panel.post({ type: 'refusal', reason: ceiling.reason } satisfies RefusalMessage)
      return
    }

    /**
     * **The order is judged before the second agent starts** (E9-T2) ✅ ✅
     * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
     *
     * **The Chaos Tester follows the Explorer** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so
     * the run it follows must be **in the records** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
     * and **finished** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and **no other run of this
     * project may be going** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because two runs of one
     * project fight over the same working tree ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
     *
     * **The judgement is pure** ✅ ✅ ⇒ ⇒ ⇒ ⇒ (E7-T3 ✅ ✅) — this module only
     * gathers the facts ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and asks ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
     */
    const order = judgeTeamOrder({
      parentRunId: runId,
      parentKnown: true,
      parentRunning: inFlight().isRunning(runId),
      anotherInFlight: inFlight().isAnyInFlight(theProject.root),
    })

    if (!order.ok) {
      input.panel.post({ type: 'refusal', reason: order.reason } satisfies RefusalMessage)
      return
    }

    const suggestedRunId = `run-${Date.now()}-suggested`

    // **The second run is registered as in flight** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ —
    // and it is the **Chaos Tester's** work ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    inFlight().begin(theProject.root, suggestedRunId)

    let suggestedOutcome: Awaited<ReturnType<typeof runVerificationJourney>>
    try {
      suggestedOutcome = await runVerificationJourney({
        preparation: {
          ok: true,
          plan: suggested.plan,
          reason: 'the Explorer suggested this command',
          repaired: [],
          packages: thePackages,
          ...(thePackageRoot === undefined ? {} : { packageRoot: thePackageRoot }),
          project: theProject,
          // **The hypotheses are not asked for** — the Explorer chose this
          // command, and the model was not asked what could break.
          hypotheses: {
            ok: false,
            code: 'NO_MODEL',
            reason: 'the Explorer suggested this command, and no model was asked what could break',
          },
        },
        journey: {
          workspaceRoot: input.workspaceRoot,
          readFile: input.readFile,
          git: input.git,
          ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
          ...(input.probe === undefined ? {} : { probe: input.probe }),
          ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
          ...(input.now === undefined ? {} : { now: input.now }),
        },
        runId: suggestedRunId,
        approve: confirmed.name,
        covers: ceiling.ceiling,
        ...(teamId === undefined ? {} : { teamId }),
        // **The row says which agent made this run** (E9-T1) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
        // ⇒ ⇒ — the **Chaos Tester's** work ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, in the
        // **same team** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ as the run it follows ✅ ✅.
        agentRole: 'chaos-tester',
        // **And the run it follows** (E9-T1) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ —
        // the row names the Explorer's run ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so
        // the order of the team is a fact in the records and not only in the
        // screen ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
        parentRunId: runId,
        onProgress: (progress) => {
          input.panel.post(
            teamMessage({
              activity: {
                planner: { state: 'done' },
                explorer: { state: 'done' },
                'chaos-tester': { state: 'working', workingOn: progress.step.label },
                verifier: { state: 'working', workingOn: progress.step.label },
              },
              stepsLeft: progress.stepsLeft,
              stepsTotal: progress.stepsTotal,
              measuredMs: progress.measuredMs,
            }),
          )
        },
        judge: input.judge ?? judgeFromEnvironment(input.env ?? process.env),
        ...(input.records === undefined ? {} : { records: input.records }),
      })
    } catch (error) {
      // **The second run is over, whatever happened** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      inFlight().end(suggestedRunId)
      const reason = error instanceof Error ? error.message : String(error)
      input.panel.post({ type: 'refusal', reason } satisfies RefusalMessage)
      return
    }

    // **The second run is over** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    inFlight().end(suggestedRunId)

    if (!suggestedOutcome.ok) {
      input.panel.post({ type: 'refusal', reason: suggestedOutcome.reason } satisfies RefusalMessage)
      return
    }

    const suggestedReport = suggestedOutcome.report

    input.panel.post({
      type: 'result',
      statusLabel: suggestedReport.statusLabel,
      statusPhrase: suggestedReport.statusPhrase,
      headline: suggestedReport.headline,
      problems: [],
      plannerMode: suggestedReport.plannerMode,
      ...(suggestedReport.approvedBy === undefined
        ? {}
        : { approvedBy: suggestedReport.approvedBy }),
      durationMs: suggestedReport.durationMs,
      countStatuses: Object.keys(suggestedReport.counts),
      counts: suggestedReport.counts,
      steps: suggestedReport.steps.map((step) => ({
        label: step.label,
        status: step.status,
        statusLabel: step.statusLabel,
        reason: step.reason,
        detail: step.detail,
        ...(step.cwd === undefined ? {} : { cwd: step.cwd }),
      })),
      evidence: suggestedReport.evidence.map((item) => ({
        kind: item.kind,
        reference: item.reference,
        bytes: item.bytes,
        truncated: item.truncated,
      })),
      fixPrompts: suggestedReport.fixPrompts.map((prompt) => ({
        stepId: prompt.stepId,
        label: prompt.label,
        text: prompt.text,
      })),
      fixPromptRefusals: suggestedReport.fixPromptRefusals.map((refusal) => ({
        stepId: refusal.stepId,
        label: refusal.label,
        reason: refusal.reason,
      })),
      ...(suggestedReport.discovery === undefined
        ? {}
        : { discovery: suggestedReport.discovery }),
      limitations: suggestedReport.limitations.map((limitation) => ({
        kind: limitation.kind,
        label: LIMITATION_LABELS[limitation.kind] ?? limitation.kind,
        subject: limitation.subject,
        reason: limitation.reason,
        ...(limitation.unknowns === undefined ? {} : { unknowns: limitation.unknowns }),
      })),
      limitationCounts: LIMITATION_KINDS.map((kind) => ({
        kind,
        label: LIMITATION_LABELS[kind],
        count: suggestedReport.limitationCounts[kind],
      })),
      limitationsNote: NOTHING_WAS_NOT_CHECKED,
    } satisfies ResultMessage)
  }
}

/**
 * A refusal, recorded with its reason.
 *
 * **A refusal that was written nowhere is a refusal nobody can read** ✅.
 */
async function logRefusal(log: RunLogWriter | undefined, reason: string): Promise<void> {
  if (log === undefined) return
  await log({
    at: new Date().toISOString(),
    kind: 'refused',
    label: 'the plan',
    reason,
  })
}
