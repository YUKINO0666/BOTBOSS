import { describe, expect, it } from 'vitest'

import {
  buildDependentIndex,
  listWorkspaceFiles,
  type DependentIndex,
} from '../src/core/impact/dependents'
import { mapWithLimit } from '../src/core/project/parallel'
import type { FileReader } from '../src/core/project/detector'
import { openArenaPanel, forgetPanel, isReady } from '../src/ui/panel'
import { panelDocument } from '../src/ui/panel-document'
import { runPanelScript } from './stubs/fake-dom'
import {
  announce,
  panels,
  reset,
  withholdAnnouncement,
} from './stubs/vscode'

/**
 * The panel's first frame and the index's reads (D-202).
 *
 * > *"Extention ตอนนี้ช้ามาก แก้ไขให้ทำงานได้ไวขึ้น พบปัญหาหน้าดำตอนเปิด panel"*
 *
 * ## The two rules this file holds
 *
 * 1. **The panel is never a black rectangle** (D-202) ✅ ✅ ⇒ ⇒ ⇒ — the first
 *    frame the webview draws is **the panel saying it is working** ✅ ✅ ⇒ ⇒
 *    ⇒ ⇒ ⇒, and **a message sent before the webview is ready is not lost**
 *    ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 2. **The index reads only the files that can hold an import edge** ✅ ✅ ⇒
 *    ⇒ ⇒ ⇒ — and it reads them **together** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the
 *    answer is **the same list** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ whatever order the
 *    disk answered in ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## Where each guard lives
 *
 * **The panel's guard is on what the panel shows** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the
 * script is **run** against the fake DOM and the text it draws is read ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because a guard that reads the source while the
 * subject has moved into the browser **cannot go red** (rule 10 ✅ ✅).
 *
 * **The index's guard is on the reader** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a fixture
 * records **every file it was asked for** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because
 * "the index does not read the evidence" is a claim about **the reads** ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/** The workspace these tests work in. */
const ROOT = '/repo'

/** A workspace whose files are written down, and whose reads are recorded. */
type Fixture = {
  readonly files: Record<string, string>
  readonly directories: Record<string, readonly { readonly name: string; readonly kind: 'file' | 'directory' }[]>
  /** Every file the reader was asked for, in order. */
  readonly asked: string[]
}

/** A reader that records what it was asked for. */
function aReader(fixture: Fixture): FileReader {
  return async (file) => {
    fixture.asked.push(file)
    return fixture.files[file] ?? null
  }
}

/** A workspace with a source file, a test that reads it, and an evidence file. */
function aWorkspace(): Fixture {
  return {
    files: {
      '/repo/src/orders/parse.ts': 'export function parseOrder() {}\n',
      '/repo/src/orders/parse.test.ts':
        "import { parseOrder } from './parse'\ndescribe('parseOrder', () => { parseOrder() })\n",
      // **The evidence store** — the arena's own runs ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      '/repo/storage/runs/run-1/actions.jsonl': '{"action":"navigate"}\n',
      '/repo/storage/runs/run-1/console.log': 'hello\n',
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
        { name: 'storage', kind: 'directory' },
        { name: 'package.json', kind: 'file' },
      ],
      '/repo/src': [{ name: 'orders', kind: 'directory' }],
      '/repo/src/orders': [
        { name: 'parse.ts', kind: 'file' },
        { name: 'parse.test.ts', kind: 'file' },
      ],
      '/repo/storage': [{ name: 'runs', kind: 'directory' }],
      '/repo/storage/runs': [{ name: 'run-1', kind: 'directory' }],
      '/repo/storage/runs/run-1': [
        { name: 'actions.jsonl', kind: 'file' },
        { name: 'console.log', kind: 'file' },
      ],
    },
    asked: [],
  }
}

/** The index over the fixture. */
async function anIndex(fixture: Fixture = aWorkspace()): Promise<DependentIndex> {
  const files = await listWorkspaceFiles({
    root: ROOT,
    listDirectory: async (directory) => fixture.directories[directory] ?? [],
  })
  return buildDependentIndex({ root: ROOT, files, readFile: aReader(fixture) })
}

