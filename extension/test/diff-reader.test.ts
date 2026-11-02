import { describe, expect, it } from 'vitest'

import { readDiff, type GitResult, type GitRunner } from '../src/core/git/diff-reader'

/**
 * The diff reader (E1-T2).
 *
 * > working tree, staged, a commit range — as a structured summary (files,
 * > symbols, kinds of change)
 *
 * **It reads git's own words.** The three calls it makes are all read-only
 * (`--name-status`, `--numstat`, `--unified=0`), and the test hands in a
 * **recorded** git so the parsing is proved against known output rather than
 * against whatever git happens to print today.
 *
 * ## Rule 9
 *
 * The parsing has cases that must fail if the parser is wrong: **a rename
 * (two paths)**, **a file with no numbers** (a binary file), and **a symbol
 * that is not a symbol** (a line that merely mentions one).
 */

/** Git's NUL-separated output, built without the octal escape a literal would need. */
function nul(...parts: string[]): string {
  return `${parts.join('\0')}\0`
}

/** A recorded git: it answers the three questions the reader asks. */
function recordedGit(outputs: {
  names: string
  numstat: string
  lines: string
}): GitRunner {
  return async (args): Promise<GitResult> => {
    if (args.includes('--name-status')) {
      return { code: 0, stdout: outputs.names, stderr: '' }
    }
    if (args.includes('--numstat')) {
      return { code: 0, stdout: outputs.numstat, stderr: '' }
    }
    return { code: 0, stdout: outputs.lines, stderr: '' }
  }
}

/** The reader, over a recorded git. */
async function read(git: GitRunner, scope: 'working-tree' | 'staged' | 'range' = 'working-tree') {
  return readDiff({
    cwd: '/workspace/project',
    scope,
    runner: git,
    ...(scope === 'range' ? { range: { from: 'a', to: 'b' } } : {}),
  })
}

describe('the reader asks git the three questions', () => {
  it('asks for the name status, the numbers and the changed lines', async () => {
    const asked: string[][] = []
    const runner: GitRunner = async (args) => {
      asked.push([...args])
      return { code: 0, stdout: '', stderr: '' }
    }
    await readDiff({ cwd: '/workspace/project', scope: 'working-tree', runner })

    expect(asked).toHaveLength(3)
    expect(asked.every((args) => args[0] === 'diff')).toBe(true)
    expect(asked.some((args) => args.includes('--name-status'))).toBe(true)
    expect(asked.some((args) => args.includes('--numstat'))).toBe(true)
    expect(asked.some((args) => args.includes('--unified=0'))).toBe(true)
  })

  it('asks for the staged changes when the scope is staged', async () => {
    const asked: string[][] = []
    const runner: GitRunner = async (args) => {
      asked.push([...args])
      return { code: 0, stdout: '', stderr: '' }
    }
    await readDiff({ cwd: '/workspace/project', scope: 'staged', runner })
    expect(asked.every((args) => args.includes('--cached'))).toBe(true)
  })

  it('asks for the two commits when the scope is a range', async () => {
    const asked: string[][] = []
    const runner: GitRunner = async (args) => {
      asked.push([...args])
      return { code: 0, stdout: '', stderr: '' }
    }
    const summary = await readDiff({
      cwd: '/workspace/project',
      scope: 'range',
      range: { from: 'abc123', to: 'def456' },
      runner,
    })
    expect(asked.every((args) => args.includes('abc123..def456'))).toBe(true)
    expect(summary.range).toEqual({ from: 'abc123', to: 'def456' })
  })
})

