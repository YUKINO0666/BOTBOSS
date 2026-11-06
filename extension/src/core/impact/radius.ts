import path from 'node:path'

import { z } from 'zod'

import type { FileReader } from '../project/detector'
import {
  javascriptImports,
  languageOf,
  pythonImports,
  type ExtractedImport,
  type ImpactLanguage,
} from './import-edges'
import { readProjectConfig, resolveImport, type ProjectConfig } from './resolve'

/**
 * The Impact Analyzer (E3-T3b).
 *
 * > the **blast radius** of the change, computed by pure code from the
 * > changed files' own imports
 *
 * **This is the product's first differentiator** — *Change Impact
 * Intelligence* — and it is **deterministic**. A model may *explain* the
 * radius (E3-T3); it may never invent it, and there is nothing here it could
 * invent it with: the analyzer reads files and follows import edges, and it
 * has no other input.
 *
 * ## What the radius is
 *
 * **The files the change reaches.** The changed file's own imports are the
 * seed, and the edges are followed from there — so the radius is the code
 * the change sits on top of, and **the path to each file is kept**, because
 * a path is what a risk hypothesis can point at (FR-03: *an evidence
 * reference into the diff*).
 *
 * ## What the analyzer refuses to guess
 *
 * - **A file in a language with no extractor** gets no radius, and the
 *   reason says so. **An empty radius is not the same answer** — an empty
 *   radius says *the change reaches nothing*, and that is a claim.
 * - **A file that is not there** — a deletion — gets no radius either: its
 *   imports cannot be read, and the analyzer says that instead of
 *   pretending the file reaches nothing.
 * - **An import that names nothing in the project** is recorded as
 *   `unresolved`, with the reason. It is not dropped, because a dropped
 *   edge is a radius with a hole in it that reads like a clean bill of
 *   health.
 *
 * ## It reads; it never writes
 *
 * The analyzer goes through the **file-reader seam**, so a test can hand it
 * a map of files instead of a disk, and it never touches the user's
 * repository — the extension's own rule (Q2 in the spec).
 */

/** One file the change reaches, and the way to it. */
export const ReachedFileSchema = z
  .object({
    /** The file, project-relative. */
    path: z.string(),
    /** The files walked to get there, starting with the changed file. */
    via: z.array(z.string()),
  })
  .strict()

/** What one changed file's radius is. */
export const ChangedImpactSchema = z
  .object({
    /** The changed file, project-relative. */
    path: z.string(),
    /** The language of the file. */
    language: z.enum(['javascript', 'python', 'unknown']),
    /** **Whether the radius was computed at all.** */
    computed: z.boolean(),
    /**
     * The files the change reaches.
     *
     * **Empty means nothing only when `computed` is true.** When it is
     * false, the reason says why there is nothing to show.
     */
    radius: z.array(ReachedFileSchema),
    /**
     * Why the radius is what it is.
     *
     * `null` when the radius is complete. **Not `null` when the radius was
     * not computed** — and not `null` when it was cut short, because a
     * radius that stops half-way is not the whole answer.
     */
    reason: z.string().nullable(),
  })
  .strict()

/** One import edge, and what it turned out to be. */
export const ImpactEdgeSchema = z
  .object({
    /** The file that made the import. */
    from: z.string(),
    /** The module, as the file wrote it. */
    specifier: z.string(),
    /** The file it names, when it names one. */
    to: z.string().nullable(),
    /** What the import turned out to be. */
    kind: z.enum(['internal', 'external', 'unresolved']),
    /**
     * Why the import is the kind it is — **when there is a reason to give**.
     *
     * **An unresolved edge carries its reason**, because *"the import points
     * outside the project"* and *"no file answers the import"* are different
     * facts, and an edge that said only "unresolved" would hide which one
     * happened. An edge that was followed, or that named a package, has no
     * reason to give: `null`.
     */
    reason: z.string().nullable(),
  })
  .strict()

/** The whole analysis. */
export const ImpactAnalysisSchema = z
  .object({
    /** What each changed file's radius is. */
    changed: z.array(ChangedImpactSchema),
    /** Every import edge that was followed. */
    edges: z.array(ImpactEdgeSchema),
    /** The files that were read to compute the radius. */
    read: z.array(z.string()),
    /** The things that could not be done, each with its reason. */
    problems: z.array(z.string()),
  })
  .strict()

/** One file the change reaches, and the way to it. */
export type ReachedFile = z.infer<typeof ReachedFileSchema>

/** What one changed file's radius is. */
export type ChangedImpact = z.infer<typeof ChangedImpactSchema>

/** One import edge, and what it turned out to be. */
export type ImpactEdge = z.infer<typeof ImpactEdgeSchema>

/** The whole analysis. */
export type ImpactAnalysis = z.infer<typeof ImpactAnalysisSchema>

/**
 * How many files one radius may reach.
 *
 * **The analyzer runs in somebody's editor**, on a repository the person did
 * not choose the size of — so the walk is bounded, and **the bound is
 * reported** rather than applied silently.
 */
const DEFAULT_MAX_FILES = 200

/** How many levels deep the walk may go. */
const DEFAULT_MAX_DEPTH = 25

