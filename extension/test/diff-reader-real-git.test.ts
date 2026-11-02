import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { readDiff, type GitRunner } from '../src/core/git/diff-reader'

/**
 * The diff reader, against **real git**.
 *
 * > E1-T2: the diff reader — working tree, staged, a commit range — as a
 * > structured summary
 *
 * **Why a second file, when there is already one.** The recorded-git tests
 * are fast and precise, but they can only be as right as the recording: a
 * fixture written by hand from a *guess* about git's output agrees with the
 * parser that was written from the same guess. That is exactly what happened
 * — the parser read the line counts from one record and the path from the
 * next, the fixture said the same thing, every test was green, and **every
 * count after the first file was attached to the wrong file**.
 *
 * So this file asks **git itself**. The repository is real, the changes are
 * real, and the numbers are asserted against what was written by hand —
 * never against what git printed, which would only prove the reader is
 * consistent with itself.
 */
const exec = promisify(execFile)

/** Run git in the repository. */
async function git(root: string, args: readonly string[]): Promise<string> {
  const result = await exec('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: root })
  return result.stdout
}

/** The reader's seam, wired to the real git. */
function realGit(): GitRunner {
  return async (args, cwd) => {
    try {
      const result = await exec('git', ['-c', 'commit.gpgsign=false', ...args], {
        cwd,
        maxBuffer: 16 * 1024 * 1024,
      })
      return { code: 0, stdout: result.stdout, stderr: result.stderr }
    } catch (error) {
      const failure = error as { code?: number; stdout?: string; stderr?: string }
      return {
        code: failure.code ?? 1,
        stdout: failure.stdout ?? '',
        stderr: failure.stderr ?? String(error),
      }
    }
  }
}

describe('the reader against real git', () => {
  let root = ''

  beforeAll(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-diff-'))

    await git(root, ['init', '-q'])
    await git(root, ['config', 'user.email', 'test@example.invalid'])
    await git(root, ['config', 'user.name', 'BOT BOSS ARENA test'])

    // alpha.txt — three lines, later changed to four: one line removed, two
    // added.
    await writeFile(path.join(root, 'alpha.txt'), 'a\nb\nc\n', 'utf8')
    // beta.txt — one line, later changed to two: one line added.
    await writeFile(path.join(root, 'beta.txt'), 'x\n', 'utf8')
    // gamma.txt — renamed to delta.txt, and nothing else.
    await writeFile(path.join(root, 'gamma.txt'), 'g\n', 'utf8')
    // logo.png — a binary file, changed in place.
    await writeFile(path.join(root, 'logo.png'), Buffer.from([0x00, 0x01, 0x02, 0x03]))

    await git(root, ['add', '-A'])
    await git(root, ['commit', '-q', '-m', 'the first commit'])

    await writeFile(path.join(root, 'alpha.txt'), 'a\nc\nd\ne\n', 'utf8')
    await writeFile(path.join(root, 'beta.txt'), 'x\ny\n', 'utf8')
    await writeFile(path.join(root, 'logo.png'), Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04]))
    await git(root, ['mv', 'gamma.txt', 'delta.txt'])
    await git(root, ['add', '-A'])
  })

  afterAll(async () => {
    if (root !== '') await rm(root, { recursive: true, force: true })
  })

  it('gives every file the numbers of that file', async () => {
    const summary = await readDiff({
      cwd: root,
      scope: 'staged',
      runner: realGit(),
    })

    const byPath = new Map(summary.files.map((file) => [file.path, file]))

    // One line removed, two added — written by hand above.
    expect(byPath.get('alpha.txt')?.additions).toBe(2)
    expect(byPath.get('alpha.txt')?.deletions).toBe(1)

    // One line added.
    expect(byPath.get('beta.txt')?.additions).toBe(1)
    expect(byPath.get('beta.txt')?.deletions).toBe(0)

    // A rename: the numbers are zero, and the old name is remembered.
    expect(byPath.get('delta.txt')?.kind).toBe('renamed')
    expect(byPath.get('delta.txt')?.previousPath).toBe('gamma.txt')
    expect(byPath.get('delta.txt')?.additions).toBe(0)
    expect(byPath.get('delta.txt')?.deletions).toBe(0)

    // A binary file has no numbers, and that is not NaN.
    expect(byPath.get('logo.png')?.additions).toBe(0)
    expect(byPath.get('logo.png')?.deletions).toBe(0)

    expect(summary.additions).toBe(3)
    expect(summary.deletions).toBe(1)
  })

  it('reads the working tree as well as the staged changes', async () => {
    const summary = await readDiff({ cwd: root, scope: 'working-tree', runner: realGit() })

    // Everything was staged, so the working tree has nothing of its own —
    // **and that is a statement about the repository, not a null result.**
    expect(summary.files).toEqual([])
    expect(summary.additions).toBe(0)
  })
})
