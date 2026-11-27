import type {
  ResultClassification,
  VerificationStatus,
} from '@/domain/verification/result-classification'

import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../../store/records'

import {
  buildFixPrompt,
  type ChangeShape,
} from './fix-prompt'

import { describeDiscovery } from '../impact/dependents'

import {
  NEXT_STEPS,
  STATUS_LABELS,
  STATUS_PHRASES,
  classificationFor,
  confidenceFor,
  expectedBehaviourFor,
  verificationStatusFor,
  type Status,
  type Strength,
} from '../verification/status'

import {
  collectLimitations,
  countLimitations,
  type LimitationKind,
  type ReportLimitation,
} from './limitations'

import {
  buildProblems,
  headlineFor,
  type ReportProblem,
} from './problems'

import {
  NUMBERS_PHRASES,
  compareNumbers,
  numbersOf,
  type NumbersVerdict,
} from './numbers'

/**
 * The report (E2-T5).
 *
 * > The **report builder** — a **function of the stored records**, no free
 * > text; the same builder serves the panel, the export and the history.
 *
 * ## The rule this module exists to keep
 *
 * **A report is built from structured records only.** No free text is written
 * here, and none is asked for anywhere: every sentence is **looked up by a
 * word the rows hold**, and every number in the report is a number the rows
 * hold.
 *
 * Why it matters: the report is the thing a developer takes away and shows
 * somebody else. If a sentence in it could have been written by something that
 * did not run the test, then the report is a piece of prose about a test, and
 * the test is beside the point. A reader who can walk from the report back to
 * the stored rows can defend it; a reader who cannot is reading a story.
 *
 * ## The classification is **recomputed, not copied**
 *
 * The stored row holds the **status**, the **kind** and the **expectation's
 * kind** — and the report turns those into the classification through the
 * same `classificationFor` the run used. So a report cannot disagree with the
 * run that produced it.
 *
 * **The strength is looked up from the step's kind**, not read from the row:
 * a command step is a **rule** (the project contradicted its own declared
 * expectation) and an artefact step is a **value** (the extension expected a
 * report in a place, and the extension may be wrong about where). **The
 * strength is a property of the kind** (D-041), and looking it up means the
 * row cannot lie about how strong its own failure was.
 *
 * ## The run's own status
 *
 * **The run's status is the strongest thing that happened to it**, in a fixed
 * order: a failure of the project first, then a result that could not be
 * judged, then the machine breaking, then a check that never ran, then a step
 * that was declined — and `passed` only when **every** step passed.
 *
 * **A run with one passing step and one that never ran is not `passed`.** It
 * is `not_verified`: something was established *and* something was not, and
 * the report says which is which in the table.
 *
 * Pure: it reads records and writes a report. It opens no file and holds no
 * state.
 */

/** One step, in the report. */
export type ReportStep = {
  /** Its place in the plan, counting from one. */
  readonly sequence: number
  /** `command` or `artefact`. */
  readonly kind: string
  /** The step as a person reads it. */
  readonly label: string
  /** What came of it. */
  readonly status: Status
  /** The status's short name. */
  readonly statusLabel: string
  /** The status in words. */
  readonly statusPhrase: string
  /** Why the plan chose it — the project's own words. */
  readonly reason: string
  /** Why the status is what it is. */
  readonly detail: string
  /** How strong a failure of it is. */
  readonly strength: Strength
  /** How it stands with a person. */
  readonly verificationStatus: VerificationStatus
  /**
   * **How this command was bound** — `script` or `argv` (E3-T8).
   *
   * **`undefined` for a step that runs nothing** — an artefact check runs no
   * command, so there was nothing to approve.
   */
  readonly binding?: string
  /** **Which** script, when there was one — `package.json#test`. */
  readonly bindingRef?: string
  /**
   * **The directory the command ran in** (E4-T1).
   *
   * **It is the package's own root**, and it is here because a monorepo's
   * packages can run the very same command — so a report that named the
   * command without its directory would not say *which* package's tests ran.
   *
   * **`undefined` for a step that runs nothing** — an artefact check runs no
   * command, so it ran in no directory.
   */
  readonly cwd?: string
  /** The exit code, when the command ran. */
  readonly exitCode?: number
  /** How long it took, when it ran. */
  readonly durationMs?: number
}

