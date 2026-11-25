import type { RoomCopy } from '@/domain/arena/room-copy'
import type { EvidenceWithoutReason, ReportStatus } from '@/domain/reports/report'

/**
 * The fixed sentences the report speaks in.
 *
 * Every sentence a report shows that is **not** the target's own words comes
 * from here. The rule is the PM's (D-041, D-045, D-049) and the spec's: a
 * report may not invent facts, and the way to guarantee that is to have no
 * place to put an invented fact. A writer — a model, a person, a template
 * that takes free text — would be a place an invented fact could go.
 *
 * So the sentences are looked up by a word, and the word is a word the
 * records hold: a status, a strength. The sentences themselves are the
 * project's own vocabulary, and they are the same ones the run's summary and
 * the verifier already use.
 *
 * ## Every sentence here speaks **both** languages ✅ ✅
 *
 * **They are the room's own speech** ✅ ✅ — the report's own labels ✅ ✅ — and
 * the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a sentence
 * that carried only English ✅ ✅ ⚠️ ✅ would be a sentence a Thai reader met
 * in English ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
 *
 * **And the two halves say the same thing** ✅ ✅ — the same status ✅ ✅, the
 * same claim ✅ ✅ — and the **target's** own words stay English ✅ ✅ ✅ ✅ (the
 * check's reason ✅ ✅, the run's id ✅ ✅) ⇒ because a report that translated
 * them ✅ ✅ ⚠️ ✅ would be quoting the target in a language the target never
 * used ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **The game's nouns are asked of the vocabulary** ✅ ✅ (D-150 ✅ ✅) ⇒ so the
 * report and the hunt cannot drift apart ✅ ✅ ✅ ✅.
 */

/** What a **rule** failure means, in words. */
export const RULE_EXPLANATION: RoomCopy = {
  en: 'This is a rule: a relation between the target’s own facts, so a failure means the target contradicts itself, and the evidence is the target’s own.',
  th: 'นี่คือกฎ: ความสัมพันธ์ระหว่างข้อมูลของเป้าหมายเอง ความล้มเหลวจึงแปลว่าเป้าหมายขัดแย้งกับตัวเอง และหลักฐานก็มาจากเป้าหมายเอง',
}

/** What a **value** failure means, in words. */
export const VALUE_EXPLANATION: RoomCopy = {
  en: 'This is a value: what was read against something the test wrote down, so the target may be wrong or the test may be, and a person has to say which.',
  th: 'นี่คือค่า: สิ่งที่อ่านมาเทียบกับสิ่งที่เทสต์เขียนไว้ เป้าหมายอาจผิด หรือเทสต์อาจผิด และคนต้องเป็นคนบอกว่าอันไหน',
}

/** The outcome of a run, in words. */
export const REPORT_STATUS_PHRASES: Readonly<Record<ReportStatus, RoomCopy>> = {
  confirmed_failure: {
    en: 'the run found a confirmed failure: the target contradicts itself',
    th: 'รอบนี้พบความล้มเหลวที่ยืนยันได้: เป้าหมายขัดแย้งกับตัวเอง',
  },
  suspected_defect: {
    en: 'the run found a suspected defect: the target disagrees with something the test wrote down',
    th: 'รอบนี้พบข้อบกพร่องที่สงสัย: เป้าหมายไม่ตรงกับสิ่งที่เทสต์เขียนไว้',
  },
  passed: { en: 'every check the plan declared passed', th: 'ทุกข้อตรวจที่แผนประกาศไว้ผ่านหมด' },
  inconclusive: {
    en: 'one of the checks could not be judged, so the mission was not checked',
    th: 'ข้อตรวจหนึ่งข้อตัดสินไม่ได้ ภารกิจจึงยังไม่ถูกตรวจ',
  },
  blocked: { en: 'the run was blocked before it touched the target', th: 'รอบนี้ถูกบล็อกก่อนจะแตะเป้าหมาย' },
  infrastructure_failure: {
    en: 'the run’s own machinery failed, so the target was never judged',
    th: 'เครื่องมือของรอบนี้เองล้มเหลว เป้าหมายจึงไม่เคยถูกตัดสิน',
  },
  cancelled: { en: 'the run was cancelled', th: 'รอบนี้ถูกยกเลิก' },
}

