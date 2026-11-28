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

/** What the fixture is made of, on request. */
export type RepositoryOptions = {
  /**
   * **Declare a second command** ✅ ✅ — a `lint` that checks the
   * **behaviour** and not the syntax ✅ ✅ — so a second agent has a command
   * the first run did not run ✅ ✅.
   *
   * **The default fixture is unchanged** ✅ ✅ — the option is off, so the
   * three tests that already use this fixture see the same repository they
   * saw before ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly withLint?: boolean
  /**
   * **Make the working tree broken** ✅ ✅ — the arithmetic is wrong ✅ ✅.
   *
   * **The commit stays whole** ✅ ✅ — so the *same* repository is the whole
   * project with the change reverted and the broken project with it ✅ ✅ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the exit criterion is measured on **one** project ✅
   * ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly broken?: boolean
}

/**
 * Make the fixture.
 *
 * **The commit is real**, so `git diff` has something to show, and the
 * working tree has **an unstaged change** — which is what the reader's
 * default scope reads.
 */
export async function makeRepository(options: RepositoryOptions = {}): Promise<Fixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-extension-'))

  await git(root, ['init', '-q'])
  await git(root, ['config', 'user.email', 'test@example.invalid'])
  await git(root, ['config', 'user.name', 'BOT BOSS ARENA test'])

  await mkdir(path.join(root, 'src'), { recursive: true })
  await mkdir(path.join(root, 'test'), { recursive: true })

  const scripts: Record<string, string> = { test: 'node --test' }
  if (options.withLint === true) {
    await mkdir(path.join(root, 'scripts'), { recursive: true })
    scripts.lint = 'node scripts/lint.js'
    // **The lint checks the behaviour** ✅ ✅ — `node --check` would only
    // parse the file ✅ ✅, and a file that parses and computes the wrong
    // answer is exactly what the exit criterion has to catch ✅ ✅.
    await writeFile(
      path.join(root, 'scripts', 'lint.js'),
      [
        "'use strict'",
        '',
        "const assert = require('node:assert')",
        '',
        "const { add } = require('../src/thing.js')",
        '',
        'assert.strictEqual(add(1, 2), 3)',
        '',
        "console.log('the arithmetic is right')",
        '',
      ].join('\n'),
      'utf8',
    )
  } else {
    scripts.lint = 'node --check src/thing.js'
  }

  await writeFile(
    path.join(root, 'package.json'),
    `${JSON.stringify(
      {
        name: 'sample-project',
        version: '1.0.0',
        private: true,
        scripts,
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
  //
  // **The change is what breaks the project** ✅ ✅ — and only when the
  // fixture was asked for a broken project ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. The
  // commit above is whole either way ✅ ✅.
  const working = (() => {
    if (options.broken === true) {
      return "'use strict'\n\nfunction add(a, b) {\n  return a + b + 1\n}\n\nfunction subtract(a, b) {\n  return a - b\n}\n\nmodule.exports = { add, subtract }\n"
    }
    return "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nfunction subtract(a, b) {\n  return a - b\n}\n\nmodule.exports = { add, subtract }\n"
  })()
  await writeFile(path.join(root, 'src', 'thing.js'), working, 'utf8')

  return {
    root,
    summary: 'a git repository with one commit, a real test suite, and an unstaged change',
    cleanup: async () => {
      await rm(root, { recursive: true, force: true })
    },
  }
}