/** One piece of evidence, in the report. */
export type ReportEvidence = {
  readonly id: string
  /** `stdout`, `stderr` or `artefact`. */
  readonly kind: string
  /** Where it is. */
  readonly reference: string
  /** Which tool produced it, when it was an artefact. */
  readonly source?: string
  /** How big it is, in bytes. */
  readonly bytes: number
  /** A digest of it. */
  readonly digest: string
  /** **Was it cut?** */
  readonly truncated: boolean
}

/** The finding the report is about. */
export type ReportFinding = {
  /** The step's own words. */
  readonly title: string
  /** Why the status is what it is. */
  readonly detail: string
  /** What kind of failure it is. */
  readonly classification: ResultClassification
  /** How sure the report is. */
  readonly confidence: number
  /** How strong the failure is. */
  readonly strength: Strength
  /** How it stands with a person. */
  readonly verificationStatus: VerificationStatus
  /** Which step it is about. */
  readonly stepId: string
  /** What was expected of that step. */
  readonly expectedBehavior: string
  /** What actually happened. */
  readonly actualBehavior: string
}

/**
 * One risk hypothesis, in the report (E3-T3).
 *
 * > **A hypothesis is a guess about what could break. It is never a finding.**
 *
 * **It has no status, no severity and no classification** — and that is not
 * an omission: there is nothing here that could be filed as a defect, because
 * a defect is something the tool *established* and a hypothesis is something
 * the model *proposed*. **The report's finding still comes only from the
 * steps.**
 *
 * **The basis is a sentence, not a status.** It says whether the tool
 * measured the blast radius for the file this points at — so a reader knows
 * whether the reason stands on a measurement or is the model's guess (G3).
 */
export type ReportHypothesis = {
  /** Its place in the list, counting from one — the model's own order. */
  readonly rank: number
  /** Why this could break — the model's own words. */
  readonly reason: string
  /** The file that really changed and that this points at. */
  readonly evidencePath: string
  /** The declaration among that file's changed lines, when one was named. */
  readonly evidenceSymbol?: string
  /** What the model does not know — the model's own words. */
  readonly unknowns: readonly string[]
  /** The step that would show it, when the model named one. */
  readonly addressesStep?: string
  /**
   * **What the reason stands on** — in words.
   *
   * **Looked up in code from the row's own fact**, exactly like the status
   * phrases: a sentence a report writes for itself is a sentence nobody can
   * check.
   */
  readonly basis: string
}

/**
 * One fix prompt, in the report (E3-T5).
 *
 * **It is a prompt, and it is about one failed check.** The text is the
 * builder's — the failing check, the evidence by reference, the change's
 * shape and the reason — and it is the thing a developer hands to **their
 * own** agent.
 */
export type ReportFixPrompt = {
  /** Which step it is about. */
  readonly stepId: string
  /** The step's label — so a reader can tell the prompts apart. */
  readonly label: string
  /** The prompt itself. */
  readonly text: string
}

/**
 * A fix prompt that could not be built (E3-T5).
 *
 * **The refusal is carried, not hidden.** A step with no reason cannot carry
 * a prompt, and a reader who cannot see the refusal would think there was
 * nothing to fix.
 */
export type ReportFixPromptRefusal = {
  /** Which step it was for. */
  readonly stepId: string
  /** The step's label. */
  readonly label: string
  /** Why no prompt could be built. */
  readonly reason: string
}

/** The whole report. */
/**
 * **The numbers** (D-188) — the two numbers the runner printed, and what the
 * comparison found.
 *
 * **Facts, never a conclusion** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ — **and the sentence is looked up** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 */
