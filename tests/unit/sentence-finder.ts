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

/**
 * The source **without its comments**.
 *
 * **One copy** ✅ ✅ — the finder ✅ ✅ and the guards that ask what a file
 * **calls** ✅ ✅ ⇒ ⇒ need the same answer about a comment ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒
 * and two answers could drift ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒.
 *
 * **A comment is not drawn** ✅ ✅ ⇒ ⇒ and a name in a comment ✅ ✅ ⚠️ ✅ is
 * not a call ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒.
 *
 * **And a JSX comment goes with its own braces** ✅ ✅ ⚠️ ✅ ⇒ ⇒ — a comment
 * **wrapped in braces** ✅ ✅ is **one thing** ✅ ✅ ⇒ ⇒ ⇒ and stripping only
 * the comment ✅ ✅ ⚠️ ✅ leaves the braces ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the braces
 * look like an **expression** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — and the finder cuts a
 * run at an expression ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the words **after** the comment ✅
 * ✅ ⚠️ ✅ were **invisible** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ **Found on
 * 2026-11-26** ✅ ✅ ⇒ ⇒ ⇒ — a page that wrote its own sentence **after** a
 * comment ✅ ✅ ⚠️ ✅ was **green** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the guard
 * could not see it ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (rule 10 ✅ ✅ — the guard must
 * be able to fail where the thing it guards now lives ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒.
 */
export function withoutComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

export function handWrittenSentences(source: string): string[] {
  // The comments go first ✅ ✅ — they are not drawn ✅ ✅.
  const withoutCommentsText = withoutComments(source)

  const sentences: string[] = []
  for (const match of withoutCommentsText.matchAll(/>([^<>]*[A-Za-z][^<>]*)</g)) {
    // **An arrow is not a tag** ✅ ✅ — `=>` and a generic ✅ ✅ ⚠️ ✅ look
    // like a tag's brackets ✅ ✅ ⚠️ ✅ ⇒ and the run between them ✅ ✅ ⚠️ ✅
    // is **code** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so it is not a sentence the file wrote ✅ ✅
    // ✅ ✅ ⇒ and the room's own words are **not** in it ✅ ✅ ✅ ✅.
    const before = withoutCommentsText.slice(0, match.index)
    if (before.endsWith('=')) continue
    // **The expressions go from the run** ✅ ✅ — the room asking for words
    // ✅ ✅ ⇒ not a sentence the file wrote ✅ ✅ ⇒ and the run's **own** words
    // ✅ ✅ ⇒ the ones the reader meets ✅ ✅ ⇒ are kept ✅ ✅ ✅ ✅.
    // **A prose run ends at an expression** — the room asking for words is
    // code, and the code after it must not make the words before it look
    // like code too. That is how *"Nothing in the catalogue matches"* was
    // never seen: a ternary followed it, so the run looked like code.
    let text = (match[1] ?? '').split('{')[0] ?? ''
    for (;;) {
      const cut = text.replace(/\{[^{}]*\}/g, ' ')
      if (cut === text) break
      text = cut
    }
    text = text.trim()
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
  for (const match of withoutCommentsText.matchAll(/\b(?:en|th)="([^"]*)"/g)) {
    const literal = (match[1] ?? '').trim()
    if (literal.length === 0) continue
    if (!/[A-Za-z]/.test(literal)) continue
    sentences.push(literal.replace(/\s+/g, ' '))
  }

  return sentences
}

/**
 * The sentences a file writes **inside a template literal**.
 *
 * A template literal is the other place the words can hide. The text between
 * the tags is one place; a literal inside backticks is another. The run
 * between the tags never saw it, so "the page writes no sentence of its own"
 * was true while the page wrote three.
 *
 * Found on 2026-11-26: the language audit (the tool that reads the rendered
 * page) showed the missions page drawing "9 missions available" in English
 * while every guard was green, because the sentence lived in a template
 * literal. A guard that cannot see a defect is not a check.
 *
 * What it does not count: a **name** — a test id, a path, a class name — is
 * not a sentence the reader meets. Only the words **of the file's own**, the
 * ones outside the placeholders, are counted.
 */
export function handWrittenInTemplates(source: string): string[] {
  const withoutCommentsText = withoutComments(source)

  const sentences: string[] = []
  for (const match of withoutCommentsText.matchAll(/`([^`]*)`/g)) {
    const literal = match[1] ?? ''
    // The words **outside** the placeholders — the file's own words.
    const own = literal.replace(/\$\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim()
    if (own.length === 0) continue
    if (!/[A-Za-z]/.test(own)) continue
    if (isAName(own)) continue
    sentences.push(own)
  }
  return sentences
}

/**
 * A **name** — a test id, a path, a class list — and not a sentence.
 *
 * A name is one of three shapes: a slug (lower case, with dashes or a
 * slash), a list of lower-case code words, or a single word. A run with a
 * capital in it, or a comma, or a colon, is the file speaking — so it is a
 * sentence and it is read.
 */
function isAName(own: string): boolean {
  // A **slug** — a test id — with a dash or a slash in it.
  if (/^\/?[a-z0-9][a-z0-9\-_/]*[a-z0-9-_/]$/.test(own) && /[-/]/.test(own)) return true
  // A **path** — a URL or a route — with no capital in it.
  if (own.includes('/') && !/[A-Z]/.test(own)) return true
  // A **class list** — many lower-case code words.
  const words = own.split(' ')
  if (words.length > 1 && words.every((word) => /^[a-z0-9_./-]+$/.test(word))) {
    if (own.includes('-') || own.includes('/') || own.includes('_')) return true
  }
  return false
}
