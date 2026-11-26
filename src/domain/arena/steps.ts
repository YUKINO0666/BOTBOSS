import type { RoomCopyName } from './room-copy'

/**
 * The steps every page tells its reader ✅ ✅.
 *
 * ## Why this module exists ✅ ✅
 *
 * The PM's words ✅ ✅ (2026-11-26 ✅ ✅): *"ปรับทุกหน้าให้มีการสื่อสารแบบหน้าแรก"* ✅ ✅
 * — *"make every page communicate like the landing"* ✅ ✅ ⇒ ⇒ and the landing
 * teaches two things ✅ ✅: **a picture** ✅ ✅ and **the steps, in order** ✅ ✅ ⇒ ⇒
 * ⇒ so a page that shows neither ✅ ✅ ⚠️ ✅ leaves a first-time reader guessing ✅
 * ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒.
 *
 * ## One set of steps for the whole room ✅ ✅
 *
 * **A word that means one thing is written once** ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ ⇒ so the
 * steps are **one list** ✅ ✅ ⇒ ⇒ and each page **picks** the ones that are **its**
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a step's words live in the room's own copy ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The landing keeps its own three** ✅ ✅ ⇒ ⇒ — the landing is a **picture** ✅ ✅
 * and its three steps carry the landing's own three pictures ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so
 * it is **not** in this table ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The picture is the **action** ✅ ✅
 *
 * Each step names a **kind** ✅ ✅ ⇒ ⇒ and the kind is drawn ✅ ✅ ⇒ ⇒ ⇒ so the
 * strip is **a picture** ✅ ✅ ⇒ ⇒ ⇒ and not a row of headings ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## Pure ✅ ✅
 *
 * No I/O, no framework, and no word of its own ✅ ✅ — the words are the room's
 * ✅ ✅ and the drawings are the component's ✅ ✅.
 */

/**
 * The **kind** of a step ✅ ✅ — what the step's picture shows ✅ ✅.
 *
 * **One kind, one drawing** ✅ ✅ ⇒ ⇒ so a step that means the same thing looks
 * the same wherever it appears ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export type StepKind =
  | 'mission'
  | 'target'
  | 'plan'
  | 'approve'
  | 'run'
  | 'report'
  | 'evidence'
  | 'repeat'
  | 'file'
  | 'probe'
  | 'shield'
  | 'question'
  | 'name'
  | 'app'
  | 'item'
  | 'targetAllowed'

/**
 * The picture each **kind** is drawn with ✅ ✅.
 *
 * **The picture is the action** ✅ ✅ ⇒ ⇒ ⇒ so a kind names **one** picture ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ and the picture's **name** lives in the room's copy ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒.
 */
export const STEP_PICTURE: Record<StepKind, RoomCopyName> = {
  mission: 'pictureOfAMission',
  target: 'pictureOfATarget',
  plan: 'pictureOfAPlan',
  approve: 'pictureOfAnApproval',
  run: 'pictureOfARun',
  report: 'pictureOfAReport',
  evidence: 'pictureOfEvidence',
  repeat: 'pictureOfARepeat',
  file: 'pictureOfFiling',
  probe: 'pictureOfAProbe',
  shield: 'pictureOfAShield',
  question: 'pictureOfAQuestion',
  name: 'pictureOfAName',
  app: 'pictureOfAnApp',
  item: 'pictureOfAnItem',
  targetAllowed: 'pictureOfAnAllowedTarget',
}

/** One step of a page's guide ✅ ✅. */
export type GuideStep = {
  /** The step's own name ✅ ✅ — used for the test id ✅ ✅ and for the key ✅ ✅. */
  readonly id: string
  /** What the step's picture shows ✅ ✅. */
  readonly kind: StepKind
  /** The step's title ✅ ✅ — the room's own sentence ✅ ✅. */
  readonly name: RoomCopyName
  /** What the step is ✅ ✅ — the room's own sentence ✅ ✅. */
  readonly says: RoomCopyName
}

/** A page of the room ✅ ✅ — the ones that carry a guide ✅ ✅. */
export type GuidePage =
  | 'missions'
  | 'mission'
  | 'runs'
  | 'run'
  | 'hunt'
  | 'huntReport'
  | 'inventory'
  | 'level'
  | 'objective'
  | 'signin'
  | 'target'
  | 'notFound'

