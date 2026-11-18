import path from 'node:path'

import { isInside } from '../planning/command-policy'

import { detectProject, type ProjectProfile } from './detector'
import type { FileReader } from './detector'

/**
 * The workspace (E4-T1).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands.
 *
 * ## What a workspace is here
 *
 * **A checkout, and the packages inside it.** A workspace is one root (or
 * several, when the editor opened several) and the **packages** the project's
 * own files declare — a monorepo's `workspaces`, a `pnpm-workspace.yaml`, or
 * simply the root itself when there is only one package.
 *
 * **Each package is its own project**: its own language, its own test
 * framework, and — the part that matters — **its own commands**. A monorepo
 * whose two packages declare different test commands is exactly the case this
 * exists for, and a tool that read only the root's `package.json` would offer
 * the root's commands to a change in a package that has none.
 *
 * ## The change decides
 *
 * **The changed files choose the package** — the nearest package that holds
 * them, which is the deepest root that is a prefix of their paths. That is
 * the package the change is *in*.
 *
 * **The person can change it.** The panel offers the packages it found, and
 * the choice is the person's — a change that spans packages, or a workspace
 * whose layout the extension did not understand, is a case a person can see
 * and the extension cannot.
 *
 * ## What it does not guess
 *
 * **A shape it does not understand is said, not skipped.** The closed table
 * below is what this version reads; a workspace that declares something else
 * gets the packages it *can* read and a **reason** for the rest — because a
 * tool that silently dropped half a monorepo's packages would offer a plan
 * for one of them and call it the whole project.
 */

/** One entry in a directory. */
export type DirectoryEntry = {
  /** The entry's name. */
  readonly name: string
  /** What it is — a file, or a directory to walk into. */
  readonly kind: 'file' | 'directory'
}

/**
 * How a directory is listed.
 *
 * **The kind is in the answer**, so a caller can walk a workspace without
 * guessing: a file is a file, a directory is a directory, and an empty
 * directory is still a directory.
 */
export type DirectoryReader = (directory: string) => Promise<readonly DirectoryEntry[]>

/** A package inside a workspace. */
export type WorkspacePackage = {
  /** The package's own root — an absolute path. */
  readonly root: string
  /** The package's name, when the project's own files name one. */
  readonly name: string | undefined
  /** The package's own project — its commands, its framework, its language. */
  readonly project: ProjectProfile
}

/** The workspace, and the packages in it. */
export type WorkspaceProfile = {
  /**
   * The workspace's roots — one, unless the editor opened several folders.
   *
   * **The identity of the checkout** (the spec's Q4): two checkouts of one
   * repository are two workspaces, and their histories are separate.
   */
  readonly roots: readonly string[]
  /** The packages, each with its own commands. */
  readonly packages: readonly WorkspacePackage[]
  /**
   * The workspace shapes this build did not read, each with the reason.
   *
   * **Said, not skipped.** A workspace that declares a shape the closed table
   * does not hold gets the packages that *were* read and this list — so a
   * reader knows the answer is partial instead of believing it is whole.
   */
  readonly unreadable: readonly { readonly pattern: string; readonly reason: string }[]
}

/**
 * The workspace shapes this build reads.
 *
 * **A closed table**, the way the command policy's script families are: the
 * shapes are the ones projects actually use, and anything else is named in
 * the result rather than guessed at.
 */
const WORKSPACE_PATTERNS: readonly {
  readonly pattern: string
  readonly base: string
  readonly kind: 'directory' | 'recursive'
}[] = [
  { pattern: 'packages/*', base: 'packages', kind: 'directory' },
  { pattern: 'apps/*', base: 'apps', kind: 'directory' },
  { pattern: 'libs/*', base: 'libs', kind: 'directory' },
  { pattern: 'modules/*', base: 'modules', kind: 'directory' },
  { pattern: 'packages/**', base: 'packages', kind: 'recursive' },
]

/**
 * The packages a workspace declares, and the shapes this build did not read.
 *
 * **Pure with respect to the disk** — the readers are the caller's, so a test
 * can hand it a workspace it wrote.
 */
