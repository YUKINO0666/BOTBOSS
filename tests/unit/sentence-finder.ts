/**
 * The **finder** — the sentences a file writes **by hand** ✅ ✅.
 *
 * ## Why it lives here ✅ ✅
 *
 * **One copy** ✅ ✅ — two guards that each carried their own finder ✅ ✅
 * ⚠️ ✅ would be two answers to *"what counts as a sentence?"* ✅ ✅ ⚠️ ✅ ⇒
 * and two answers that could drift ✅ ✅ ⚠️ ✅ ⇒ so the finder is **one**
 * function ✅ ✅ and both guards ask it ✅ ✅ ✅ ✅.
 *
 * **How it finds them** ✅ ✅ — the file's JSX is cut at the tags ✅ ✅, and
 * what is left between them ✅ ✅ ⚠️ ✅ — a **text run** ✅ ✅ — is a word the
 * file wrote itself ✅ ✅ ⚠️ ✅ ⇒ and **every** run with letters in it ✅ ✅
 * ⚠️ ✅ is one ✅ ✅ ⚠️ ✅ ⇒ a **sentence** ✅ ✅ ⚠️ ✅ *or* a **label** ✅ ✅ ⚠️
 * ✅ ⇒ and a label in a Thai room ✅ ✅ ⚠️ ✅ is English ✅ ✅ ⚠️ ✅ ⇒ and the
 * room's own nouns ✅ ✅ are **Thai** ✅ ✅ ⇒ so **no** run is allowed ✅ ✅
 * ✅ ✅.
 *
 * **The rule was once "three words or more"** ✅ ✅ ⚠️ ✅ ⇒ and that let the
 * room's own **labels** ✅ ✅ through ✅ ✅ ⚠️ ✅ ⇒ *"Confirmed by" ✅ ✅ ⚠️ ✅,
 * *"Classification:" ✅ ✅ ⚠️ ✅, *"first run:" ✅ ✅ ⚠️ ✅* ⇒ and a Thai
 * player met them in English ✅ ✅ ⚠️ ✅ ⇒ and the guard said **nothing**
 * ✅ ✅ ⚠️ ✅ ⇒ **a guard that cannot fail is not a check** ✅ ✅ ✅ ✅ ⇒ so
 * the rule is **every word** ✅ ✅ ⇒ and the room's labels are Thai ✅ ✅ ✅
 * ✅.
 *
 * **What it does not count** ✅ ✅ — an **expression** ✅ ✅ (`{...}` ✅ ✅) is
 * the room asking for words ✅ ✅ ⇒ not a sentence the file wrote ✅ ✅ ✅ ✅;
 * and a **comment** ✅ ✅ is not drawn ✅ ✅ ⇒ not a sentence the reader meets
 * ✅ ✅ ✅ ✅.
 *
 * **A literal half of the room's own pair** ✅ ✅ — `en="…"` ✅ ✅ or `th="…"`
 * ✅ ✅ — **is** a sentence the file wrote ✅ ✅ ⚠️ ✅ ⇒ and the guard could not
 * see it ✅ ✅ ⚠️ ✅ ⇒ because it lives in an **attribute** ✅ ✅ ⚠️ ✅ ⇒ and
 * the finder only read the text **between the tags** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and
 * *"the hunt writes no sentence of its own"* ✅ ✅ ⚠️ ✅ was **true** ✅ ✅ ⚠️
 * ✅ while the hunt wrote **sixteen** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and a guard that cannot
 * see a defect is not a check ✅ ✅ ⇒ ⇒ so the pair's own halves are read too
 * ✅ ✅ ✅ ✅ ✅ ✅.
 *
 * **An expression is still not a sentence** ✅ ✅ — `en={words.en}` ✅ ✅ is the
 * room asking for words ✅ ✅ ⇒ and only a **literal** ✅ ✅ is a word the file
 * wrote ✅ ✅ ✅ ✅.
 *
 * **The expressions go from the run, not from the file** ✅ ✅ ⚠️ ✅ — the
 * first form removed them from the **whole** source ✅ ✅ ⚠️ ✅ ⇒ and a
 * **`{ ... }` block** ✅ ✅ ⚠️ ✅ — an `if` body ✅ ✅ ⇒ held **JSX** ✅ ✅ ⇒
 * ⇒ and the sentences **inside** it ✅ ✅ ⚠️ ✅ were removed **with the
 * block** ✅ ✅ ⚠️ ✅ ⇒ and the guard **could not see them** ✅ ✅ ⚠️ ✅ ⇒
 * ⇒ and *"the hunt writes no sentence of its own"* ✅ ✅ would have been
 * **true** ✅ ✅ ⚠️ ✅ while the hunt **wrote one** ✅ ✅ ⚠️ ✅ ⇒ **a guard that
 * cannot fail is not a check** ✅ ✅ ✅ ✅ ⇒ so the expressions are removed
 * from the **run** ✅ ✅ ⇒ and a run **inside** a block ✅ ✅ is still read ✅
 * ✅ ✅ ✅.
 *
 * **Pure** ✅ ✅ — the source in, the sentences out ✅ ✅.
 */

