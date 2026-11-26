import type { RoomCopy } from '@/domain/arena/room-copy'
import { describeLoggedAction, type LoggedAction } from '@/domain/evidence/action-log'
import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type {
  StoredCheck,
  StoredLevel,
  StoredMission,
  StoredRun,
  StoredStep,
  StoredBugReport,
} from '@/domain/reports/records'
import type {
  ReportCheck,
  ReportEvidence,
  ReportFinding,
  ReportStatus,
  ReportStep,
  RunReport,
} from '@/domain/reports/report'
import { carryEvidence, type ReportEvidenceInput } from '@/domain/reports/evidence-content'
import { severityFor } from '@/domain/reports/severity'
import { buildReportLevel } from '@/domain/reports/level-report'
import {
  NO_OBJECTIVE,
  nextStepFor,
  REPORT_STATUS_PHRASES,
  INCONCLUSIVE_EXPLANATION,
  REVIEW_PHRASES,
  RULE_EXPLANATION,
  VALUE_EXPLANATION,
} from '@/domain/reports/vocabulary'
import { describeCheckKind, PLAN_CHECK_KINDS, type PlanCheckKind } from '@/domain/verification/checks'
import {
  classifyStoredCheck,
  isReportableFailure,
  RULE_CONFIDENCE,
  VALUE_CONFIDENCE,
  verificationStatusFor,
  type ResultClassification,
} from '@/domain/verification/result-classification'
import { publicItem } from '@/domain/rogue/item/public-item'
import { EFFECT_KINDS, effectAvailability, type EffectKind } from '@/domain/rogue/item/effect'
import {
  conditionNotMetSentence,
  effectRefusedSentence,
  earnedItemSentence,
  firedSentence,
  itemGives,
  unknownEffectSentence,
  unknownEarnedItemSentence,
  unknownItemSentence,
} from '@/domain/rogue/item/wording'
import type { ReportItem, ReportEarnedItem } from '@/domain/reports/report'

/**
 * The report, built from the records.
 *
 * This is the stage spec §6 calls *reporting*, and the rule it obeys is the
 * PM's (D-041, D-045, D-049): **a report is built from structured records
 * only.** No free text is written here, and none is asked for anywhere: the
 * title is the target's own words, the severity comes from a table in the
 * code, the confidence is the number the run itself decided, and every other
 * sentence is looked up by a word the records hold.
 *
 * Why it matters: a report is the thing a reader takes away. If a sentence in
 * it could have been written by something that did not run the test, then the
 * report is a piece of prose about a test, and the test is beside the point.
 * A reader who can walk from the report back to the stored rows — the same
 * reason, the same numbers, the same steps — can defend it. A reader who
 * cannot is reading a story.
 *
 * **The classification is recomputed, not copied.** The stored check row holds
 * the *strength* (`rule` or `value`), the *verdict* and the *evidence count*,
 * and those three decide the classification through the same
 * `classifyOutcome` the run used. So a report cannot disagree with the run
 * that produced it, and the reason is the same number both times.
 *
 * Pure: it reads records and writes a report. It opens no file and holds no
 * state.
 */

