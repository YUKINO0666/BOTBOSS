import { describe, expect, it } from 'vitest'

import type { FileReader } from '../src/core/project/detector'
import {
  detectWorkspace,
  packageForChange,
  packagesForChange,
  type DirectoryReader,
} from '../src/core/project/workspace'

/**
 * The workspace (E4-T1).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands.
 *
 * ## The rules this file exists to keep
 *
 * 1. **Each package is its own project** — its own commands, read from its
 *    own files. A monorepo whose two packages declare different test
 *    commands is the case this exists for.
 * 2. **The change decides the package** — the nearest package that holds it,
 *    and the deepest root that is a prefix of its paths.
 * 3. **A shape this build does not read is said, not skipped** — the packages
 *    that *were* read, and the reason for the rest.
 * 4. **Multi-root** — several folders are several packages.
 */

/** A workspace, written in a map. */
type WorkspaceFixture = {
  /** The files, by absolute path. */
  readonly files: Record<string, string>
  /** The directories, by absolute path — the entries in each. */
  readonly directories: Record<string, readonly { readonly name: string; readonly kind: 'file' | 'directory' }[]>
}

/** The readers over a fixture. */
function readers(fixture: WorkspaceFixture): {
  readFile: FileReader
  listDirectory: DirectoryReader
} {
  return {
    readFile: async (file) => fixture.files[file] ?? null,
    listDirectory: async (directory) => fixture.directories[directory] ?? [],
  }
}

/** A package's own `package.json`, with one test script. */
function aPackageJson(name: string, script = 'vitest run'): string {
  return JSON.stringify({
    name,
    version: '1.0.0',
    scripts: { test: script },
    devDependencies: { vitest: '^1.0.0' },
  })
}

/** A monorepo: two packages, each with its own command. */
function aMonorepo(): WorkspaceFixture {
  return {
    files: {
      '/repo/package.json': JSON.stringify({
        name: 'root',
        version: '1.0.0',
        workspaces: ['packages/*'],
        scripts: { test: 'vitest run' },
      }),
      '/repo/packages/api/package.json': aPackageJson('@repo/api', 'vitest run --dir api'),
      '/repo/packages/web/package.json': aPackageJson('@repo/web', 'vitest run --dir web'),
    },
    directories: {
      '/repo/packages': [
        { name: 'api', kind: 'directory' },
        { name: 'web', kind: 'directory' },
        { name: 'not-a-package', kind: 'directory' },
      ],
    },
  }
}

