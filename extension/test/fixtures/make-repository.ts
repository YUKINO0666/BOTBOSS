import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

/**
 * A real repository, with a real test suite.
 *
 * > E1's exit criterion: against a **real repository with a real test suite**,
 * > the extension proposes a command; a person approves it **by name**; the
 * > command runs and its output is captured.
 *
 * **The repository is real.** It is a git repository with a commit in it, and
 * a change in the working tree on top — so the diff reader reads a real
 * diff, and the project detector reads a real `package.json`.
 *
 * **The test suite is real too, and it needs nothing installed.** The
 * project's `test` script is `node --test`, which is Node's own runner: it
 * runs the tests in `test/`, prints a TAP summary, and exits with the
 * runner's own code. **No `npm install`, no network, no dependencies** —
 * which matters, because a fixture that needed an install would need the
 * network to prove anything.
 */
const exec = promisify(execFile)

/** Run git in the repository, and fail loudly if it does not work. */
async function git(root: string, args: readonly string[]): Promise<string> {
  const result = await exec('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: root })
  return result.stdout
}

/** The repository a test can analyse. */
export type Fixture = {
  /** The repository's root. */
  readonly root: string
  /** What the fixture is made of, in words. */
  readonly summary: string
  /** Remove the fixture. */
  readonly cleanup: () => Promise<void>
}

/**
 * Make the fixture.
 *
 * **The commit is real**, so `git diff` has something to show, and the
 * working tree has **an unstaged change** — which is what the reader's
 * default scope reads.
 */
export async function makeRepository(): Promise<Fixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-extension-'))

  await git(root, ['init', '-q'])
  await git(root, ['config', 'user.email', 'test@example.invalid'])
  await git(root, ['config', 'user.name', 'BOT BOSS ARENA test'])

  await mkdir(path.join(root, 'src'), { recursive: true })
  await mkdir(path.join(root, 'test'), { recursive: true })

  await writeFile(
    path.join(root, 'package.json'),
    `${JSON.stringify(
      {
        name: 'sample-project',
        version: '1.0.0',
        private: true,
        scripts: { test: 'node --test', lint: 'node --check src/thing.js' },
      },
      null,
      2,
    )}\n`,
    'utf8',
  )
  await writeFile(
    path.join(root, 'src', 'thing.js'),
    "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nmodule.exports = { add }\n",
    'utf8',
  )
  await writeFile(
    path.join(root, 'test', 'sample.test.js'),
    [
      "const test = require('node:test')",
      "const assert = require('node:assert')",
      "const { add } = require('../src/thing.js')",
      '',
      "test('adds two numbers', () => {",
      '  assert.strictEqual(add(1, 2), 3)',
      '})',
      '',
    ].join('\n'),
    'utf8',
  )

  await git(root, ['add', '-A'])
  await git(root, ['commit', '-q', '-m', 'the first commit'])

  // A change in the working tree, on top of the commit.
  await writeFile(
    path.join(root, 'src', 'thing.js'),
    "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nfunction subtract(a, b) {\n  return a - b\n}\n\nmodule.exports = { add, subtract }\n",
    'utf8',
  )

  return {
    root,
    summary: 'a git repository with one commit, a real test suite, and an unstaged change',
    cleanup: async () => {
      await rm(root, { recursive: true, force: true })
    },
  }
}