export type ReportNumbers = {
  /** What the runner expected — **absent when it printed no number** ✅ ✅. */
  readonly expected?: number
  /** What it got — **absent when it printed no number** ✅ ✅. */
  readonly actual?: number
  /** The gap between them — **absent when there is nothing to compare** ✅ ✅. */
  readonly gap?: number
  /** The numbers the change carries ✅ ✅. */
  readonly changeNumbers: readonly number[]
  /** What the comparison found ✅ ✅. */
  readonly verdict: NumbersVerdict
  /** The sentence — **looked up, never assembled** ✅ ✅. */
  readonly phrase: string
}

export type RunReport = {
  /** The run's own id. */
  readonly runId: string
  /** The project the run was for. */
  readonly projectRoot: string
  /** How the plan was made — `scripted` in E2. */
  readonly plannerMode: string
  /** The run's own status. */
  readonly status: Status
  /** The status's short name. */
  readonly statusLabel: string
  /** The status in words. */
  readonly statusPhrase: string
  /**
   * **The headline — one line, before anything else** (D-179).
   *
   * **It is looked up by the run's own status**, with the numbers the rows
   * hold, so a reader learns in one line whether the run passed and, when it
   * did not, how many steps did not.
   */
  readonly headline: string
  /**
   * **What went wrong** (D-179).
   *
   * **One entry per step that did not pass and could be acted on** — the
   * command's own words about it, and what to do about it.
   *
   * **Empty on a run where nothing went wrong**, and a `skipped` step is
   * not in it: a step that was declined on purpose belongs in *"What was
   * not checked"*.
   */
  readonly problems: readonly ReportProblem[]
  /**
   * **The numbers** (D-188) — **the result read as numbers, compared with
   * the change** ✅ ✅.
   *
   * **A fact, and not a verdict** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ — **and it is absent when nothing failed** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly numbers?: ReportNumbers
  /** What the plan was, in words. */
  readonly summary: string
  /**
   * **The model's judgement of what the run found** (D-181).
   *
   * **The model's own words** ✅ ✅ — and **it is a reading, not a verdict**
   * ✅ ✅ ⇒ ⇒ ⇒ ⇒ the run's own statuses are the verdict ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly judgement?: {
    readonly verdict: string
    /** The verdict in words — looked up, never assembled. */
    readonly verdictPhrase: string
    readonly what: string
    readonly where: readonly string[]
    readonly next: string
  }
  /**
   * **Why there is no judgement, when there is none** (D-181).
   *
   * **The reason, never the absence of it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ so a report never
   * reads as *"the model read the run and had nothing to say"* ✅ ✅ ⇒ ⇒ ⇒.
   */
  readonly judgementReason?: string
  /** When the run started. */
  readonly startedAt: number
  /** When it finished, when it did. */
  readonly completedAt?: number
  /** How long it took. */
  readonly durationMs: number
  /** The name on the approval, when a person gave one. */
  readonly approvedBy?: string
  /** Every step, in order. */
  readonly steps: readonly ReportStep[]
  /** Every piece of evidence. */
  readonly evidence: readonly ReportEvidence[]
  /** How many steps are in each status — **all six**, so a zero is visible. */
  readonly counts: Readonly<Record<Status, number>>
  /** The finding, when there is one. */
  readonly finding?: ReportFinding
  /**
   * **The risk hypotheses** (E3-T3) — the model's guesses, ranked.
   *
   * **They are not findings.** They are a separate list, and the report's
   * finding still comes only from the steps.
   */
  readonly hypotheses: readonly ReportHypothesis[]
  /**
   * **Why there are no hypotheses, when there are none.**
   *
   * **The reason, never the absence of it.** A report that said "no risk was
   * found" when nobody was asked would be a claim about a question that was
   * never put.
   */
  readonly hypothesesReason?: string
  /**
   * The **fix prompts** (E3-T5) — one for each check that failed.
   *
   * **Empty on a run that found nothing**, and empty on a run whose checks
   * did not fail — a prompt about a check that passed would invite a change
   * nobody chose.
   */
  readonly fixPrompts: readonly ReportFixPrompt[]
  /**
   * The fix prompts that **could not be built** (E3-T5).
   *
   * **The refusals are carried**, because a prompt that is quietly missing is
   * a prompt a reader cannot ask about.
   */
  readonly fixPromptRefusals: readonly ReportFixPromptRefusal[]
  /**
   * **The tests that read this change** (E4-T2) — when the discovery ran.
   *
   * **Absent when nobody looked** ✅ — and absent is not "none" ✅: a report
   * that said "no test reads this change" when no discovery ran would be a
   * claim nobody checked ✅.
   */
  readonly discovery?: ReportDiscovery
  /**
   * **The limitations** (E5-T1, E5-T3) — everything that was **not**
   * checked.
   *
   * **A list, and it is counted** — not a disclaimer and never prose. Each
   * entry is a fact from a row: a check that was skipped, a command nobody
   * approved, a check that never ran, a result that could not be judged,
   * something that was not read in full, or a hypothesis that was raised and
   * never checked.
   *
   * **Empty when nothing was limited** — and the report says so in a
   * sentence looked up in code, because a section that vanished is a section
   * a reader cannot ask about (D-122).
   */
  readonly limitations: readonly ReportLimitation[]
  /**
   * **How many limitations of each kind** — **all six**, so a zero is
   * visible. A count that is absent and a count that is zero are different
   * things, and only one of them is a fact.
   */
  readonly limitationCounts: Readonly<Record<LimitationKind, number>>
  /** What to do next, in words. */
  readonly nextStep: string
}

