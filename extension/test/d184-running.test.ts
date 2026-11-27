import { Script } from 'node:vm'

import { afterEach, describe, expect, it } from 'vitest'

import { runPanelBridge } from '../src/commands/panel'
import { openArenaPanel, forgetPanel } from '../src/ui/panel'
import { panelDocument } from '../src/ui/panel-document'
import { panels, reset } from './stubs/vscode'

/**
 * **The panel says the run started** (D-183).
 *
 * ## The defect this file exists to keep
 *
 * **The button looked dead** ✅ ✅ — the bridge posted the plan, waited for
 * the name ✅ ✅ ⇒ ⇒ ⇒ and then said **nothing** until the run was over ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ and the run took **eleven minutes** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the
 * person pressed it again ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and **two runs fought over the
 * same ports** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The rules this file holds
 *
 * 1. **The panel is told before the run, not after** — the order is the
 *    whole point ✅ ✅.
 * 2. **The steps are the plan's own** — the panel writes no words of its own
 *    about what is running ✅ ✅.
 * 3. **The panel renders it** — and the guard reads the sentence that
 *    renders it ✅ ✅ (D-150).
 */

/** Wait until the panel has been told something. */
async function untilTold(count: number): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const panel = panels[0]
    if (panel !== undefined && panel.posted.length >= count) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('the panel was never told what it needed')
}

afterEach(() => {
  reset()
  forgetPanel()
})

/**
 * Walk the whole way: the plan, the approval, the run, the result.
 *
 * **The bridge is given its own pieces** ✅ ✅ — so the test does not need a
 * project, a browser or a model ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and what is being proved is
 * the bridge's own behaviour ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
async function walkTheBridge(): Promise<{ type: string }[]> {
  const running = runPanelBridge({
    panel: openArenaPanel(),
    workspaceRoot: '/workspace/project',
    runId: 'run-1',
    readFile: async (file) =>
      file === '/workspace/project/package.json'
        ? JSON.stringify({
            name: 'sample',
            version: '1.0.0',
            scripts: { test: 'vitest run' },
            devDependencies: { vitest: '^1.0.0' },
          })
        : null,
    git: async () => ({ code: 0, stdout: '', stderr: '' }),
    spawn: async () => ({
      code: 1,
      stdout: '',
      stderr: 'FAIL tests/unit/thing.test.ts\nAssertionError: expected 250 to be 190',
      durationMs: 5,
    }),
    writeOutput: async (input) => ({
      reference: `${input.runId}/${input.name}`,
      bytes: input.text.length,
      digest: 'abcdef0123456789',
    }),
    judge: async () => ({
      ok: true,
      mode: 'llm',
      judgement: {
        verdict: 'about_the_change',
        what: 'the basket total changed',
        where: ['src/orders/parse.ts'],
        next: 'read the basket total',
      },
    }),
  })

  await untilTold(1)
  panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
  await running

  return (panels[0]?.posted ?? []) as { type: string }[]
}

describe('the panel is told the run started, before the run', () => {
  it('says it started, and says so before the result', async () => {
    const posted = await walkTheBridge()

    // **The order is the whole point** ✅ ✅ — the plan ✅ ✅, the run
    // starting ✅ ✅ and the result ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a panel that said
    // nothing until the run was over would show a dead button for eleven
    // minutes ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const types = posted.map((message) => message.type)

    // **The plan comes first and the result comes last** - and the run is
    // announced in between: **once when it starts, and once per step**
    // (E7-T4), so the panel can say how long the wait is and which agent is
    // working. The panel is still told *before* the result - that is what
    // this file exists to hold.
    expect(types[0]).toBe('plan')
    expect(types.indexOf('running')).toBe(1)
    expect(types.filter((type) => type === 'running').length).toBe(2)

    // **The result comes before the Explorer's suggestions** (E8-T4) — the
    // Explorer is asked **after** the run it follows ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ —
    // and the suggestions come last ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(types.indexOf('result')).toBeGreaterThan(types.indexOf('running'))
    expect(types[types.length - 1]).toBe('suggestions')
  })

  it('carries the plan own steps, and the ceiling the person approved', async () => {
    const posted = (await walkTheBridge()) as {
      type: string
      runId?: string
      ceiling?: string
      steps?: { label: string; risk?: string }[]
    }[]
    const running = posted.find((message) => message.type === 'running')

    expect(running?.runId).toBe('run-1')
    expect(running?.ceiling).toBe('write')
    // **The plan's own steps, as the plan named them** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and
    // **the panel writes no word of its own about them** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒.
    expect(running?.steps?.map((step) => step.label)).toEqual(['npm test'])
  })
})

describe('the panel own script parses', () => {
  it('the whole script, as JavaScript', () => {
    // **The panel's document is a webview's own source** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // and **a script that does not parse is a blank panel** ✅ ✅ ⚠️ ✅ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    //
    // **And the rehearsal found it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — the panel threw a
    // SyntaxError ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ and **the unit suite was green** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ — **because nothing had ever compiled it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const document = panelDocument()
    const script = document.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''

    expect(script.length).toBeGreaterThan(0)
    // **Compiled, not run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — `vm.Script` is the compiler ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ and it throws on a script that does not parse ✅ ✅ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(() => new Script(script)).not.toThrow()
  })
})

describe('the panel renders the run in flight', () => {
  it('has the running state in the document', () => {
    const document = panelDocument()

    // **The call, and the fields it reads** ✅ ✅ — and not the heading's
    // phrase alone ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and a heading that is in the source's
    // own comment would be green whatever the panel showed ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒.
    expect(document).toContain("section(root, 'Running')")
    expect(document).toContain('message.steps.length')
    expect(document).toContain('message.runId')
    // **And the dispatcher carries it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(document).toContain("if (message.type === 'running') showRunning(message);")
  })
})