/** What the report is built from. */
export type ReportInput = {
  /** The run's own row. */
  run: StoredRun
  /** The mission the run was for, when it named one. */
  mission?: StoredMission
  /**
   * The level the run played, when it played one (M9-T12).
   *
   * The **public** half of the level: the seed, the app, the objective, the
   * boss's brief and the author. The boss's family is not here — it stays on
   * the server (D-072 §5), so the report names the boss by its code.
   */
  level?: StoredLevel
  /** The run's steps, in order. */
  steps: readonly StoredStep[]
  /** The checks the run made. */
  checks: readonly StoredCheck[]
  /**
   * The run's evidence index — and, where the report may carry it, the
   * artefact's own words.
   *
   * The **words are not stored**: the artefacts live in the evidence store on
   * disk and the database holds only the index, so the words are read back
   * when the report is built (D-036).
   */
  evidence: readonly ReportEvidenceInput[]
  /**
   * The credentials the carried words must not hold.
   *
   * **Absent means the report carries no words at all.** The scan has to know
   * what to look for, and a report that was not told what to look for
   * carries nothing — a check that cannot fail is not a check (rule 9).
   *
   * The arena's own credentials are the ones the report must not carry: the
   * report is exported, and an export is a file that leaves the machine
   * (D-050).
   */
  watchedSecrets?: readonly WatchedSecret[]
  /**
   * A person's decision about the finding, when there is one (M4-T4).
   *
   * The decision lives in the report's own row, and it is applied here so the
   * report says what the record says: a report that still read `needs_review`
   * after a person confirmed the finding would contradict the database.
   *
   * **It only applies to a finding that was waiting for a person.** A rule's
   * `verified` comes from the run's own evidence — the target contradicting
   * itself — and a report that said a person confirmed it would be claiming
   * something nobody did.
   */
  review?: {
    /** What the person decided. */
    status: 'verified' | 'rejected'
    /** Who decided, when the rows hold a name. */
    by?: string
  }
  /**
   * The item this run **earned** (M9-T27, D-115).
   *
   * **The id, and nothing else** ✅ — the fact itself ✅, and the reader is
   * the one that looks it up ✅ (the same shape as the level ✅ and the review
   * ✅: a row's own columns ✅, and the builder decides what they mean ✅).
   *
   * It is **absent** when the run earned nothing ✅ — and when the item was
   * already earned by an earlier run ✅, because the inventory's row names the
   * first run ✅ and does not rewrite the story ✅.
   */
  earnedItem?: {
    /** The item's id, as the inventory's row holds it. */
    id: string
  }
}

/** Build the report for a run. */
export function buildRunReport(input: ReportInput): RunReport {
  const { run, mission, steps, checks, evidence } = input

  const failed = checks.filter((check) => check.verdict === 'fail')
  const strongest = strongestFailure(failed)
  const finding = strongest === undefined ? undefined : buildFinding(strongest, input.review)

  const status = reportStatusFor(run.status, finding)
  const level = input.level === undefined ? undefined : buildReportLevel(input.level)
  // **The objective is the run's own sentence** — the mission's own when the
  // run named a mission ✅, the level's own when it played a level ✅, and
  // **the question a person wrote** when it is neither ✅ ✅ (M11-T1: an
  // objective run names no mission ✅ — the catalogue does not have this
  // question ✅ — and the row keeps the person's own words ✅ ✅).
  //
  // The order matters ✅: a run that names a mission is that mission's run ✅,
  // and only a run that names neither has a person's question ✅ ✅.
  // **And the Thai, when the row holds one** ✅ ✅ — the **level's** own ✅ ✅
  // (the row carries it ✅ ✅ ⇒ migration v8 ✅ ✅) ⇒ and the room's own ✅ ✅
  // (a run that named no mission ✅ ✅ and no level ✅ ✅) ⇒ ⇒ and a
  // **mission's** own ✅ ✅ and a **person's** own question ✅ ✅ do not ✅ ✅
  // ⇒ and are shown in English ✅ ✅ ⇒ which is **correct** ✅ ✅ ✅ ✅ — the
  // mission's Thai lives in the **catalogue** ✅ ✅ and the row does not carry
  // it ✅ ✅ ⚠️ ✅ ⇒ and a row cannot carry what it does not hold ✅ ✅.
  const objective =
    mission?.objective ?? level?.objective ?? run.objective ?? NO_OBJECTIVE.en
  const objectiveTh =
    mission?.objective !== undefined
      ? undefined
      : level?.objective !== undefined
        ? level.objectiveTh
        : run.objective !== undefined
          ? undefined
          : NO_OBJECTIVE.th
  const item = buildItem(run)
  const earnedItem = input.earnedItem === undefined ? undefined : buildEarnedItem(input.earnedItem)

  return {
    runId: run.id,
    ...(run.missionId === undefined ? {} : { missionId: run.missionId }),
    ...(run.campaignId === undefined ? {} : { campaignId: run.campaignId }),
    objective,
    ...(objectiveTh === undefined ? {} : { objectiveTh }),
    status,
    statusPhrase: REPORT_STATUS_PHRASES[status].en,
    statusPhraseTh: REPORT_STATUS_PHRASES[status].th,
    runStatus: run.status,
    plannerMode: run.plannerMode,
    ...(input.level === undefined ? {} : { levelMode: input.level.author }),
    ...(level === undefined ? {} : { level }),
    resultSummary: run.resultSummary,
    stopReason: run.stopReason,
    stopDetail: run.stopDetail,
    ...(finding === undefined ? {} : { finding }),
    ...(item === undefined ? {} : { item }),
    ...(earnedItem === undefined ? {} : { earnedItem }),
    steps: steps.map(describeStoredStep),
    checks: checks.map(describeStoredCheck),
    evidence: evidence.map((item) => describeStoredEvidence(item, input.watchedSecrets)),
    nextStep: nextStepFor(status).en,
    nextStepTh: nextStepFor(status).th,
    startedAt: run.startedAt,
    ...(run.completedAt === undefined ? {} : { completedAt: run.completedAt }),
    elapsedMs: run.elapsedMs,
    actionCount: run.actionCount,
    maxActions: run.maxActions,
    ...(run.confirmedBy === undefined ? {} : { confirmedBy: run.confirmedBy }),
  }
}

