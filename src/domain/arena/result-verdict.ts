import type { RoomCopy } from '@/domain/arena/room-copy'

/**
 * What a run found, in the words a player can read (PDS §5.3, §6.4).
 *
 * ## The words the player was shown before
 *
 * The screens printed the **records' own words** — `confirmed_failure`,
 * `suspected_defect`, `inconclusive`, `verified`, `high` — and a player who
 * does not write software cannot tell a confirmed bug from a suspicion from a
 * browser that gave up. The PDS names the four answers the game owes its
 * reader (PDS §5.3):
 *
 * - **A. Confirmed Bug** — the evidence shows the target broke a rule.
 * - **B. No Bug Found** — the browser worked and nothing broke in the case
 *   that was checked.
 * - **C. Inconclusive** — the browser did not finish, so nothing can be said.
 * - **D. Suspected Defect / Needs Verification** — something looked wrong and
 *   a person has to look at it.
 *
 * ## The rule this module holds
 *
 * **One outcome, one answer, in one place.** The verdict is looked up by the
 * word the records already hold — never assembled, never typed by a caller —
 * so two screens cannot call the same run two different things, and so a
 * screen that shows a verdict cannot show a *different* verdict from the one
 * the report carries.
 *
 * **The table is closed.** An outcome this build does not know gets its own
 * words, and they claim nothing: a label that can lie is worse than no label
 * (rule 8). So the table has an **unknown** row, and it is not one of the
 * PDS's four — it says the room cannot read the outcome, and stops there.
 *
 * ## Two spellings of one thing
 *
 * The records spell the same failure two ways: the **run's** row says
 * `infra_failure` and the **report** says `infrastructure_failure`. They
 * mean one thing, so they answer with **one** verdict — the display name of a
 * thing must not drift with the table it came from (D-150). The table holds
 * both spellings rather than renaming a row that the database owns.
 *
 * ## The colour is a fast path, never the only channel
 *
 * The design system's chip rule (DESIGN.md): a chip is **always paired with
 * its name in words**. So the verdict carries the colour *and* the words, and
 * a screen that shows the colour alone has broken the rule.
 *
 * Pure: no I/O, no framework, no `react` — a lookup a test can hold without
 * opening a browser.
 */

/**
 * The kinds of verdict, in the PDS's order (PDS §5.3).
 *
 * The first four are the PDS's own categories; the next three are the
 * outcomes that establish nothing, and the last is the one that says the
 * room cannot read the outcome at all.
 */
export const VERDICT_KINDS = [
  /** A. Confirmed Bug. */
  'confirmed',
  /** B. No Bug Found. */
  'clear',
  /** C. Inconclusive. */
  'unclear',
  /** D. Suspected Defect / Needs Verification. */
  'suspected',
  /** The plan was refused before it touched the target. */
  'refused',
  /** The room's own machinery failed. */
  'broken',
  /** The run was cancelled. */
  'cancelled',
  /** An outcome this build does not know. */
  'unknown',
] as const

/** One of the verdict kinds. */
export type VerdictKind = (typeof VERDICT_KINDS)[number]

/**
 * The colour a verdict wears.
 *
 * The design system's chip states (DESIGN.md): green for a passed check, red
 * for a failed one, amber for *"needs a person"*, and the quiet text colour
 * for *"not verified"*. A verdict that establishes nothing is never green and
 * never red — **an inconclusive run did not break the boss**, and a red chip
 * would say it did.
 */
export type VerdictTone = 'pass' | 'fail' | 'warn' | 'mute'

/** What a run found, said in the player's words. */
export type ResultVerdict = {
  /** Which of the PDS's answers this is. */
  readonly kind: VerdictKind
  /** The colour the chip wears — a fast path, never the only channel. */
  readonly tone: VerdictTone
  /** The chip's words: the name of the outcome. */
  readonly label: RoomCopy
  /** One sentence saying what the outcome means. */
  readonly meaning: RoomCopy
}

/**
 * A confirmed bug: the target contradicts itself.
 *
 * The strength of the check decided this — a **rule** is a relation between
 * the target's own facts, so when it fails the target contradicts itself
 * (D-041, D-045). The words say so, because that is the whole difference
 * between this chip and the amber one.
 */
const CONFIRMED: ResultVerdict = {
  kind: 'confirmed',
  tone: 'fail',
  label: { en: 'Confirmed bug', th: 'ยืนยันบั๊กแล้ว' },
  meaning: {
    en: 'The target contradicts itself, and the evidence is the target’s own.',
    th: 'เป้าหมายขัดแย้งกับตัวเอง และหลักฐานมาจากเป้าหมายเอง',
  },
}

/**
 * No bug found.
 *
 * The browser did its work and the case that was checked came out clean. It
 * says **no bug in the case that was checked** — not *"the target has no
 * bugs"*, which no run can say.
 */
const CLEAR: ResultVerdict = {
  kind: 'clear',
  tone: 'pass',
  label: { en: 'No bug found', th: 'ไม่พบบั๊ก' },
  meaning: {
    en: 'The browser did its work, and nothing broke in the case that was checked.',
    th: 'เบราว์เซอร์ทำงานจริง และไม่มีอะไรผิดปกติในกรณีที่ตรวจ',
  },
}

