import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import { runPanelBridge } from '../src/commands/panel'
import type { SpawnRunner } from '../src/core/execution/executor'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import { openArenaPanel, forgetPanel } from '../src/ui/panel'
import { panelDocument } from '../src/ui/panel-document'
import { panels, reset } from './stubs/vscode'
import { panelMessage } from './stubs/panel-messages'

/**
 * The arena panel (E3-T6).
 *
 * > the **arena panel** — the plan, the approval, the statuses, the
 * > evidence; the person **states the risk ceiling** they approve.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The plan is shown before anything runs.** The panel is asked first,
 *    and the run happens on the other side of a name.
 * 2. **Nothing runs without a name.** The panel's approval is a name and a
 *    ceiling, and the bridge refuses anything else.
 * 3. **The ceiling is the plan's own strongest risk by default**, and the
 *    panel **shows** it before it is asked (D-068 §7).
 * 4. **A refusal is shown with its reason** — and nothing runs.
 * 5. **The panel's document is text, never markup.** A command that failed
 *    may be named `<script>`, and a panel that rendered that as markup would
 *    render it.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** The project's own files — one test command, declared in package.json. */
const files: Record<string, string> = {
  '/workspace/project/package.json': JSON.stringify({
    name: 'sample',
    version: '1.0.0',
    scripts: { test: 'vitest run' },
    devDependencies: { vitest: '^1.0.0' },
  }),
}

/** A reader over those files. */
const readFile: FileReader = async (file) => files[file] ?? null

/** A git that shows no changes. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

/** A spawn that records what it was asked to run. */
function aSpawn(code = 0): { spawn: SpawnRunner; calls: string[][] } {
  const calls: string[][] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push([...input.argv])
    return { code, stdout: 'the tests ran', stderr: '', durationMs: 5 }
  }
  return { spawn, calls }
}

/** Wait until the panel has been told something. */
async function untilTold(count: number): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const panel = panels[0]
    if (panel !== undefined && panel.posted.length >= count) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('the panel was never told what it needed')
}

/** The messages the panel was told, as plain objects. */
function told(): { type?: string }[] {
  return (panels[0]?.posted ?? []) as { type?: string }[]
}

afterEach(() => {
  reset()
  forgetPanel()
})

describe('the panel shows the plan before anything runs', () => {
  it('shows the plan, and the ceiling the plan carries by default', async () => {
    const { spawn, calls } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)

    const plan = panels[0]?.posted[0] as {
      type: string
      plannerMode: string
      steps: { label: string; risk?: string }[]
      defaultCeiling: string
      ceilings: string[]
    }

    expect(plan.type).toBe('plan')
    expect(plan.plannerMode).toBe('scripted')
    expect(plan.steps.length).toBeGreaterThan(0)
    // **The ceiling is shown before it is answered** — the plan's own
    // strongest risk (D-068 §7).
    expect(plan.defaultCeiling).toBe('write')
    expect(plan.ceilings).toEqual(['read', 'write', 'destructive'])
    // **And nothing ran.**
    expect(calls).toEqual([])

    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
  })

  it('runs nothing until the person says a name', async () => {
    const { spawn, calls } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)
    // **Time passes and nothing runs** — the panel is waiting for a person.
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(calls).toEqual([])

    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
    expect(calls.length).toBeGreaterThan(0)
  })

  it('ignores a message that is not an approval', async () => {
    const { spawn, calls } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)
    // **A message the panel did not send** — the webview is a surface the
    // extension does not control, so anything that is not one of ours is
    // dropped. **It carries a name and a ceiling**, so the only thing that
    // could stop it is the message's *kind* — which is the guard this test
    // is about.
    panels[0]?.send({ type: 'run-everything', name: 'Ploy', ceiling: 'write' })
    // **And an approval with nobody on it** — the name is part of it.
    panels[0]?.send({ type: 'approve', name: '   ', ceiling: 'write' })
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(calls).toEqual([])

    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running
  })
})

describe('the ceiling the person states is the one the plan is approved under', () => {
  it('runs the plan under the ceiling that was stated', async () => {
    const { spawn, calls } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running

    const result = panelMessage<{
      type: string
      statusLabel: string
      approvedBy: string
      steps: { label: string; status: string; statusLabel: string }[]
      fixPrompts: { stepId: string; text: string }[]
    }>('result')

    expect(result.type).toBe('result')
    expect(result.approvedBy).toBe('Ploy')
    // **The plan's command ran** — the ceiling covered it.
    expect(calls.length).toBeGreaterThan(0)
    expect(result.steps.some((step) => step.status === 'passed')).toBe(true)
  })

  it('refuses a step above the ceiling the person stated', async () => {
    const { spawn, calls } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)
    // **A ceiling below what the plan needs** — the step is refused, with
    // its reason, and it does not run.
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'read' })
    await running

    expect(calls).toEqual([])
    const result = panelMessage<{
      type: string
      steps: { status: string; statusLabel: string }[]
    }>('result')
    expect(result.type).toBe('result')
    expect(result.steps.some((step) => step.status === 'skipped')).toBe(true)
  })

  it('refuses a ceiling that is not a risk class, and runs nothing', async () => {
    const { spawn, calls } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'everything' })
    await running

    expect(calls).toEqual([])
    const refusal = panels[0]?.posted[1] as { type: string; reason: string }
    expect(refusal.type).toBe('refusal')
    expect(refusal.reason.length).toBeGreaterThan(0)
  })
})

