/**
 * The words a sentence is made of — and the one question they answer.
 *
 * ## What this module is for
 *
 * A boss has **two faces** (D-072 §5): the **guarantee** (public — what a correct
 * shop keeps) and the **symptom** (private — what the broken shop does). The
 * guarantee may talk about the correct behaviour as much as it likes; the
 * symptom may not leave the server.
 *
 * And the level's **objective** — the sentence the player is set — has to be
 * written as a guarantee, so it may not spend the symptom's words either. The
 * rule is a **word-level difference**:
 *
 * - the symptom's **content** words (the ones that carry meaning), less
 * - the words the project **already says in public** — its promise, and the
 *   names of the things it has.
 *
 * The second list is the *public* text, and it is public for a reason: a
 * player can already read it on the page, so a word in it tells a reader
 * nothing. A word that is **only** in the symptom is the diagnosis: it is the
 * difference between the correct behaviour and the broken one, and a text
 * that spends it is telling the reader what is broken.
 *
 * So a guarantee that says *"the total equals subtotal, minus discount, plus
 * shipping, plus VAT"* may talk about totals and shipping, and the symptom's
 * own words — *"line"*, *"displayed"*, *"ignores"* — are the **diagnosis**: a
 * text that uses them is telling the player what is broken.
 *
 * A comparison of whole strings would not do. A text that uses the symptom's
 * own words in another order is still the diagnosis, and it would pass.
 *
 * ## What this rule does **not** catch, stated plainly
 *
 * It catches a text that spends the symptom's **own** words. It does **not**
 * catch a paraphrase in entirely different words — "the total leaves out the
 * postage" for a symptom that says "the total ignores it" uses none of the
 * symptom's words, and no word-level rule can tell them apart without a
 * thesaurus the project does not have.
 *
 * That limit is why the real protection is **structural**: the level's author
 * is shown the **guarantee** and never the symptom (D-072 §5), so the symptom
 * has no way to reach the objective in the first place. This rule is the
 * second layer, and it is the layer that catches an author who copied the
 * symptom anyway.
 *
 * ## The Thai side, and its limit
 *
 * Thai is written without spaces, so a word-level difference cannot be computed
 * for it. The Thai text is therefore held to the **containment** rule — a text
 * may not contain the symptom's Thai sentence — which is a **weaker** rule than
 * the English one. It is written down here rather than papered over, and the
 * limitation is real: an objective in Thai that paraphrases the symptom would
 * not be caught by this module.
 *
 * The module is **pure**: no catalogue, no I/O, no framework.
 */

/**
 * The function words — the ones that carry no meaning.
 *
 * Without them every pair of English sentences would look alike: the symptom
 * "the total ignores it" and the guarantee "the total equals the amount owed"
 * share "the" and "total", and only the words that carry the difference are
 * worth comparing.
 *
 * The list is **measured, not guessed**: a word belongs here when it carries no
 * meaning, and the price of a wrong entry is measured too. "about" was added
 * because three of the catalogue's symptoms say "about" — a preposition that
 * says nothing about what is broken — and without it an innocent objective
 * ("the desk must warn about a day it cannot take") was refused for naming a
 * preposition. It was measured against the four answer keys first: no entry's
 * diagnosis became empty, so no guard lost the ability to fail.
 */
export const STOP_WORDS: ReadonlySet<string> = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'and', 'or', 'of', 'to',
  'for', 'by', 'with', 'as', 'at', 'in', 'on', 'that', 'it', 'its', 'this', 'these', 'those',
  'they', 'them', 'their', 'so', 'but', 'if', 'then', 'than', 'when', 'from', 'into', 'out',
  'up', 'down', 'over', 'under', 'about', 'not', 'no', 'nor', 'do', 'does', 'did', 'has', 'have',
  'had', 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'i', 'you',
  'he', 'she', 'we', 'me', 'him', 'her', 'us', 'who', 'whom', 'whose', 'which', 'what', 'how',
  'why', 'where', 'there', 'here', 'also', 'just', 'very', 'too', 'once', 'again',
])

/**
 * The words of a Latin-script text, lowercased.
 *
 * The split is on everything that is not a letter or a digit, so punctuation
 * and **Thai text** fall away: a Thai sentence has no Latin words to compare,
 * which is why the Thai side is held to the containment rule instead.
 *
 * A **possessive** is folded into the word it belongs to: "the desk's limit"
 * is the same word as "the desk limit", and without the folding the
 * apostrophe would leave a stray "s" behind — a one-letter token that is not
 * a word, that no fault is ever diagnosed by, and that would make every
 * possessive in a sentence read as a word of the diagnosis. The same word in
 * the two sentences has to be the same word in both, or the comparison is
 * about the spelling rather than about the meaning.
 */
export function latinTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/['’]s\b/g, '')
      .replace(/['’]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 0),
  )
}

/**
 * The words that are **only** in the symptom.
 *
 * The second argument is the text that **already says it in public** — the
 * promise the project makes, and the words the project already uses for the
 * things it has. What may not be diagnosed is a word the symptom uses and
 * that public text does not, because that word is the difference between the
 * correct behaviour and the broken one.
 */
export function diagnosticTokens(symptom: string, publicText: string): Set<string> {
  const allowed = latinTokens(publicText)
  const words = [...latinTokens(symptom)].filter(
    (token) => !STOP_WORDS.has(token) && !allowed.has(token),
  )
  return new Set(words)
}

/**
 * The diagnostic word a text uses, or `null` when it uses none.
 *
 * The word is returned rather than a boolean because a refusal that names the
 * word can be acted on: the author is told *which* word gave the game away.
 */
export function diagnosticWordIn(text: string, diagnostic: ReadonlySet<string>): string | null {
  if (diagnostic.size === 0) return null

  const words = latinTokens(text)
  for (const word of words) {
    if (diagnostic.has(word)) return word
  }
  return null
}

/**
 * Whether a text **contains** a sentence, whatever the spacing.
 *
 * This is the Thai side's rule: the sentence is compared as a whole, because
 * Thai is written without spaces and a word-level difference cannot be
 * computed for it.
 */
export function containsSentence(text: string, sentence: string): boolean {
  const normalise = (value: string): string =>
    value
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  const wanted = normalise(sentence)
  if (wanted.length === 0) return false
  return normalise(text).includes(wanted)
}