export async function detectWorkspace(input: {
  /** The workspace's roots — the folders the editor has open. */
  readonly roots: readonly string[]
  /** How a file is read. */
  readonly readFile: FileReader
  /** How a directory is listed. */
  readonly listDirectory: DirectoryReader
}): Promise<WorkspaceProfile> {
  const packages: WorkspacePackage[] = []
  const unreadable: { pattern: string; reason: string }[] = []

  for (const root of input.roots) {
    const declared = await declaredPatterns(root, input.readFile)

    // **The root is a package too** — the checkout's own ✅. It has its own
    // commands (a monorepo's root usually has a script that runs the whole
    // workspace ✅), and it is the fallback when the change is in no
    // package ✅ — because a change nobody could place is still a change in
    // *this* checkout ✅.
    packages.push(await aPackage(root, input.readFile))

    if (declared.length === 0) {
      // **One package, the root itself** — and it is already there ✅.
      continue
    }

    for (const pattern of declared) {
      const shape = WORKSPACE_PATTERNS.find((entry) => entry.pattern === pattern)
      if (shape === undefined) {
        unreadable.push({
          pattern,
          reason:
            'this build reads the workspace shapes it knows, and this shape is not one of them — so the packages under it were not read',
        })
        continue
      }

      for (const directory of await directoriesUnder(root, shape, input)) {
        packages.push(await aPackage(directory, input.readFile))
      }
    }
  }

  return { roots: [...input.roots], packages, unreadable }
}

/**
 * One package, and the project it holds.
 */
async function aPackage(
  root: string,
  readFile: FileReader,
): Promise<WorkspacePackage> {
  return {
    root,
    name: await packageName(root, readFile),
    project: await detectProject({ root, readFile }),
  }
}

/**
 * The workspace shapes a root declares.
 *
 * **Three places, and they are the project's own** — a `package.json`'s
 * `workspaces`, a `pnpm-workspace.yaml`, and a `lerna.json`. **Nothing else**
 * is read: a shape the project did not declare is not a shape it has.
 */
async function declaredPatterns(root: string, readFile: FileReader): Promise<string[]> {
  const patterns: string[] = []

  const packageText = await readFile(path.join(root, 'package.json'))
  if (packageText !== null) {
    try {
      const parsed = JSON.parse(packageText) as { workspaces?: unknown }
      patterns.push(...workspacePatterns(parsed.workspaces))
    } catch {
      // **A package.json that does not parse declares nothing** — the
      // detector reports that separately, and a workspace that cannot read
      // it is a workspace with one package.
    }
  }

  const pnpmText = await readFile(path.join(root, 'pnpm-workspace.yaml'))
  if (pnpmText !== null) {
    // **The block, read as lines.** The list is the indented lines under
    // `packages:`, and the block ends at the first line that is not indented
    // — so a file that declares something else after it does not have its
    // own keys read as packages.
    let inBlock = false
    for (const line of pnpmText.split('\n')) {
      if (!inBlock) {
        if (/^packages:\s*$/.test(line)) inBlock = true
        continue
      }
      if (line.trim() === '') continue
      if (!/^\s/.test(line)) break
      const match = /^\s*-\s*['"]?([^'"\n]+)['"]?\s*$/.exec(line)
      if (match?.[1] !== undefined) patterns.push(match[1].trim())
    }
  }

  const lernaText = await readFile(path.join(root, 'lerna.json'))
  if (lernaText !== null) {
    try {
      const parsed = JSON.parse(lernaText) as { packages?: unknown }
      patterns.push(...workspacePatterns(parsed.packages))
    } catch {
      // **A lerna.json that does not parse declares nothing.**
    }
  }

  return [...new Set(patterns)]
}

/**
 * The shapes a workspace declaration holds — an array, or the `packages` of
 * an object.
 */
function workspacePatterns(declared: unknown): string[] {
  const list = Array.isArray(declared)
    ? declared
    : typeof declared === 'object' && declared !== null
      ? (declared as { packages?: unknown }).packages
      : undefined
  if (!Array.isArray(list)) return []
  const patterns: string[] = []
  for (const entry of list) {
    if (typeof entry === 'string') patterns.push(entry)
  }
  return patterns
}