describe('the reader names what changed', () => {
  it('reads a modified file with its numbers', async () => {
    const summary = await read(
      recordedGit({
        names: nul('M', 'src/thing.ts'),
        numstat: nul('12\t3\tsrc/thing.ts'),
        lines: '--- a/src/thing.ts\n+++ b/src/thing.ts\n@@ -1 +1 @@\n-old\n+export const answer = 42\n',
      }),
    )

    expect(summary.files).toHaveLength(1)
    expect(summary.files[0]?.path).toBe('src/thing.ts')
    expect(summary.files[0]?.kind).toBe('modified')
    expect(summary.files[0]?.additions).toBe(12)
    expect(summary.files[0]?.deletions).toBe(3)
    expect(summary.additions).toBe(12)
    expect(summary.deletions).toBe(3)
  })

  it('reads an added file, a removed file and a rename', async () => {
    const summary = await read(
      recordedGit({
        names: nul('A', 'src/new.ts', 'D', 'src/old.ts', 'R100', 'src/before.ts', 'src/after.ts'),
        numstat: nul('1\t0\tsrc/new.ts', '0\t4\tsrc/old.ts', '2\t2\t', 'src/before.ts', 'src/after.ts'),
        lines: '',
      }),
    )

    expect(summary.files.map((file) => file.kind)).toEqual(['added', 'removed', 'renamed'])
    expect(summary.files[2]?.path).toBe('src/after.ts')
    expect(summary.files[2]?.previousPath).toBe('src/before.ts')
  })

  /**
   * **Each file's numbers belong to that file.**
   *
   * This is the case the parser got wrong: the counts and the path are in the
   * **same** record, and a rename's two paths are the **next** two records.
   * Read the layout wrongly and the counts slide onto the wrong files — the
   * first file is right, the second has the third file's numbers, and from
   * the sixth on every file shows no change at all. So the numbers are
   * asserted **per file**, and the totals are asserted too: a parser that
   * drops records cannot add up.
   */
  it('gives every file its own numbers', async () => {
    const summary = await read(
      recordedGit({
        names: nul('A', 'src/new.ts', 'D', 'src/old.ts', 'R100', 'src/before.ts', 'src/after.ts'),
        numstat: nul('1\t0\tsrc/new.ts', '0\t4\tsrc/old.ts', '2\t2\t', 'src/before.ts', 'src/after.ts'),
        lines: '',
      }),
    )

    expect(summary.files.map((file) => [file.path, file.additions, file.deletions])).toEqual([
      ['src/new.ts', 1, 0],
      ['src/old.ts', 0, 4],
      ['src/after.ts', 2, 2],
    ])
    expect(summary.additions).toBe(3)
    expect(summary.deletions).toBe(6)
  })

  it('reads a binary file as no numbers rather than as NaN', async () => {
    const summary = await read(
      recordedGit({
        names: nul('M', 'logo.png'),
        numstat: nul('-\t-\tlogo.png'),
        lines: '',
      }),
    )
    expect(summary.files[0]?.additions).toBe(0)
    expect(summary.files[0]?.deletions).toBe(0)
  })
})

describe('the symbols are candidates, not a symbol table', () => {
  it('names a declaration the changed line looks like', async () => {
    const summary = await read(
      recordedGit({
        names: nul('M', 'src/thing.ts'),
        numstat: nul('1\t0\tsrc/thing.ts'),
        lines: '--- a/src/thing.ts\n+++ b/src/thing.ts\n@@ -1 +1 @@\n+export function answer() {\n',
      }),
    )
    expect(summary.files[0]?.symbols).toEqual(['answer'])
  })

  it('does not claim a symbol from a line that merely mentions one', async () => {
    const summary = await read(
      recordedGit({
        names: nul('M', 'src/thing.ts'),
        numstat: nul('1\t0\tsrc/thing.ts'),
        lines: '--- a/src/thing.ts\n+++ b/src/thing.ts\n@@ -1 +1 @@\n+// answer() was here once\n',
      }),
    )
    expect(summary.files[0]?.symbols).toEqual([])
  })

  it('finds a declaration in another language\'s shape', async () => {
    const summary = await read(
      recordedGit({
        names: nul('M', 'src/lib.rs'),
        numstat: nul('1\t0\tsrc/lib.rs'),
        lines: '--- a/src/lib.rs\n+++ b/src/lib.rs\n@@ -1 +1 @@\n+pub fn add(a: i32) -> i32 {\n',
      }),
    )
    expect(summary.files[0]?.symbols).toEqual(['add'])
  })
})

describe('a path with a space in it is still a path', () => {
  it('reads the whole name, NUL-separated', async () => {
    const summary = await read(
      recordedGit({
        names: nul('A', 'src/a file with spaces.ts'),
        numstat: nul('3\t0\tsrc/a file with spaces.ts'),
        lines: '',
      }),
    )
    expect(summary.files[0]?.path).toBe('src/a file with spaces.ts')
  })
})

/**
 * **A git that failed is not a diff with no changes.**
 *
 * The alternative is the worst kind of wrong: git prints its complaint on
 * stderr, the reader sees an empty stdout, and the analysis says the project
 * has no changes — which is a statement about the world that nothing checked.
 */
describe('a git that failed is an error, not an empty diff', () => {
  it('refuses to read when git could not give the file list', async () => {
    const runner: GitRunner = async (args) => {
      if (args.includes('--name-status')) {
        return { code: 128, stdout: '', stderr: 'fatal: not a git repository' }
      }
      return { code: 0, stdout: '', stderr: '' }
    }

    await expect(read(runner)).rejects.toThrow(/could not give the file list/)
  })

  it('says which question git could not answer', async () => {
    const runner: GitRunner = async (args) => {
      if (args.includes('--numstat')) {
        return { code: 1, stdout: '', stderr: 'numstat: broken' }
      }
      return { code: 0, stdout: '', stderr: '' }
    }

    await expect(read(runner)).rejects.toThrow(/the line counts/)
  })

  it('keeps git\'s own words in the error', async () => {
    const runner: GitRunner = async (args) => {
      if (args.includes('--unified=0')) {
        return { code: 1, stdout: '', stderr: 'fatal: bad revision' }
      }
      return { code: 0, stdout: '', stderr: '' }
    }

    await expect(read(runner)).rejects.toThrow(/fatal: bad revision/)
  })
})