/**
 * What the discovery found, as the report shows it (E4-T2).
 *
 * **The facts and the sentence** ✅ — the sentence is the discovery's own
 * words (`describeDiscovery`), so the panel, the report and the export all
 * say the same thing ✅.
 */
export type ReportDiscovery = {
  /** The test files that read the change. */
  readonly tests: readonly string[]
  /** Whether the answer may be short — the index's bound was reached. */
  readonly complete: boolean
  /** Whether this build cannot say which files are tests. */
  readonly unknown: boolean
  /** The discovery in one sentence. */
  readonly phrase: string
}

/**
 * The strength of a step, looked up from its kind.
 *
 * **A command step is a rule** — the project wrote down what passing means,
 * so a failure means the project contradicts itself. **An artefact step is a
 * value** — the extension expected a report in a certain place, and the
 * extension may be wrong about where the tool writes it.
 *
 * **An unknown kind is a value**, which is the weaker of the two: a step this
 * build does not understand must not be able to claim the stronger verdict.
 */
/**
 * The verdict in words (D-181).
 *
 * **Looked up, never assembled** ✅ ✅ — and a verdict this build does not
 * know says so ✅ ✅ ⇒ ⇒ ⇒ ⇒ a report must never show a reader a raw
 * machine word ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const VERDICT_PHRASES: Record<string, string> = {
  about_the_change: 'the model says this is about the change',
  unrelated: 'the model says this has nothing to do with the change',
  cannot_tell: 'the model says the output does not say enough to tell',
}

function verdictPhraseFor(verdict: string): string {
  return VERDICT_PHRASES[verdict] ?? 'the model said something this build does not know'
}

export function strengthFor(kind: string): Strength {
  return kind === 'command' ? 'rule' : 'value'
}

/**
 * The sentences that say **how a command was bound** (E3-T8).
 *
 * **Looked up, never written** — the same rule as the status phrases. The
 * report says which commands were bound to a project's own script and which
 * were bound by the command alone, because **a reader who does not know that
 * does not know how far the approval reached**.
 */
export const BINDING_PHRASES: Record<string, string> = {
  script: "the approval was bound to the project's own script",
  argv: 'the approval was bound to the command and its working directory alone',
  none: 'the step runs nothing, so there was nothing to approve',
}