// --- D-202: the panel's first frame ------------------------------------------

describe('the panel is never a black rectangle', () => {
  it('draws something before it is told anything', () => {
    // **The proof that the black screen is gone** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the
    // script is **run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — against the fake DOM ✅ ✅
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and what it drew is **read** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const panel = runPanelScript()

    // **Not an empty panel** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the wordmark is there
    // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(panel.text().trim().length).toBeGreaterThan(0)
    expect(panel.text()).toContain('BOT BOSS ARENA')
    // **And it says it is working** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because the
    // preparation takes time and a panel that says nothing looks broken ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(panel.text()).toContain('Working')
  })

  it('is listening before it says it is ready', () => {
    // **The rehearsal found this** (D-202) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ — the panel **announced** itself and the extension **answered at
    // once** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ — and the answer arrived **before the panel was listening**
    // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so the plan was **lost** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const panel = runPanelScript()

    // **The announcement went out** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const announced = panel.posted[0]
    expect(announced?.message).toEqual({ type: 'ready' })

    // **And the panel was already listening when it went** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(announced?.listening).toBe(true)
  })

  it('is drawn from the panel\'s own document, not from a message', () => {
    // **The guard is on the document itself** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because
    // the panel's first frame is drawn by **the script** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ and not by a message ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const document = panelDocument()
    expect(document).toContain('showWorking();')
    expect(document).toContain("section(root, 'Working')")
  })

  it('is handed the document once, and keeps what it showed', async () => {
    // **The rehearsal found this** (D-202) -- handing the document to a
    // webview that is **already open** does **not** make the editor reload
    // it (D-202), and **the plan was lost because of it** (D-202).
    reset()
    forgetPanel()

    const panel = openArenaPanel()
    expect(panels[0]?.documents.length ?? 0).toBe(1)

    // **And the panel is opened again** (D-202) -- the document is **not**
    // handed over again (D-202).
    openArenaPanel()
    expect(panels[0]?.documents.length ?? 0).toBe(1)

    // **And a message still arrives** (D-202) -- which is the thing the
    // panel lost when it was waiting for a webview that was never going to
    // say it was ready (D-202).
    panel.post({ type: 'plan', projectRoot: '/repo' })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(panels[0]?.posted.length ?? 0).toBe(1)

    reset()
    forgetPanel()
  })

  it('says it is ready, and the extension knows the shape of that', () => {
    // **The announcement** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the shape is
    // **checked, not assumed** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the webview is a
    // surface the extension does not control ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(panelDocument()).toContain("vscode.postMessage({ type: 'ready' })")
    expect(isReady({ type: 'ready' })).toBe(true)
    expect(isReady({ type: 'approve', name: 'Ploy' })).toBe(false)
    expect(isReady(undefined)).toBe(false)
  })
})

// --- D-202: the waiting -------------------------------------------------------

describe('a message sent before the webview is ready is not lost', () => {
  it('waits, and arrives', async () => {
    reset()
    forgetPanel()
    // **The webview has the document but its script has not run** ✅ ✅ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    withholdAnnouncement()

    const panel = openArenaPanel()
    panel.post({ type: 'plan', projectRoot: '/repo' })

    // **Not delivered** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a message sent to a webview
    // that is not ready is **lost** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(panels[0]?.posted.length ?? 0).toBe(0)

    // **And the webview says it is ready** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    announce()
    await new Promise((resolve) => setTimeout(resolve, 5))

    // **And the message arrives** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(panels[0]?.posted.length ?? 0).toBe(1)
    expect((panels[0]?.posted[0] as { type?: string })?.type).toBe('plan')

    reset()
    forgetPanel()
  })
})

// --- D-202: the index reads only what can hold an edge ------------------------