/** What the reader should do next. */
export const NEXT_STEPS: Readonly<Record<ReportStatus, RoomCopy>> = {
  confirmed_failure: {
    en: 'The target contradicts itself and the evidence is in this run’s evidence. The report is ready to file.',
    th: 'เป้าหมายขัดแย้งกับตัวเอง และหลักฐานอยู่ในหลักฐานของรอบนี้ รายงานพร้อมยื่นแล้ว',
  },
  suspected_defect: {
    en: 'The target disagrees with something the test wrote down, and the test may be the thing that is wrong. A person has to look at it before it is filed.',
    th: 'เป้าหมายไม่ตรงกับสิ่งที่เทสต์เขียนไว้ และเทสต์อาจเป็นสิ่งที่ผิด คนต้องดูก่อนยื่นรายงาน',
  },
  passed: {
    en: 'Nothing was found: every check the plan declared passed. The report is on the record because the run happened, not because there is a bug.',
    th: 'ไม่พบอะไรเลย: ทุกข้อตรวจที่แผนประกาศไว้ผ่านหมด รายงานนี้อยู่ในบันทึกเพราะรอบนี้เกิดขึ้นจริง ไม่ใช่เพราะมีบั๊ก',
  },
  inconclusive: {
    en: 'Nobody could judge one of the checks, so the mission was not checked. Read the steps to see where the run stopped, and run it again.',
    th: 'ไม่มีใครตัดสินข้อตรวจหนึ่งข้อได้ ภารกิจจึงยังไม่ถูกตรวจ อ่านขั้นตอนเพื่อดูว่ารอบหยุดที่ไหน แล้วรันใหม่',
  },
  blocked: {
    en: 'The plan was refused before it touched the target, so nothing was tested. The reason is in the steps above.',
    th: 'แผนถูกปฏิเสธก่อนจะแตะเป้าหมาย จึงไม่มีอะไรถูกทดสอบ เหตุผลอยู่ในขั้นตอนข้างบน',
  },
  infrastructure_failure: {
    en: 'The run’s own machinery failed, so the target was never judged. Nothing on this page says anything about the target.',
    th: 'เครื่องมือของรอบนี้เองล้มเหลว เป้าหมายจึงไม่เคยถูกตัดสิน ไม่มีอะไรในหน้านี้ที่พูดถึงเป้าหมาย',
  },
  cancelled: { en: 'The run was cancelled, so nothing was judged.', th: 'รอบนี้ถูกยกเลิก จึงไม่มีอะไรถูกตัดสิน' },
}

/** What the severity number means, and what it does not. */
export const SEVERITY_NOTE: RoomCopy = {
  en: 'Severity is an estimate of the finding’s standing, not of the damage: a run’s records do not know what a defect costs.',
  th: 'ระดับความรุนแรงคือการประมาณสถานะของข้อค้นพบ ไม่ใช่ความเสียหาย บันทึกของรอบไม่รู้ว่าข้อบกพร่องมีต้นทุนเท่าไร',
}

/** What the confidence number means, for a rule. */
export const RULE_CONFIDENCE_NOTE: RoomCopy = {
  en: 'The confidence is complete: the evidence is the target’s own, and nothing outside the target can make it false.',
  th: 'ความมั่นใจอยู่ที่เต็มที่: หลักฐานมาจากเป้าหมายเอง และสิ่งนอกเป้าหมายไม่สามารถทำให้มันเป็นเท็จได้',
}

/** What the confidence number means, for a value. */
export const VALUE_CONFIDENCE_NOTE: RoomCopy = {
  en: 'The confidence sits under the bar for a confirmed bug: the target differs from what the test wrote down, and the test may be the thing that is wrong.',
  th: 'ความมั่นใจยังต่ำกว่าเกณฑ์ของบั๊กที่ยืนยันได้: เป้าหมายต่างจากสิ่งที่เทสต์เขียนไว้ และเทสต์อาจเป็นสิ่งที่ผิด',
}

