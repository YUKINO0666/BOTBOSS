import { describe, expect, it } from 'vitest'

import {
  buildDependentIndex,
  describeDiscovery,
  listWorkspaceFiles,
  orderForDiscovery,
  testsForChange,
  type DependentIndex,
} from '../src/core/impact/dependents'
import type { FileReader } from '../src/core/project/detector'
import { isTestFile } from '../src/core/project/test-files'

/**
 * The dependents index (E4-T2, D-078).
 *
 * > **Test discovery** — the project's existing tests, identified by **what
 * > they read**, never by counting.
 *
 * ## The rules this file exists to keep
 *
 * 1. **A test is found by what it reads** — the file that changed, and the
 *    test that reads it. Never by counting, and never by name-matching the
 *    changed file.
 * 2. **A file that is not a test is not offered** — a module that reads the
 *    changed file is a dependent, but it is not a *test*, and the project's
 *    own convention says which is which.
 * 3. **The bound is reported** — when the index stopped early, the answer
 *    says it may be short, and a caller must not claim more than was read.
 * 4. **A framework this build does not know is said** — not "no tests", and
 *    not "all of them are tests".
 */

/** The workspace this file works in. */
const ROOT = '/repo'

/** A workspace, written in a map. */
type Fixture = {
  readonly files: Record<string, string>
  readonly directories: Record<string, readonly { readonly name: string; readonly kind: 'file' | 'directory' }[]>
}

/** A small JavaScript workspace: a module, a test that reads it, and a module that reads it too. */
function aWorkspace(): Fixture {
  return {
    files: {
      '/repo/src/orders/parse.ts': 'export function parseOrder() {}\n',
      '/repo/src/orders/parse.test.ts':
        "import { parseOrder } from './parse'\ndescribe('parseOrder', () => { parseOrder() })\n",
      '/repo/src/orders/index.ts': "export { parseOrder } from './parse'\n",
      '/repo/src/other/thing.ts': 'export const thing = 1\n',
      '/repo/package.json': JSON.stringify({
        name: 'sample',
        version: '1.0.0',
        scripts: { test: 'vitest run' },
        devDependencies: { vitest: '^1.0.0' },
      }),
    },
    directories: {
      '/repo': [
        { name: 'src', kind: 'directory' },
        { name: 'package.json', kind: 'file' },
      ],
      '/repo/src': [
        { name: 'orders', kind: 'directory' },
        { name: 'other', kind: 'directory' },
      ],
      '/repo/src/orders': [
        { name: 'parse.ts', kind: 'file' },
        { name: 'parse.test.ts', kind: 'file' },
        { name: 'index.ts', kind: 'file' },
      ],
      '/repo/src/other': [{ name: 'thing.ts', kind: 'file' }],
    },
  }
}

/** The readers over a fixture. */
function readers(fixture: Fixture): {
  readFile: FileReader
  listDirectory: (directory: string) => Promise<
    readonly { readonly name: string; readonly kind: 'file' | 'directory' }[]
  >
} {
  return {
    readFile: async (file) => fixture.files[file] ?? null,
    listDirectory: async (directory) => fixture.directories[directory] ?? [],
  }
}

/** The index over a fixture. */
async function anIndex(fixture: Fixture = aWorkspace()): Promise<DependentIndex> {
  const { readFile, listDirectory } = readers(fixture)
  const files = await listWorkspaceFiles({ root: ROOT, listDirectory })
  return buildDependentIndex({ root: ROOT, files, readFile })
}

// --- D-180: the test files are read first ------------------------------------
describe('the index reads the test files first', () => {
  it('puts the test files before the rest', () => {
    // **The discovery's question is *"which tests read this change"*** — and
    // **only a test file's own imports can answer it** ⇒ ⇒ ⇒ so the test
    // files are read first ⇒ ⇒ ⇒ and a workspace bigger than the bound
    // **still answers** ⇒ ⇒ ⇒ ⇒ (D-180 ✅ ✅).
    const ordered = orderForDiscovery(
      ['src/orders/parse.ts', 'src/orders/parse.test.ts', 'src/other/thing.ts'],
      (file) => file.endsWith('.test.ts'),
    )

    expect(ordered[0]).toBe('src/orders/parse.test.ts')
    expect(ordered[1]).toBe('src/orders/parse.ts')
  })

  it('keeps the order it had when it cannot say which file is a test', () => {
    // **Nothing is guessed** — a build that cannot say does not reorder.
    const files = ['src/orders/parse.ts', 'src/orders/parse.test.ts']
    expect(orderForDiscovery(files, () => false)).toEqual(files)
  })

  it('finds the test that reads the change even when the bound is small', async () => {
    // **The proof of the fix** ✅ ✅ — a workspace whose test file comes
    // **last** ✅, a bound of **one file** ✅ ⇒ ⇒ ⇒ and the answer is still
    // found ✅ ✅ ⇒ ⇒ ⇒ because the test file was read first ✅ ✅.
    const { readFile } = readers({
      files: {
        '/repo/src/orders/parse.ts': 'export function parseOrder() {}\n',
        '/repo/tests/parse.test.ts':
          "import { parseOrder } from '../src/orders/parse'\ndescribe('parseOrder', () => { parseOrder() })\n",
      },
      directories: {},
    })
    const files = ['src/orders/parse.ts', 'tests/parse.test.ts']

    const index = await buildDependentIndex({
      root: ROOT,
      files,
      readFile,
      limits: { maxFiles: 1 },
      // **The project's own convention** — and the index reads those files
      // first ✅ ✅ ⇒ ⇒ ⇒ so the bound of one file buys the file that can
      // answer the question ✅ ✅.
      isTest: (file) => file.endsWith('.test.ts'),
    })

    expect(index.read).toEqual(['tests/parse.test.ts'])
    const found = testsForChange({
      index,
      changed: ['src/orders/parse.ts'],
      isTest: (file) => file.endsWith('.test.ts'),
    })
    expect(found.tests).toEqual(['tests/parse.test.ts'])
  })
})