describe('the panel carries what the report holds', () => {
  it('carries the fix prompt for a check that failed', async () => {
    // **The command fails** — so the report has a finding, and the panel
    // carries the prompt the developer hands to their own agent (FR-08).
    const { spawn } = aSpawn(1)

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
    })

    await untilTold(1)
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running

    const result = panelMessage<{
      type: string
      statusLabel: string
      finding?: { title: string }
      fixPrompts: { stepId: string; text: string }[]
    }>('result')

    expect(result.type).toBe('result')
    expect(result.statusLabel).toBe('Failed')
    expect(result.finding).toBeDefined()
    // **The prompt is there** — with the reason, and the change's shape.
    expect(result.fixPrompts.length).toBe(1)
    expect(result.fixPrompts[0]?.text).toContain('npm test')
  })
})

describe('a journey that breaks is shown with its reason', () => {
  it('tells the panel when the records cannot be written', async () => {
    const { spawn } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
      // **The write breaks** ✅ ✅ — and this is what the rehearsal found
      // ✅ ✅: the step's row id collided with the earlier run's ✅ ✅, the
      // write threw ✅ ✅, and the **panel kept showing the plan** ✅ ✅ —
      // so the person was looking at a plan that would never run ✅ ✅,
      // with no word about it ✅ ✅.
      records: async () => {
        throw new Error('UNIQUE constraint failed: steps.id')
      },
    })

    await untilTold(1)
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running

    // **The panel is told** ✅ ✅ — and the reason is the one that broke
    // ✅ ✅ — so the person reads what happened ✅ ✅.
    const messages = told()
    const refusal = messages[messages.length - 1] as { type?: string; reason?: string }
    expect(refusal.type).toBe('refusal')
    expect(refusal.reason).toContain('UNIQUE constraint failed')
  })

  it('tells the panel when the plan cannot even be made', async () => {
    const { spawn } = aSpawn()

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: async () => {
        throw new Error('git could not answer')
      },
      spawn,
    })

    await running

    const refusal = told()[0] as { type?: string; reason?: string }
    expect(refusal.type).toBe('refusal')
    expect(refusal.reason).toContain('git could not answer')
  })
})

describe('a refusal is shown with its reason', () => {
  it('shows the reason when the planner refuses, and runs nothing', async () => {
    const { spawn, calls } = aSpawn()

    // **A model is configured and cannot answer** — the model path refuses,
    // and the panel says why.
    const endpoint = await (await import('./fixtures/fake-endpoint')).fakeEndpoint(
      () => JSON.stringify({ steps: [{ kind: 'command', id: 'npm:publish', why: 'because' }] }),
    )

    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      spawn,
      env: {
        ANTHROPIC_API_KEY: 'sk-ant-extension-test-0123456789abcdef',
        ANTHROPIC_BASE_URL: endpoint.baseUrl,
        BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
      },
    })

    await untilTold(1)
    await running

    const refusal = panels[0]?.posted[0] as { type: string; reason: string }
    expect(refusal.type).toBe('refusal')
    expect(refusal.reason.length).toBeGreaterThan(0)
    // **And nothing ran.**
    expect(calls).toEqual([])
    await (await import('./fixtures/fake-endpoint')).closeFakeEndpoints()
  })
})

describe('the panel is a surface, and only a surface', () => {
  it('the document renders data as text, never as markup', () => {
    const document = panelDocument()
    // **No markup is ever built out of the data** — every value that
    // arrives is written with `textContent`.
    expect(document).not.toContain('innerHTML')
    expect(document).not.toContain('outerHTML')
    expect(document).not.toContain('document.write')
    // **And the document carries the controls the person needs.**
    expect(document).toContain('textContent')
    expect(document).toContain('Risk ceiling')
  })

  it('the panel is opened once, and shown again after', () => {
    const first = openArenaPanel()
    const second = openArenaPanel()
    expect(panels.length).toBe(1)
    expect(panels[0]?.revealed).toBeGreaterThan(0)
    expect(typeof first.post).toBe('function')
    expect(typeof second.post).toBe('function')
  })

  it('the panel carries the commands the extension contributes', () => {
    // **The command is in the palette** — and the ids file is the one
    // place they are written down.
    const manifest = JSON.parse(
      readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf-8'),
    ) as { contributes: { commands: { command: string }[] } }

    expect(manifest.contributes.commands.map((command) => command.command)).toContain(
      'botBossArena.openPanel',
    )
  })
})
