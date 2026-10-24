import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

import { expect, test } from '@playwright/test'

/**
 * The build under test must be the build of the source under review.
 *
 * ## Why this test exists
 *
 * The PM once ran the suite and three tests failed: the arena page "claiming
 * a result", a defect id in the missions payload, and the not-deployed notice
 * on a live mission (`e2e/states.spec.ts`, lines 62, 122 and 263). All three
 * read the **same served page** — `/arena/m1-price-check`. The assertion
 * messages are gone, so the cause cannot be named with certainty, but a build
 * left over from an earlier state of the source explains all three at once:
 * old copy, old payload, old notice.
 *
 * That is the failure this test turns from three mysteries into one clear
 * message. `npm run test:e2e` builds first, so it can never happen there.
 * `npx playwright test` on its own can — it serves whatever is in `.next`.
 *
 * The rule: **a build older than the source it claims to be built from is not
 * the build under test.** Nothing else in the suite can tell, because the
 * suite is entitled to pass against a build that is not the code under
 * review — that is the dangerous direction, and this is the only check that
 * looks at it.
 */

/** Files that change what the build produces, outside `src/`. */
const WATCHED_FILES = ['package.json', 'next.config.ts', 'postcss.config.mjs', 'tsconfig.json']

/**
 * The most recently changed file under a directory, or null when it is empty.
 */
function newestUnder(root: string, dir: string): { path: string; mtimeMs: number } | null {
  let newest: { path: string; mtimeMs: number } | null = null

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)

    if (entry.isDirectory()) {
      const deeper = newestUnder(root, full)
      if (deeper && (!newest || deeper.mtimeMs > newest.mtimeMs)) newest = deeper
      continue
    }

    const { mtimeMs } = statSync(full)
    if (!newest || mtimeMs > newest.mtimeMs) {
      newest = { path: relative(root, full), mtimeMs }
    }
  }

  return newest
}

/**
 * Walk up from a directory until the project root is found.
 *
 * Playwright's `config.rootDir` is the test directory, not the project root,
 * and `process.cwd()` depends on where the command was typed. The project
 * root is the directory that holds both `package.json` and `src/` — no parent
 * of it does.
 */
function findProjectRoot(start: string): string {
  let dir = start

  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'src'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }

  return start
}

test('the build under test is not older than the source it was built from', async ({}, testInfo) => {
  const root = findProjectRoot(testInfo.config.rootDir)

  const buildId = join(root, '.next', 'BUILD_ID')
  expect(
    existsSync(buildId),
    `there is no .next/BUILD_ID at ${buildId} — the app was never built here. Run \`npm run build\` first.`,
  ).toBe(true)

  const builtAt = statSync(buildId).mtimeMs

  let newest: { path: string; mtimeMs: number } | null = null
  for (const candidate of [join(root, 'src'), ...WATCHED_FILES.map((file) => join(root, file))]) {
    if (!existsSync(candidate)) continue

    const stamp = statSync(candidate).isDirectory()
      ? newestUnder(root, candidate)
      : { path: relative(root, candidate), mtimeMs: statSync(candidate).mtimeMs }

    if (stamp && (!newest || stamp.mtimeMs > newest.mtimeMs)) newest = stamp
  }

  expect(newest, 'no source files were found to compare the build against').not.toBeNull()

  expect(
    builtAt,
    `the build is older than ${newest!.path} — the suite would be testing yesterday's code, and any failure would be about the wrong thing. Run \`npm run test:e2e\` (it builds first) instead of \`npx playwright test\`.`,
  ).toBeGreaterThanOrEqual(newest!.mtimeMs)
})
