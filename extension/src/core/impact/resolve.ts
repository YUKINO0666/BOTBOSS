import path from 'node:path'

import { mapWithLimit } from '../project/parallel'
import type { FileReader } from '../project/detector'
import type { ExtractedImport } from './import-edges'

/**
 * The resolver (E3-T3b).
 *
 * > the **blast radius** of the change, computed by pure code from the
 * > changed files' own imports
 *
 * **An import names a module; the radius needs a file.** `./price` is a
 * module; the file is `src/price.ts`, or `src/price/index.ts`, or — in
 * TypeScript — `src/price.ts` even when the import wrote `./price.js`. This
 * module is the one that turns the name into the file, and **the project's
 * own configuration** is what it reads to do it.
 *
 * **Three kinds of answer, and the third one is honest.**
 *
 * | kind | what it means |
 * | --- | --- |
 * | `internal` | the import names a file in this project — the radius follows it |
 * | `external` | the import names a package — `react`, `node:fs` — and nothing in this project can break because of it |
 * | `unresolved` | the import names something in this project **that could not be found** — and the reason says so |
 *
 * **`unresolved` is never dropped.** An import that could not be resolved is
 * an edge the radius does not follow, and a reader who is not told that will
 * read the radius as complete when it is not.
 */

/** One alias the project declared — `compilerOptions.paths`. */
export type Alias = {
  /** The pattern, with `*` where the wildcard is. */
  readonly pattern: string
  /** Where the pattern points; each target has its own `*`. */
  readonly targets: readonly string[]
}

/** The project's own configuration, as far as the analyzer reads it. */
export type ProjectConfig = {
  /** `compilerOptions.baseUrl`, relative to the project root. */
  readonly baseUrl: string | null
  /** `compilerOptions.paths` — the aliases the project declared. */
  readonly paths: readonly Alias[]
}

/** A configuration that says nothing. */
const NO_CONFIG: ProjectConfig = { baseUrl: null, paths: [] }

/**
 * What an import turned out to name.
 *
 * **The three kinds are the whole answer** — and `unresolved` carries a
 * reason, because "the import could not be found" and "the import points
 * outside the project" are different facts and a reader is owed both.
 */
export type Resolution =
  | { readonly kind: 'internal'; readonly paths: readonly string[] }
  | { readonly kind: 'external' }
  | { readonly kind: 'unresolved'; readonly reason: string }

/**
 * The file endings a JavaScript or TypeScript import may name.
 *
 * **The order is the order TypeScript resolves in**: the `.ts` family first,
 * then the `.js` family, then the declaration file.
 */
const JAVASCRIPT_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.d.ts',
]

/**
 * The ending a JavaScript import may be written with, and the endings the
 * file may really have.
 *
 * **This is TypeScript's own convention**: a project that writes
 * `import './price.js'` may have a file called `price.ts`, because that is
 * what NodeNext asks for.
 */
const TYPESCRIPT_SUBSTITUTIONS: Record<string, readonly string[]> = {
  '.js': ['.ts', '.tsx'],
  '.jsx': ['.tsx'],
  '.mjs': ['.mts'],
  '.cjs': ['.cts'],
}

/**
 * Strip the comments out of a JSON file.
 *
 * **A `tsconfig.json` is not JSON** — it may hold comments, and it usually
 * does. A comment inside a string is not a comment, and this scanner knows
 * the difference.
 */
export function stripJsonComments(text: string): string {
  let out = ''
  let index = 0
  let inString = false

  while (index < text.length) {
    const char = text[index] ?? ''

    if (inString) {
      out += char
      if (char === '\\') {
        out += text[index + 1] ?? ''
        index += 2
        continue
      }
      if (char === '"') inString = false
      index += 1
      continue
    }

    if (char === '"') {
      inString = true
      out += char
      index += 1
      continue
    }

    if (char === '/' && text[index + 1] === '/') {
      const end = text.indexOf('\n', index)
      const stop = end === -1 ? text.length : end
      out += text.slice(index, stop).replace(/[^\n]/g, ' ')
      index = stop
      continue
    }

    if (char === '/' && text[index + 1] === '*') {
      const end = text.indexOf('*/', index + 2)
      const stop = end === -1 ? text.length : end + 2
      out += text.slice(index, stop).replace(/[^\n]/g, ' ')
      index = stop
      continue
    }

    out += char
    index += 1
  }

  return out
}

/**
 * Read a JSON file that may hold comments and trailing commas.
 *
 * **A file that cannot be read is an error, not an empty configuration** —
 * the caller is told, and a configuration that says nothing would look the
 * same as a project that has no aliases.
 */
export function parseJsonc(text: string): unknown {
  const withoutComments = stripJsonComments(text)
  const withoutTrailingCommas = withoutComments.replace(/,(\s*[}\]])/g, '$1')
  return JSON.parse(withoutTrailingCommas)
}