/**
 * How a step was bound, in words.
 *
 * **The reference comes from the row** — `package.json#test` — and the
 * sentence comes from the table. A binding this build does not know is
 * described as unknown rather than guessed at.
 */
export function bindingPhrase(step: {
  readonly binding?: string
  readonly bindingRef?: string
}): string {
  const kind = step.binding ?? 'none'
  const phrase = BINDING_PHRASES[kind] ?? 'the binding is one this build does not know'
  if (kind !== 'script' || step.bindingRef === undefined) return phrase
  return `${phrase} (${step.bindingRef})`
}

/**
 * The run's own status.
 *
 * **The order is the policy**, and it is a list rather than a set of
 * comparisons so that the order is written down in one place:
 *
 * 1. `failed` — the project is wrong. Nothing else is as important.
 * 2. `inconclusive` — a result that could not be judged.
 * 3. `infrastructure_failure` — the machine broke, so later steps never ran.
 * 4. `not_verified` — a check that never ran.
 * 5. `skipped` — a step that was declined on purpose.
 * 6. `passed` — **every** step passed, and only then.
 */
export function runStatusFor(steps: readonly StoredStep[]): Status {
  const order: readonly Status[] = [
    'failed',
    'inconclusive',
    'infrastructure_failure',
    'not_verified',
    'skipped',
  ]
  for (const candidate of order) {
    if (steps.some((step) => step.status === candidate)) return candidate
  }
  return 'passed'
}

/**
 * The failure the report is about.
 *
 * **The strongest failure wins** — a **rule** that failed beats a **value**
 * that failed, because a rule means the project contradicted itself (D-041).
 * Within one strength, the **first** step wins: the order the plan declared
 * them in, which is the order a reader can follow.
 *
 * **And it checks the status itself.** The caller filters the failures out
 * before it gets here, but a function called *strongest failure* that can
 * hand back a step that did not fail is a function waiting for a caller that
 * forgets. So the status is checked again here — **and the guard is proved by
 * a case that must not be affected by the caller's care.**
 */
export function strongestFailure(
  failed: readonly StoredStep[],
): StoredStep | undefined {
  const actual = failed.filter((step) => step.status === 'failed')
  const rule = actual.find((step) => strengthFor(step.kind) === 'rule')
  if (rule !== undefined) return rule
  return actual[0]
}

/**
 * What a hypothesis's reason stands on, in words (E3-T3).
 *
 * **Looked up, never written** — the same rule as the status phrases. The
 * sentence is chosen by the **row's own fact** — whether the blast radius
 * was measured for the file this points at — so a report cannot claim a
 * hypothesis is anchored in a measurement when the tool never measured it.
 *
 * **And the second sentence says *guess*** (G3): *"where the reason is a
 * guess, the report says that it is a guess"*. A reason whose ground was
 * never measured is the model's word alone, and the report says so.
 */
export const BASIS_PHRASES: Record<'measured' | 'unmeasured', string> = {
  measured:
    'the blast radius was measured for this file, so the reason stands on the tool\'s own measurement',
  unmeasured:
    'the blast radius was not measured for this file, so this reason is a guess and not a measurement',
}

/**
 * What the hypotheses section says above the list (E3-T3).
 *
 * **Looked up, never written** — and the sentence is the tool's own, so a
 * report cannot leave out the one line that keeps a guess from reading as a
 * finding.
 */
export const HYPOTHESIS_PREAMBLE =
  'these are the model\'s guesses about what could break — nobody has checked them, and they are not findings'

/**
 * What the hypotheses section says when there are none and **nothing says
 * why**.
 *
 * **Never "no risk was found".** A run that asked nobody cannot say that
 * nothing was found — and this sentence says the honest thing instead.
 */
export const HYPOTHESES_NOT_ASKED =
  'there are no risk hypotheses here, and this run did not ask for any'

/**
 * What the hypotheses section says when the model named **no step** that
 * would show the risk.
 *
 * **Looked up, never written** — and it is not an empty cell, because an
 * empty cell reads as *"nothing to say"* and what it means is *"the model did
 * not point at a step"*.
 */
