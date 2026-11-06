/**
 * The import extractors (E3-T3b).
 *
 * > the **blast radius** of the change, computed by pure code from the
 * > changed files' own imports
 *
 * **Two languages, two extractors** (D-067 §6.2 — the PM's answer, 2026-11-04):
 * **JavaScript/TypeScript** and **Python**. A file in any other language has
 * **no extractor**, and the analyzer says so — a radius that was not computed
 * is never presented as an empty one.
 *
 * ## They read the file's lines; they do not parse it
 *
 * A statement is found by its shape, the way the diff reader finds the
 * declarations that "look like" declarations. There is no parser here and no
 * dependency to add one.
 *
 * **The one thing they are careful about is text that is not code.** A file
 * whose message says `"import x from './y'"` has not imported anything, and a
 * file with a commented-out import has not either. So **every string literal
 * is blanked before the shapes are matched** — and the literal is put back
 * afterwards, because the literal *is* the module being imported. Comments
 * are blanked the same way.
 *
 * **Each extractor is proved on its own** (rule 9): breaking the JavaScript
 * one does not make the Python one fail, and the other way round.
 */

/** The languages the analyzer has an extractor for. */
export type ImpactLanguage = 'javascript' | 'python' | 'unknown'

/** The file endings that mean JavaScript or TypeScript. */
const JAVASCRIPT_EXTENSIONS = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']

/** The file endings that mean Python. */
const PYTHON_EXTENSIONS = ['.py', '.pyi']

/**
 * The language of a file, by its ending.
 *
 * **`unknown` is a real answer**, not a failure: it is what tells the
 * analyzer to say *"the radius was not computed for this language"* instead
 * of returning an empty radius that reads like a clean bill of health.
 */
export function languageOf(file: string): ImpactLanguage {
  const lower = file.toLowerCase()
  if (JAVASCRIPT_EXTENSIONS.some((ending) => lower.endsWith(ending))) return 'javascript'
  if (PYTHON_EXTENSIONS.some((ending) => lower.endsWith(ending))) return 'python'
  return 'unknown'
}

/**
 * One import, as the file wrote it.
 *
 * **The level is Python's.** Python can say "the module next to me" with a
 * dot, and the dot's count is the only thing that says *which* module it
 * means — so the count is kept, and the resolver is the one that reads it.
 */
export type ExtractedImport = {
  /** The module the statement names. */
  readonly specifier: string
  /**
   * **Python only** — how many dots the statement had.
   *
   * `0` is absolute (`import a.b`), `1` is the file's own package
   * (`from . import x`), `2` is the one above it (`from .. import x`).
   */
  readonly level: number
  /**
   * **Python only** — the names the statement imported, when it named any.
   *
   * `from a.b import c` may be reaching for `a/b.py` **or** for the module
   * `a/b/c.py` — Python resolves both, and the resolver has to try both.
   */
  readonly names: readonly string[]
}

/**
 * The sentinel that stands where a string literal was.
 *
 * **It is the character that cannot appear in source at all**, so the shapes
 * below can be matched against code that has no strings in it — and the
 * literal that stood there is found by its number.
 */
const SENTINEL = String.fromCharCode(0)

/**
 * Build a pattern in which `~` stands for the sentinel.
 *
 * **The sentinel is written this way rather than typed into the pattern**,
 * because a NUL byte in a source file is a thing no editor and no reviewer
 * can see.
 */
function pattern(source: string, flags = 'g'): RegExp {
  return new RegExp(source.split('~').join(SENTINEL), flags)
}

/** Replace every character that is not a newline with a space. */
function blank(text: string): string {
  return text.replace(/[^\n]/g, ' ')
}

/**
 * Blank the comments and the strings, and keep the strings.
 *
 * **The strings are numbered in the order they appear**, so a shape matched
 * against the blanked code can say which literal it found.
 *
 * **A template with a hole in it is not a static module.** ``import(`./${x}`)``
 * names a module that depends on a value, and the analyzer cannot know which
 * — so the literal is kept, and the extractor leaves it alone.
 */
function blankText(
  text: string,
  options: { readonly hashComments: boolean },
): { readonly code: string; readonly literals: readonly string[] } {
  const literals: string[] = []
  let code = ''
  let index = 0

  while (index < text.length) {
    const char = text[index] ?? ''

    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index)
      const stop = end === -1 ? text.length : end
      code += blank(text.slice(index, stop))
      index = stop
      continue
    }

    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2)
      const stop = end === -1 ? text.length : end + 2
      code += blank(text.slice(index, stop))
      index = stop
      continue
    }

    if (options.hashComments && char === '#') {
      const end = text.indexOf('\n', index)
      const stop = end === -1 ? text.length : end
      code += blank(text.slice(index, stop))
      index = stop
      continue
    }

    const triple = text.slice(index, index + 3)
    if (triple === '"""' || triple === "'''") {
      const end = text.indexOf(triple, index + 3)
      const stop = end === -1 ? text.length : end + 3
      literals.push(text.slice(index + 3, end === -1 ? text.length : end))
      code += `${SENTINEL}${literals.length - 1}${SENTINEL}`
      index = stop
      continue
    }

    if (char === '"' || char === "'" || char === '`') {
      const quote = char
      let value = ''
      let cursor = index + 1
      while (cursor < text.length) {
        const inner = text[cursor] ?? ''
        if (inner === '\\') {
          value += inner + (text[cursor + 1] ?? '')
          cursor += 2
          continue
        }
        if (inner === quote) {
          cursor += 1
          break
        }
        // **A single-quoted string that runs to the end of the line is not a
        // string** — it is a mistake, and the mistake ends at the newline.
        if (inner === '\n' && quote !== '`') break
        value += inner
        cursor += 1
      }
      literals.push(value)
      code += `${SENTINEL}${literals.length - 1}${SENTINEL}`
      index = cursor
      continue
    }

    code += char
    index += 1
  }

  return { code, literals }
}

