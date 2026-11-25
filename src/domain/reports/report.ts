import type { RoomCopy } from '@/domain/arena/room-copy'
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
  /**
   * The same sentence in Thai.
   *
   * **The selector and the address stay as they are** ✅ ✅ — they are the
   * **target's** own words ✅ ✅ ✅ ✅ — and only the sentence around them is
   * translated ✅ ✅.
   */
  actionTh: string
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

/**
 * Why the report carries no words of an artefact.
 *
 * A word, never a sentence: the **sentence** is looked up by the word
 * (`EVIDENCE_WITHOUT_NOTES` in the vocabulary), so the report has no place a
 * writer could put a sentence of their own.
 */
export type EvidenceWithoutReason =
  /** The artefact is a picture: it has no words, and its bytes are never carried. */
  | 'a picture'
  /** The file is not in the store any more — the quota pruned the oldest run first. */
  | 'not in the store'
  /** The artefact holds a credential the arena knows about. */
  | 'a credential'
  /** Nobody said which credentials to look for, so nothing may be carried. */
  | 'not scanned'

/**
 * What the report carries of one artefact's own words.
 *
 * **Two shapes, and the difference matters.** The words are the evidence, and
 * they are carried — cut to a limit, with the cut announced, because a report
 * that showed half a file without saying so would let a reader argue from a
 * fragment. And the words are **not** carried when they may not be: a
 * picture has none to carry, and an artefact that holds a credential is named
 * and never quoted.
 */
export type EvidenceContent =
  /** The artefact's own words, cut to a limit. */
  | {
      kind: 'words'
      /** The words, cut to the limit. */
      text: string
      /** How many characters the whole file was. */
      length: number
      /** Whether the words were cut to the limit. */
      truncated: boolean
      /**
       * The sentence that says the words were cut.
       *
       * Absent when they were not cut — a file that fits needs no note.
       */
      note?: RoomCopy
    }
  /** The report carries no words of this artefact, and says why. */
  | {
      kind: 'no words'
      /** Why the report carries none — the word the sentence is looked up by. */
      reason: EvidenceWithoutReason
      /** The sentence that says why. */
      note: RoomCopy
    }

/** One piece of evidence, by reference — and, where it may be carried, in words. */
export type ReportEvidence = {
  id: string
  type: string
  /** Where the artefact is, relative to the evidence store's root. */
  relativePath: string
  description: string
  /**
   * What the report carries of the artefact's own words.
   *
   * Absent only on a report built before this field existed — every report
   * the builder writes carries it, for every artefact it names.
   */
  content?: EvidenceContent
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
  /**
   * The same sentence in Thai.
   *
   * **The reason stays English** ✅ ✅ — it is the **target's** own words ✅
   * ✅ ✅ ✅ — and only the sentence that says what the strength means ✅ ✅
   * is translated ✅ ✅ ⇒ so the two halves say the same thing ✅ ✅ ✅ ✅.
   */
  descriptionTh: string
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
  /** The same sentence in Thai. */
  reviewNoteTh?: string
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
  /** The same sentence in Thai. */
  expectedBehaviorTh: string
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
  /** The item's name, in Thai. */
  nameTh: string
  /** Whether the item fired. */
  fired: boolean
  /** The sentence about what happened. */
  sentence: string
  /** The same sentence in Thai. */
  sentenceTh: string
  /** What the item does not do. */
  boundary?: string
  /** The same sentence in Thai. */
  boundaryTh?: string
}

/**
 * The item a run **earned**, when it earned one (M9-T27, D-115).
 *
 * ## The difference from the item it carried
 *
 * The report's **carried** item (`ReportItem`) is the tool the run had in its
 * hand — and it says whether it fired. The **earned** item is the **reward**:
 * the one its boss's family drops — and it says that the run earned it.
 *
 * They are two things: a run may carry an item it earned earlier and earn
 * another, and a run may earn an item it never carried.
 *
 * **The family is not here** — the boss that dropped the item is the answer
 * to *"which fault is this?"*, and that stays on the server (D-072 §5).
 */
export type ReportEarnedItem = {
  /** The item's id — the name the catalogue holds it under. */
  id: string
  /** The item's name, as the catalogue holds it. */
  name: string
  /** The item's name, in Thai. */
  nameTh: string
  /** The sentence about what happened. */
  sentence: string
  /** The same sentence in Thai. */
  sentenceTh: string
  /** What the item does **not** do. */
  boundary?: string
  /** The same sentence in Thai. */
  boundaryTh?: string
}

/**
 * The boss a level hides, in its **public** face (M9-T12, D-105).
 *
 * The **family id is not here**, and that is the point (D-072 §5): the family
 * is the answer to *"which fault is this?"*, and it stays on the server. What
 * the reader gets is the boss's **code** — a name that says nothing
 * (`BOSS-07`) — together with its area, its difficulty and the promise the
 * shop makes.
 *
 * The two languages are carried because the game's own rule is that a thing is
 * named in both, and the level's rows hold both.
 */