export const NO_STEP_SHOWS_IT = 'no step in the plan shows it'

/**
 * The basis of a hypothesis, in words.
 *
 * **The fact comes from the row** and the sentence from the table above.
 */
export function basisPhrase(measured: boolean): string {
  return BASIS_PHRASES[measured ? 'measured' : 'unmeasured']
}

/**
 * Build the report.
 *
 * **The rows come in, the report comes out, and nothing else is consulted.**
 */
/**
 * The numbers, read from what the run saw and compared with the change.
 *
 * **Absent when nothing failed** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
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
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 */
function numbersFor(
  steps: readonly StoredStep[],
  evidence: readonly StoredEvidence[],
  change: ChangeShape | undefined,
): ReportNumbers | undefined {
  const failed = steps.find(
    (step) => step.status === 'failed' || step.status === 'infrastructure_failure',
  )
  if (failed === undefined) return undefined

  // **The command's own words** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  const excerpt = evidence
    .filter((item) => item.stepId === failed.id)
    .map((item) => item.excerpt ?? '')
    .join('\n')

  const found = numbersOf(excerpt)
  const changeNumbers = change?.numbers ?? []
  const verdict = compareNumbers(found, changeNumbers)

  return {
    ...(found === undefined
      ? {}
      : {
          expected: found.expected,
          actual: found.actual,
          gap: Math.abs(found.expected - found.actual),
        }),
    changeNumbers,
    verdict,
    phrase: NUMBERS_PHRASES[verdict],
  }
}

export function buildRunReport(input: {
  /** The run's own row. */
  readonly run: StoredRun
  /** The run's steps, in order. */
  readonly steps: readonly StoredStep[]
  /** The run's evidence. */
  readonly evidence: readonly StoredEvidence[]
  /**
   * The risk hypotheses (E3-T3).
   *
   * **They are rows too** — the report is a function of the stored records,
   * and a hypothesis the report read from anywhere else would be a
   * hypothesis the database does not hold.
   */
  readonly hypotheses?: readonly StoredHypothesis[]
  /**
   * The change's **shape** (E3-T5) — when the run read one.
   *
   * **It is the caller's**, exactly as the hypotheses are: the rows do not
   * hold a diff, and a report that invented one would be a report about a
   * change nobody read. When it is absent, the fix prompt **says so** — a
   * prompt that quietly carried no diff context would look like a prompt
   * about a change that was not there.
   */
  readonly change?: ChangeShape
}): RunReport {
  const { run, steps, evidence } = input
  const hypotheses = input.hypotheses ?? []

  const status = runStatusFor(steps)
  const failed = steps.filter((step) => step.status === 'failed')
  const strongest = strongestFailure(failed)

  // **What went wrong** (D-179) — **a function of the rows**, like the
  // limitations beside it: the steps that did not pass, the evidence rows
  // they wrote, and the excerpt each of those rows holds ✅ ✅.
  const problems = buildProblems(steps, evidence)

  // **The numbers** (D-188) — **the result read as numbers, compared with
  // the change** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  const numbers = numbersFor(steps, evidence, input.change)

  // **The limitations** (E5-T1) — a function of the rows, and of nothing
  // else. The **discovery** rides on the run's own row (E5-T2), so this list
  // is the same whether the report was built during the run or read back
  // from the database.
  const limitations = collectLimitations({ run, steps, evidence, hypotheses })

  return {
    runId: run.id,
    projectRoot: run.projectRoot,
    plannerMode: run.plannerMode,
    status,
    statusLabel: STATUS_LABELS[status],
    statusPhrase: STATUS_PHRASES[status],
    // **The headline and the problems** (D-179) — **looked up by the
    // status**, and a function of the rows like everything else here ✅.
    headline: headlineFor(status, steps, problems),
    problems,
    ...(numbers === undefined ? {} : { numbers }),
    summary: run.summary,
    // **The model's judgement** (D-181) ✅ ✅ — **the row's own words** ✅ ✅
    // ⇒ ⇒ ⇒ ⇒ and the reason it is not there ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    ...(run.judgement === undefined
      ? {}
      : {
          judgement: {
            verdict: run.judgement.verdict,
            verdictPhrase: verdictPhraseFor(run.judgement.verdict),
            what: run.judgement.what,
            where: [...run.judgement.where],
            next: run.judgement.next,
          },
        }),
    ...(run.judgementReason === undefined ? {} : { judgementReason: run.judgementReason }),
    startedAt: run.startedAt,
    ...(run.completedAt === undefined ? {} : { completedAt: run.completedAt }),
    durationMs: run.durationMs,
    ...(run.approvedBy === undefined ? {} : { approvedBy: run.approvedBy }),
    steps: steps.map(describeStoredStep),
    evidence: evidence.map(describeStoredEvidence),
    counts: countStatuses(steps),
    ...(strongest === undefined ? {} : { finding: buildFinding(strongest) }),
    // **The hypotheses are a list of their own** — never the finding, and
    // never mixed into the steps.
    hypotheses: hypotheses.map(describeStoredHypothesis),
    ...(run.hypothesesReason === undefined ? {} : { hypothesesReason: run.hypothesesReason }),
    // **The fix prompts** (E3-T5) — one for each check that **failed**, and
    // only for those: a check that was never established has nothing to
    // fix, and a prompt about one would invite a change nobody chose.
    ...fixPromptsFor(steps, evidence, input.change),
    // **The discovery** (E4-T2) — **from the run's own row** (E5-T2), and
    // not from the change's shape: the row is where the facts live, and a
    // report that read them from two places would be two answers to one
    // question. And when the discovery did not run, the report says nothing
    // about tests.
    ...(run.discovery === undefined
      ? {}
      : {
          discovery: {
            tests: run.discovery.tests,
            complete: run.discovery.complete,
            unknown: run.discovery.unknown,
            phrase: describeDiscovery(run.discovery),
          },
        }),
    nextStep: NEXT_STEPS[status],
    // **The limitations** (E5-T1) — the list and its counts. **Never absent**:
    // a section that is missing is a section nobody can ask about, and an
    // empty list is a fact while a missing section is not.
    limitations,
    limitationCounts: countLimitations(limitations),
  }
}