/** What the objective of a run that never named a mission is. */
export const NO_OBJECTIVE: RoomCopy = {
  en: 'the plan was refused before it named a mission, so there is no objective to report',
  th: 'แผนถูกปฏิเสธก่อนจะระบุภารกิจ จึงไม่มีวัตถุประสงค์ให้รายงาน',
}

/**
 * What a finding means when nothing was established.
 *
 * A check that did not pass, with nothing behind it to judge it by, is
 * **inconclusive** — not a failure. The rule and the value explanations are
 * both wrong here: neither says the target contradicts itself nor that it
 * disagrees with the test, because neither is known.
 */
export const INCONCLUSIVE_EXPLANATION: RoomCopy = {
  en: 'This check did not pass, but there was nothing behind it to judge it by, so nothing has been established about the target: it is inconclusive, and no bug is reported.',
  th: 'ข้อตรวจนี้ไม่ผ่าน แต่ไม่มีอะไรอยู่เบื้องหลังให้ตัดสิน จึงไม่มีอะไรเกี่ยวกับเป้าหมายที่พิสูจน์ได้ มันจึงยังไม่ชัดเจน และไม่มีการรายงานบั๊ก',
}

/** What a confidence of zero means. */
export const INCONCLUSIVE_CONFIDENCE_NOTE: RoomCopy = {
  en: 'The confidence is zero: there was nothing behind the check, so nobody could judge it and the report does not claim that the target is wrong.',
  th: 'ความมั่นใจเป็นศูนย์: ไม่มีอะไรอยู่เบื้องหลังข้อตรวจ ไม่มีใครตัดสินได้ และรายงานไม่ได้บอกว่าเป้าหมายผิด',
}

/**
 * What a person's decision means, in words.
 *
 * The review (M4-T4) is the one thing in a report that did **not** come out
 * of a run: a person looked at the evidence and said something about it. So
 * the sentence is looked up by the decision — the same rule as every other
 * sentence here — and it never carries a name the rows do not hold.
 */
export const REVIEW_PHRASES: Readonly<Record<'verified' | 'rejected', RoomCopy>> = {
  verified: {
    en: 'A person looked at the evidence and confirmed this finding: it was proved again from a clean shop, and the person who approved that proof concluded it.',
    th: 'มีคนหนึ่งคนดูหลักฐานแล้วยืนยันข้อค้นพบนี้: มันถูกพิสูจน์ซ้ำอีกครั้งจากร้านที่สะอาด และคนที่อนุมัติการพิสูจน์นั้นสรุปว่าเป็นเช่นนั้น',
  },
  rejected: {
    en: 'A person looked at the evidence and said this is not a bug, so the report does not stand as one.',
    th: 'มีคนหนึ่งคนดูหลักฐานแล้วบอกว่านี่ไม่ใช่บั๊ก รายงานจึงไม่ยืนยืนเป็นบั๊ก',
  },
}

/**
 * Who wrote a level, in words (M9-T12).
 *
 * The same rule as every other sentence here: looked up by a word the row
 * holds — the level's **author** — and never assembled by hand. Rule 8 is the
 * reason the word is looked up rather than computed: a label that can lie is
 * worse than no label, so a row whose author this build does not know gets
 * its own sentence and not one of the two known ones.
 */
export const LEVEL_MODE_PHRASES: Readonly<Record<string, RoomCopy>> = {
  procedural: {
    en: 'the level was written by the arena’s own generator, from the seed below',
    th: 'ด่านนี้เขียนด้วยเครื่องกำเนิดของสนามเอง จากเมล็ดด้านล่าง',
  },
  llm: { en: 'the level was written by a model, from the seed below', th: 'ด่านนี้เขียนด้วยโมเดล จากเมล็ดด้านล่าง' },
}

/**
 * What is said when the level's author is not one this build knows.
 *
 * The **label** is still shown (the row holds it), but the words do not claim
 * that a model or the generator wrote it: nobody knows who did.
 */
export const UNKNOWN_LEVEL_MODE: RoomCopy = {
  en: 'the level was written by a source this build does not know, so the arena does not say who wrote it',
  th: 'ด่านนี้เขียนด้วยแหล่งที่เวอร์ชันนี้ไม่รู้จัก สนามจึงไม่บอกว่าใครเป็นคนเขียน',
}