/**
 * Compute the blast radius of a change.
 *
 * **The changed files are the only input that says what changed** — and the
 * radius of each one is computed from *that file*, never from another.
 */
export async function analyzeImpact(input: {
  /** The root of the project. */
  readonly root: string
  /** The changed files, project-relative. */
  readonly changed: readonly string[]
  /** How a file is read. */
  readonly readFile: FileReader
  /** The project's own configuration, when the caller has read it. */
  readonly config?: ProjectConfig
  /** The bounds on the walk. */
  readonly limits?: { readonly maxFiles?: number; readonly maxDepth?: number }
}): Promise<ImpactAnalysis> {
  const configuration =
    input.config === undefined
      ? await readProjectConfig({ root: input.root, readFile: input.readFile })
      : { config: input.config, problems: [] as readonly string[] }

  const maxFiles = input.limits?.maxFiles ?? DEFAULT_MAX_FILES
  const maxDepth = input.limits?.maxDepth ?? DEFAULT_MAX_DEPTH

  const edges: ImpactEdge[] = []
  const read: string[] = []
  const readSet = new Set<string>()
  const cache = new Map<string, string | null>()

  /**
   * Read one file, and remember that it was read.
   *
   * **Every read goes through here** — the extractor, the resolver's probes
   * and the walk itself — so the list of files that were read is the truth
   * and not a claim.
   *
   * **The path is absolute**, because that is what the file-reader seam
   * takes — the same seam the detector reads the project's files through.
   */
  const readOne = async (absolute: string): Promise<string | null> => {
    const cached = cache.get(absolute)
    if (cached !== undefined) return cached
    const text = await input.readFile(absolute)
    cache.set(absolute, text)
    if (text !== null && !readSet.has(absolute)) {
      readSet.add(absolute)
      read.push(path.relative(input.root, absolute).split(path.sep).join('/'))
    }
    return text
  }

  const changedImpacts: ChangedImpact[] = []

  for (const changedPath of input.changed) {
    const language = languageOf(changedPath)
    if (language === 'unknown') {
      changedImpacts.push({
        path: changedPath,
        language,
        computed: false,
        radius: [],
        reason:
          'the radius was not computed for this language — the analyzer has no extractor for it',
      })
      continue
    }

    const source = await readOne(path.join(input.root, changedPath))
    if (source === null) {
      changedImpacts.push({
        path: changedPath,
        language,
        computed: false,
        radius: [],
        reason:
          'the file is not in the working tree, so its imports could not be read',
      })
      continue
    }

    const reached: ReachedFile[] = []
    const visited = new Set<string>([changedPath])
    const queue: { readonly path: string; readonly via: readonly string[] }[] = [
      { path: changedPath, via: [changedPath] },
    ]
    let reason: string | null = null

    while (queue.length > 0) {
      const current = queue.shift() as { readonly path: string; readonly via: readonly string[] }

      // **The bound is on the walk, and the walk says so.**
      if (current.via.length - 1 > maxDepth) {
        reason = `the radius stops ${maxDepth} levels deep — the change may reach further`
        break
      }

      const text = await readOne(path.join(input.root, current.path))
      if (text === null) continue

      const statements: ExtractedImport[] =
        language === 'python' ? pythonImports(text) : javascriptImports(text)

      for (const statement of statements) {
        const resolution = await resolveImport({
          statement,
          from: current.path,
          language,
          root: input.root,
          config: configuration.config,
          readFile: readOne,
        })

        if (resolution.kind !== 'internal') {
          // **An external import and an unresolved one are both recorded** —
          // the second one especially, because it is the edge the radius
          // does *not* follow — **and the unresolved one carries its reason**,
          // because "unresolved" alone says nothing about which thing
          // happened.
          edges.push({
            from: current.path,
            specifier: statement.specifier,
            to: null,
            kind: resolution.kind,
            reason: resolution.kind === 'unresolved' ? resolution.reason : null,
          })
          continue
        }

        for (const target of resolution.paths) {
          edges.push({
            from: current.path,
            specifier: statement.specifier,
            to: target,
            kind: 'internal',
            reason: null,
          })
          // **A file already visited is not reached twice** — and a cycle
          // back to the changed file does not put the changed file in its
          // own radius.
          if (visited.has(target)) continue
          visited.add(target)
          const via = [...current.via, target]
          reached.push({ path: target, via })
          if (reached.length >= maxFiles) {
            reason = `the radius stops after ${maxFiles} files — the change may reach further`
            queue.length = 0
            break
          }
          queue.push({ path: target, via })
        }
      }
    }

    changedImpacts.push({
      path: changedPath,
      language,
      computed: true,
      radius: reached,
      reason,
    })
  }

  // **The schema is applied, not written down** (D-064): the shape is
  // parsed before the analysis is handed to anybody.
  return ImpactAnalysisSchema.parse({
    changed: changedImpacts,
    edges,
    read,
    problems: [...configuration.problems],
  })
}

/**
 * The language of a file, as the analyzer sees it.
 *
 * **It is exported so that the caller does not have to ask the extractor**
 * — and so that the language a file is judged by is the language the
 * extractor was chosen by.
 */
export { languageOf, type ImpactLanguage }