export type ReportBoss = {
  /** How the boss is named outside the server — `BOSS-07`. */
  code: string
  /** Where the boss lives — the app's own area. */
  area: string
  /** How hard the boss is. */
  difficulty: string
  /** The boss's name, in English. */
  title: string
  /** The boss's name, in Thai. */
  titleTh: string
  /** The property a correct shop keeps, in English. */
  guarantee: string
  /** The property a correct shop keeps, in Thai. */
  guaranteeTh: string
}

/**
 * The level a run played, and what the report says about it (M9-T12).
 *
 * Everything here is **a row** (D-072 §7 rule 4): the seed the level was
 * drawn from, the app it is a level of, the objective the player was set and
 * the boss's public face. The report never redraws a level from its seed — a
 * level redrawn from a seed is a level that may not be the one that was
 * played, and a report that showed a different level would be a report about
 * something else.
 */
export type ReportLevel = {
  /** The level's id — `level:<seed>`. */
  id: string
  /** The seed the level was drawn from. */
  seed: string
  /** Which project under test the level is a level of. */
  app: string
  /** The sentence the player was set. */
  objective: string
  /**
   * The same sentence in Thai.
   *
   * **Absent when the row does not hold one** ✅ ✅ — a level written before
   * migration v8 ✅ ✅ — and then the report shows the English one alone ✅
   * ✅, which is true ✅ ✅.
   */
  objectiveTh?: string
  /** Who wrote the level, in words — looked up, never assembled. */
  modeSentence: string
  /** The same sentence in Thai. */
  modeSentenceTh: string
  /**
   * The boss's public face, when the row holds a brief this build can read.
   *
   * Absent when it cannot be read, and then `bossNote` says so — a reader
   * that hid the boss without saying why would leave a hole in the page.
   */
  boss?: ReportBoss
  /** What is said about the boss when it is not shown. */
  bossNote?: string
  /** The same sentence in Thai. */
  bossNoteTh?: string
}

/** The whole report. */
export type RunReport = {
  /** The run's name. */
  runId: string
  /** The mission the run was for, when it named one. */
  missionId?: string
  /**
   * The hunt the run was part of, when it was part of one.
   *
   * Absent on a run that was **not** a hunt's wave — a mission run on its own
   * has no hunt to go back to, and a report that named one would be naming
   * something that never happened.
   *
   * It is the **row's own** value (the run row holds `campaign_id`), so the
   * page can offer the way back to the hunt the run came from.
   */
  campaignId?: string
  /** The mission's objective — what the run was for. */
  objective: string
  /**
   * The same sentence in Thai — **when the room's own sentence is what it is**
   * ✅ ✅.
   *
   * A mission's objective ✅ ✅ and a person's own question ✅ ✅ are **the
   * target's** words ✅ ✅ ✅ ✅ ⇒ and they have no Thai ✅ ✅ ⇒ and they are
   * shown in English ✅ ✅ ⇒ which is **correct** ✅ ✅ (a report that
   * translated them ✅ ✅ ⚠️ ✅ would be quoting them in a language they never
   * used ✅ ✅ ⚠️ ✅ ✅ ✅) ⇒ and the one case where the objective is the
   * **room's** own sentence ✅ ✅ — a run that named no mission ✅ ✅ — carries
   * its Thai ✅ ✅.
   */
  objectiveTh?: string
  /** The run's outcome, in the spec's vocabulary. */
  status: ReportStatus
  /** The same outcome, in words. */
  statusPhrase: string
  /** The same sentence in Thai. */
  statusPhraseTh: string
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
  /**
   * Who wrote the **level**, when the run played one (M9-T12).
   *
   * `procedural` or `llm` — rule 8 again, about the level rather than the
   * plan. It is at the root of the report beside `plannerMode` so that the
   * label travels with the report into whatever reads it next (the export is
   * P1 — the arena has none yet, so the label lives in the **builder's
   * output** and the export will carry it when it comes).
   *
   * Absent on a run that played no level: a mission run has no level, and a
   * report that named one would be naming something that never happened.
   */
  levelMode?: string
  /**
   * The level the run played, when it played one (M9-T12).
   *
   * Absent for a mission run, and absent for a run whose level row could not
   * be read — the report then says what it does know (the objective it was
   * set) and nothing about a level it could not see.
   */
  level?: ReportLevel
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
  /**
   * The item the run **earned**, when it earned one (M9-T27).
   *
   * Absent on a run that earned nothing ✅ — and absent on a run that earned
   * an item **somebody else had already earned** ✅, because the inventory's
   * row names the **first** run that earned it ✅ and does not rewrite the
   * story ✅.
   */
  earnedItem?: ReportEarnedItem
  /** The steps, in the order they happened. */
  steps: readonly ReportStep[]
  /** The checks, and what came of them. */
  checks: readonly ReportCheck[]
  /** The evidence, by reference. */
  evidence: readonly ReportEvidence[]
  /** What a reader should do next. */
  nextStep: string
  /** The same sentence in Thai. */
  nextStepTh: string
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