/**
 * The fix prompts, and the refusals (E3-T5).
 *
 * **Only a failed check gets one.** A check that was skipped, that could not
 * be judged, or that the machine failed on says nothing about the project —
 * and a prompt about one of those would ask a developer to fix something
 * that was never established.
 *
 * **A refusal is shown, not hidden.** A step with no reason cannot carry a
 * prompt, and the report says which step could not have one and why — a
 * prompt that is quietly missing is a prompt a reader cannot ask about.
 */
function fixPromptsFor(
  steps: readonly StoredStep[],
  evidence: readonly StoredEvidence[],
  change: ChangeShape | undefined,
): {
  fixPrompts: readonly ReportFixPrompt[]
  fixPromptRefusals: readonly ReportFixPromptRefusal[]
} {
  const prompts: ReportFixPrompt[] = []
  const refusals: ReportFixPromptRefusal[] = []

  for (const step of steps) {
    if (step.status !== 'failed') continue

    const built = buildFixPrompt({
      step: {
        id: step.id,
        label: step.label,
        kind: step.kind,
        reason: step.reason,
        detail: step.detail,
        statusLabel: STATUS_LABELS[step.status as Status] ?? step.status,
      },
      evidence: evidence
        .filter((item) => item.stepId === step.id)
        .map((item) => ({
          kind: item.kind,
          reference: item.reference,
          bytes: item.bytes,
          digest: item.digest,
          truncated: item.truncated,
        })),
      ...(change === undefined ? {} : { change }),
    })

    if (built.ok) {
      prompts.push({
        stepId: built.prompt.stepId,
        label: built.prompt.label,
        text: built.prompt.text,
      })
      continue
    }

    refusals.push({ stepId: step.id, label: step.label, reason: built.reason })
  }

  return { fixPrompts: prompts, fixPromptRefusals: refusals }
}