/**
 * Inconclusive.
 *
 * The check could not be judged, so **nothing has been established about the
 * target** — and a chip that said *"no bug found"* here would be a lie the
 * player would act on (PDS §5.3 C).
 */
const UNCLEAR: ResultVerdict = {
  kind: 'unclear',
  tone: 'mute',
  label: { en: 'Not conclusive', th: 'ยังสรุปไม่ได้' },
  meaning: {
    en: 'The check could not be judged, so nothing has been established about the target.',
    th: 'ข้อตรวจตัดสินไม่ได้ จึงยังไม่มีอะไรเกี่ยวกับเป้าหมายที่พิสูจน์ได้',
  },
}

/**
 * A suspected defect: it has to be proved.
 *
 * The target differs from something the test wrote down, so the test may be
 * the thing that is wrong — and only a person can say which (D-041, D-045).
 */
const SUSPECTED: ResultVerdict = {
  kind: 'suspected',
  tone: 'warn',
  label: { en: 'Needs verification', th: 'ต้องพิสูจน์ต่อ' },
  meaning: {
    en: 'Something looks wrong, but there is not yet enough evidence to say the target is at fault.',
    th: 'มีบางอย่างดูผิดปกติ แต่หลักฐานยังไม่พอจะบอกว่าเป้าหมายเป็นผิด',
  },
}

/** The plan was refused before it touched the target. */
const REFUSED: ResultVerdict = {
  kind: 'refused',
  tone: 'mute',
  label: { en: 'Blocked before it started', th: 'ถูกบล็อกก่อนเริ่ม' },
  meaning: {
    en: 'The plan was refused before it touched the target, so nothing was tested.',
    th: 'แผนถูกปฏิเสธก่อนจะแตะเป้าหมาย จึงไม่มีอะไรถูกทดสอบ',
  },
}

/** The room's own machinery failed, so the target was never judged. */
const BROKEN: ResultVerdict = {
  kind: 'broken',
  tone: 'mute',
  label: { en: 'The room’s own tools failed', th: 'เครื่องมือของห้องเองล้มเหลว' },
  meaning: {
    en: 'The room’s own machinery failed, so the target was never judged.',
    th: 'เครื่องมือของห้องเองล้มเหลว เป้าหมายจึงไม่เคยถูกตัดสิน',
  },
}

/** The run was cancelled. */
const CANCELLED: ResultVerdict = {
  kind: 'cancelled',
  tone: 'mute',
  label: { en: 'Cancelled', th: 'ถูกยกเลิก' },
  meaning: {
    en: 'The run was cancelled, so nothing was judged.',
    th: 'รอบนี้ถูกยกเลิก จึงไม่มีอะไรถูกตัดสิน',
  },
}

/**
 * An outcome this build does not know.
 *
 * The words claim nothing — neither that the boss is broken nor that the
 * room is fine. This is the row that keeps rule 8 true: a row that somehow
 * held a word nobody here knows must never be shown as a broken boss.
 */
const UNKNOWN: ResultVerdict = {
  kind: 'unknown',
  tone: 'mute',
  label: { en: 'Not a result the room can read', th: 'เป็นผลลัพธ์ที่ห้องนี้อ่านไม่ได้' },
  meaning: {
    en: 'This build does not know this outcome, so it claims nothing about the target.',
    th: 'เวอร์ชันนี้ไม่รู้ผลลัพธ์นี้ จึงไม่ได้อ้างอะไรเกี่ยวกับเป้าหมาย',
  },
}

/**
 * The closed table.
 *
 * A `Map`, not an object: an object would answer `VERDICTS['toString']` with
 * a function, and a function is not a verdict.
 *
 * The keys are the words the records hold. Two of them are the same thing
 * written twice — the run row's `infra_failure` and the report's
 * `infrastructure_failure` — and they answer with the same verdict.
 */
const VERDICTS = new Map<string, ResultVerdict>([
  ['confirmed_failure', CONFIRMED],
  ['passed', CLEAR],
  ['no_finding', CLEAR],
  ['suspected_defect', SUSPECTED],
  ['inconclusive', UNCLEAR],
  ['blocked', REFUSED],
  ['infrastructure_failure', BROKEN],
  ['infra_failure', BROKEN],
  ['cancelled', CANCELLED],
])

/**
 * What a run found, said in the player's words.
 *
 * The one door. It takes the outcome word the records already hold and looks
 * it up — there is no way to hand it a meaning of your own, and nothing here
 * accepts a player's choice.
 *
 * @param outcome The outcome word, as the rows hold it.
 */
export function verdictFor(outcome: string): ResultVerdict {
  return VERDICTS.get(outcome) ?? UNKNOWN
}

/**
 * Every outcome word this build knows, in the PDS's order.
 *
 * The table is closed, and this is what it holds — a test can read it and
 * hold the table to the PDS's four categories.
 */
export const KNOWN_OUTCOMES: readonly string[] = [...VERDICTS.keys()]
