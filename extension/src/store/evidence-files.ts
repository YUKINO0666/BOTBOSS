import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * The extension's evidence directory (E2-T4).
 *
 * ## Where the output goes
 *
 * **The output is a file, not a database row.** A test suite can print a
 * megabyte, and a database row is the wrong place for that — the arena makes
 * the same call for the same reason (D-036), and the shape of the record is
 * the same: **a path, a size and a digest.**
 *
 * The row says *where* the output is, *how big* it was and *what it hashed
 * to*, and the file itself sits in the extension's own evidence directory —
 * **never in the user's repository**, and never in the workspace the run was
 * about.
 *
 * ## The path cannot walk out of the directory
 *
 * **Every name is sanitised** and the result is **checked against the root**,
 * so a name can never reach a file outside. The name comes from the
 * extension's own code, so this is belt and braces — and belt and braces is
 * what a path deserves.
 */

/** Where the extension's evidence lives, unless the caller says otherwise. */
export const EXTENSION_EVIDENCE_ROOT = 'storage/extension'

/**
 * A name that may be used as a file name.
 *
 * **Everything that is not a letter, a digit, a dot or a dash becomes a
 * dash**, and the name is trimmed to something short. A name that could walk
 * out of the directory cannot survive this.
 */
export function safeName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned.length === 0 ? 'evidence' : cleaned.slice(0, 64)
}

/** The directory a run's evidence goes in. */
export function runEvidenceDirectory(root: string, runId: string): string {
  return path.join(root, safeName(runId))
}

/**
 * Write one piece of evidence, and describe it.
 *
 * **The digest is the first sixteen hex characters of a sha256** — the same
 * shape the arena's evidence store uses, so a reader who knows one knows the
 * other.
 */
export async function writeEvidenceFile(input: {
  /** The extension's evidence root. */
  readonly root: string
  /** The run the evidence belongs to. */
  readonly runId: string
  /** The file's name — it is sanitised. */
  readonly name: string
  /** What is in it. */
  readonly text: string
}): Promise<{ reference: string; bytes: number; digest: string }> {
  const directory = runEvidenceDirectory(input.root, input.runId)
  await mkdir(directory, { recursive: true })

  const fileName = safeName(input.name)
  const absolute = path.join(directory, fileName)
  if (!isInside(directory, absolute)) {
    throw new Error('an evidence file may not be written outside the directory of its run')
  }

  const body = Buffer.from(input.text, 'utf8')
  await writeFile(absolute, body)

  return {
    reference: path.join(safeName(input.runId), fileName),
    bytes: body.byteLength,
    digest: digestOf(body),
  }
}

/** The digest of some bytes — the first sixteen hex characters of a sha256. */
export function digestOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 16)
}

/** Is `candidate` inside `root`? */
export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(candidate))
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}
