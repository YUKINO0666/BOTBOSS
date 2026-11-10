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
 * The catalogue that holds the private face lives in `fault-grammar.ts`, and
 * the **items** have a private half of their own (M9-T14, D-073 §4, D-100) — the
 * family each item is dropped by. Two guards keep all of it there, and this
 * module is the half that can be **proved**:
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
 * The private modules a client may not import.
 *
 * **The catalogue is not the only private face.** The item catalogue has a
 * private half of its own (M9-T14, D-073 §4) — the family each item is
 * dropped by — and the inventory's rule reads that family, so both are
 * private. The **lint rule** refuses the import in the editor; this scanner
 * is the half that can be **proved** to fail (D-047's method), so it has to
 * know about them too, or a client could carry the family ids away and only
 * the editor would ever say no.
 *
 * The paths are matched **with a boundary**, so a public module whose name
 * starts with a private one (`rogue/level-brief` beside `rogue/level`) is
 * not caught by accident. A guard that fires on the wrong thing is a guard
 * people turn off.
 */
const PRIVATE_MODULES: readonly { path: string; says: string }[] = [
  { path: 'rogue/fault-grammar', says: 'imports the catalogue' },
  { path: 'rogue/level', says: 'imports the level descriptor' },
  { path: 'rogue/item/catalogue', says: 'imports the item catalogue' },
  { path: 'rogue/item/inventory', says: 'imports the inventory rules' },
]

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
  'FAMILY_BY_ITEM',
  'itemForFamily',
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

  for (const privateModule of PRIVATE_MODULES) {
    if (importsPrivateModule(code, privateModule.path)) {
      found.push(privateModule.says)
    }
  }

  for (const name of PRIVATE_FACE_VOCABULARY) {
    if (new RegExp(`\\b${name}\\b`).test(code)) {
      found.push(`names ${name}`)
    }
  }

  return found
}

/**
 * Does this code import a private module?
 *
 * **The boundary matters.** The path must end there — a quote, a slash or a
 * double quote — so `rogue/level-brief` is not caught by `rogue/level`, and
 * the public half of a private module's neighbour stays usable.
 */
function importsPrivateModule(code: string, modulePath: string): boolean {
  const escaped = modulePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(?:from|import|require)\\s*\\(?\\s*['"][^'"]*${escaped}(['"/])`).test(code)
}