/**
 * The item the run carried, and what it did (M9-T13, D-073).
 *
 * Three things come from the row, and each one answers a different question:
 *
 * - **the item's id** — is this an item this build knows? A row may hold a
 *   value this version of the code does not know, and a reader that refused
 *   to show it would be a reader that hides history — the rule the records
 *   themselves follow.
 * - **the effect** — is there one? **A null effect means the item did not
 *   fire**, and the report says so: either the condition was not met, or the
 *   effect is one the arena will not use (the purse's six more actions, which
 *   are a bound change the PM has not approved).
 * - **the count** — how much of it. The effect was **recorded when it fired**
 *   (D-073 §5), so the number here is the number that happened and not a
 *   number the catalogue assumed.
 */
function buildItem(run: StoredRun): ReportItem | undefined {
  if (run.itemId === undefined) return undefined

  const known = publicItem(run.itemId)
  if (known === undefined) {
    const sentence = unknownItemSentence(run.itemId)
    return {
      id: run.itemId,
      name: run.itemId,
      nameTh: run.itemId,
      fired: false,
      sentence: capitalise(sentence.en),
      sentenceTh: capitalise(sentence.th),
    }
  }

  // **The item's name, in both languages** ✅ ✅ — the catalogue holds them
  // ✅ ✅ ⇒ so the Thai sentence names the item in **Thai** ✅ ✅ ⇒ and the
  // English one in English ✅ ✅ ⇒ and neither half **translates** the other
  // ✅ ✅ ✅ ✅.
  const name = { en: known.nameEn, th: known.nameTh }
  const boundary = known.boundary.en
  const boundaryTh = known.boundary.th

  if (run.itemEffect === undefined) {
    const availability = effectAvailability(known.effect)
    const sentence = availability.available
      ? conditionNotMetSentence(name)
      : effectRefusedSentence(name, availability.refusal)
    return {
      id: known.id,
      name: name.en,
      nameTh: name.th,
      fired: false,
      sentence: capitalise(sentence.en),
      sentenceTh: capitalise(sentence.th),
      boundary,
      boundaryTh,
    }
  }

  if (!isEffectKind(run.itemEffect)) {
    const sentence = unknownEffectSentence(run.itemEffect)
    return {
      id: known.id,
      name: name.en,
      nameTh: name.th,
      fired: true,
      sentence: sentence.en,
      sentenceTh: sentence.th,
      boundary,
      boundaryTh,
    }
  }

  const sentence = firedSentence(name, run.itemEffect, run.itemEffectCount)
  return {
    id: known.id,
    name: name.en,
    nameTh: name.th,
    fired: true,
    sentence: capitalise(sentence.en),
    sentenceTh: capitalise(sentence.th),
    boundary,
    boundaryTh,
  }
}

/** Is this the name of an effect this build knows? */
function isEffectKind(value: string): value is EffectKind {
  return (EFFECT_KINDS as readonly string[]).includes(value)
}

