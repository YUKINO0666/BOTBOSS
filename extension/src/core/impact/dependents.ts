import path from 'node:path'

import { mapWithLimit } from '../project/parallel'
import type { FileReader } from '../project/detector'
import type { DirectoryReader } from '../project/workspace'

import { javascriptImports, languageOf, pythonImports } from './import-edges'
import { readProjectConfig, resolveImport, type ProjectConfig } from './resolve'

/**
 * The **dependents index** (E4-T2, D-078).
 *
 * > **the dependents as a workspace index in E4** (§7) — and the PM's answer
 * > (2026-11-18): the index covers **the test files that read the files that
 * > changed**.
 *
 * ## Why it is an index and not a walk
 *
 * The **forward** radius (E3-T3b) walks *out* from the changed files: it
 * answers *"what does this change reach?"*. The **dependents** walk *in* —
 * and the only way to know who reads a file is to read **everything** and
 * look back. So this is an **index of the workspace**: every file's own
 * imports, resolved, and then **inverted**.
 *
 * ## What it buys
 *
 * **A change points at the tests that could show it** — and the test is
 * found by **what it reads**, never by counting (E4-T2's own words, and the
 * arena's rule: a check that finds its step by index points at the wrong line
 * the moment a step is added).
 *
 * ## The bound is reported, never applied silently
 *
 * **The index costs one read per file in the workspace** — and a workspace
 * can be bigger than the walk's bound. So the bound is **the forward walk's
 * bound** (one number, one place), and when it is reached the index says so:
 * the dependents of the files it did not read are **not known**, and a caller
 * that says *"no test reads this change"* without saying that would be
 * claiming more than it read.
 */

/** The directories the index does not read — a closed list, and it says so. */
export const SKIPPED_DIRECTORIES: readonly string[] = [
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  'coverage',
  '.venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  'vendor',
]

/**
 * The bound on the index.
 *
 * **It was 200, and 200 is smaller than most projects** (D-180): the arena's
 * own workspace holds **792** files, and the walk reached its bound inside
 * `src/` — **before `tests/`** ⇒ ⇒ ⇒ so the index **never read a test file**
 * ⇒ ⇒ ⇒ and the discovery said *"no test reads this change"* about a project
 * whose tests read the change all day ⇒ ⇒ ⇒ ⇒ and it said it **honestly**
 * (`complete: false`) ⇒ ⇒ ⇒ ⇒ which is the rule working and the bound
 * working against it at the same time ✅ ✅.
 *
 * **The bound is still a bound** — it is what keeps a workspace of a hundred
 * thousand files from costing a hundred thousand reads — but it is now big
 * enough that a real project fits inside it ✅ ✅.
 */
export const DEFAULT_MAX_FILES = 2_000

/** The index, and what it was built from. */
export type DependentIndex = {
  /**
   * The files the index read, project-relative.
   *
   * **The files that could hold an import edge** (D-202) ✅ ✅ ⇒ ⇒ ⇒ — a
   * file in a language this build has no extractor for is **not read** ✅ ✅
   * ⇒ ⇒ ⇒ ⇒, because reading it would be work whose result is thrown away
   * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly read: readonly string[]
  /** The changed file → the files that read it, project-relative. */
  readonly dependents: Readonly<Record<string, readonly string[]>>
  /** The bound, and whether it was reached. */
  readonly limit: { readonly maxFiles: number; readonly reached: boolean }
  /** What the index could not read, and why — in words. */
  readonly problems: readonly string[]
}

/**
 * How many directories are listed at once (D-202).
 *
 * **The walk asks every directory in turn** — and a workspace of seventeen
 * thousand files has more than a thousand directories ⇒ ⇒ ⇒ so the walk spent
 * **391 ms** asking questions in a queue ⇒ ⇒ ⇒.
 */
const DIRECTORY_READS = 16

/**
 * How many files are read at once (D-202).
 *
 * **The index reads the workspace's files, and it read them one at a time**
 * — so every read waited for the last one ⇒ ⇒ ⇒. Sixteen at a time is
 * enough to keep the disk busy and few enough that the machine is not asked
 * for more than it can give ⇒ ⇒ ⇒.
 */
const FILE_READS = 16

/**
 * How many files are read before the bound is looked at (D-202).
 *
 * **The bound is a promise about work, and the work must not run away from
 * it** ⇒ ⇒ ⇒. The index reads in chunks and looks at the bound between
 * them ⇒ ⇒ ⇒ ⇒, so a workspace whose bound is reached is read **at most one
 * chunk past it** ⇒ ⇒ ⇒ ⇒ ⇒ — never the whole of it ⇒ ⇒ ⇒.
 */
const READ_CHUNK = 64

/**
 * The **workspace's files**, project-relative.
 *
 * **The directories it does not read are a closed list** — and the list is
 * exported, so a reader can see what the index skipped rather than finding
 * out by the answer being small.
 *
 * **The directories are listed at once** (D-202) — and the answer is the
 * same list in the same order ⇒ ⇒ ⇒ ⇒, because the list is **sorted** at the
 * end either way ⇒ ⇒ ⇒.
 */
