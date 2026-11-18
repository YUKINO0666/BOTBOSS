import { describe, expect, it } from 'vitest'

import { analyseWorkspace } from '../src/core/project/context'
import type { FileReader } from '../src/core/project/detector'
import { detectWorkspace, type DirectoryReader } from '../src/core/project/workspace'

/**
 * The workspace's context (E4).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands. **Test discovery** — the project's existing tests,
 * > identified by **what they read**.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The change decides the package** — the nearest package that holds it.
 * 2. **The person may change it** — and a choice that is not among the
 *    packages is **refused**, not quietly replaced by the default.
 * 3. **A test is found by what it reads** — never by counting, and never by
 *    name-matching the changed file.
 * 4. **A change with no discoverable test says so** (E4-T5) — and so does a
 *    discovery that could not be made.
 */

/** The workspace this file works in. */
const ROOT = '/repo'

/** A workspace, written in a map. */
type Fixture = {
  readonly files: Record<string, string>
  readonly directories: Record<
    string,
    readonly { readonly name: string; readonly kind: 'file' | 'directory' }[]
  >
}

/** A package's own `package.json`. */
function aPackageJson(name: string): string {
  return JSON.stringify({
    name,
    version: '1.0.0',
    scripts: { test: 'vitest run' },
    devDependencies: { vitest: '^1.0.0' },
  })
}

/** A monorepo: the checkout, and two packages. */
function aMonorepo(): Fixture {
  return {
    files: {
      '/repo/package.json': JSON.stringify({
        name: 'root',
        version: '1.0.0',
        workspaces: ['packages/*'],
        scripts: { test: 'vitest run' },
      }),
      '/repo/packages/api/package.json': aPackageJson('@repo/api'),
      '/repo/packages/api/src/orders.ts': 'export function parseOrder() {}\n',
      '/repo/packages/api/src/orders.test.ts':
        "import { parseOrder } from './orders'\ndescribe('parseOrder', () => { parseOrder() })\n",
      '/repo/packages/web/package.json': aPackageJson('@repo/web'),
    },
    directories: {
      '/repo': [
        { name: 'packages', kind: 'directory' },
        { name: 'package.json', kind: 'file' },
      ],
      '/repo/packages': [
        { name: 'api', kind: 'directory' },
        { name: 'web', kind: 'directory' },
      ],
      '/repo/packages/api': [
        { name: 'src', kind: 'directory' },
        { name: 'package.json', kind: 'file' },
      ],
      '/repo/packages/api/src': [
        { name: 'orders.ts', kind: 'file' },
        { name: 'orders.test.ts', kind: 'file' },
      ],
      '/repo/packages/web': [{ name: 'package.json', kind: 'file' }],
    },
  }
}

/** The readers over a fixture. */
function readers(fixture: Fixture): {
  readFile: FileReader
  listDirectory: DirectoryReader
} {
  return {
    readFile: async (file) => fixture.files[file] ?? null,
    listDirectory: async (directory) => fixture.directories[directory] ?? [],
  }
}

/** The context of a fixture, for a change. */
async function aContext(
  fixture: Fixture,
  changedFiles: readonly string[],
  chosenPackageRoot?: string,
) {
  const { readFile, listDirectory } = readers(fixture)
  const workspace = await detectWorkspace({ roots: [ROOT], readFile, listDirectory })
  return analyseWorkspace({
    workspace,
    changedFiles,
    ...(chosenPackageRoot === undefined ? {} : { chosenPackageRoot }),
    readFile,
    listDirectory,
  })
}

describe('the change decides the package', () => {
  it('is the package that holds it', async () => {
    const context = await aContext(aMonorepo(), ['/repo/packages/api/src/orders.ts'])

    expect(context.primary?.root).toBe('/repo/packages/api')
    expect(context.chosen?.root).toBe('/repo/packages/api')
  })

  it('is the checkout itself when the change is in none of the packages', async () => {
    const context = await aContext(aMonorepo(), ['/repo/README.md'])

    // **The root is a package too** — it has its own commands, and it is
    // the fallback when the change is in no package.
    expect(context.primary?.root).toBe('/repo')
    expect(context.chosen?.root).toBe('/repo')
  })
})

describe('the person may change the package', () => {
  it('is the package they chose', async () => {
    const context = await aContext(
      aMonorepo(),
      ['/repo/packages/api/src/orders.ts'],
      '/repo/packages/web',
    )

    expect(context.primary?.root).toBe('/repo/packages/api')
    expect(context.chosen?.root).toBe('/repo/packages/web')
  })

  it('refuses a package that is not one of the workspace\'s', async () => {
    const context = await aContext(
      aMonorepo(),
      ['/repo/packages/api/src/orders.ts'],
      '/repo/packages/nowhere',
    )

    expect(context.chosen).toBeUndefined()
    expect(context.refusal).toContain('not one of the packages')
  })
})

describe('the tests that read the change', () => {
  it('are found by what they read', async () => {
    const context = await aContext(aMonorepo(), ['/repo/packages/api/src/orders.ts'])

    expect(context.discovery?.tests).toEqual(['src/orders.test.ts'])
    expect(context.discovery?.complete).toBe(true)
    expect(context.discovery?.unknown).toBe(false)
  })

  it('are the chosen package\'s own, and a change in another package is not this one', async () => {
    // **The web package has no test that reads the api's file** — and the
    // discovery is scoped to the package the run is for ✅. The change is
    // not in this package ✅, so there is nothing to say about its tests ✅
    // — and *"no test reads this change"* would be a claim about the wrong
    // scope ✅.
    const context = await aContext(
      aMonorepo(),
      ['/repo/packages/api/src/orders.ts'],
      '/repo/packages/web',
    )

    expect(context.discovery).toBeUndefined()
  })

  it('say so when the change is in the package and no test reads it', async () => {
    const fixture = aMonorepo()
    // **A file in the api package that no test reads.**
    fixture.files['/repo/packages/api/src/cart.ts'] = 'export const cart = 1\n'
    fixture.directories['/repo/packages/api/src'] = [
      ...(fixture.directories['/repo/packages/api/src'] ?? []),
      { name: 'cart.ts', kind: 'file' },
    ]

    const context = await aContext(fixture, ['/repo/packages/api/src/cart.ts'])

    expect(context.discovery?.tests).toEqual([])
    expect(context.discovery?.complete).toBe(true)
  })

  it('are absent when there is no change to read', async () => {
    const context = await aContext(aMonorepo(), [])

    // **"No test reads this change" about a change nobody read** would be a
    // claim nobody checked.
    expect(context.discovery).toBeUndefined()
  })

  it('are absent when the index read nothing at all', async () => {
    // **A workspace whose files cannot be listed** — the index reads
    // nothing ✅, and a discovery that said *"no test reads this change"*
    // about an index that read nothing would be a claim nobody checked ✅.
    const fixture = aMonorepo()
    const context = await aContext(
      { ...fixture, directories: {} },
      ['/repo/packages/api/src/orders.ts'],
    )

    expect(context.discovery).toBeUndefined()
    expect(context.problems.join(' ')).toContain('read no files')
  })
})