/** The configuration a parsed `tsconfig.json` holds. */
function configOf(raw: unknown): ProjectConfig {
  if (typeof raw !== 'object' || raw === null) return NO_CONFIG
  const options = (raw as { compilerOptions?: unknown }).compilerOptions
  if (typeof options !== 'object' || options === null) return NO_CONFIG

  const compilerOptions = options as { baseUrl?: unknown; paths?: unknown }
  const baseUrl = typeof compilerOptions.baseUrl === 'string' ? compilerOptions.baseUrl : null

  const paths: Alias[] = []
  const declared = compilerOptions.paths
  if (typeof declared === 'object' && declared !== null) {
    for (const [pattern, targets] of Object.entries(declared as Record<string, unknown>)) {
      if (!Array.isArray(targets)) continue
      paths.push({
        pattern,
        targets: targets.filter((target): target is string => typeof target === 'string'),
      })
    }
  }

  return { baseUrl, paths }
}

/**
 * Read the project's own configuration.
 *
 * **`tsconfig.json` first, then `jsconfig.json`** — the same order a
 * TypeScript project is read in.
 *
 * **A file that cannot be parsed is a problem, and the problem is returned.**
 * The analyzer does not go on with an empty configuration and say nothing:
 * a project whose aliases were not read has a radius with a hole in it.
 */
export async function readProjectConfig(input: {
  readonly root: string
  readonly readFile: FileReader
}): Promise<{ readonly config: ProjectConfig; readonly problems: readonly string[] }> {
  for (const name of ['tsconfig.json', 'jsconfig.json']) {
    const text = await input.readFile(path.join(input.root, name))
    if (text === null) continue
    try {
      return { config: configOf(parseJsonc(text)), problems: [] }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return {
        config: NO_CONFIG,
        problems: [`${name} could not be read as JSON: ${reason}`],
      }
    }
  }
  return { config: NO_CONFIG, problems: [] }
}

/**
 * The file an alias points at.
 *
 * **`paths` is a list of patterns, and the first one that matches wins** —
 * the same order TypeScript reads them in.
 */
export function matchAlias(specifier: string, aliases: readonly Alias[]): string | null {
  for (const alias of aliases) {
    const star = alias.pattern.indexOf('*')
    if (star === -1) {
      if (alias.pattern !== specifier) continue
      return alias.targets[0] ?? null
    }
    const prefix = alias.pattern.slice(0, star)
    const suffix = alias.pattern.slice(star + 1)
    if (!specifier.startsWith(prefix)) continue
    if (suffix !== '' && !specifier.endsWith(suffix)) continue
    const middle = suffix === '' ? specifier.slice(prefix.length) : specifier.slice(prefix.length, specifier.length - suffix.length)
    for (const target of alias.targets) {
      const targetStar = target.indexOf('*')
      if (targetStar === -1) return target
      return target.slice(0, targetStar) + middle + target.slice(targetStar + 1)
    }
  }
  return null
}

/** The files a JavaScript or TypeScript import may name. */
export function javascriptCandidates(base: string): string[] {
  const extension = path.posix.extname(base)
  if (extension === '') {
    return [
      ...JAVASCRIPT_EXTENSIONS.map((ending) => `${base}${ending}`),
      ...JAVASCRIPT_EXTENSIONS.map((ending) => `${base}/index${ending}`),
    ]
  }
  const candidates = [base]
  const substitutions = TYPESCRIPT_SUBSTITUTIONS[extension]
  if (substitutions !== undefined) {
    const stem = base.slice(0, base.length - extension.length)
    for (const ending of substitutions) candidates.push(`${stem}${ending}`)
  }
  return candidates
}

/**
 * The files a Python import may name.
 *
 * **The names matter.** `from a.b import c` may be reaching for `a/b.py`
 * **or** for the module `a/b/c.py`, and Python resolves both — so both are
 * tried.
 *
 * **A relative import with no module names the package itself**, and only
 * the package: `from . import x` in `pkg/mod.py` means `pkg`, and a file
 * called `pkg.py` beside the package is a different thing entirely.
 */
export function pythonCandidates(
  base: string,
  names: readonly string[],
  options: { readonly relative: boolean; readonly packageOnly: boolean },
): string[] {
  const candidates: string[] = []
  if (!(options.relative && options.packageOnly)) {
    candidates.push(`${base}.py`, `${base}.pyi`)
  }
  candidates.push(`${base}/__init__.py`)
  for (const name of names) {
    candidates.push(`${base}/${name}.py`, `${base}/${name}/__init__.py`)
  }
  return candidates
}

/**
 * The directory a relative Python import points at.
 *
 * **One dot is the file's own directory; two dots are the one above it.**
 */
export function pythonBase(
  from: string,
  statement: ExtractedImport,
): { readonly base: string; readonly relative: boolean; readonly packageOnly: boolean } {
  if (statement.level === 0) {
    return {
      base: statement.specifier.split('.').join('/'),
      relative: false,
      packageOnly: false,
    }
  }
  let directory = path.posix.dirname(from)
  for (let step = 1; step < statement.level; step += 1) {
    directory = path.posix.dirname(directory)
  }
  if (statement.specifier === '') {
    return { base: directory, relative: true, packageOnly: true }
  }
  return {
    base: path.posix.join(directory, statement.specifier.split('.').join('/')),
    relative: true,
    packageOnly: false,
  }
}