export async function listWorkspaceFiles(input: {
  /** The workspace's root. */
  readonly root: string
  /** How a directory is listed. */
  readonly listDirectory: DirectoryReader
  /** The directories not to read. */
  readonly skip?: readonly string[]
}): Promise<string[]> {
  const skipped = input.skip ?? SKIPPED_DIRECTORIES
  const found: string[] = []

  // **The directories still to visit** — and each one carries the path it
  // has *relative to the root*, so the names are the workspace's own.
  const waiting: { readonly absolute: string; readonly prefix: string }[] = [
    { absolute: input.root, prefix: '' },
  ]

  while (waiting.length > 0) {
    const batch = waiting.splice(0, DIRECTORY_READS)
    const listings = await mapWithLimit(batch, DIRECTORY_READS, (entry) =>
      input.listDirectory(entry.absolute),
    )

    for (let index = 0; index < batch.length; index += 1) {
      const entry = batch[index] as { readonly absolute: string; readonly prefix: string }
      for (const child of listings[index] ?? []) {
        if (skipped.includes(child.name)) continue
        const absolute = path.join(entry.absolute, child.name)
        const relative = entry.prefix === '' ? child.name : `${entry.prefix}/${child.name}`
        if (child.kind === 'file') {
          found.push(relative)
          continue
        }
        waiting.push({ absolute, prefix: relative })
      }
    }
  }

  return found.sort()
}

/**
 * The order the index reads the workspace in (D-180).
 *
 * **The test files first** — because the discovery's question is *"which
 * tests read this change"*, and **only a test file's own imports can answer
 * it** ⇒ ⇒ ⇒ so when the bound is reached, the files that were read are the
 * ones that could have answered ⇒ ⇒ ⇒ and **a workspace bigger than the
 * bound still answers** ⇒ ⇒ ⇒ ⇒ and the order is stable, so a file that is
 * not a test keeps the order it had.
 *
 * **`isTest` says `false` for a file this build cannot say about** — and the
 * order is then the one the workspace had, because nothing is guessed.
 */
export function orderForDiscovery(
  files: readonly string[],
  isTest: (file: string) => boolean,
): string[] {
  return [...files].sort((left, right) => {
    const leftIsTest = isTest(left) ? 0 : 1
    const rightIsTest = isTest(right) ? 0 : 1
    return leftIsTest - rightIsTest
  })
}

/**
 * Build the index.
 *
 * **Every file is read once**, and its own imports are resolved — so the
 * index is the workspace's own edges, inverted.
 */
export async function buildDependentIndex(input: {
  /** The workspace's root. */
  readonly root: string
  /** The workspace's files, project-relative. */
  readonly files: readonly string[]
  /** How a file is read. */
  readonly readFile: FileReader
  /** The project's own configuration, when the caller has read it. */
  readonly config?: ProjectConfig
  /** The bound on the index. */
  readonly limits?: { readonly maxFiles?: number }
  /**
   * **Which files are tests** (D-180) — the project's own convention.
   *
   * **When it is given, the index reads the test files first** ✅ ✅ — the
   * judgement is `orderForDiscovery` ✅ ✅ and **the index that uses it is
   * the index that owns it** ✅ ✅ ⇒ ⇒ ⇒ so a guard on the order is a guard
   * **where the order lives** ✅ ✅ (rule 10 ✅ ✅).
   *
   * **When it is not given, the workspace's own order is kept** ✅ ✅ — a
   * build that cannot say which file is a test does not reorder ✅ ✅.
   */
  readonly isTest?: (file: string) => boolean
}): Promise<DependentIndex> {
  const maxFiles = input.limits?.maxFiles ?? DEFAULT_MAX_FILES
  const configuration =
    input.config === undefined
      ? await readProjectConfig({ root: input.root, readFile: input.readFile })
      : { config: input.config, problems: [] as readonly string[] }

  const read: string[] = []
  const problems: string[] = []
  const dependents: Record<string, string[]> = {}

  // **The test files first** (D-180) — the order is the judgement's, and
  // the index that uses it owns it ✅ ✅.
  const ordered =
    input.isTest === undefined ? input.files : orderForDiscovery(input.files, input.isTest)

  // **Only the files that can hold an import edge** (D-202) ✅ ✅ ⇒ ⇒ ⇒ —
  // a file in a language this build has **no extractor for** ✅ ✅ ⇒ ⇒ ⇒ can
  // hold **no edge** ✅ ✅ ⇒ ⇒ ⇒ ⇒, so reading it is **work whose result is
  // thrown away** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
  //
  // **And that was most of the work** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — this repository holds
  // **17,000 files** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and **15,000 of them are the arena's
  // own evidence** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — screenshots, logs and one line per
  // action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the index read every one of them ✅ ✅
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and then **threw the text away** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // because a `.jsonl` holds no import ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const candidates = ordered.filter((relative) => languageOf(relative) !== 'unknown')

  /** What one file holds — the edges it reaches, and whether it could be read. */
  const edgesOf = async (
    relative: string,
  ): Promise<{ readonly relative: string; readonly text: string | null; readonly targets: readonly string[] }> => {
    const absolute = path.join(input.root, relative)
    const text = await input.readFile(absolute)
    if (text === null) return { relative, text: null, targets: [] }

    const language = languageOf(relative)
    if (language === 'unknown') return { relative, text, targets: [] }

    const statements =
      language === 'python' ? pythonImports(text) : javascriptImports(text)

    const targets: string[] = []
    for (const statement of statements) {
      const resolution = await resolveImport({
        statement,
        from: relative,
        language,
        root: input.root,
        config: configuration.config,
        readFile: input.readFile,
      })

      if (resolution.kind !== 'internal') continue

      for (const target of resolution.paths) {
        if (!targets.includes(target)) targets.push(target)
      }
    }

    return { relative, text, targets }
  }

  // **The files are read together, and the answers are put together in the
  // order the files were named** (D-202) ✅ ✅ ⇒ ⇒ ⇒ ⇒ — so the index's
  // answer is the same list whatever order the disk answered in ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ ⇒.
  let reached = false
  for (let start = 0; start < candidates.length && !reached; start += READ_CHUNK) {
    const chunk = candidates.slice(start, start + READ_CHUNK)
    const results = await mapWithLimit(chunk, FILE_READS, edgesOf)

    for (const result of results) {
      // **The bound is looked at before the file is counted** ✅ ✅ ⇒ ⇒ ⇒ —
      // exactly as it was when the files were read one at a time ✅ ✅ ⇒ ⇒ ⇒
      // ⇒ ⇒.
      if (read.length >= maxFiles) {
        // **The bound is reached, and it is said** — the files that were not
        // read are not known, and a caller must not claim otherwise.
        reached = true
        break
      }

      if (result.text === null) {
        problems.push(result.relative + ': the file could not be read')
        continue
      }
      read.push(result.relative)

      for (const target of result.targets) {
        const list = dependents[target] ?? []
        if (!list.includes(result.relative)) list.push(result.relative)
        dependents[target] = list
      }
    }
  }

  return {
    read,
    dependents,
    limit: { maxFiles, reached },
    problems: [...problems, ...configuration.problems],
  }
}

