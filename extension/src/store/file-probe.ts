import { lstat, readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import type { FileProbe } from '../core/evidence/collector'

import { digestOf } from './evidence-files'

/**
 * The extension's own probe (E2-T2).
 *
 * > How a path is measured — the **real** one, on the disk.
 *
 * ## What it measures
 *
 * - A **file**: its own bytes — the size and the digest of what is there.
 * - A **directory**: the **sorted list of its contents' paths and sizes** —
 *   so a directory's digest changes when its contents change, and **not** when
 *   the directory is merely touched.
 *
 * ## What it refuses to read
 *
 * **A symbolic link is not followed.** A project may hold a link that points
 * outside itself, and a probe that followed it would read a file the project
 * never contained — and put its digest in the report. So a link is counted
 * as an entry and **not opened** — and the path the probe was given is
 * measured the same way: **a link at the top answers `null`**, which is the
 * answer that says *the extension read nothing there*.
 *
 * **And a path that is not there answers `null`** — the answer that means
 * "there is no artefact here", which is the answer that keeps evidence that
 * does not exist out of the report.
 */

/** How deep the walk goes. A coverage report is not a tree of a million files. */
const MAX_DEPTH = 6

/** How many files the walk counts. */
const MAX_ENTRIES = 5_000

/**
 * The real probe.
 *
 * **It is the seam's implementation, not the seam itself** — the collector
 * takes a `FileProbe`, so a test can hand it a map and never touch a disk.
 */
export const fileProbe: FileProbe = async (absolute) => {
  // **A link is not followed here either.**
  //
  // **This was a defect, and it was found by writing the test.** The walk
  // below uses `lstat` and never opens a link — but the path *itself* was
  // measured with `stat`, and `stat` **follows** a link. So a project that
  // held a link named `coverage` pointing at a file outside itself would
  // have had that file read by the extension, and its digest put in the
  // report under the name of a report the project's own tool had written.
  //
  // So the top of the probe is measured with `lstat` too, and **a link
  // answers `null`** — which is the answer that says *the extension read
  // nothing there*. Nothing behind a link is opened, and no digest of it
  // reaches the report.
  const stats = await lstat(absolute).catch(() => null)
  if (stats === null) return null
  if (stats.isSymbolicLink()) return null

  if (stats.isFile()) {
    const bytes = await readFile(absolute)
    return { kind: 'file', bytes: bytes.byteLength, digest: digestOf(bytes) }
  }

  if (!stats.isDirectory()) return null

  const entries = await walk(absolute)
  const body = entries.map((entry) => `${entry.path}:${entry.bytes}`).join('\n')
  return {
    kind: 'directory',
    bytes: entries.reduce((total, entry) => total + entry.bytes, 0),
    digest: digestOf(Buffer.from(body, 'utf8')),
  }
}

/** One entry of a directory. */
type Entry = { path: string; bytes: number }

/**
 * Walk a directory.
 *
 * **A link is counted but not opened**, and **the walk stops** at the depth
 * and the number of entries — a probe that walked a whole `node_modules`
 * would be slower than the test it was measuring.
 */
async function walk(root: string): Promise<Entry[]> {
  const entries: Entry[] = []

  const visit = async (directory: string, depth: number): Promise<void> => {
    if (depth > MAX_DEPTH) return
    if (entries.length >= MAX_ENTRIES) return

    const names = await readdir(directory).catch(() => [] as string[])
    for (const name of names.sort()) {
      if (entries.length >= MAX_ENTRIES) return
      const absolute = path.join(directory, name)
      const info = await lstat(absolute).catch(() => null)
      if (info === null) continue

      if (info.isSymbolicLink()) {
        // **A link is named, not opened.** Its size is the link's own, and
        // nothing behind it is read.
        entries.push({ path: path.relative(root, absolute), bytes: info.size })
        continue
      }
      if (info.isDirectory()) {
        entries.push({ path: path.relative(root, absolute), bytes: info.size })
        await visit(absolute, depth + 1)
        continue
      }
      entries.push({ path: path.relative(root, absolute), bytes: info.size })
    }
  }

  await visit(root, 0)
  return entries
}