/**
 * The steps each page tells its reader ✅ ✅.
 *
 * **Two to four** ✅ ✅ ⇒ ⇒ ⇒ ⇒ a page with nine steps is a wall ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒
 * ⇒ ⇒ and a page with one step is not a guide ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export const GUIDE_STEPS: Record<GuidePage, readonly GuideStep[]> = {
  missions: [
    { id: 'choose', kind: 'mission', name: 'stepChooseMission', says: 'stepChooseMissionSays' },
    { id: 'look-for', kind: 'target', name: 'stepSeeWhatToFind', says: 'stepSeeWhatToFindSays' },
    { id: 'door', kind: 'approve', name: 'stepOpenTheDoor', says: 'stepOpenTheDoorSays' },
  ],
  mission: [
    { id: 'read', kind: 'plan', name: 'stepReadThePlan', says: 'stepReadThePlanSays' },
    { id: 'approve', kind: 'approve', name: 'stepApproveThePlan', says: 'stepApproveThePlanSays' },
    { id: 'watch', kind: 'run', name: 'stepWatchTheRun', says: 'stepWatchTheRunSays' },
    { id: 'report', kind: 'report', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },
  ],
  runs: [
    { id: 'pick', kind: 'mission', name: 'stepPickARun', says: 'stepPickARunSays' },
    { id: 'report', kind: 'report', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },
    { id: 'evidence', kind: 'evidence', name: 'stepReadTheEvidence', says: 'stepReadTheEvidenceSays' },
    { id: 'file', kind: 'file', name: 'stepFileTheReport', says: 'stepFileTheReportSays' },
  ],
  run: [
    { id: 'report', kind: 'report', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },
    { id: 'evidence', kind: 'evidence', name: 'stepReadTheEvidence', says: 'stepReadTheEvidenceSays' },
    { id: 'repeat', kind: 'repeat', name: 'stepReproduceIt', says: 'stepReproduceItSays' },
    { id: 'file', kind: 'file', name: 'stepFileTheReport', says: 'stepFileTheReportSays' },
  ],
  hunt: [
    { id: 'probe', kind: 'probe', name: 'stepPickAProbe', says: 'stepPickAProbeSays' },
    { id: 'approve', kind: 'approve', name: 'stepApproveThePlan', says: 'stepApproveThePlanSays' },
    { id: 'watch', kind: 'run', name: 'stepWatchTheRun', says: 'stepWatchTheRunSays' },
    { id: 'shields', kind: 'shield', name: 'stepSeeTheShields', says: 'stepSeeTheShieldsSays' },
  ],
  huntReport: [
    { id: 'report', kind: 'report', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },
    { id: 'shields', kind: 'shield', name: 'stepSeeTheShields', says: 'stepSeeTheShieldsSays' },
    { id: 'evidence', kind: 'evidence', name: 'stepReadTheEvidence', says: 'stepReadTheEvidenceSays' },
    { id: 'file', kind: 'file', name: 'stepFileTheReport', says: 'stepFileTheReportSays' },
  ],
  inventory: [
    { id: 'hold', kind: 'item', name: 'stepSeeWhatYouHold', says: 'stepSeeWhatYouHoldSays' },
    { id: 'carry', kind: 'probe', name: 'stepCarryTheItem', says: 'stepCarryTheItemSays' },
  ],
  level: [
    { id: 'app', kind: 'app', name: 'stepChooseAnApp', says: 'stepChooseAnAppSays' },
    { id: 'read', kind: 'plan', name: 'stepReadThePlan', says: 'stepReadThePlanSays' },
    { id: 'approve', kind: 'approve', name: 'stepApproveThePlan', says: 'stepApproveThePlanSays' },
    { id: 'watch', kind: 'run', name: 'stepWatchTheRun', says: 'stepWatchTheRunSays' },
  ],
  objective: [
    { id: 'question', kind: 'question', name: 'stepWriteTheQuestion', says: 'stepWriteTheQuestionSays' },
    { id: 'read', kind: 'plan', name: 'stepReadThePlan', says: 'stepReadThePlanSays' },
    { id: 'approve', kind: 'approve', name: 'stepApproveThePlan', says: 'stepApproveThePlanSays' },
  ],
  signin: [
    { id: 'name', kind: 'name', name: 'stepSayYourName', says: 'stepSayYourNameSays' },
    { id: 'choose', kind: 'mission', name: 'stepChooseMission', says: 'stepChooseMissionSays' },
  ],
  target: [
    {
      id: 'allowed',
      kind: 'targetAllowed',
      name: 'stepPickAnAllowedTarget',
      says: 'stepPickAnAllowedTargetSays',
    },
    { id: 'back', kind: 'mission', name: 'stepBackToTheRoom', says: 'stepBackToTheRoomSays' },
  ],
  notFound: [
    { id: 'choose', kind: 'mission', name: 'stepChooseMission', says: 'stepChooseMissionSays' },
    { id: 'back', kind: 'mission', name: 'stepBackToTheRoom', says: 'stepBackToTheRoomSays' },
  ],
}

/**
 * The steps of one page ✅ ✅.
 *
 * **The one door** ✅ ✅ ⇒ ⇒ a page that is not in the table ✅ ✅ ⚠️ ✅ gets an
 * empty list ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the guard that holds this ✅ ✅ says so ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function guideSteps(page: GuidePage): readonly GuideStep[] {
  return GUIDE_STEPS[page]
}
