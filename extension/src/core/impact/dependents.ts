import path from 'node:path'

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

/** The bound on the index — the same number the forward walk uses. */
export const DEFAULT_MAX_FILES = 200

/** The index, and what it was built from. */
export type DependentIndex = {
  /** The files the index was built from, project-relative. */
  readonly read: readonly string[]
  /** The changed file → the files that read it, project-relative. */
  readonly dependents: Readonly<Record<string, readonly string[]>>
  /** The bound, and whether it was reached. */
  readonly limit: { readonly maxFiles: number; readonly reached: boolean }
  /** What the index could not read, and why — in words. */
  readonly problems: readonly string[]
}

/**
 * The **workspace's files**, project-relative.
 *
 * **The directories it does not read are a closed list** — and the list is
 * exported, so a reader can see what the index skipped rather than finding
 * out by the answer being small.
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

  const walk = async (directory: string, prefix: string): Promise<void> => {
    for (const entry of await input.listDirectory(directory)) {
      if (skipped.includes(entry.name)) continue
      const absolute = path.join(directory, entry.name)
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
      if (entry.kind === 'file') {
        found.push(relative)
        continue
      }
      await walk(absolute, relative)
    }
  }

  await walk(input.root, '')

  return found.sort()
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
}): Promise<DependentIndex> {
  const maxFiles = input.limits?.maxFiles ?? DEFAULT_MAX_FILES
  const configuration =
    input.config === undefined
      ? await readProjectConfig({ root: input.root, readFile: input.readFile })
      : { config: input.config, problems: [] as readonly string[] }

  const read: string[] = []
  const problems: string[] = []
  const dependents: Record<string, string[]> = {}

  for (const relative of input.files) {
    if (read.length >= maxFiles) {
      // **The bound is reached, and it is said** — the files that were not
      // read are not known, and a caller must not claim otherwise.
      return {
        read,
        dependents,
        limit: { maxFiles, reached: true },
        problems: [...problems, ...configuration.problems],
      }
    }

    const absolute = path.join(input.root, relative)
    const text = await input.readFile(absolute)
    if (text === null) {
      problems.push(relative + ': the file could not be read')
      continue
    }
    read.push(relative)

    const language = languageOf(relative)
    if (language === 'unknown') continue

    const statements =
      language === 'python' ? pythonImports(text) : javascriptImports(text)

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
        const list = dependents[target] ?? []
        if (!list.includes(relative)) list.push(relative)
        dependents[target] = list
      }
    }
  }

  return {
    read,
    dependents,
    limit: { maxFiles, reached: false },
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
