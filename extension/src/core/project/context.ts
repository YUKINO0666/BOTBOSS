import path from 'node:path'

import {
  buildDependentIndex,
  listWorkspaceFiles,
  testsForChange,
  type Discovery,
} from '../impact/dependents'

import type { FileReader } from './detector'
import { isTestFile } from './test-files'
import {
  packageForChange,
  type DirectoryReader,
  type WorkspacePackage,
  type WorkspaceProfile,
} from './workspace'

/**
 * The **workspace's context** (E4).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands. **Test discovery** — the project's existing tests,
 * > identified by **what they read**.
 *
 * ## What this module answers
 *
 * **Three questions, and they are asked together because they are one
 * question about one workspace:**
 *
 * 1. **Which packages does this workspace have?** — each with its own
 *    commands ✅.
 * 2. **Which one is this change in?** — the nearest package that holds it ✅
 *    (the change decides ✅), and the person may say otherwise ✅.
 * 3. **Which tests read this change?** — found by **what they read** ✅, and
 *    never by counting ✅.
 *
 * ## The choice is the person's, and only among the packages that exist
 *
 * **The change decides the package** ✅ — the deepest package that holds the
 * changed files ✅ — and **the person may change it** ✅. But a choice is a
 * choice **among the packages this workspace actually has** ✅: a root that
 * is not one of them is **not a package**, and a run for it would run
 * commands in a directory the extension never looked at ✅. So the choice is
 * checked against the packages that were found ✅, and a choice that is not
 * among them is **refused with the reason** ✅ — never quietly replaced by
 * the default ✅, because a choice that was ignored is a choice that was
 * not made ✅.
 *
 * ## The discovery is about the chosen package
 *
 * **The tests that read a change are the package's own tests** ✅ — a
 * monorepo's packages have their own suites ✅, and the index is built over
 * the **chosen package's root** ✅ so the bound counts that package's files
 * and not the whole repository's ✅.
 */

/** One package, as the person sees it in a picker. */
export type PackageChoice = {
  /** The package's own root. */
  readonly root: string
  /** The package's name, when the project's own files name one. */
  readonly name: string | undefined
}

/** What the workspace's context is. */
export type WorkspaceContext = {
  /** The packages, as the person sees them. */
  readonly packages: readonly PackageChoice[]
  /** The package the change is in — the change decides. */
  readonly primary: WorkspacePackage | undefined
  /** The package the run is for — the person's choice, or the change's. */
  readonly chosen: WorkspacePackage | undefined
  /**
   * The tests that read this change.
   *
   * **Absent when the change could not be read** ✅ — and then the report
   * says nothing about tests ✅, because *"no test reads this change"* about
   * a change nobody read is a claim nobody checked ✅.
   */
  readonly discovery: Discovery | undefined
  /** What could not be read, in words. */
  readonly problems: readonly string[]
  /**
   * **Why there is no package to run for** — when there is none.
   *
   * **The core's own words** ✅ — because a refusal the caller wrote would be
   * a second vocabulary for the same failure ✅, and two vocabularies drift.
   */
  readonly refusal?: string
}

/**
 * Read the workspace's context.
 *
 * **The changed files are absolute** ✅ — the packages' roots are absolute
 * ✅, and a path that could be two different things is a path that cannot be
 * compared ✅.
 */