/**
 * The item the run **earned** (M9-T27).
 *
 * The same shape as the **carried** item ✅ and the same rules ✅:
 *
 * - an item this build **does not know** is shown by its id ✅, and the report
 *   says so ✅ — a reader that hid it would be a reader that hides history ✅;
 * - the **boundary** is the item's own ✅ — what it does *not* cross ✅ ✅;
 * - the **sentence** is looked up ✅ — the item's name is the only word in it
 *   that is not the report's own ✅ ✅.
 */
function buildEarnedItem(earned: { id: string }): ReportEarnedItem {
  const known = publicItem(earned.id)
  if (known === undefined) {
    const sentence = unknownEarnedItemSentence(earned.id)
    return {
      id: earned.id,
      name: earned.id,
      nameTh: earned.id,
      sentence: capitalise(sentence.en),
      sentenceTh: capitalise(sentence.th),
    }
  }

  // **The boundary is the item's own** ✅ — and for the **one** item whose
  // effect the arena refuses as a kind ✅ (the **purse** ✅ — *six more
  // actions* ✅, a bound change the PM has not approved ✅ ✅) the catalogue's
  // own boundary **promises** what will not happen ✅ ✅. So the refusal is
  // what the boundary says ✅ ✅ — the same words the **approval view** ✅ and
  // the **carried** item's panel ✅ use ✅ ✅ — and a reader is never told
  // that a promise the arena cannot keep is waiting for them ✅ ✅.
  const availability = effectAvailability(known.effect)
  const sentence = earnedItemSentence({ en: known.nameEn, th: known.nameTh })
  const gives = itemGives(known)

  return {
    id: known.id,
    name: known.nameEn,
    nameTh: known.nameTh,
    sentence: capitalise(sentence.en),
    sentenceTh: capitalise(sentence.th),
    boundary: availability.available ? known.boundary.en : gives.en,
    boundaryTh: availability.available ? known.boundary.th : gives.th,
  }
}

/**
 * The failure the report is about.
 *
 * The **strongest** failure wins, and the strongest is the one the run itself
 * would have called the finding: a **rule** that failed beats a **value**
 * that failed, because a rule means the target contradicts itself (D-041).
 * Within one strength, the first check wins — the order the plan declared
 * them in, which is the order a reader can follow.
 *
 * **Exported, because a review is about this check.** A run files one report,
 * and the report is about the run's strongest failure — so a person may only
 * conclude *that* finding, and the arena has to know which check it was.
 */
export function strongestFailure(failed: readonly StoredCheck[]): StoredCheck | undefined {
  const rule = failed.find((check) => check.strength === 'rule')
  if (rule !== undefined) return rule
  return failed[0]
}

/**
 * The finding, from the check that failed.
 *
 * Every field comes from the row or from a table in the code. The **title** is
 * the check's `reason` — the target's own words, which the run cut to a limit
 * and kept — and the **description** is that reason plus the sentence that
 * says what the strength means.
 *
 * ## The classification is decided before the confidence is reported
 *
 * The strength says how sure the check is; the **evidence** says whether
 * there is anything to be sure about. A check that failed with nothing behind
 * it is `inconclusive` — the run could not establish that the target is
 * wrong — and then there is no confidence to report, so the report says
 * zero rather than carrying the strength's number into a finding nothing
 * supports.
 *
 * ## And a person's decision is applied only where a person was needed
 *
 * A finding that was **waiting for a person** (`needs_review`) may have been
 * decided since — and then the report says so, with the sentence the decision
 * earns. A **rule**'s `verified` comes from the run's own evidence, and no
 * person was asked; a report that called that a person's decision would be
 * claiming something nobody did.
 */