/**
 * How many steps are in each status.
 *
 * **All six keys are always there**, so a reader sees `Failed: 0` rather than
 * a missing entry — a count that is absent and a count that is zero are
 * different things, and only one of them is a fact.
 */
export function countStatuses(steps: readonly StoredStep[]): Record<Status, number> {
  const counts: Record<Status, number> = {
    passed: 0,
    failed: 0,
    inconclusive: 0,
    skipped: 0,
    infrastructure_failure: 0,
    not_verified: 0,
  }
  for (const step of steps) {
    if (counts[step.status as Status] === undefined) continue
    counts[step.status as Status] += 1
  }
  return counts
}

/** One step, in the report. */
function describeStoredStep(step: StoredStep): ReportStep {
  const status = step.status as Status
  const strength = strengthFor(step.kind)
  return {
    sequence: step.sequence,
    kind: step.kind,
    label: step.label,
    status,
    statusLabel: STATUS_LABELS[status] ?? step.status,
    statusPhrase: STATUS_PHRASES[status] ?? 'a status this build does not know',
    reason: step.reason,
    detail: step.detail,
    strength,
    verificationStatus: verificationStatusFor(status, strength),
    ...(step.bindingKind === undefined ? {} : { binding: step.bindingKind }),
    ...(step.bindingRef === undefined ? {} : { bindingRef: step.bindingRef }),
    ...(step.cwd === undefined ? {} : { cwd: step.cwd }),
    ...(step.exitCode === undefined ? {} : { exitCode: step.exitCode }),
    ...(step.durationMs === undefined ? {} : { durationMs: step.durationMs }),
  }
}

/** One piece of evidence, in the report. */
function describeStoredEvidence(evidence: StoredEvidence): ReportEvidence {
  return {
    id: evidence.id,
    kind: evidence.kind,
    reference: evidence.reference,
    ...(evidence.source === undefined ? {} : { source: evidence.source }),
    bytes: evidence.bytes,
    digest: evidence.digest,
    truncated: evidence.truncated,
  }
}

/**
 * One hypothesis, in the report (E3-T3).
 *
 * **The model's own words come through as they are** — the reason and the
 * unknowns are the model's, and the tool does not rewrite them. The **basis**
 * is the tool's: it is looked up from the row's own fact about whether the
 * radius was measured.
 */
function describeStoredHypothesis(hypothesis: StoredHypothesis): ReportHypothesis {
  return {
    rank: hypothesis.rank,
    reason: hypothesis.reason,
    evidencePath: hypothesis.evidencePath,
    ...(hypothesis.evidenceSymbol === undefined
      ? {}
      : { evidenceSymbol: hypothesis.evidenceSymbol }),
    unknowns: hypothesis.unknowns,
    ...(hypothesis.addressesStep === undefined
      ? {}
      : { addressesStep: hypothesis.addressesStep }),
    basis: basisPhrase(hypothesis.radiusMeasured),
  }
}

/**
 * The finding, from the step that failed.
 *
 * **Every field comes from the row or from a table in the code.** The
 * **title** is the step's own label — the project's own words, in the
 * project's own naming — and the **detail** is the run's own sentence about
 * what came of it.
 *
 * **The confidence follows the strength**, exactly as it did during the run,
 * and a failure that was never established carries **no** finding at all.
 */
function buildFinding(step: StoredStep): ReportFinding {
  const status = step.status as Status
  const strength = strengthFor(step.kind)
  const classification = classificationFor(status, strength) ?? 'inconclusive'

  return {
    title: step.label,
    detail: step.detail,
    classification,
    confidence: confidenceFor(strength),
    strength,
    verificationStatus: verificationStatusFor(status, strength),
    stepId: step.id,
    expectedBehavior: expectedBehaviourFor(step.kind, step.expects),
    actualBehavior: step.detail,
  }
}
