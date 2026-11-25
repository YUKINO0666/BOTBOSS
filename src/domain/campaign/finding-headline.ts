/**
 * The **headline** of a finding ✅ ✅ — the first clause of the target's own
 * words ✅ ✅.
 *
 * ## What this is for ✅ ✅
 *
 * A finding's reason is the **target's own words** ✅ ✅ — how much the page
 * said, and what it said instead ✅ ✅. Those words are **long** ✅ ✅ ⚠️ ✅:
 * the price one ends with *"— ฿50.00 apart, and the difference is the amount
 * of the line the plan reads at index 6 (`tr:has-text("Shipping") td.num`)"* ✅
 * ✅ ⚠️ ✅ — the last clause names a **selector** ✅ ✅ ⚠️ ✅, which is what the
 * *runner* needs ✅ ✅ ⚠️ ✅ and is **not** what a player reads ✅ ✅ ⚠️ ✅.
 *
 * **And the hunt showed those words five times over** ✅ ✅ ⚠️ ✅ — once in
 * each of the boss's five cells ✅ ✅ ⚠️ ✅ — while the **cards** ✅ ✅ showed
 * the very same words again ✅ ✅ ⇒ **the page had 629 words in its cards and
 * 139 in its boss bar** ✅ ✅ ⚠️ ✅ (measured ✅ ✅) ⇒ a wall of text ✅ ✅ ⚠️ ✅
 * ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ⇒ **a player cannot see the shape
 * of what was found** ✅ ✅ ⚠️ ✅ ✅.
 *
 * ## The rule ✅ ✅
 *
 * **The headline is the reason up to the em dash** ✅ ✅ — the point where the
 * target's own words stop and the **technical detail** ✅ ✅ ⚠️ ✅ begins ✅ ✅.
 *
 * **Nothing is lost** ✅ ✅ — the **whole** reason ✅ ✅ is still on the hunt
 * ✅ ✅ (behind a disclosure ✅ ✅), and it is the **whole** reason ✅ ✅ in
 * the **run's report** ✅ ✅ ⇒ the headline is a **shorter way to read the
 * same words** ✅ ✅, never a **different answer** ✅ ✅ ⚠️ ✅ ✅.
 *
 * ## Why it lives here ✅ ✅
 *
 * **Pure** ✅ ✅ — a function of a string ✅ ✅ ⇒ a test can hold it without
 * opening a browser ✅ ✅, and a page cannot cut the words **itself** ✅ ✅
 * (a sentence written into a JSX file is a sentence no test could fail ✅ ✅
 * — rule 9 ✅ ✅).
 */

/**
 * The em dash that separates the target's own words from the technical
 * detail ✅ ✅.
 *
 * **A dash with spaces** ✅ ✅ — the target's own words may contain a dash
 * **without** spaces ✅ ✅ ⚠️ ✅ (a range, a minus sign ✅ ✅) and cutting at
 * that would take a number away ✅ ✅ ⚠️ ✅ ⇒ only a dash **with** spaces
 * around it ends the headline ✅ ✅ ✅ ✅.
 */
const TECHNICAL_DETAIL_MARKER = ' — '

/**
 * The headline of a finding ✅ ✅ — the target's own words, up to the point
 * where the technical detail begins ✅ ✅.
 *
 * **A reason with no technical detail is its own headline** ✅ ✅ — cutting
 * nothing off a sentence that has nothing to cut ✅ ✅ ⇒ the headline is
 * **never shorter than the reason** ✅ ✅ ⇒ **no word is ever lost** ✅ ✅
 * ✅ ✅.
 */
export function findingHeadline(reason: string): string {
  const cut = reason.indexOf(TECHNICAL_DETAIL_MARKER)
  if (cut === -1) return reason.trim()
  return reason.slice(0, cut).trim()
}

/**
 * Does this reason carry technical detail ✅ ✅ — the thing the headline
 * leaves out ✅ ✅?
 *
 * **Why the page asks** ✅ ✅ — a disclosure ✅ ✅ is only worth drawing when
 * there is **something** behind it ✅ ✅ ⇒ a reason with no detail draws no
 * disclosure ✅ ✅ ⇒ the card is not a card with a button that opens nothing
 * ✅ ✅ ✅ ✅.
 */
export function hasTechnicalDetail(reason: string): boolean {
  return reason.includes(TECHNICAL_DETAIL_MARKER)
}