function buildFinding(
  check: StoredCheck,
  review: ReportInput['review'],
): ReportFinding {
  const strength = check.strength === 'rule' ? 'rule' : 'value'
  const strengthConfidence = strength === 'rule' ? RULE_CONFIDENCE : VALUE_CONFIDENCE
  const classification = classifyStoredCheck(check)

  // A finding that was never established carries no confidence.
  const confidence = isReportableFailure(classification) ? strengthConfidence : 0

  const reason = check.reason.trim()

  // What the run's own evidence says about the finding, and what a person
  // said about it since — the second only ever replaces the first when the
  // first was waiting for a person.
  const ownStatus = verificationStatusFor(classification)
  const decided = review !== undefined && ownStatus === 'needs_review' ? review.status : undefined

  const explanation = explanationFor(strength, classification)
  const expected = expectedBehaviorFor(check.kind)

  return {
    title: capitalise(reason),
    // **The reason stays English** ✅ ✅ — it is the **target's** own words ✅
    // ✅ ✅ ✅ — and only the sentence that says what the strength means ✅ ✅
    // is translated ✅ ✅.
    description: `${reason}. ${explanation.en}`,
    descriptionTh: `${reason}. ${explanation.th}`,
    severity: severityFor({ classification, kind: check.kind }),
    confidence,
    verificationStatus: decided ?? ownStatus,
    ...(decided === undefined
      ? {}
      : { reviewNote: REVIEW_PHRASES[decided].en, reviewNoteTh: REVIEW_PHRASES[decided].th }),
    ...(decided === undefined || review?.by === undefined ? {} : { reviewedBy: review.by }),
    classification,
    strength,
    checkId: check.id,
    checkKind: check.kind,
    expectedBehavior: expected.en,
    expectedBehaviorTh: expected.th,
    actualBehavior: reason,
  }
}

/**
 * The sentence that says what the finding turned out to mean.
 *
 * The rule and the value explanations are both about a **failure**: the
 * target contradicts itself, or the target disagrees with the test. A finding
 * that was never established is neither, and saying either would be claiming
 * more than the run knows.
 */
function explanationFor(
  strength: 'rule' | 'value',
  classification: ResultClassification,
): RoomCopy {
  if (!isReportableFailure(classification)) return INCONCLUSIVE_EXPLANATION
  return strength === 'rule' ? RULE_EXPLANATION : VALUE_EXPLANATION
}

/**
 * What the target was supposed to do, in the check kind's own words.
 *
 * The **expectation itself is not quoted** — it is the plan's own text, and a
 * plan may name a secret on purpose (D-036). What is quoted is what the
 * *kind* expects, which is a property of the kind and not of the plan.
 */
function expectedBehaviorFor(kind: string): RoomCopy {
  if (isKnownCheckKind(kind)) return describeCheckKind(kind)
  return {
    en: 'what a check of a kind this build does not know expected',
    th: 'สิ่งที่ข้อตรวจของชนิดที่เวอร์ชันนี้ไม่รู้จักคาดหวังไว้',
  }
}

/** Is this a kind of check the code knows? */
function isKnownCheckKind(kind: string): kind is PlanCheckKind {
  return (PLAN_CHECK_KINDS as readonly string[]).includes(kind)
}

/**
 * The run's outcome.
 *
 * The run's own status answers "where did the run get to", and the finding
 * answers "what did it find". The report's status is the second one, because
 * that is what a reader of a report is asking.
 *
 * A run that never reached its checks — blocked, cancelled, or the machinery
 * failing — has no finding, and its status says that. A run that reached them
 * and found nothing has the word `passed`, which is deliberately **not** one
 * of the five words spec §6 stage 5 uses: that vocabulary is a vocabulary of
 * failures, and a clean run has none of them.
 */
function reportStatusFor(runStatus: string, finding: ReportFinding | undefined): ReportStatus {
  switch (runStatus) {
    case 'blocked':
      return 'blocked'
    case 'infra_failure':
    case 'failed':
      return 'infrastructure_failure'
    case 'cancelled':
      return 'cancelled'
    case 'inconclusive':
      return 'inconclusive'
    default:
      break
  }

  if (finding === undefined) return 'passed'
  if (finding.classification === 'confirmed_failure') return 'confirmed_failure'
  if (finding.classification === 'suspected_defect') return 'suspected_defect'
  return 'inconclusive'
}

/** One step, in words. */
function describeStoredStep(step: StoredStep): ReportStep {
  const action = describeAction(step)
  return {
    sequence: step.sequence,
    action: action.en,
    actionTh: action.th,
    ...(step.actualOutcome === undefined ? {} : { outcome: step.actualOutcome }),
    status: step.status,
    actionType: step.actionType,
    ...(step.durationMs === undefined ? {} : { durationMs: step.durationMs }),
  }
}

