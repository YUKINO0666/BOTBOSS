/**
 * The **private face** — the vocabulary that must never reach the browser.
 *
 * ## What this module is for
 *
 * A boss has two faces (D-072 §5):
 *
 * - the **public** face — the guarantee, the area, the difficulty, the name —
 *   is what a player may see and what a model's prompt may hold;
 * - the **private** face — the symptom and the family's id — is the answer to
 *   "which fault is this?", and it stays on the server.
 *
 * The catalogue that holds the private face lives in `fault-grammar.ts`. Two
 * guards keep it there, and this module is the half that can be **proved**:
 *
 * 1. **The lint rule** (`eslint.config.mjs`, `NO_ROGUE_PRIVATE_IN_UI`) refuses
 *    an *import* of the catalogue from `src/app/**`, in the editor, before the
 *    file is saved.
 * 2. **The scanner below** refuses a *mention* of the private vocabulary in a
 *    client component — a name copied into a file without an import, a
 *    symptom serialised into a prop, an id typed into a string.
 *
 * The second guard is here as a **pure function** on purpose. A guard written
 * inline in a test cannot be shown to fail: breaking it only weakens the
 * test, and the test still passes. A guard that is a function in the source
 * can be broken on purpose, and the test that uses it can go red — which is
 * what rule 9 (D-047's method) asks for.
 *
 * ## Why comments are stripped first
 *
 * These files explain *why* the private face must stay server-side, and a
 * scanner that matched its own rationale would fire on the explanation. A
 * guard nobody will keep is a guard that will be turned off, so the scanner
 * reads **code**, not prose.
 */

/**
 * The private names.
 *
 * A client may not speak any of them. The list is the vocabulary of the
 * catalogue's private side and of the **level descriptor** that holds the
 * boss, and it is written down here — once — so the test and the rule that
 * guard it cannot drift apart.
 *
 * The list holds names that *identify the private face*. A name a client may
 * legitimately use is not here: `publicLevel` is the name a client would give
 * the public level it received, and the **builder** of that view is kept out
 * by the lint rule (which refuses the import) rather than by this list.
 */
export const PRIVATE_FACE_VOCABULARY = [
  'symptomEn',
  'symptomTh',
  'familyId',
  'FAULT_FAMILIES',
  'faultFamily',
  'FaultFamily',
  'FaultInstance',
  'parseFaultInstance',
  'enumerateFaultInstances',
  'publicBrief',
  'notOfferedBecause',
  'LevelSchema',
  'parseLevel',
] as const

/**
 * Strip the comments from a source file.
 *
 * `//` keeps the character before it when it is part of a URL (`http://…`),
 * and block comments go first so a `//` inside one does not confuse the
 * line matcher.
 */
export function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

/**
 * The private face a source file speaks of, if any.
 *
 * The answer is a list of **sentences** rather than a boolean, so a guard
 * that fires can say *what* it found. An empty list means the source is
 * clean.
 */
export function findPrivateFace(source: string): string[] {
  const code = stripComments(source)
  const found: string[] = []

  if (/from\s+['"][^'"]*rogue\/fault-grammar['"]/.test(code)) {
    found.push('imports the catalogue')
  }

  for (const name of PRIVATE_FACE_VOCABULARY) {
    if (new RegExp(`\\b${name}\\b`).test(code)) {
      found.push(`names ${name}`)
    }
  }

  return found
}