/**
 * What is said when the level's brief cannot be read.
 *
 * The boss is not shown, and the report says so rather than leaving a hole in
 * the page — the same rule the unknown check kind follows.
 */
export const UNREADABLE_BOSS_NOTE: RoomCopy = {
  en: 'the level’s brief is not one this build can read, so the boss it hides is not named here',
  th: 'รายละเอียดของด่านนี้เป็นแบบที่เวอร์ชันนี้อ่านไม่ได้ บอสที่มันซ่อนจึงไม่ถูกเอ่ยชื่อที่นี่',
}

/** The next step for a run, from its outcome. */
export function nextStepFor(status: ReportStatus): RoomCopy {
  return NEXT_STEPS[status]
}

/**
 * What is said about an artefact the report carries no words of.
 *
 * The same rule as every other sentence here: **looked up by a word** — the
 * reason the report did not carry the words — and never assembled by hand.
 * The four reasons are the four the report can have, and each of them says
 * something a reader needs to know: a picture has no words, a pruned file is
 * gone, an artefact holding a credential is named and never quoted, and a
 * report that was not told what to look for carries nothing at all.
 */
export const EVIDENCE_WITHOUT_NOTES: Readonly<Record<EvidenceWithoutReason, RoomCopy>> = {
  'a picture': {
    en: 'This artefact is a picture: the report names it and points at it, and its bytes are never carried into a report.',
    th: 'ไฟล์นี้เป็นรูปภาพ: รายงานบอกชื่อและชี้ไปที่มัน แต่ไม่เคยดึงข้อมูลดิบของภาพเข้ามาในรายงาน',
  },
  'not in the store': {
    en: 'This file is not in the evidence store any more — the store prunes the oldest run first — so the report carries nothing of it.',
    th: 'ไฟล์นี้ไม่อยู่ในคลังหลักฐานอีกแล้ว — คลังลบรอบเก่าที่สุดก่อน — รายงานจึงไม่ได้ถืออะไรของมัน',
  },
  'a credential': {
    en: 'This artefact holds a credential the arena knows about, so the report names it and never quotes it.',
    th: 'ไฟล์นี้ถือข้อมูลรับรองที่สนามรู้จัก รายงานจึงบอกชื่อเท่านั้นและไม่เคยอ้างค่าของมัน',
  },
  'not scanned': {
    en: 'The report was not told which credentials to look for, so it carries the words of no file.',
    th: 'รายงานไม่ได้รับบอกว่าต้องมองหาข้อมูลรับรองอะไร จึงไม่ถือคำของไฟล์ใดเลย',
  },
}

/**
 * What is said about an artefact that holds a credential.
 *
 * The **label** the scan found it under — *"the model provider's API key"* —
 * and never the credential itself: a note that quoted the leak would be a
 * second copy of it (D-050).
 */
export function evidenceCredentialNote(label: string): RoomCopy {
  return {
    en: `This artefact holds ${label}, so the report names it and never quotes it.`,
    th: `ไฟล์นี้ถือ${label} รายงานจึงบอกชื่อเท่านั้นและไม่เคยอ้างค่าของมัน`,
  }
}

/**
 * What is said when the carried words were cut.
 *
 * The **numbers** are the record's own — how many characters the file was and
 * how many the report carries — and the words around them are looked up here.
 * A report that showed half a file without saying so would let a reader argue
 * from a fragment.
 */
export function evidenceCutNote(length: number, limit: number): RoomCopy {
  return {
    en: `These are the first ${limit} characters of ${length}; the file in the evidence store holds the rest.`,
    th: `นี่คือ ${limit} ตัวอักษรแรกจากทั้งหมด ${length} ที่เหลืออยู่ในไฟล์ในคลังหลักฐาน`,
  }
}

/**
 * What the **team** found, in words (M7-T4).
 *
 * The same rule as every other sentence here: looked up by a word the rows
 * hold — the team's status — and never assembled by hand. The team's status
 * is its strongest member's status, and the strongest member's status was
 * decided by the run itself.
 */