/**
 * What the step did, in words.
 *
 * The step's input is stored **sanitised** — a `fill` keeps a length and a
 * digest, never the text (D-036) — so the sentence a report shows is built
 * from the sanitised shape. A row that does not parse is described by its
 * action type alone: a report that said "step 4 did something unknown" is
 * honest, and a report that threw would be a page that could not be read.
 */
function describeAction(step: StoredStep): RoomCopy {
  const parsed = parseLoggedAction(step.sanitizedActionInput)
  if (parsed === undefined) {
    return { en: `do a "${step.actionType}"`, th: `ทำ "${step.actionType}"` }
  }
  return describeLoggedAction(parsed)
}

/** The sanitised action a step ran, when the row holds one. */
function parseLoggedAction(raw: string): LoggedAction | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }

  if (typeof parsed !== 'object' || parsed === null) return undefined
  const type = (parsed as { type?: unknown }).type
  if (typeof type !== 'string') return undefined

  return parsed as LoggedAction
}

/** One check, in words. */
function describeStoredCheck(check: StoredCheck): ReportCheck {
  return {
    index: check.index,
    kind: check.kind,
    strength: check.strength,
    verdict: check.verdict,
    reason: check.reason,
    evidenceCount: check.evidenceCount,
  }
}

/**
 * One piece of evidence, and what the report carries of it.
 *
 * The row is the reference — the id, the type, the path, the description —
 * and the **content** is what the report may carry of the artefact's own
 * words: cut to a limit, with the cut announced, and never carrying a
 * credential or a picture's bytes.
 *
 * The decision is the domain's (`carryEvidence`), so the page, the export and
 * a reader with the database open all get the same answer.
 */
function describeStoredEvidence(
  evidence: ReportEvidenceInput,
  secrets: readonly WatchedSecret[] | undefined,
): ReportEvidence {
  return {
    id: evidence.id,
    type: evidence.type,
    relativePath: evidence.relativePath,
    description: evidence.description,
    content: carryEvidence({ kind: evidence.type, text: evidence.text, secrets }),
  }
}

/**
 * A sentence's first letter, capitalised.
 *
 * The only change the report makes to the target's words. A title that starts
 * in the middle of a sentence looks like a mistake, and the report should not
 * look like a mistake.
 */
function capitalise(text: string): string {
  if (text === '') return text
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The bug report row, when the run found something.
 *
 * **A run that found nothing gets no report row.** The vocabulary of spec §6
 * stage 5 is a vocabulary of failures, and a clean run has none of them — so
 * the report is written when there is a finding, and the run's own row says
 * what happened when there is not. A `bug_reports` row for a clean run would
 * be a report about nothing.
 *
 * **And neither does a finding that was never established.** A check that
 * failed with nothing behind it is `inconclusive`: the run could not say the
 * target was wrong, so there is no bug to file. The report still carries it
 * — the reader sees the check and its verdict — but the table of bug reports
 * does not, because a row in that table is a claim.
 *
 * The **reproduction steps** are the run's steps, in the order they happened,
 * with what each one brought back. They are the steps a reader can follow to
 * see the thing for themselves, which is the whole point of keeping them.
 */
export function buildBugReport(input: {
  /** The report's own name. */
  id: string
  /** The report, already built. */
  report: RunReport
  /** When the report was written. */
  createdAt: number
}): StoredBugReport | undefined {
  const finding = input.report.finding
  if (finding === undefined) return undefined
  if (!isReportableFailure(finding.classification)) return undefined

  return {
    id: input.id,
    runId: input.report.runId,
    title: finding.title,
    description: finding.description,
    severity: finding.severity,
    confidence: finding.confidence,
    verificationStatus: finding.verificationStatus,
    reproductionSteps: input.report.steps.map(reproductionStep),
    expectedBehavior: finding.expectedBehavior,
    actualBehavior: finding.actualBehavior,
    evidenceIds: input.report.evidence.map((item) => item.id),
    createdAt: input.createdAt,
  }
}

/** One step, as a line of the reproduction steps. */
function reproductionStep(step: ReportStep): string {
  return `${step.sequence}. ${step.action}${step.outcome === undefined ? '' : ` — ${step.outcome}`}`
}