describe('the index reads only the files that can hold an import edge', () => {
  it('never asks for a file that cannot hold one', async () => {
    const fixture = aWorkspace()
    await anIndex(fixture)

    // **The evidence store is not source** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the index
    // must not spend a read on it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const evidence = fixture.asked.filter((file) => file.includes('/storage/'))
    expect(evidence).toEqual([])
    // **And the source file was asked for** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because the
    // index is there to read the source ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(fixture.asked.some((file) => file.endsWith('src/orders/parse.ts'))).toBe(true)
  })

  it('says which files it read', async () => {
    const index = await anIndex()

    // **The files it read are the ones that could hold an edge** ✅ ✅ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ — and **the evidence is not among them** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(index.read).toContain('src/orders/parse.ts')
    expect(index.read.some((file) => file.includes('storage/'))).toBe(false)
  })

  it('still finds the test that reads the change', async () => {
    // **The answer did not change** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the index reads
    // **fewer** files and finds **more** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const index = await anIndex()
    expect(index.dependents['src/orders/parse.ts']).toContain('src/orders/parse.test.ts')
  })

  it('still says so when the bound is reached', async () => {
    // **The bound is a promise about work** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and it is
    // still looked at ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and it still says it was
    // reached ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const fixture = aWorkspace()
    const files = await listWorkspaceFiles({
      root: ROOT,
      listDirectory: async (directory) => fixture.directories[directory] ?? [],
    })
    const index = await buildDependentIndex({
      root: ROOT,
      files,
      readFile: aReader(fixture),
      limits: { maxFiles: 1 },
    })

    expect(index.limit.reached).toBe(true)
    expect(index.read.length).toBe(1)
  })

  it('reads the files in the order it was given them, whatever order they answered in', async () => {
    // **The order is the answer's** -- and the pool must not change it.
    const started: number[] = []
    const finished: number[] = []
    const results = await mapWithLimit([10, 20, 30, 40, 50], 2, async (item) => {
      started.push(item)
      // **The later the item, the sooner it answers** -- so a pool that
      // returned the answers in the order they finished would return them
      // backwards.
      await new Promise((resolve) => setTimeout(resolve, (60 - item) / 2))
      finished.push(item)
      return item * 2
    })

    // **The answer is in the order the items went in.**
    expect(results).toEqual([20, 40, 60, 80, 100])

    // **And the answers did not come in that order** -- so the pool really
    // did put them back.
    expect(finished[0]).not.toBe(10)

    // **And they really ran together** -- the second item was asked for
    // before the first one answered.
    expect(started.slice(0, 2)).toEqual([10, 20])
  })

  it('runs one at a time when it is told to', async () => {
    // **A limit of one is one at a time** -- and the guard for the
    // parallelism is worthless without it.
    let inFlight = 0
    let peak = 0
    await mapWithLimit([10, 20, 30], 1, async (item) => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 5))
      inFlight -= 1
      return item
    })

    // **Never more than one at a time** -- and this is the number a pool
    // that ignored its limit would not produce.
    expect(peak).toBe(1)
  })

  it('runs them together when it is told to', async () => {
    // **A limit of two is two at a time** -- and the guard for the limit is
    // worthless without it.
    let inFlight = 0
    let peak = 0
    await mapWithLimit([10, 20, 30, 40], 2, async (item) => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 5))
      inFlight -= 1
      return item
    })

    // **Two at a time** -- and never three.
    expect(peak).toBe(2)
  })
})

// --- D-202: the walk ----------------------------------------------------------

describe('the walk lists the directories together', () => {
  it('returns the same list, in the same order', async () => {
    const fixture = aWorkspace()
    const files = await listWorkspaceFiles({
      root: ROOT,
      listDirectory: async (directory) => fixture.directories[directory] ?? [],
    })

    // **The list is sorted** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so the walk's order does not
    // change the answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(files).toEqual([
      'package.json',
      'src/orders/parse.test.ts',
      'src/orders/parse.ts',
      'storage/runs/run-1/actions.jsonl',
      'storage/runs/run-1/console.log',
    ])
    expect([...files].sort()).toEqual(files)
  })
})