/**
 * The shapes a JavaScript or TypeScript import takes.
 *
 * Each one finds a **sentinel** — the place where a string literal stood —
 * and the literal is read back out of it.
 */
const JAVASCRIPT_PATTERNS: readonly RegExp[] = [
  // `import './side-effect.js'` — an import with nothing in it.
  pattern(String.raw`\bimport\s*~(\d+)~`),
  // `import x from './x.js'` and `export { y } from './y.js'`.
  //
  // **The `=` is excluded** so that `export const x = 1` cannot be read as
  // the start of an export-from, and the `;` so that one statement cannot be
  // read across another.
  pattern(String.raw`\b(?:import|export)\b[^;=~]*?\bfrom\s*~(\d+)~`),
  // `import('./dynamic.js')`.
  pattern(String.raw`\bimport\s*\(\s*~(\d+)~`),
  // `require('./required.js')`.
  pattern(String.raw`\brequire\s*\(\s*~(\d+)~`),
]

/**
 * The imports a JavaScript or TypeScript file makes.
 *
 * **In the order the file wrote them**, so the radius is the same every time
 * it is computed.
 */
export function javascriptImports(text: string): ExtractedImport[] {
  const { code, literals } = blankText(text, { hashComments: false })
  const found: { readonly at: number; readonly specifier: string }[] = []

  for (const pattern of JAVASCRIPT_PATTERNS) {
    pattern.lastIndex = 0
    let match = pattern.exec(code)
    while (match !== null) {
      const number = Number.parseInt(match[1] ?? '', 10)
      const literal = literals[number] ?? ''
      // **A template with a hole names no module the analyzer can find.**
      if (literal !== '' && !literal.includes('${')) {
        found.push({ at: match.index, specifier: literal })
      }
      match = pattern.exec(code)
    }
  }

  found.sort((left, right) => left.at - right.at)

  const seen = new Set<string>()
  const imports: ExtractedImport[] = []
  for (const entry of found) {
    if (seen.has(entry.specifier)) continue
    seen.add(entry.specifier)
    imports.push({ specifier: entry.specifier, level: 0, names: [] })
  }
  return imports
}

/** `import a, b as c` — the modules it names, in order. */
function importedModules(tail: string): string[] {
  const modules: string[] = []
  for (const part of tail.split(',')) {
    const match = /^\s*([A-Za-z_][\w.]*)/.exec(part)
    if (match?.[1] !== undefined) modules.push(match[1])
  }
  return modules
}

/**
 * The names a `from … import …` statement named.
 *
 * **A parenthesised list is followed to its close**, because
 * `from a.b import (\n c,\n)` is one statement and its names are on the next
 * line.
 */
function importedNames(code: string, tail: string, tailAt: number): string[] {
  let text = tail
  if (text.trimStart().startsWith('(')) {
    const close = code.indexOf(')', tailAt)
    if (close !== -1) text = code.slice(tailAt, close)
  }
  const names: string[] = []
  for (const part of text.replace(/[()]/g, ' ').split(',')) {
    const match = /^\s*([A-Za-z_]\w*)/.exec(part)
    if (match?.[1] !== undefined) names.push(match[1])
  }
  return names
}

/**
 * The imports a Python file makes.
 *
 * **The dots are kept**, because they are the difference between
 * `from . import x` (the file's own package) and `from .. import x` (the one
 * above it) — and only the resolver knows which directory each means.
 */
export function pythonImports(text: string): ExtractedImport[] {
  const { code } = blankText(text, { hashComments: true })
  const found: ExtractedImport[] = []

  const importPattern = /^[ \t]*import[ \t]+(.+)$/gm
  importPattern.lastIndex = 0
  let match = importPattern.exec(code)
  while (match !== null) {
    for (const specifier of importedModules(match[1] ?? '')) {
      found.push({ specifier, level: 0, names: [] })
    }
    match = importPattern.exec(code)
  }

  const fromPattern = /^[ \t]*from[ \t]+(\.*)([A-Za-z_][\w.]*)?[ \t]+import\b([^\n]*)$/gm
  fromPattern.lastIndex = 0
  match = fromPattern.exec(code)
  while (match !== null) {
    const dots = match[1] ?? ''
    const moduleName = match[2] ?? ''
    const tail = match[3] ?? ''
    const tailAt = match.index + match[0].length - tail.length
    found.push({
      specifier: moduleName,
      level: dots.length,
      names: importedNames(code, tail, tailAt),
    })
    match = fromPattern.exec(code)
  }

  return found
}