export const TEAM_SUMMARIES: Readonly<Record<ReportStatus, RoomCopy>> = {
  confirmed_failure: {
    en: 'the team found a confirmed failure: the target contradicts itself',
    th: 'ทีมนี้พบความล้มเหลวที่ยืนยันได้: เป้าหมายขัดแย้งกับตัวเอง',
  },
  suspected_defect: {
    en: 'the team found a suspected defect: the target disagrees with something the test wrote down',
    th: 'ทีมนี้พบข้อบกพร่องที่สงสัย: เป้าหมายไม่ตรงกับสิ่งที่เทสต์เขียนไว้',
  },
  passed: { en: 'every check the team declared passed', th: 'ทุกข้อตรวจที่ทีมประกาศไว้ผ่านหมด' },
  inconclusive: {
    en: 'one of the team’s checks could not be judged, so the mission was not checked',
    th: 'ข้อตรวจของทีมหนึ่งข้อตัดสินไม่ได้ ภารกิจจึงยังไม่ถูกตรวจ',
  },
  blocked: { en: 'the team was blocked before it touched the target', th: 'ทีมถูกบล็อกก่อนจะแตะเป้าหมาย' },
  infrastructure_failure: {
    en: 'the team’s own machinery failed, so the target was never judged',
    th: 'เครื่องมือของทีมเองล้มเหลว เป้าหมายจึงไม่เคยถูกตัดสิน',
  },
  cancelled: { en: 'the team was cancelled', th: 'ทีมถูกยกเลิก' },
}

/**
 * What a reader should do next, when the reader is looking at a **team**.
 *
 * The same words as a single run's, where the run's and the team's mean the
 * same thing — and different where they do not: a team's evidence is in
 * *its runs*, plural, and a team that passed did so across two runs rather
 * than one.
 */
export const TEAM_NEXT_STEPS: Readonly<Record<ReportStatus, RoomCopy>> = {
  confirmed_failure: {
    en: 'The target contradicts itself and the evidence is in this team’s runs. The report is ready to file.',
    th: 'เป้าหมายขัดแย้งกับตัวเอง และหลักฐานอยู่ในรอบของทีมนี้ รายงานพร้อมยื่นแล้ว',
  },
  suspected_defect: {
    en: 'The target disagrees with something the test wrote down, and the test may be the thing that is wrong. A person has to look at it before it is filed.',
    th: 'เป้าหมายไม่ตรงกับสิ่งที่เทสต์เขียนไว้ และเทสต์อาจเป็นสิ่งที่ผิด คนต้องดูก่อนยื่นรายงาน',
  },
  passed: {
    en: 'Nothing was found: every check the team declared passed. The runs are on the record because they happened, not because there is a bug.',
    th: 'ไม่พบอะไรเลย: ทุกข้อตรวจที่ทีมประกาศไว้ผ่านหมด รอบอยู่ในบันทึกเพราะมันเกิดขึ้นจริง ไม่ใช่เพราะมีบั๊ก',
  },
  inconclusive: {
    en: 'Nobody could judge one of the checks, so the mission was not checked. Read the steps to see where the runs stopped, and run them again.',
    th: 'ไม่มีใครตัดสินข้อตรวจหนึ่งข้อได้ ภารกิจจึงยังไม่ถูกตรวจ อ่านขั้นตอนเพื่อดูว่ารอบหยุดที่ไหน แล้วรันใหม่',
  },
  blocked: {
    en: 'The plan was refused before it touched the target, so nothing was tested. The reason is in the steps above.',
    th: 'แผนถูกปฏิเสธก่อนจะแตะเป้าหมาย จึงไม่มีอะไรถูกทดสอบ เหตุผลอยู่ในขั้นตอนข้างบน',
  },
  infrastructure_failure: {
    en: 'The team’s own machinery failed, so the target was never judged. Nothing on this page says anything about the target.',
    th: 'เครื่องมือของทีมเองล้มเหลว เป้าหมายจึงไม่เคยถูกตัดสิน ไม่มีอะไรในหน้านี้ที่พูดถึงเป้าหมาย',
  },
  cancelled: { en: 'The team was cancelled, so nothing was judged.', th: 'ทีมถูกยกเลิก จึงไม่มีอะไรถูกตัดสิน' },
}
