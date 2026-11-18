import path from 'node:path'

/**
 * The project's own **test files** (E4-T2).
 *
 * > **Test discovery** — the project's existing tests, identified by **what
 * > they read**, never by counting.
 *
 * ## Two different questions
 *
 * - **"Which test would show this change?"** — answered by **what the test
 *   reads**: the dependents index (`../impact/dependents.ts`) says which test
 *   files read the files that changed. **That** is the discovery, and it is
 *   why the index is a workspace index and not a list of test names.
 * - **"Is this file a test at all?"** — answered by **the project's own
 *   convention**, which its test framework declares: `vitest` and `jest` read
 *   `*.test.ts` and `*.spec.ts`, `pytest` reads `test_*.py` and `*_test.py`.
 *
 * ## What it does not guess
 *
 * **A project whose framework this build does not know has no test files.**
 * Not "all of them are tests", and not "none of them are" — **the answer is
 * that this build cannot say**, and the caller says so. A file that is
 * really a test but is named `check.ts` would be missed by the table, and the
 * table is **the project's own convention**, not a guess about the file's
 * contents.
 */

/** The shapes each framework reads, in the framework's own words. */
const TEST_FILE_SHAPES: Record<string, readonly RegExp[]> = {
  vitest: [/\.(test|spec)\.[cm]?[jt]sx?$/],
  jest: [/\.(test|spec)\.[cm]?[jt]sx?$/],
  pytest: [/(^|\/)test_[^/]*\.py$/, /_test\.py$/],
  'pytest-unittest': [/(^|\/)test_[^/]*\.py$/, /_test\.py$/],
}

/**
 * Is this file a test, by the project's own convention?
 *
 * **`undefined` when the framework is not one this build reads** — and the
 * difference matters: `false` says *"this is not a test"*, and `undefined`
 * says *"this build cannot say"*.
 */
export function isTestFile(
  file: string,
  testFramework: string | null | undefined,
): boolean | undefined {
  if (testFramework === null || testFramework === undefined) return undefined
  const shapes = TEST_FILE_SHAPES[testFramework.toLowerCase()]
  if (shapes === undefined) return undefined
  const normalised = file.split(path.sep).join('/')
  return shapes.some((shape) => shape.test(normalised))
}

/**
 * The frameworks this build reads the test shapes of.
 *
 * **A closed list** — so a caller can say *"this build does not know how
 * this framework names its tests"*, which is a fact, rather than guessing.
 */
export function knownTestFrameworks(): readonly string[] {
  return Object.keys(TEST_FILE_SHAPES)
}