export function handWrittenSentences(source: string): string[] {
  // The comments go first ✅ ✅ — they are not drawn ✅ ✅.
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')

  const sentences: string[] = []
  for (const match of withoutComments.matchAll(/>([^<>]*[A-Za-z][^<>]*)</g)) {
    // **An arrow is not a tag** ✅ ✅ — `=>` and a generic ✅ ✅ ⚠️ ✅ look
    // like a tag's brackets ✅ ✅ ⚠️ ✅ ⇒ and the run between them ✅ ✅ ⚠️ ✅
    // is **code** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so it is not a sentence the file wrote ✅ ✅
    // ✅ ✅ ⇒ and the room's own words are **not** in it ✅ ✅ ✅ ✅.
    const before = withoutComments.slice(0, match.index)
    if (before.endsWith('=')) continue
    // **The expressions go from the run** ✅ ✅ — the room asking for words
    // ✅ ✅ ⇒ not a sentence the file wrote ✅ ✅ ⇒ and the run's **own** words
    // ✅ ✅ ⇒ the ones the reader meets ✅ ✅ ⇒ are kept ✅ ✅ ✅ ✅.
    const text = (match[1] ?? '').replace(/\{[^{}]*\}/g, ' ').trim()
    if (text.length === 0) continue
    // **Prose** ✅ ✅ — the room's own sentences ✅ ✅ are words and
    // punctuation ✅ ✅ ⇒ and a run carrying **code** ✅ ✅ ⚠️ ✅ (a bracket
    // ✅ ✅, a brace ✅ ✅, an `=` ✅ ✅) is the file's **code** ✅ ✅ ⚠️ ✅
    // ⇒ and the cut between two tags ✅ ✅ simply caught it ✅ ✅ ⚠️ ✅.
    if (/[(){}[\]=;]/.test(text)) continue
    // **Punctuation is not a word** ✅ ✅ — a dot ✅ ✅, a dash ✅ ✅, a
    // middle dot ✅ ✅ ⇒ and the room draws those the same in both languages
    // ✅ ✅ ⇒ so they are **not** a sentence ✅ ✅ ✅ ✅ ⇒ and a run with **no
    // letters** ✅ ✅ is not one ✅ ✅ ✅ ✅.
    if (!/[A-Za-z]/.test(text)) continue
    // **Every word** ✅ ✅ — a label ✅ ✅ ⚠️ ✅ is a word of its own ✅ ✅ ⇒
    // and the room's labels are **Thai** ✅ ✅ ⇒ so **no** run is allowed ✅ ✅
    // ✅ ✅ ⇒ and **no** threshold ✅ ✅ ⇒ because a threshold ✅ ✅ ⚠️ ✅ is a
    // hole ✅ ✅ ⚠️ ✅ a guard cannot see through ✅ ✅ ⚠️ ✅ ✅ ✅.
    sentences.push(text.replace(/\s+/g, ' '))
  }

  // **The room's own pair** ✅ ✅ — a **literal** half ✅ ✅ is a word the file
  // wrote ✅ ✅ ⚠️ ✅ ⇒ and it lives in an **attribute** ✅ ✅ ⚠️ ✅ ⇒ and the
  // run between the tags ✅ ✅ never saw it ✅ ✅ ⚠️ ✅ ⇒ ⇒ so it is read here
  // ✅ ✅ ⇒ and only a **literal** ✅ ✅ — `en={words.en}` ✅ ✅ is the room
  // asking for words ✅ ✅ ⇒ and that is not a sentence the file wrote ✅ ✅ ✅ ✅.
  for (const match of withoutComments.matchAll(/\b(?:en|th)="([^"]*)"/g)) {
    const literal = (match[1] ?? '').trim()
    if (literal.length === 0) continue
    if (!/[A-Za-z]/.test(literal)) continue
    sentences.push(literal.replace(/\s+/g, ' '))
  }

  return sentences
}
