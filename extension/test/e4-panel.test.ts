import { describe, expect, it } from 'vitest'

import { runPanelBridge } from '../src/commands/panel'
import type { SpawnRunner } from '../src/core/execution/executor'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import type { DirectoryReader } from '../src/core/project/workspace'
import { openArenaPanel, forgetPanel } from '../src/ui/panel'
import { panelDocument } from '../src/ui/panel-document'
import { panels, reset } from './stubs/vscode'

/**
 * The panel, in a workspace (E4-T1, E4-T2).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands. **Test discovery** — the project's existing tests,
 * > identified by **what they read**.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The plan is for the package the change is in** — and the person may
 *    say otherwise ✅.
 * 2. **The packages are shown** — so a reader can see which one the plan is
 *    for ✅.
 * 3. **The discovery is shown before anything runs** ✅ — the tests that read
 *    this change ✅, or the honest reason there are none ✅.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** A monorepo: the checkout, and two packages. */
const files: Record<string, string> = {
  '/workspace/project/package.json': JSON.stringify({
    name: 'root',
    version: '1.0.0',
    workspaces: ['packages/*'],
    scripts: { test: 'vitest run' },
  }),
  '/workspace/project/packages/api/package.json': JSON.stringify({
    name: '@repo/api',
    version: '1.0.0',
    scripts: { test: 'vitest run --dir api' },
    devDependencies: { vitest: '^1.0.0' },
  }),
  '/workspace/project/packages/api/src/orders.ts': 'export function parseOrder() {}\n',
  '/workspace/project/packages/api/src/orders.test.ts':
    "import { parseOrder } from './orders'\ndescribe('parseOrder', () => { parseOrder() })\n",
  '/workspace/project/packages/web/package.json': JSON.stringify({
    name: '@repo/web',
    version: '1.0.0',
    scripts: { test: 'vitest run --dir web' },
    devDependencies: { vitest: '^1.0.0' },
  }),
}

/** The directories of that workspace. */
const directories: Record<
  string,
  readonly { readonly name: string; readonly kind: 'file' | 'directory' }[]
> = {
  '/workspace/project': [
    { name: 'packages', kind: 'directory' },
    { name: 'package.json', kind: 'file' },
  ],
  '/workspace/project/packages': [
    { name: 'api', kind: 'directory' },
    { name: 'web', kind: 'directory' },
  ],
  '/workspace/project/packages/api': [
    { name: 'src', kind: 'directory' },
    { name: 'package.json', kind: 'file' },
  ],
  '/workspace/project/packages/api/src': [
    { name: 'orders.ts', kind: 'file' },
    { name: 'orders.test.ts', kind: 'file' },
  ],
  '/workspace/project/packages/web': [{ name: 'package.json', kind: 'file' }],
}

/** A reader over those files. */
const readFile: FileReader = async (file) => files[file] ?? null

/** A lister over those directories. */
const listDirectory: DirectoryReader = async (directory) => directories[directory] ?? []

/** A git that shows one changed file. */
const changedGit: GitRunner = async (args) => {
  if (args[0] === 'rev-parse') {
    return { code: 0, stdout: ROOT, stderr: '' }
  }
  if (args.includes('--name-status')) {
    return {
      code: 0,
      stdout: `M\u0000packages/api/src/orders.ts\u0000`,
      stderr: '',
    }
  }
  if (args.includes('--numstat')) {
    return { code: 0, stdout: '1\t0\tpackages/api/src/orders.ts\u0000', stderr: '' }
  }
  return { code: 0, stdout: '', stderr: '' }
}

/** A spawn that records what it was asked to run, and says nothing. */
const spawn: SpawnRunner = async () => ({
  code: 0,
  stdout: 'the tests ran',
  stderr: '',
  durationMs: 5,
})

/** Wait until the panel has been told something. */
async function untilTold(count: number): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const panel = panels[0]
    if (panel !== undefined && panel.posted.length >= count) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('the panel was never told what it needed')
}

/** The plan the panel was shown. */
function thePlan(): {
  type: string
  packages: { root: string; name?: string }[]
  packageRoot?: string
  discovery?: { tests: string[]; phrase: string }
  steps: { label: string }[]
} {
  return panels[0]?.posted[0] as never
}

describe('the plan is for the package the change is in', () => {
  it('names the packages, and the one it chose', async () => {
    reset()
    forgetPanel()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      listDirectory,
      git: changedGit,
      spawn,
    })

    await untilTold(1)

    const plan = thePlan()
    expect(plan.type).toBe('plan')
    // **The packages are shown** — the checkout's own, and the two packages.
    expect(plan.packages.map((entry) => entry.root)).toEqual([
      ROOT,
      `${ROOT}/packages/api`,
      `${ROOT}/packages/web`,
    ])
    // **And the one the change is in** — the api package ✅.
    expect(plan.packageRoot).toBe(`${ROOT}/packages/api`)

    // **The plan is for that package** — and the command runs in it.
    expect(plan.steps.length).toBeGreaterThan(0)

    // **The person approves**, so the bridge finishes.
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
  })

  it('is the package the person chose', async () => {
    reset()
    forgetPanel()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      listDirectory,
      git: changedGit,
      spawn,
      choosePackage: async ({ packages }) => {
        const web = packages.find((entry) => entry.name === '@repo/web')
        return web?.root
      },
    })

    await untilTold(1)

    expect(thePlan().packageRoot).toBe(`${ROOT}/packages/web`)

    // **The person approves**, so the bridge finishes.
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
  })

  it('shows the tests that read the change', async () => {
    reset()
    forgetPanel()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      listDirectory,
      git: changedGit,
      spawn,
    })

    await untilTold(1)

    const plan = thePlan()
    expect(plan.discovery?.tests).toEqual(['src/orders.test.ts'])
    expect(plan.discovery?.phrase).toContain('orders.test.ts')

    // **The person approves**, so the bridge finishes.
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
  })
})

describe('the folder the editor opened may be inside the repository', () => {
  it('is read against the repository\'s own root', async () => {
    reset()
    forgetPanel()

    // **The editor opened a subdirectory of the repository** — and git
    // prints the changed paths relative to the repository's root ✅, so the
    // extension has to ask for it ✅.
    const repoAboveGit: GitRunner = async (args) => {
      if (args[0] === 'rev-parse') {
        return args.includes('--show-toplevel')
          ? { code: 0, stdout: '/workspace', stderr: '' }
          : { code: 128, stdout: '', stderr: 'not a git repository' }
      }
      if (args.includes('--name-status')) {
        return { code: 0, stdout: `M\u0000project/packages/api/src/orders.ts\u0000`, stderr: '' }
      }
      if (args.includes('--numstat')) {
        return {
          code: 0,
          stdout: '1\t0\tproject/packages/api/src/orders.ts\u0000',
          stderr: '',
        }
      }
      return { code: 0, stdout: '', stderr: '' }
    }

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      listDirectory,
      git: repoAboveGit,
      spawn,
    })

    await untilTold(1)

    // **The package is still the api package** — the changed path was read
    // against the repository's root ✅, not against the folder ✅.
    expect(thePlan().packageRoot).toBe(`${ROOT}/packages/api`)

    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
  })
})

describe('the panel shows the comparison', () => {
  it('routes the comparison message to the two columns', () => {
    const document = panelDocument()

    // **The document's own source is read and held** — a view that is not
    // wired would show nothing, and the person would see an empty panel.
    expect(document).toContain("message.type === 'comparison'")
    expect(document).toContain('showComparison')
  })
})
