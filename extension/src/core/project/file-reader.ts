import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { isInside } from '../planning/command-policy'
import type { FileReader } from './detector'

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
