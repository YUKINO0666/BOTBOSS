/**
 * The room's language.
 *
 * ## What this is
 *
 * The room is written in **two languages** ✅ — English and Thai ✅ — and this
 * module says **which one the reader is reading** ✅.
 *
 * ## Why the room shows one language and not two
 *
 * It used to print both, side by side, in a two-column grid ✅ (D-150's
 * *"English primary, Thai paired"* ✅ ✅). Measured on the shipped screens
 * (2026-11-22) that pairing had two costs ✅ ✅:
 *
 * - **It halved the measure** ✅ — DESIGN.md's rule is prose of about **70
 *   characters** ✅, and a pair puts each language in **half** the column ✅,
 *   so every paragraph on the room ran at about **35** ✅ — a wall of narrow
 *   text ✅ ✅.
 * - **It shredded the Thai** ✅ — a pair in a column narrower than about
 *   30rem ✅ (the hunt's five boss cells ✅, the market's probe cards ✅) gave
 *   the Thai **about 45 pixels** ✅, and Thai has no spaces to break at ✅, so
 *   it broke **one word per line** ✅ ✅ — unreadable ✅ ✅.
 *
 * So the room **shows one language at a time** ✅ ✅ — English first ✅ — and
 * the reader **switches** ✅ (PM, 2026-11-22 ✅ ✅). The pairing rule is
 * **not dropped** ✅: every string still carries **both** languages ✅ — the
 * Thai is never missing and never a footnote ✅ — but only one of them is
 * **drawn** ✅ ✅.
 *
 * ## The rule that keeps the Thai first-class
 *
 * The choice of language is **the reader's** ✅ ✅ — it is a cookie ✅, not
 * the deployment's ✅ — so a Thai reader is **one click** from Thai ✅ ✅, and
 * a deployment whose visitors are Thai can make Thai the **default** ✅
 * (the brand's own default ✅ ✅).
 *
 * ## Pure
 *
 * A list of facts and a parser ✅ — no I/O, no framework, no `cookies()` ✅.
 * The **reading** of the cookie lives at the edge ✅ (the layout ✅), and the
 * **writing** of it lives in the button ✅.
 */

/** The room's two languages. */
export type RoomLanguage = 'en' | 'th'

/** Every language the room knows ✅ — the set is **closed** ✅. */
export const ROOM_LANGUAGES: readonly RoomLanguage[] = ['en', 'th']

/** The language the room reads when the reader has not chosen ✅ — English ✅. */
export const DEFAULT_ROOM_LANGUAGE: RoomLanguage = 'en'

/** The cookie that carries the reader's choice ✅ — a **preference** ✅, not a credential ✅. */
export const ROOM_LANGUAGE_COOKIE = 'arena_lang'

/** How long the reader's choice is remembered ✅ — a year ✅. */
export const ROOM_LANGUAGE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

/**
 * The language a cookie value means ✅ — and the **default** when the value is
 * absent or is not one of the room's languages ✅.
 *
 * **Fail closed** ✅ — an unknown value is English ✅, never Thai by accident
 * ✅ and never a value that is drawn ✅.
 */
export function parseRoomLanguage(value: string | undefined | null): RoomLanguage {
  if (value === 'th') return 'th'
  if (value === 'en') return 'en'
  return DEFAULT_ROOM_LANGUAGE
}

/** The language that is not this one ✅ — what the button switches **to** ✅. */
export function otherRoomLanguage(language: RoomLanguage): RoomLanguage {
  return language === 'en' ? 'th' : 'en'
}

/**
 * The button's own words ✅ — looked up here ✅ ✅ so that a sentence in a
 * JSX file is never the only copy of it ✅ (rule 9 ✅).
 */
export const ROOM_LANGUAGE_LABELS: Readonly<Record<RoomLanguage, string>> = {
  en: 'EN',
  th: 'ไทย',
}

/**
 * What the button says it does ✅ — for the reader who cannot see it ✅.
 */
export function roomLanguageSwitchLabel(to: RoomLanguage): string {
  return to === 'th' ? 'อ่านเป็นภาษาไทย' : 'Read in English'
}
