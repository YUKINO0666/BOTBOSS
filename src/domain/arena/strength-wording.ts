/**
 * What a strength means to a player (M10-T5 — GAME.md §7.6 and §8 C).
 *
 * ## The word that said nothing
 *
 * The hunt's cards ended with a word that told the player nothing: **"rule"**
 * or **"value"**, and beside them a review status that read **"verified"** for
 * a finding a person had looked at *and* for a finding the target had proved
 * about itself. A player could not tell from the card whether the boss was
 * broken or whether they had merely found something worth suspecting.
 *
 * The distinction was in the data the whole time. A **rule** is a relation
 * between the target's *own* numbers — the total against the lines above it —
 * so when it fails the target contradicts **itself**. A **value** is something
 * the plan wrote down, so when it fails the target *may* be wrong, or the plan
 * may be, and only a person can say which.
 *
 * So the wording is looked up here, by the strength, and there are two:
 *
 * - a **rule** says the target contradicts itself — the boss is broken, and
 *   the evidence is the target's own.
 * - a **value** says it is still a suspicion — it has to be proved.
 *
 * ## The player cannot choose
 *
 * The strength is a property of the check's **kind**, and the table lives in
 * code (`checkStrength` in `src/domain/verification/checks.ts`) — so a plan
 * cannot promote its own guess into a confirmed bug (D-041, D-045), and a
 * player cannot choose to believe a rule rather than a value. This module adds
 * no door of its own: it takes the strength the code already decided and says
 * what it means.
 *
 * And the table is **closed**. A strength this build does not know gets its
 * own words, and they claim nothing — a label that can lie is worse than no
 * label (rule 8), so a row that somehow held a word nobody here knows must
 * never be shown as a broken boss.
 *
 * Pure: no I/O, no framework, and no free text a caller may write.
 */

/**
 * What the wording is.
 *
 * - `boss` — the target contradicts itself: the boss is broken.
 * - `suspicion` — still a suspicion: it has to be proved.
 * - `unknown` — this build does not know what kind of check this was, and
 *   says so rather than guessing which of the two it is.
 */
export type StrengthWordingKind = 'boss' | 'suspicion' | 'unknown'

/**
 * What the player is told, in the two languages of the room.
 *
 * The English and the Thai carry the same weight — the arena's design system
 * says a pair stands together, and the Thai is not a quieter second line
 * (see `src/app/_components/bilingual.tsx`).
 */
export type StrengthWording = {
  /** The English. */
  en: string
  /** The Thai — the same statement, in the other language of the room. */
  th: string
  /** Which of the three this is. */
  kind: StrengthWordingKind
}

/**
 * A **rule**: the target contradicts itself.
 *
 * Both sides of the comparison are the target's own, so nothing outside the
 * target can make the failure false — which is why a rule's failure is a
 * confirmed failure and a value's is not.
 */
const RULE: StrengthWording = {
  en: 'the target contradicts itself',
  th: 'เป้าหมายขัดแย้งกับตัวเอง',
  kind: 'boss',
}

/**
 * A **value**: still a suspicion.
 *
 * The target differs from something the test wrote down, and the test may be
 * the thing that is wrong — so this is not yet established, and it has to be
 * proved.
 */
const VALUE: StrengthWording = {
  en: 'still a suspicion — it has to be proved',
  th: 'ยังเป็นข้อสงสัย — ต้องพิสูจน์',
  kind: 'suspicion',
}

/**
 * A strength this build does not know.
 *
 * The **label** is still shown by whoever holds it, but these words claim
 * nothing: neither that the boss is broken nor that anything is a suspicion.
 * A strength this build does not know is not a third kind of strength — it is
 * a word this build cannot read.
 */
const UNKNOWN: StrengthWording = {
  en: 'the arena does not know what kind of check this was',
  th: 'สนามไม่รู้ว่านี่เป็นการตรวจแบบไหน',
  kind: 'unknown',
}

/**
 * The closed table.
 *
 * A `Map`, not an object: an object would answer `WORDINGS['toString']` with
 * a function, and a function is not a wording.
 */
const WORDINGS = new Map<string, StrengthWording>([
  ['rule', RULE],
  ['value', VALUE],
])

/**
 * What the player is told about a check of this strength.
 *
 * The one door. It takes the strength the code already decided and looks it
 * up — there is no way to hand it a meaning of your own, and nothing here
 * accepts a player's choice.
 *
 * @param strength The check's strength, as the rows hold it.
 */
export function wordingFor(strength: string): StrengthWording {
  return WORDINGS.get(strength) ?? UNKNOWN
}
