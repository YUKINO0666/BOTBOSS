/**
 * What the door says when somebody has forgotten their password (M8-T1, D-071).
 *
 * ## Why a room with a password needs a way back — and this one does not have one
 *
 * The arena is now open to the internet (D-071), and a person in it has a
 * **password**. A password needs a way back, or forgetting it is a dead end.
 *
 * The arena has **no reset path**, and that is a fact rather than an oversight:
 *
 * - there is **no reset link** — nothing was ever mailed, and the arena sends
 *   no mail at all;
 * - there is **no administrator's page** — the room's operator has no tool that
 *   could set somebody else's password;
 * - there is **no copy of the password to check against** — it is only ever
 *   stored as a `scrypt` hash (`src/domain/people/account.ts`), and a hash
 *   cannot be turned back into the password.
 *
 * So the honest thing the page can say is that **there is no recovery here**.
 * D-071 asks for that answer to be *honest rather than a dead end*, and a dead
 * end is a link that goes nowhere: saying plainly that the room does not
 * recover passwords is not a dead end, it is the truth, and it tells the reader
 * what to do instead — ask whoever runs the room.
 *
 * ## Why the wording lives here and not in the page
 *
 * Two reasons, and the second is the project's own:
 *
 * 1. **One sentence in one place.** A page that says one thing and a module
 *    that says another is how a product starts lying — and this project's whole
 *    rule about the report is that every sentence is looked up by a word the
 *    records hold.
 * 2. **It can be proved.** A unit test can fail when this wording changes or
 *    disappears. A sentence buried in a JSX file cannot — and a sentence that
 *    cannot fail is not a check (rule 9).
 */

/**
 * The modes the door can be in.
 *
 * The same three the sign-in page knows: the machine's own operator, the open
 * room, and a room that has no key and therefore no door at all.
 */
export type DoorMode = 'local' | 'room' | 'unconfigured'

/** What the door says about a forgotten password. */
export type ForgottenPasswordAdvice = {
  /** The English sentence. */
  readonly english: string
  /** The same thing in Thai — the page shows both, and one alone would leave
   * half the room's readers without an answer. */
  readonly thai: string
}

/**
 * What the door says about a forgotten password — or `null`, when there is
 * nothing to say.
 *
 * **`null` means the door cannot open at all.** An unconfigured room has no
 * session key, so nobody can be signed in and nobody has a password to
 * forget; the page says *that* instead, and saying both would be noise.
 */
export function forgottenPasswordAdvice(mode: DoorMode): ForgottenPasswordAdvice | null {
  if (mode === 'unconfigured') return null

  if (mode === 'room') {
    return {
      english:
        'If you have forgotten your password, there is no way to recover it here: ' +
        'this room keeps no copy of it and has no reset link. Ask whoever runs the room.',
      thai:
        'ถ้าลืมรหัสผ่าน — ที่นี่ไม่มีทางกู้คืน ' +
        'เพราะห้องนี้ไม่ได้เก็บสำเนาไว้และไม่มีลิงก์ตั้งรหัสใหม่ ' +
        'คำตอบที่ซื่อสัตย์คือ ถามผู้ที่ดูแลห้อง',
    }
  }

  return {
    english:
      'If you have forgotten the password for your own account here, there is no way to recover it: ' +
      'this machine keeps no copy of it and has no reset link. ' +
      'You can still use the arena as its local operator.',
    thai:
      'ถ้าลืมรหัสผ่านของบัญชีของคุณเอง — ที่นี่ไม่มีทางกู้คืน ' +
      'เพราะเครื่องนี้ไม่ได้เก็บสำเนาไว้และไม่มีลิงก์ตั้งรหัสใหม่ ' +
      'คุณยังใช้สนามในฐานะผู้ปฏิบัติการของเครื่องนี้ได้ตามปกติ',
  }
}