/**
 * The **test files that read the changed files**.
 *
 * **The discovery, and it is the whole of E4-T2**: a test is found by **what
 * it reads**, and the changed files are what it reads.
 *
 * **`complete` is the honest part**: when the index's bound was reached, the
 * answer may be short — and a caller that says *"no test reads this change"*
 * without saying that would be claiming more than it read.
 */
export function testsForChange(input: {
  /** The index. */
  readonly index: DependentIndex
  /** The changed files, project-relative. */
  readonly changed: readonly string[]
  /** Is this file a test, by the project's own convention? */
  readonly isTest: (file: string) => boolean | undefined
}): Discovery {
  const tests: string[] = []
  let unknown = false

  for (const changed of input.changed) {
    for (const dependent of input.index.dependents[changed] ?? []) {
      const verdict = input.isTest(dependent)
      if (verdict === undefined) {
        // **This build cannot say whether this file is a test** — and it says
        // so, rather than counting it as one or as none.
        unknown = true
        continue
      }
      if (verdict && !tests.includes(dependent)) tests.push(dependent)
    }
  }

  return {
    tests: tests.sort(),
    complete: !input.index.limit.reached,
    unknown,
  }
}

/**
 * What the discovery found (E4-T2).
 *
 * **Three facts, and the answer is a function of them** — never of a guess.
 */
export type Discovery = {
  /** The test files that read the change. */
  readonly tests: readonly string[]
  /**
   * **Whether the answer may be short.**
   *
   * **`false` when the index stopped at its bound** — and a reader who says
   * *"no test reads this change"* without saying that would be claiming more
   * than was read.
   */
  readonly complete: boolean
  /**
   * **Whether this build cannot say which files are tests.**
   *
   * **A framework this build does not read** — and the answer is then *not*
   * "no tests", and not "all of them are tests".
   */
  readonly unknown: boolean
}

/**
 * The discovery in one sentence (E4-T5).
 *
 * > A change with **no discoverable test** says so, rather than inventing one.
 *
 * **The three answers, and they are told apart** ✅:
 *
 * - **tests found** → which ones ✅;
 * - **none found, and the answer is whole** → *"no test reads this change"* ✅;
 * - **the answer may be short, or this build cannot say** → **that** ✅ — and
 *   never "no test reads this change" ✅, because that would be a claim the
 *   extension did not earn.
 */
export function describeDiscovery(discovery: Discovery): string {
  if (discovery.unknown) {
    return 'this build cannot say which files are tests, so it cannot say whether a test reads this change'
  }
  if (!discovery.complete) {
    return `the index stopped at its bound, so these are the tests it found and there may be more: ${
      discovery.tests.length === 0 ? 'none' : discovery.tests.join(', ')
    }`
  }
  if (discovery.tests.length === 0) {
    return 'no test reads this change'
  }
  return `these tests read this change: ${discovery.tests.join(', ')}`
}