describe('a test is found by what it reads', () => {
  it('names the test that reads the file that changed', async () => {
    const index = await anIndex()

    const found = testsForChange({
      index,
      changed: ['src/orders/parse.ts'],
      isTest: (file) => isTestFile(file, 'vitest'),
    })

    expect(found.tests).toEqual(['src/orders/parse.test.ts'])
    expect(found.complete).toBe(true)
  })

  it('does not offer a module that reads the file but is not a test', async () => {
    const index = await anIndex()

    const found = testsForChange({
      index,
      changed: ['src/orders/parse.ts'],
      isTest: (file) => isTestFile(file, 'vitest'),
    })

    // **`src/orders/index.ts` reads the changed file** — and it is not a test,
    // so it is not offered as one.
    expect(index.dependents['src/orders/parse.ts']).toContain('src/orders/index.ts')
    expect(found.tests).not.toContain('src/orders/index.ts')
  })

  it('finds nothing when nothing reads the change', async () => {
    const index = await anIndex()

    const found = testsForChange({
      index,
      changed: ['src/other/thing.ts'],
      isTest: (file) => isTestFile(file, 'vitest'),
    })

    expect(found.tests).toEqual([])
  })

  it('is the project\'s own convention that says which file is a test', async () => {
    // **The same file, two frameworks** — and the answer differs, because the
    // framework is what says what a test is called.
    expect(isTestFile('src/orders/parse.test.ts', 'vitest')).toBe(true)
    expect(isTestFile('src/orders/parse.test.ts', 'pytest')).toBe(false)
    expect(isTestFile('tests/test_orders.py', 'pytest')).toBe(true)
    expect(isTestFile('src/orders/parse.ts', 'vitest')).toBe(false)
  })
})

describe('what the index cannot say, it says', () => {
  it('says the answer may be short when the bound was reached', async () => {
    const fixture = aWorkspace()
    const { readFile, listDirectory } = readers(fixture)
    const files = await listWorkspaceFiles({ root: ROOT, listDirectory })

    // **A bound of one file** — so the index stopped before it read the
    // test, and the answer must say so.
    const index = await buildDependentIndex({
      root: ROOT,
      files,
      readFile,
      limits: { maxFiles: 1 },
    })

    expect(index.limit.reached).toBe(true)

    const found = testsForChange({
      index,
      changed: ['src/orders/parse.ts'],
      isTest: (file) => isTestFile(file, 'vitest'),
    })

    expect(found.complete).toBe(false)
  })

  it('says it cannot say when the framework is not one this build reads', async () => {
    const index = await anIndex()

    const found = testsForChange({
      index,
      changed: ['src/orders/parse.ts'],
      isTest: (file) => isTestFile(file, 'some-framework-this-build-does-not-know'),
    })

    // **Not "no tests"** — this build cannot say which files are tests.
    expect(found.unknown).toBe(true)
  })
})

describe('the index reads the workspace, and says what it skipped', () => {
  it('does not read the directories the closed list names', async () => {
    const fixture: Fixture = {
      ...aWorkspace(),
      directories: {
        ...aWorkspace().directories,
        '/repo': [
          { name: 'src', kind: 'directory' },
          { name: 'node_modules', kind: 'directory' },
        ],
        '/repo/node_modules': [{ name: 'left-pad', kind: 'directory' }],
        // **The file inside it** — so the walk would reach it if the closed
        // list did not stop it. A list that stops at `node_modules` and a
        // list that does not have to be told the difference.
        '/repo/node_modules/left-pad': [{ name: 'index.js', kind: 'file' }],
      },
      files: {
        ...aWorkspace().files,
        '/repo/node_modules/left-pad/index.js': 'module.exports = 1\n',
      },
    }
    const { listDirectory } = readers(fixture)

    const files = await listWorkspaceFiles({ root: ROOT, listDirectory })

    // **The closed list** — and the skipped directories are named in the
    // module's own export, so a reader can see them.
    expect(files.some((file) => file.includes('node_modules'))).toBe(false)
    expect(files).toContain('src/orders/parse.ts')
  })
})

describe('the discovery says what it found, and what it cannot say', () => {
  it('names the tests that read the change', () => {
    expect(
      describeDiscovery({ tests: ['src/orders.test.ts'], complete: true, unknown: false }),
    ).toContain('src/orders.test.ts')
  })

  it('says no test reads the change — when that is what it read', () => {
    // **E4-T5** — a change with no discoverable test says so ✅, rather than
    // inventing one ✅.
    expect(describeDiscovery({ tests: [], complete: true, unknown: false })).toBe(
      'no test reads this change',
    )
  })

  it('does not say that when the answer may be short', () => {
    // **The index stopped at its bound** ✅ — so "no test reads this change"
    // would be a claim the extension did not earn ✅.
    const phrase = describeDiscovery({ tests: [], complete: false, unknown: false })

    expect(phrase).not.toBe('no test reads this change')
    expect(phrase).toContain('bound')
  })

  it('does not say that when this build cannot say which files are tests', () => {
    const phrase = describeDiscovery({ tests: [], complete: true, unknown: true })

    expect(phrase).not.toBe('no test reads this change')
    expect(phrase).toContain('cannot say')
  })
})