describe('a workspace is a checkout and the packages inside it', () => {
  it('is one package when the project declares no workspace', async () => {
    const fixture: WorkspaceFixture = {
      files: { '/repo/package.json': aPackageJson('solo') },
      directories: {},
    }
    const { readFile, listDirectory } = readers(fixture)

    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    expect(workspace.packages.length).toBe(1)
    expect(workspace.packages[0]?.root).toBe('/repo')
    expect(workspace.packages[0]?.name).toBe('solo')
    expect(workspace.packages[0]?.project.testCommands.length).toBeGreaterThan(0)
  })

  it('is each package of a monorepo, with its own commands', async () => {
    const { readFile, listDirectory } = readers(aMonorepo())

    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    // **The checkout's own package is there too** — it has its own commands
    // (a monorepo's root usually has a script that runs the whole workspace),
    // and it is the fallback when the change is in no package.
    expect(workspace.packages.length).toBe(3)
    const api = workspace.packages.find((entry) => entry.name === '@repo/api')
    const web = workspace.packages.find((entry) => entry.name === '@repo/web')
    expect(api?.root).toBe('/repo/packages/api')
    expect(web?.root).toBe('/repo/packages/web')

    // **Each package's own command** — and the two are different, which is
    // the whole reason the workspace exists. The **argv** is the same
    // (`npm test`); what differs is **which script it runs** and **where** —
    // and the script's own text is bound by its digest (E3-T8), so the two
    // digests are different.
    const apiCommand = api?.project.testCommands[0]
    const webCommand = web?.project.testCommands[0]
    expect(apiCommand?.command.argv.join(' ')).toBe('npm test')
    expect(apiCommand?.command.cwd).toBe('/repo/packages/api')
    expect(webCommand?.command.cwd).toBe('/repo/packages/web')
    const apiBinding = apiCommand?.binding
    const webBinding = webCommand?.binding
    expect(apiBinding?.kind).toBe('script')
    expect(webBinding?.kind).toBe('script')
    if (apiBinding?.kind !== 'script' || webBinding?.kind !== 'script') return
    expect(apiBinding.digest).not.toBe(webBinding.digest)
  })

  it('reads a pnpm workspace, which declares its packages itself', async () => {
    const fixture: WorkspaceFixture = {
      files: {
        '/repo/package.json': JSON.stringify({ name: 'root', version: '1.0.0' }),
        '/repo/pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - 'packages/*'\n",
        '/repo/apps/site/package.json': aPackageJson('@repo/site'),
        '/repo/packages/core/package.json': aPackageJson('@repo/core'),
      },
      directories: {
        '/repo/apps': [{ name: 'site', kind: 'directory' }],
        '/repo/packages': [{ name: 'core', kind: 'directory' }],
      },
    }
    const { readFile, listDirectory } = readers(fixture)

    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    expect(workspace.packages.map((entry) => entry.root).sort()).toEqual([
      '/repo',
      '/repo/apps/site',
      '/repo/packages/core',
    ])
  })

  it('is several packages when the editor opened several folders', async () => {
    const fixture: WorkspaceFixture = {
      files: {
        '/one/package.json': aPackageJson('one'),
        '/two/package.json': aPackageJson('two'),
      },
      directories: {},
    }
    const { readFile, listDirectory } = readers(fixture)

    const workspace = await detectWorkspace({
      roots: ['/one', '/two'],
      readFile,
      listDirectory,
    })

    expect(workspace.roots).toEqual(['/one', '/two'])
    expect(workspace.packages.map((entry) => entry.root)).toEqual(['/one', '/two'])
  })
})

describe('a shape this build does not read is said, not skipped', () => {
  it('names the shape and gives the reason', async () => {
    const fixture: WorkspaceFixture = {
      files: {
        '/repo/package.json': JSON.stringify({
          name: 'root',
          version: '1.0.0',
          workspaces: ['services/*', 'packages/*'],
        }),
        '/repo/packages/api/package.json': aPackageJson('@repo/api'),
      },
      directories: { '/repo/packages': [{ name: 'api', kind: 'directory' }] },
    }
    const { readFile, listDirectory } = readers(fixture)

    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    // **The package that *was* read is there** — the tool did not give up.
    expect(workspace.packages.map((entry) => entry.root)).toEqual([
      '/repo',
      '/repo/packages/api',
    ])
    // **And the shape it did not read is named, with a reason.**
    expect(workspace.unreadable.length).toBe(1)
    expect(workspace.unreadable[0]?.pattern).toBe('services/*')
    expect(workspace.unreadable[0]?.reason.length).toBeGreaterThan(0)
  })
})

describe('the change decides the package', () => {
  it('is the nearest package that holds it', async () => {
    const { readFile, listDirectory } = readers(aMonorepo())
    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    const chosen = packageForChange(workspace, ['/repo/packages/api/src/orders.ts'])

    expect(chosen?.root).toBe('/repo/packages/api')
  })

  it('is undefined when no package holds the change', async () => {
    const { readFile, listDirectory } = readers(aMonorepo())
    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    // **A file outside the checkout** — and so outside every package of it.
    const chosen = packageForChange(workspace, ['/elsewhere/notes.md'])

    expect(chosen).toBeUndefined()
  })

  it('does not let a package own a file whose name merely starts with its own', async () => {
    const { readFile, listDirectory } = readers(aMonorepo())
    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    // **`/repo/packages/api-legacy/x.ts` is not inside `/repo/packages/api`.**
    const chosen = packageForChange(workspace, ['/repo/packages/api-legacy/x.ts'])

    // **So the api package does not claim it** — and the checkout's own
    // package does, because the file is inside the checkout.
    expect(chosen?.root).toBe('/repo')
    expect(chosen?.root).not.toBe('/repo/packages/api')
  })

  it('names every package a change touches, and the one it is in', async () => {
    const { readFile, listDirectory } = readers(aMonorepo())
    const workspace = await detectWorkspace({ roots: ['/repo'], readFile, listDirectory })

    const { primary, touched } = packagesForChange(workspace, [
      '/repo/packages/api/src/orders.ts',
      '/repo/packages/web/src/cart.ts',
    ])

    expect(touched.length).toBe(2)
    // **The primary is the deepest one that holds it** — the two are the same
    // depth here, so the first is the answer.
    expect(primary?.root).toBeDefined()
  })
})
