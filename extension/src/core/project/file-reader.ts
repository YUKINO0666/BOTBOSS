import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

import { isInside } from '../planning/command-policy'
import type { FileReader } from './detector'
import type { SecretFileReader } from './env-secrets'
import type { DirectoryReader } from './workspace'

/**
 * The real file reader.
 *
 * > the project's own files (`package.json` scripts, `pytest.ini`, `Makefile`, …)
 *
 * **The detector reads through a seam**, so that a test can hand it a map of
 * files instead of a disk. This is the other end of that seam: the one that
 * goes to the disk, and the one that is used when there is no editor.
 *
 * **It refuses to read outside the workspace.** The detector asks for names
 * it knows (`package.json`, `pytest.ini`, …) and joins them to the root, so
 * nothing should ever point elsewhere — but "should never" is not "cannot",
 * and this is a file reader in a tool that runs commands. A path outside the
 * root is **not read**; it is answered with `null`, exactly as a file that is
 * not there is.
 */
export function fileReader(root: string): FileReader {
  const base = path.resolve(root)
  return async (file) => {
    if (!isInside(base, file)) return null
    try {
      return await readFile(file, 'utf8')
    } catch {
      // A file that cannot be read is a file that is not there, as far as the
      // detector is concerned. The reason is not the detector's business.
      return null
    }
  }
}

/**
 * The real **directory** reader (E4-T1).
 *
 * > a workspace with several packages; each package's own commands
 *
 * **The detector reads files; the workspace needs to see the directories.**
 * A monorepo's packages are found by *listing* the shapes the project
 * declared — `packages/*` means the directories inside `packages` — and a
 * file reader cannot list anything.
 *
 * **It refuses to list outside the workspace**, with the same rule the file
 * reader has: a path outside the root is **not read**, and a directory that
 * cannot be listed answers with **nothing** — which is honest, because the
 * packages it could not see are not claimed.
 *
 * **Only the names** are answered — a directory's entries, not their
 * contents. The workspace then asks for the files it wants by name, through
 * the file reader ✅.
 */
export function directoryReader(root: string): DirectoryReader {
  const base = path.resolve(root)
  return async (directory) => {
    if (!isInside(base, directory)) return []
    try {
      const entries = await readdir(directory, { withFileTypes: true })
      return entries.map((entry) => ({
        name: entry.name,
        kind: entry.isDirectory() ? ('directory' as const) : ('file' as const),
      }))
    } catch {
      // **A directory that cannot be listed answers with nothing.** The
      // reason is not the workspace's business, and the packages that are not
      // there are not claimed.
      return []
    }
  }
}

/**
 * The readers over a **workspace with several roots** (E4-T1).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands.
 *
 * **Each root keeps its own boundary** ✅ — the file reader of one root
 * refuses a path outside that root ✅, and this is the composition of those
 * readers ✅ rather than a reader with a wider boundary ✅. So a path in the
 * second folder is read by the second folder's reader ✅, and a path outside
 * every folder is read by none of them ✅.
 */
export function workspaceReaders(roots: readonly string[]): {
  readFile: FileReader
  listDirectory: DirectoryReader
} {
  const readers = roots.map((root) => ({
    file: fileReader(root),
    directory: directoryReader(root),
  }))

  return {
    readFile: async (file) => {
      for (const reader of readers) {
        const text = await reader.file(file)
        if (text !== null) return text
      }
      return null
    },
    listDirectory: async (directory) => {
      for (const reader of readers) {
        const entries = await reader.directory(directory)
        if (entries.length > 0) return entries
      }
      return []
    },
  }
}

/**
 * The real **secret file** reader.
 *
 * > the project's own secret files — `.env`, `.env.local` — and the **values**
 * > in them are the credentials the prompt must not carry
 *
 * **It tells "not there" from "could not be read",** and the detector's
 * reader does not — the detector answers a missing file and an unreadable
 * one the same way, because for the detector they are the same thing. Here
 * they are **not** the same thing:
 *
 * - **not there** → there is nothing to watch for, and the prompt may go;
 * - **could not be read** → the extension cannot say what the project holds,
 *   so it cannot say the prompt is free of it, and **the prompt does not
 *   go**.
 *
 * So this reader answers with the reason, and the caller refuses.
 *
 * **A path outside the workspace is refused** — and refused as *unreadable*,
 * not as *absent*: a file the extension was not allowed to read is a file it
 * cannot vouch for.
 */
export function secretFileReader(root: string): SecretFileReader {
  const base = path.resolve(root)
  return async (file) => {
    if (!isInside(base, file)) {
      return { ok: false, reason: 'the path is outside the workspace' }
    }
    try {
      return { ok: true, text: await readFile(file, 'utf8') }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code
      if (code === 'ENOENT') return null
      return { ok: false, reason: code === undefined ? 'the file could not be read' : code }
    }
  }
}
