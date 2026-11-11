import { FAULT_FAMILIES, diagnosisWords, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { containsSentence, latinTokens } from '@/domain/rogue/wording'

/**
 * The **prompt guard** — the check that a prompt does not carry the answer
 * (M9-T8).
 *
 * ## What the guard is for
 *
 * A boss has **two faces** (D-072 §5): the **guarantee** is public and is
 * what a model's prompt may hold, and the **symptom** — what the broken app
 * actually does — is private and stays on the server. A model shown the
 * symptom is not looking for anything: it is reading the answer back.
 *
 * So the prompt is checked, and the check lives **in the source** rather than
 * in a test. A guard written inline in a test cannot be shown to fail:
 * breaking it only weakens the test, and the test still passes. A guard that
 * is a function in the source can be broken on purpose, and the test that
 * uses it can go red — which is what rule 9 (D-047's method) asks for. The
 * house precedent is `src/domain/rogue/private-face.ts`.
 *
 * ## The four things it looks for
 *
 * 1. **A family's id.** The id *is* the answer in words (`cart-total-omits-
 *    shipping`), so it may never reach a prompt.
 * 2. **A symptom.** The English sentence and the Thai one, in any spacing.
 * 3. **A scenario's note.** The note says what the scenario *does*; the id
 *    beside it says only *which* scenario. The note is the half of the
 *    answer a player is not given (D-072 §5), so it stays out too.
 * 4. **A diagnostic word.** The words the symptom uses and the project does
 *    not say in public — the vocabulary of the diagnosis
 *    (`diagnosisWords` in `fault-grammar.ts`). This one is checked **per
 *    block**: a block is the part of the prompt that is about one family, and
 *    it is held to that family's own diagnostic words.
 *
 * ## Why the fourth check is per block, and not over the whole prompt
 *
 * The guarantee is public and it is shown, and a guarantee may hold a word
 * that is another family's diagnostic word: the shop's guarantee says
 * "plus", and "plus" is a word the VAT fault's symptom uses and its own
 * guarantee does not. A whole-prompt check would fire on that — and the
 * guarantee is exactly what the prompt is *supposed* to carry.
 *
 * So the rule is: a block may not use **its own** family's diagnostic words.
 * Another family's guarantee is another family's business, and the level's own
 * check (`parseLevel`) holds the objective to the family it actually hides.
 *
 * ## And why a block is held by its **own** words, and not by the whole text
 *
 * The prompt says some words about **every** boss alike — "name:", "area:",
 * "scenarios:", and the labels of the whole prompt. Those are the arena's own
 * boilerplate: they are said about every boss, so they **identify nobody**,
 * and a word among them is no more a hint about one fault than about another.
 * Measured over the whole catalogue, those shared labels do carry words that
 * are one family's diagnosis — "same", "keep", "name", "one" — and a check
 * that fired on them would refuse every prompt of every app.
 *
 * What identifies a family is **its own words**: its code, its name, its
 * area, its difficulty, its promise and its scenario names and the pages
 * those scenarios walk. So the block is checked on exactly that, and the
 * labels are left out of the comparison rather than the family.
 *
 * The labels are not simply dropped, though: they are the arena's own words,
 * and the arena states them once, in `src/llm/level-prompt.ts`, where the
 * block is built. The block's **values** and its **labels** come from the same
 * place, so a value cannot slip past the check by being moved into the frame.
 */

/** One block of the prompt: the part that is about one family. */
export type PromptFamilyBlock = {
  /** The family the block is about. */
  readonly family: FaultFamily
  /**
   * The family's **own** words — everything the prompt says about this family,
   * without the arena's labels.
   */
  readonly own: string
}

/** Something private that reached the prompt. */
export type PromptLeak = {
  /** Which family it belongs to. */
  readonly family: string
  /** What was found, in words. */
  readonly what: string
}

/**
 * Normalise a text so a comparison is about the words and not the spacing.
 */
function normalise(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * The diagnostic words a text uses.
 *
 * The diagnosis itself is `diagnosisWords` in `fault-grammar.ts` — one
 * definition, so the level's own objective rule and this guard cannot drift
 * apart.
 */
export function diagnosticWordsIn(text: string, family: FaultFamily): string[] {
  const diagnostic = diagnosisWords(family)
  const found: string[] = []
  for (const word of latinTokens(text)) {
    if (diagnostic.has(word) && !found.includes(word)) {
      found.push(word)
    }
  }
  return found
}

/**
 * Every private thing that reached the prompt.
 *
 * An empty list means the prompt is safe to send. The leaks are **sentences**
 * rather than booleans, so a guard that fires can say *what* it found.
 */
export function findPromptLeaks(
  prompt: string,
  blocks: readonly PromptFamilyBlock[],
): PromptLeak[] {
  const found: PromptLeak[] = []
  const text = normalise(prompt)

  // 1. **A family's id.** The id is a slug; a prompt that names it has the
  //    same words spelled with spaces, so both are looked for.
  for (const family of FAULT_FAMILIES) {
    const id = family.id.toLowerCase()
    if (text.includes(id) || text.includes(id.replace(/-/g, ' '))) {
      found.push({ family: family.code, what: `names the family "${family.id}"` })
    }
  }

  // 2. **A symptom**, and 3. **a scenario's note** — the two private texts.
  for (const family of FAULT_FAMILIES) {
    if (containsSentence(prompt, family.symptomEn)) {
      found.push({ family: family.code, what: 'carries the symptom' })
    }
    if (containsSentence(prompt, family.symptomTh)) {
      found.push({ family: family.code, what: 'carries the symptom in Thai' })
    }

    for (const variant of family.variants) {
      if (containsSentence(prompt, variant.note)) {
        found.push({ family: family.code, what: `carries the note of "${variant.id}"` })
      }
      if (containsSentence(prompt, variant.noteTh)) {
        found.push({ family: family.code, what: `carries the note of "${variant.id}" in Thai` })
      }
    }
  }

  // 4. **A diagnostic word**, per block: a block may not use its own family's.
  for (const block of blocks) {
    for (const word of diagnosticWordsIn(block.own, block.family)) {
      found.push({
        family: block.family.code,
        what: `uses "${word}", which is the word the symptom uses and the project does not say in public`,
      })
    }
  }

  return found
}