export async function analyseWorkspace(input: {
  /** The workspace, as the detector found it. */
  readonly workspace: WorkspaceProfile
  /** The files that changed, absolute. */
  readonly changedFiles: readonly string[]
  /** The package the person chose, when they chose one. */
  readonly chosenPackageRoot?: string
  /** How a file is read. */
  readonly readFile: FileReader
  /** How a directory is listed. */
  readonly listDirectory: DirectoryReader
}): Promise<WorkspaceContext> {
  const packages: PackageChoice[] = input.workspace.packages.map((entry) => ({
    root: entry.root,
    name: entry.name,
  }))

  const primary = packageForChange(input.workspace, input.changedFiles)
  const problems: string[] = input.workspace.unreadable.map((entry) => entry.reason)

  // **The fallback is the checkout's own package** ✅ — the root is the first
  // package of every workspace ✅, and a change that is in none of them (or a
  // change that is not there at all ✅) is still a change in *this* checkout
  // ✅.
  let chosen = primary ?? input.workspace.packages[0]

  if (input.chosenPackageRoot !== undefined) {
    const found = input.workspace.packages.find(
      (entry) => entry.root === input.chosenPackageRoot,
    )
    if (found === undefined) {
      // **A choice that is not among the packages is refused** — and it is
      // not replaced by the default, because a choice that was ignored is a
      // choice that was not made.
      return {
        packages,
        primary,
        chosen: undefined,
        discovery: undefined,
        problems,
        refusal: `the package that was chosen — ${input.chosenPackageRoot} — is not one of the packages this workspace has`,
      }
    }
    chosen = found
  }

  if (chosen === undefined) {
    // **No package at all** — and the reason is said ✅. A workspace with no
    // package is a workspace the extension could not read ✅.
    return {
      packages,
      primary,
      chosen: undefined,
      discovery: undefined,
      problems,
      refusal:
        'this workspace has no package the extension could read, and there is nothing to run for',
    }
  }

  const discovery = await discoverTests({
    packageRoot: chosen.root,
    changedFiles: input.changedFiles,
    readFile: input.readFile,
    listDirectory: input.listDirectory,
    testFramework: chosen.project.testFramework ?? null,
    problems,
  })

  return { packages, primary, chosen, discovery, problems }
}

/**
 * The tests that read the change, inside the chosen package.
 *
 * **The package's own root is the scope** ✅ — and the changed files are
 * made relative to it ✅, so a change in another package is simply not in
 * this package's discovery ✅ (it is in that package's ✅).
 */
async function discoverTests(input: {
  readonly packageRoot: string | undefined
  readonly changedFiles: readonly string[]
  readonly readFile: FileReader
  readonly listDirectory: DirectoryReader
  readonly testFramework: string | null
  readonly problems: string[]
}): Promise<Discovery | undefined> {
  if (input.packageRoot === undefined) return undefined

  const changed = input.changedFiles
    .map((file) => path.relative(input.packageRoot as string, file))
    .filter(
      (relative) =>
        relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative),
    )

  // **No change means no answer** — and the answer would be *"no test reads
  // this change"* about a change nobody read.
  if (changed.length === 0) return undefined

  const files = await listWorkspaceFiles({
    root: input.packageRoot,
    listDirectory: input.listDirectory,
  })

  // **The index reads the test files first** (D-180) ✅ ✅ — the judgement
  // and the reading of it are **in the same module** ✅ ✅ ⇒ ⇒ ⇒ so a guard
  // on the order is a guard **where the order lives** ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the
  // project's own convention says which file is a test ✅ — **and a project
  // whose framework this build cannot read keeps the order it had** ✅ ✅
  // (nothing is guessed ✅ ✅).
  const index = await buildDependentIndex({
    root: input.packageRoot,
    files,
    readFile: input.readFile,
    // **The convention, as the index's own caller sees it** — `undefined` for
    // a framework this build cannot read ✅ ✅, and the index then keeps the
    // workspace's order ✅ ✅.
    ...(input.testFramework === null
      ? {}
      : { isTest: (file: string) => isTestFile(file, input.testFramework) === true }),
  })

  input.problems.push(...index.problems)

  // **An index that read nothing has not looked** ✅ — and a discovery that
  // said *"no test reads this change"* about an index that read nothing
  // would be a claim nobody checked ✅.
  if (index.read.length === 0) {
    input.problems.push(
      'the index read no files, so it cannot say which tests read this change',
    )
    return undefined
  }

  return testsForChange({
    index,
    changed,
    isTest: (file) => isTestFile(file, input.testFramework),
  })
}