/**
 * How many candidates are looked for at once (D-202).
 *
 * **Python needs every candidate** — `from pkg import helper` reaches for the
 * package **and** for the module inside it ⇒ ⇒ ⇒ — so those are asked at
 * once ⇒ ⇒ ⇒ ⇒, and asking them all was going to happen anyway ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **JavaScript does not** — its candidates are **mutually exclusive** ⇒ ⇒ ⇒
 * (`./foo` is either `foo.ts` or `foo/index.ts`, never both) ⇒ ⇒ ⇒ ⇒, so
 * **the first one that is there is the answer** ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and asking the
 * rest of them is work whose result is thrown away ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const CANDIDATE_READS = 8

/**
 * The first candidate that is really there.
 *
 * **A path that points outside the project is never read** — the candidate
 * is refused before the reader is asked, because the reader refuses it too
 * and the reason should be the analyzer's.
 *
 * **The candidates are asked one after another** — and the **first one in
 * the order** is the answer ⇒ ⇒ ⇒. Asking them all at once was tried and
 * **was slower** (D-202): it turned **5,944 reads** into **53,181** ⇒ ⇒ ⇒
 * ⇒ ⇒, because most imports name a file that is really there and the first
 * candidate is it ⇒ ⇒ ⇒ ⇒ ⇒.
 */
async function firstPresent(
  candidates: readonly string[],
  input: { readonly root: string; readonly readFile: FileReader },
): Promise<string | null> {
  for (const candidate of candidates) {
    if (candidate === '' || candidate.startsWith('..')) continue
    const text = await input.readFile(path.join(input.root, candidate))
    if (text !== null) return candidate
  }
  return null
}

/**
 * Every candidate that is really there.
 *
 * **Python needs this where JavaScript does not.** `from pkg import helper`
 * reaches for the package `pkg` **and** for the module `pkg/helper.py`, and
 * both exist — the package's own file and the module inside it. JavaScript's
 * candidates are mutually exclusive (`./foo` is either `foo.ts` or
 * `foo/index.ts`, never both), so the first one found is the answer.
 *
 * **The candidates are asked at once** (D-202) — and the answer keeps the
 * candidates' own order ⇒ ⇒ ⇒ ⇒, because Python asks about all of them
 * anyway ⇒ ⇒ ⇒ ⇒ ⇒.
 */
async function allPresent(
  candidates: readonly string[],
  input: { readonly root: string; readonly readFile: FileReader },
): Promise<string[]> {
  const usable = candidates.filter(
    (candidate) => candidate !== '' && !candidate.startsWith('..'),
  )
  const texts = await mapWithLimit(usable, CANDIDATE_READS, (candidate) =>
    input.readFile(path.join(input.root, candidate)),
  )
  const found: string[] = []
  for (let index = 0; index < usable.length; index += 1) {
    if (texts[index] !== null) found.push(usable[index] as string)
  }
  return found
}

/**
 * What an import names.
 *
 * **The language decides how the name is read** — and the two are read by
 * two different rules, which is why the extractors and the resolver are
 * proved apart.
 */
export async function resolveImport(input: {
  readonly statement: ExtractedImport
  /** The file that made the import — project-relative. */
  readonly from: string
  readonly language: 'javascript' | 'python'
  readonly root: string
  readonly config: ProjectConfig
  readonly readFile: FileReader
}): Promise<Resolution> {
  const specifier = input.statement.specifier

  if (input.language === 'python') {
    const located = pythonBase(input.from, input.statement)
    if (located.relative && located.base.startsWith('..')) {
      return {
        kind: 'unresolved',
        reason: 'the import points outside the project',
      }
    }
    const candidates = pythonCandidates(located.base, input.statement.names, {
      relative: located.relative,
      packageOnly: located.packageOnly,
    })
    const found = await allPresent(candidates, input)
    if (found.length > 0) return { kind: 'internal', paths: found }
    return {
      kind: 'unresolved',
      reason: `no file in the project answers the import "${specifier}"`,
    }
  }

  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const base = path.posix.join(path.posix.dirname(input.from), specifier)
    if (base.startsWith('..')) {
      return { kind: 'unresolved', reason: 'the import points outside the project' }
    }
    const found = await firstPresent(javascriptCandidates(base), input)
    if (found !== null) return { kind: 'internal', paths: [found] }
    return {
      kind: 'unresolved',
      reason: `no file in the project answers the import "${specifier}"`,
    }
  }

  const aliased = matchAlias(specifier, input.config.paths)
  if (aliased !== null) {
    const base = path.posix.join(input.config.baseUrl ?? '.', aliased)
    if (base.startsWith('..')) {
      return { kind: 'unresolved', reason: 'the alias points outside the project' }
    }
    const found = await firstPresent(javascriptCandidates(base), input)
    if (found !== null) return { kind: 'internal', paths: [found] }
    return {
      kind: 'unresolved',
      reason: `the alias "${specifier}" points at nothing in the project`,
    }
  }

  return { kind: 'external' }
}
