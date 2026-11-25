/**
 * May this suspicion be marked confirmed?
 *
 * Spec §5.F says it in one line: *"Never label an issue as confirmed when
 * evidence is insufficient."* This module is that line, written as a
 * judgement — pure, testable, and the same judgement wherever it is asked
 * for.
 *
 * ## What a suspicion is
 *
 * A run that failed a **value** check produces a **suspected defect**: the
 * target disagrees with something the test wrote down, and either the target
 * or the test may be wrong. Its report waits with `needs_review`, and nobody
 * has looked at it yet.
 *
 * A run that failed a **rule** check produces a **confirmed failure** on its
 * own — the target contradicts itself, and nothing outside the target has to
 * be right for it to be a defect (D-041). Its report is already `verified`,
 * and this module refuses to "confirm" it: there is nothing left for a person
 * to decide.
 *
 * ## The two decisions
 *
 * **Confirming** one takes three things, and each of them is a fact the arena
 * holds rather than something the browser says:
 *
 * 1. **A report.** Nothing was filed about this finding, so there is nothing
 *    to confirm.
 * 2. **A proof that reproduced.** A second run of the same check, from a
 *    clean shop, that failed again. A proof that passed, or that could not be
 *    judged, says nothing — and "the machinery broke" is not "the shop was
 *    right" (D-037).
 * 3. **A person.** The one who approved the proof is the one who may conclude
 *    it. A person cannot sign for a proof they did not approve, and an
 *    unnamed decision is not a decision.
 *
 * **Rejecting** one — saying *"this is not a bug"* — is the safe direction, so
 * it does not need a second run: the evidence against a finding is a person
 * reading it. But it does need the **person who approved the run that raised
 * the finding**, because that is the person who owns the first word about it,
 * and because their name is already in the rows.
 *
 * ## Every decision is attributable
 *
 * Neither decision is anonymous, and neither needs a new column to say who
 * made it: the names live in the runs the arena already keeps. A report that
 * says *"rejected"* can be traced to the run whose approver rejected it, and
 * one that says *"verified"* to the proof whose approver confirmed it.
 *
 * Pure: facts in, a decision out.
 */

import { GAME_WORDS } from '@/domain/arena/vocabulary'

/** What the person decided. */
export type ReviewDecision = 'accept' | 'reject'

/** Why a review was refused. */
export type ReviewRefusalCode =
  /** The decision names nobody. */
  | 'NO_NAME'
  /** There is no such finding to review. */
  | 'UNKNOWN_FINDING'
  /** No report was filed about this finding. */
  | 'NO_REPORT'
  /** The finding is already confirmed. */
  | 'ALREADY_VERIFIED'
  /** A person has already rejected this finding. */
  | 'ALREADY_REJECTED'
  /** The finding is not waiting for a person to look at it. */
  | 'NOT_A_SUSPICION'
  /** The run's report is about another check. */
  | 'NOT_THE_FINDING'
  /** The suspicion has not been proved again. */
  | 'NO_PROOF'
  /** The proof did not reproduce the finding. */
  | 'NOT_REPRODUCED'
  /** The person deciding is not the person whose run it is. */
  | 'NOT_THE_APPROVER'

/** What a review came to. */
export type ReviewOutcome =
  | { ok: true; status: 'verified' | 'rejected' }
  | { ok: false; code: ReviewRefusalCode; reason: string; reasonTh: string }

/** What the arena knows about a finding, when it is asked to judge it. */
export type ReviewSubject = {
  /** The report that was filed for the run, when one was. */
  report?: { verificationStatus: string }
  /** Who approved the run that raised the finding. */
  raisedBy?: string
  /** The run that proved the finding again, when there is one. */
  proof?: { verdict: string; confirmedBy?: string }
}

/**
 * The evidence part of a **confirmation** — the part that does not depend on
 * who is deciding.
 *
 * This is what a card shows: whether the evidence is there, and if it is not,
 * **why not**. The reason the card shows is the same reason the accept
 * action refuses with, so a player is never offered a button that turns out
 * to be a wall.
 */
export function confirmEvidence(subject: ReviewSubject): {
  ok: true
} | { ok: false; code: ReviewRefusalCode; reason: string; reasonTh: string } {
  const report = subject.report
  if (report === undefined) {
    return {
      ok: false,
      code: 'NO_REPORT',
      reason: 'nothing was filed about this finding, so there is nothing to confirm',
      reasonTh: 'ไม่มีรายงานถูกยื่นเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ยืนยัน',
    }
  }

  const standing = report.verificationStatus
  if (standing === 'verified') {
    return {
      ok: false,
      code: 'ALREADY_VERIFIED',
      reason: 'this finding is already confirmed — the run’s own evidence settled it',
      reasonTh: 'ข้อค้นพบนี้ถูกยืนยันแล้ว — หลักฐานของรันนั้นเองตัดสินไปแล้ว',
    }
  }
  if (standing === 'rejected') {
    return {
      ok: false,
      code: 'ALREADY_REJECTED',
      reason: 'a person has already rejected this finding',
      reasonTh: 'มีคนหนึ่งคนปฏิเสธข้อค้นพบนี้ไปแล้ว',
    }
  }
  if (standing !== 'needs_review') {
    return {
      ok: false,
      code: 'NOT_A_SUSPICION',
      reason: 'this finding is not waiting for a person to look at it',
      reasonTh: 'ข้อค้นพบนี้ไม่ได้รอคนมาดูอยู่',
    }
  }

  if (subject.proof === undefined) {
    return {
      ok: false,
      code: 'NO_PROOF',
      reason: 'this suspicion has not been proved again yet, so it cannot be marked confirmed',
      reasonTh: 'ข้อสงสัยนี้ยังไม่เคยถูกพิสูจน์ซ้ำ จึงยืนยันไม่ได้',
    }
  }
  if (subject.proof.verdict !== 'fail') {
    return {
      ok: false,
      code: 'NOT_REPRODUCED',
      reason:
        'the second run did not reproduce the finding, so there is no evidence to confirm it with',
      reasonTh: 'รอบที่สองไม่ทำซ้ำข้อค้นพบ จึงไม่มีหลักฐานที่จะยืนยันด้วย',
    }
  }

  return { ok: true }
}

