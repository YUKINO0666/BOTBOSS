import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  MAX_GIT_OUTPUT_BYTES,
  spawnWithExecFile,
  type SpawnRunner,
} from '../src/core/execution/executor'
import { gitRunner, noAnswerReason } from '../src/core/git/git-runner'
import { readDiff } from '../src/core/git/diff-reader'

/**
 * A change that is too large to read (D-204).
 *
 * > the change could not be read, so a plan would be a guess — git could not
 * > give the changed lines (exit code 1): git was killed before it answered,
 * > so its answer is not one.
 *
 * ## What was wrong
 *
 * **Three things, and each one hid the next.**
 *
 * 1. **The reader's buffer was too small for a real change.** The extension
 *    read a diff through a buffer of two megabytes, and a change of two and
 *    a half megabytes was more than that — so the process was stopped
 *    mid-answer.
 * 2. **The two failures were the same number.** A buffer that overflowed and
 *    a process that ran out of time both arrive as *no exit code*, so the
 *    reason a reader saw could not tell them apart.
 * 3. **The reason named the wrong party.** It said *git was killed* — but
 *    git was not killed; the reader stopped it, because the reader's own
 *    bound was reached. A person reading that goes looking for a broken
 *    repository instead of a bound that is too small.
 *
 * **And a fourth thing, found while fixing the third:** the output of a
 * command was cut at a million characters *with a note saying so*, but the
 * output of **git** was cut the same way — and a diff cut in half names half
 * the files, so the analysis was about a change that was not the change.
 *
 * ## What this file proves
 *
 * - **A change bigger than the old bound is read whole** — through the real
 *   git, in a real repository.
 * - **A change that does not fit is a failure, not a partial answer** — and
 *   the reason names the bound.
 * - **A timeout is not an overflow** — the two are told apart, and each gets
 *   its own reason.
 */
const exec = promisify(execFile)

/** Run git in the repository. */
async function git(root: string, args: readonly string[]): Promise<string> {
  const result = await exec('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: root })
  return result.stdout
}

describe('a change too large to read', () => {
  let root = ''

  beforeAll(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-too-large-'))

    await git(root, ['init', '-q'])
    await git(root, ['config', 'user.email', 'test@example.invalid'])
    await git(root, ['config', 'user.name', 'BOT BOSS ARENA test'])
    await writeFile(path.join(root, 'big.txt'), 'one line\n', 'utf8')
    await git(root, ['add', '-A'])
    await git(root, ['commit', '-q', '-m', 'the first commit'])
  })

  afterAll(async () => {
    if (root !== '') await rm(root, { recursive: true, force: true })
  })

  it('reads a change that is bigger than the old two-megabyte bound', async () => {
    // **Bigger than the bound that used to stop it** — two and a half
    // megabytes of added lines, which is a diff body of about that size.
    const lines = Array.from({ length: 60_000 }, (_, index) => `line ${index} of a very large change`).join('\n')
    await writeFile(path.join(root, 'big.txt'), `${lines}\n`, 'utf8')

    const summary = await readDiff({
      cwd: root,
      scope: 'working-tree',
      runner: gitRunner(),
    })

    // **The file is named** — the change was read, not cut in half.
    expect(summary.files.map((file) => file.path)).toContain('big.txt')
    // **And its changed lines are there** — the body was not cut either.
    expect(summary.lines.length).toBeGreaterThan(60_000)
  }, 60_000)

  it('says the change is too large, and does not say git was killed', async () => {
    // **A seam that hands back an answer bigger than the reader allows.**
    const spawn: SpawnRunner = async () => ({
      code: 0,
      stdout: 'x'.repeat(MAX_GIT_OUTPUT_BYTES + 1),
      stderr: '',
      durationMs: 1,
    })

    const result = await gitRunner({ spawn })(['diff', '--unified=0'], '/workspace/project')

    // **A failure, not an empty answer dressed up as one.**
    expect(result.code).toBe(1)
    expect(result.stdout).toBe('')
    // **The reason names the bound** — the reader's own bound, not git's.
    expect(result.stderr).toContain('too large')
    expect(result.stderr).toContain(String(MAX_GIT_OUTPUT_BYTES))
    // **And it does not blame git** — git was not killed; the reader stopped it.
    expect(result.stderr).not.toContain('killed')
  }, 60_000)

  it('tells a timeout from an answer that did not fit', async () => {
    const overflow = await spawnWithExecFile({
      argv: ['node', '-e', 'process.stdout.write("x".repeat(5000))'],
      cwd: process.cwd(),
      timeoutMs: 30_000,
      maxBufferBytes: 1000,
    })

    // **The buffer overflowed** — and the reader is told which one it was.
    expect(overflow.code).toBeNull()
    expect(overflow.failure).toBe('output_limit')

    const timeout = await spawnWithExecFile({
      argv: ['node', '-e', 'setTimeout(() => {}, 60000)'],
      cwd: process.cwd(),
      timeoutMs: 300,
    })

    // **The process ran out of time** — a different thing, and it says so.
    expect(timeout.code).toBeNull()
    expect(timeout.failure).toBe('timeout')
  }, 30_000)

  it('gives each way of not answering its own reason', () => {
    expect(noAnswerReason('output_limit')).toContain('too large')
    expect(noAnswerReason('output_limit')).not.toContain('killed')
    expect(noAnswerReason('timeout')).toContain('killed')
    expect(noAnswerReason('timeout')).not.toContain('too large')
    expect(noAnswerReason(undefined)).toContain('did not answer')
  })
})