/**
 * The directories a shape reaches, that hold a package of their own.
 *
 * **A directory without a `package.json` is not a package** — the shape says
 * where packages may be, and the package's own file says it is one.
 */
async function directoriesUnder(
  root: string,
  shape: { readonly base: string; readonly kind: 'directory' | 'recursive' },
  input: { readonly readFile: FileReader; readonly listDirectory: DirectoryReader },
): Promise<string[]> {
  const found: string[] = []
  const base = path.join(root, shape.base)

  for (const entry of await input.listDirectory(base)) {
    if (entry.kind !== 'directory') continue
    const directory = path.join(base, entry.name)
    if ((await input.readFile(path.join(directory, 'package.json'))) !== null) {
      found.push(directory)
    }

    if (shape.kind !== 'recursive') continue

    // **The recursive shape reaches one level down** — and no further: the
    // closed table says what it reaches, and a shape that reached everything
    // would be a shape nobody could price.
    for (const inner of await input.listDirectory(directory)) {
      if (inner.kind !== 'directory') continue
      const nested = path.join(directory, inner.name)
      if ((await input.readFile(path.join(nested, 'package.json'))) !== null) {
        found.push(nested)
      }
    }
  }

  return found
}

/**
 * A package's own name, when its files name one.
 */
async function packageName(root: string, readFile: FileReader): Promise<string | undefined> {
  const text = await readFile(path.join(root, 'package.json'))
  if (text === null) return undefined
  try {
    const parsed = JSON.parse(text) as { name?: unknown }
    return typeof parsed.name === 'string' ? parsed.name : undefined
  } catch {
    return undefined
  }
}

/**
 * The package a change is in.
 *
 * **The nearest package that holds the changed files** — the deepest root
 * that is a prefix of their paths. A change in `packages/api/src/x.ts` of a
 * workspace whose root is `/repo` and whose packages are `/repo/packages/api`
 * and `/repo/packages/web` belongs to **`api`**, because its root is the
 * longest prefix.
 *
 * **`undefined` when no package holds the change** — and the answer is then
 * the honest one: the change is outside every package this build read.
 */
export function packageForChange(
  workspace: WorkspaceProfile,
  changedFiles: readonly string[],
): WorkspacePackage | undefined {
  let best: WorkspacePackage | undefined

  for (const file of changedFiles) {
    const owner = deepestPackageFor(workspace, file)
    if (owner === undefined) continue
    if (best === undefined || owner.root.length > best.root.length) best = owner
  }

  return best
}

/**
 * The packages a change touches, and the one it is in.
 *
 * **Both**, because a change that spans two packages is in one of them and
 * touches the other — and a report that said only "the change is in `api`"
 * would hide that `web` was touched too.
 *
 * **Each file is counted once** ✅ — by the **deepest** package that holds
 * it ✅. The checkout's own package holds every file under it ✅, so
 * counting every package that contains a file would say that every change
 * touches the root ✅ — and that is not what "touched" means ✅.
 */
export function packagesForChange(
  workspace: WorkspaceProfile,
  changedFiles: readonly string[],
): { readonly primary: WorkspacePackage | undefined; readonly touched: readonly WorkspacePackage[] } {
  const touched: WorkspacePackage[] = []

  for (const file of changedFiles) {
    const owner = deepestPackageFor(workspace, file)
    if (owner === undefined || touched.includes(owner)) continue
    touched.push(owner)
  }

  return { primary: packageForChange(workspace, changedFiles), touched }
}

/**
 * The **deepest** package that holds a file.
 *
 * **The deepest, not the first** ✅ — the checkout's own package is the first
 * one in the list ✅ and it holds every file under it ✅, so the first match
 * would always be the root ✅ and a change in a package would be said to be
 * in the root ✅.
 */
function deepestPackageFor(
  workspace: WorkspaceProfile,
  file: string,
): WorkspacePackage | undefined {
  let best: WorkspacePackage | undefined

  for (const candidate of workspace.packages) {
    if (!isInside(candidate.root, file)) continue
    if (best === undefined || candidate.root.length > best.root.length) best = candidate
  }

  return best
}