/**
 * The evidence part of a **rejection** — the part that does not depend on who
 * is deciding.
 *
 * A rejection needs the finding to still be waiting, and it needs somebody to
 * own the first word about it: the person who approved the run that raised
 * the finding.
 */
export function rejectEvidence(subject: ReviewSubject): {
  ok: true
} | { ok: false; code: ReviewRefusalCode; reason: string; reasonTh: string } {
  const report = subject.report
  if (report === undefined) {
    return {
      ok: false,
      code: 'NO_REPORT',
      reason: 'nothing was filed about this finding, so there is nothing to reject',
      reasonTh: 'ไม่มีรายงานถูกยื่นเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ปฏิเสธ',
    }
  }

  const standing = report.verificationStatus
  if (standing === 'verified') {
    return {
      ok: false,
      code: 'ALREADY_VERIFIED',
      reason: 'this finding is already confirmed, so it cannot be rejected',
      reasonTh: 'ข้อค้นพบนี้ถูกยืนยันแล้ว จึงปฏิเสธไม่ได้',
    }
  }
  if (standing === 'rejected') {
    return {
      ok: false,
      code: 'ALREADY_REJECTED',
      reason: 'a person has already rejected this finding',
      reasonTh: 'มีคนหนึ่งคนปฏิเสธข้อค้นพบนี้ไปแล้ว',
    }
  }
  if (standing !== 'needs_review') {
    return {
      ok: false,
      code: 'NOT_A_SUSPICION',
      reason: 'this finding is not waiting for a person to look at it',
      reasonTh: 'ข้อค้นพบนี้ไม่ได้รอคนมาดูอยู่',
    }
  }

  if (subject.raisedBy === undefined) {
    return {
      ok: false,
      code: 'NOT_THE_APPROVER',
      reason:
        'nobody is recorded as having approved the probe that raised this finding, so nobody may reject it',
      reasonTh: `ไม่มีใครถูกบันทึกว่าอนุมัติ${GAME_WORDS.probe.th}ที่ยกข้อค้นพบนี้ขึ้น จึงไม่มีใครปฏิเสธได้`,
    }
  }

  return { ok: true }
}

/**
 * The whole judgement.
 *
 * The evidence comes first, and then the person: **the person who approved a
 * run may speak for that run.** Confirming a finding needs the person who
 * approved the *proof* — the one who watched it happen twice. Rejecting it
 * needs the person who approved the *run that raised it* — the one who owns
 * the first word.
 *
 * A request that names somebody else is refused with that reason, and the
 * card shows who it must be — so the player is never guessing.
 */
export function judgeReview(input: {
  decision: ReviewDecision
  by: string
  subject: ReviewSubject
}): ReviewOutcome {
  const name = input.by.trim()
  if (name === '') {
    return {
      ok: false,
      code: 'NO_NAME',
      reason: 'the decision names nobody, and a decision with nobody on it is not one',
      reasonTh: 'การตัดสินไม่ได้ระบุชื่อใคร และการตัดสินที่ไม่มีใครรับรองก็ไม่ใช่การตัดสิน',
    }
  }

  if (input.decision === 'reject') {
    const evidence = rejectEvidence(input.subject)
    if (!evidence.ok) return evidence

    const raisedBy = input.subject.raisedBy?.trim() ?? ''
    if (raisedBy !== name) {
      return {
        ok: false,
        code: 'NOT_THE_APPROVER',
        reason: `the person who approved the probe that raised this finding is the one who may reject it — that is ${raisedBy}`,
        reasonTh: `คนที่อนุมัติ${GAME_WORDS.probe.th}ที่ยกข้อค้นพบนี้ขึ้นคือคนที่ปฏิเสธได้ — คือ ${raisedBy}`,
      }
    }

    return { ok: true, status: 'rejected' }
  }

  const evidence = confirmEvidence(input.subject)
  if (!evidence.ok) return evidence

  const proof = input.subject.proof
  const approver = proof?.confirmedBy?.trim() ?? ''
  if (approver === '') {
    return {
      ok: false,
      code: 'NOT_THE_APPROVER',
      reason: 'the person who approved the proof is the one who may conclude it, and nobody did',
      reasonTh: 'คนที่อนุมัติหลักฐานคือคนที่สรุปได้ และไม่มีใครอนุมัติ',
    }
  }
  if (approver !== name) {
    return {
      ok: false,
      code: 'NOT_THE_APPROVER',
      reason: `the person who approved the proof is the one who may conclude it — that is ${approver}`,
      reasonTh: `คนที่อนุมัติหลักฐานคือคนที่สรุปได้ — คือ ${approver}`,
    }
  }

  return { ok: true, status: 'verified' }
}
