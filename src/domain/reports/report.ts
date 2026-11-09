import type { ResultClassification, Severity, VerificationStatus } from '@/domain/verification/result-classification'

/**
 * The report, as the reader sees it.
 *
 * Spec §5.F names what a final report has to carry — the mission's objective,
 * the test steps, a pass/fail/blocked status, the suspected bug's title, a
 * severity estimate, reproduction steps, expected versus actual behaviour, and
 * evidence references — and M5-T4 adds the two the arena's own rules require:
 * the **confidence** the run had in the finding, and the **next step** a
 * reader should take.
 *
 * Every field here is either **a stored field** or **a sentence looked up in
 * the code**. There is no field a writer fills in, because a report whose
 * words a model chose is a report nobody can defend: the whole point of the
 * arena is that a reader can go back to the run and see the same thing.
 *
 * Pure: it holds shapes, and it says what they mean.
 */

/**
 * The outcome of a run, in the spec's vocabulary.
 *
 * Spec §6 stage 5 names five outcomes — a confirmed failure, a suspected
 * defect, a test infrastructure failure, a blocked test, an inconclusive
 * result — and a clean run is not among them, because the vocabulary is a
 * vocabulary of **failures**. So a clean run gets a word of its own
 * (`passed`), and it is not one of the five.
 */
export const REPORT_STATUSES = [
  'confirmed_failure',
  'suspected_defect',
  'passed',
  'inconclusive',
  'blocked',
  'infrastructure_failure',
  'cancelled',
] as const

export type ReportStatus = (typeof REPORT_STATUSES)[number]

/** One step of the run, in words. */
export type ReportStep = {
  /** The step's place in the plan, counted from 1. */
  sequence: number
  /** What the step did. */
  action: string
  /** What came back, when the step brought something back. */
  outcome?: string
  /** How the step ended: `ok`, `failed`, … */
  status: string
  /** The action's type, as the record holds it. */
  actionType: string
  /** How long the step took, in milliseconds. */
  durationMs?: number
}

/** One check, and what came of it. */
export type ReportCheck = {
  /** The check's place in the plan's list of checks, counted from 1. */
  index: number
  /** Which kind of check it was. */
  kind: string
  /** `rule` or `value` — whether a failure means the target contradicts itself. */
  strength: string
  /** `pass`, `fail` or `inconclusive`. */
  verdict: string
  /** What the check found, in the target's own words. */
  reason: string
  /** How many observations the verdict was drawn from. */
  evidenceCount: number
}

/** One piece of evidence, by reference. */
export type ReportEvidence = {
  id: string
  type: string
  /** Where the artefact is, relative to the evidence store's root. */
  relativePath: string
  description: string
}

/**
 * The finding, when the run found one.
 *
 * The **strength** is the rule/value distinction (D-041, D-045): a `rule` is a
 * relation between the target's own facts, so a failure of one means the
 * target contradicts itself; a `value` compares what was read with something
 * the plan wrote down, so the plan may be the thing that is wrong. The report
 * has to carry that difference to the reader in words, because a reader who
 * does not know the difference reads a suspected defect as a confirmed bug.
 */
export type ReportFinding = {
  /** The finding's title — the target's own words, in the run's reason. */
  title: string
  /** What the finding is, in a sentence or two. */
  description: string
  /** How serious the finding stands, from the table in the code. */
  severity: Severity
  /** How sure the run was, from 0 to 1. */
  confidence: number
  /** How the finding stands with a person. */
  verificationStatus: VerificationStatus
  /**
   * What the person decided, in words.
   *
   * Absent when nobody has decided anything — and it is a **looked-up**
   * sentence, because a decision is the one thing in a report that did not
   * come out of a run (M4-T4).
   */
  reviewNote?: string
  /**
   * Who decided, when a person has decided.
   *
   * The decision is never anonymous: a confirmed finding names the person who
   * approved the proof, and a rejected one names the person who approved the
   * run that raised it. Both names are already in the rows.
   */
  reviewedBy?: string
  /** The finding's classification: the spec's own word for what it is. */
  classification: ResultClassification
  /** `rule` or `value`. */
  strength: 'rule' | 'value'
  /** Which check failed. */
  checkId: string
  /** Which kind of check it was. */
  checkKind: string
  /** What the target was supposed to do, in the check kind's own words. */
  expectedBehavior: string
  /** What the target did, in the target's own words. */
  actualBehavior: string
}

/**
 * The item the run carried (M9-T13, D-073).
 *
 * **An item that does not fire says so.** The report says *"the accountant's
 * eye did not fire — the condition was not met"*, not nothing (D-073 §3's
 * first rule). Rule 8 is the reason: a label that can lie is worse than no
 * label, and a report that said nothing about an item would let a reader
 * believe the item had helped.
 *
 * The **effect** is the row's, recorded when it fired (D-073 §5), and the
 * **boundary** is the catalogue's — what the item does *not* cross.
 */
export type ReportItem = {
  /** The item's id — the name the browser used to ask for it. */
  id: string
  /** The item's name, as the catalogue holds it. */
  name: string
  /** Whether the item fired. */
  fired: boolean
  /** The sentence about what happened. */
  sentence: string
  /** What the item does not do. */
  boundary?: string
}

/** The whole report. */
export type RunReport = {
  /** The run's name. */
  runId: string
  /** The mission the run was for, when it named one. */
  missionId?: string
  /** The mission's objective — what the run was for. */
  objective: string
  /** The run's outcome, in the spec's vocabulary. */
  status: ReportStatus
  /** The same outcome, in words. */
  statusPhrase: string
  /**
   * The run's own lifecycle status, as the record holds it.
   *
   * It is kept beside the outcome because they answer different questions:
   * the outcome says what the run found, and the lifecycle says where the run
   * got to. A run that found a confirmed failure is still `verifying` in the
   * lifecycle, because the reporting stage had not moved it on.
   */
  runStatus: string
  /** `scripted` or `llm` — rule 8: a run says where its plan came from. */
  plannerMode: string
  /** The one sentence the run says about itself. */
  resultSummary: string
  /** Why the run stopped. */
  stopReason: string
  /** What the stop says. */
  stopDetail: string
  /** The finding, when there is one. */
  finding?: ReportFinding
  /**
   * The item the run carried, when it carried one (M9-T13, D-073).
   *
   * Absent on a run that carried no item — and present on a run whose item
   * **did not fire**, because an item that does not fire says so.
   */
  item?: ReportItem
  /** The steps, in the order they happened. */
  steps: readonly ReportStep[]
  /** The checks, and what came of them. */
  checks: readonly ReportCheck[]
  /** The evidence, by reference. */
  evidence: readonly ReportEvidence[]
  /** What a reader should do next. */
  nextStep: string
  /** When the run started. */
  startedAt: number
  /** When the run finished, when it did. */
  completedAt?: number
  /** How long the run took, in milliseconds. */
  elapsedMs: number
  /** How many actions the run performed. */
  actionCount: number
  /** How many actions the run was allowed. */
  maxActions: number
  /** Who approved the plan, when somebody did. */
  confirmedBy?: string
}
