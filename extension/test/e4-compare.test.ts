import { describe, expect, it } from 'vitest'

import { compareRunsCommand, type CompareEditorPort } from '../src/commands/compare'
import { compareRuns, type ComparedRun } from '../src/core/reports/compare'
import type { StoredRun, StoredStep } from '../src/store/records'
import type { ArenaPanel } from '../src/ui/panel'

/**
 * The comparison (E4-T4).
 *
 * > **Comparison** — two runs of the same project, side by side: what changed
 * > in the statuses, not just in the output.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The statuses are what is compared** — not the output, and not a
 *    diff of two pages of text.
 * 2. **A step is matched by what it is** — its command and the directory it
 *    ran in — and **never by counting** (the arena's rule: a check that
 *    finds its step by index points at the wrong line the moment a step is
 *    added).
 * 3. **Two different projects are refused** — and so is one run compared
 *    with itself.
 * 4. **The earlier run is the "before" column** — by the time it started.
 */

/** A run, in the shape the comparison reads. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'passed',
    startedAt: 1000,
    durationMs: 500,
    summary: "the project's own commands, declared in package.json, in 1 step",
    ...overrides,
  }
}

/** A step, in the shape the comparison reads. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    cwd: '/workspace/project',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    detail: 'the command exited with 0',
    ...overrides,
  }
}

/** A run and its steps, as the comparison sees them. */
function aRunWith(steps: readonly StoredStep[], overrides: Partial<StoredRun> = {}): ComparedRun {
  return { run: aRun(overrides), steps }
}

describe('the comparison says what changed in the statuses', () => {
  it('is the two columns, and the count of what changed', () => {
    const before = aRunWith([aStep({ status: 'passed' })], { id: 'run-1', startedAt: 1000 })
    const after = aRunWith([aStep({ status: 'failed' })], { id: 'run-2', startedAt: 2000 })

    const compared = compareRuns(before, after)

    expect(compared.ok).toBe(true)
    if (!compared.ok) return
    expect(compared.comparison.before.runId).toBe('run-1')
    expect(compared.comparison.after.runId).toBe('run-2')
    expect(compared.comparison.steps[0]?.before).toBe('passed')
    expect(compared.comparison.steps[0]?.after).toBe('failed')
    expect(compared.comparison.steps[0]?.change).toBe('changed')
    expect(compared.comparison.changed).toBe(1)
  })

  it('matches a step by what it is, never by counting', () => {
    // **Two runs whose steps sit in a different order** — the same two
    // commands, in the other order. A comparison that matched by position
    // would say "changed" and show two unrelated checks.
    const before = aRunWith(
      [
        aStep({ id: 'step-1', label: 'npm run typecheck', sequence: 1, status: 'passed' }),
        aStep({ id: 'step-2', label: 'npm test', sequence: 2, status: 'passed' }),
      ],
      { id: 'run-1', startedAt: 1000 },
    )
    const after = aRunWith(
      [
        aStep({ id: 'step-1', label: 'npm test', sequence: 1, status: 'passed' }),
        aStep({ id: 'step-2', label: 'npm run typecheck', sequence: 2, status: 'passed' }),
      ],
      { id: 'run-2', startedAt: 2000 },
    )

    const compared = compareRuns(before, after)

    expect(compared.ok).toBe(true)
    if (!compared.ok) return
    expect(compared.comparison.changed).toBe(0)
    expect(compared.comparison.steps.map((step) => step.label).sort()).toEqual([
      'npm run typecheck',
      'npm test',
    ])
  })

  it('tells the same command in another package apart', () => {
    // **Two packages of one monorepo run the very same command** — and they
    // are two different steps, because they ran in two different places.
    const before = aRunWith(
      [aStep({ label: 'npm test', cwd: '/workspace/project/packages/api' })],
      { id: 'run-1', startedAt: 1000 },
    )
    const after = aRunWith(
      [aStep({ label: 'npm test', cwd: '/workspace/project/packages/web' })],
      { id: 'run-2', startedAt: 2000 },
    )

    const compared = compareRuns(before, after)

    expect(compared.ok).toBe(true)
    if (!compared.ok) return
    expect(compared.comparison.steps.length).toBe(2)
    expect(compared.comparison.steps[0]?.change).toBe('only-before')
    expect(compared.comparison.steps[1]?.change).toBe('only-after')
  })

  it('puts the earlier run in the before column, whoever picked them', () => {
    const first = aRunWith([aStep()], { id: 'run-1', startedAt: 1000 })
    const second = aRunWith([aStep()], { id: 'run-2', startedAt: 2000 })

    const compared = compareRuns(second, first)

    expect(compared.ok).toBe(true)
    if (!compared.ok) return
    expect(compared.comparison.before.runId).toBe('run-1')
    expect(compared.comparison.after.runId).toBe('run-2')
  })
})

describe('what the comparison refuses', () => {
  it('refuses two different projects', () => {
    const first = aRunWith([aStep()], { id: 'run-1', projectRoot: '/workspace/one' })
    const second = aRunWith([aStep()], { id: 'run-2', projectRoot: '/workspace/two' })

    const compared = compareRuns(first, second)

    expect(compared.ok).toBe(false)
    if (compared.ok) return
    expect(compared.reason).toContain('different projects')
  })

  it('refuses a run compared with itself', () => {
    const run = aRunWith([aStep()], { id: 'run-1' })

    const compared = compareRuns(run, run)

    expect(compared.ok).toBe(false)
    if (compared.ok) return
    expect(compared.reason).toContain('same run')
  })
})

describe('the comparison command', () => {
  /** The panel, and what it was told. */
  function aPanel(): { panel: ArenaPanel; posted: unknown[] } {
    const posted: unknown[] = []
    return {
      posted,
      panel: {
        reveal() {},
        post(message: unknown) {
          posted.push(message)
        },
        onApprove() {},
        dispose() {},
      },
    }
  }

  /** The editor, and what it was told. */
  function anEditor(
    chosen: readonly string[],
  ): CompareEditorPort & { readonly warnings: string[] } {
    const warnings: string[] = []
    return {
      warnings,
      showInformation() {},
      showWarning(message: string) {
        warnings.push(message)
      },
      showError() {},
      async chooseRuns() {
        return chosen
      },
    }
  }

  it('says how many runs there are when there are fewer than two', async () => {
    const editor = anEditor([])
    const { panel } = aPanel()

    const outcome = await compareRunsCommand({
      editor,
      panel,
      workspaceRoot: '/workspace/project',
      history: [aRunWith([aStep()])],
    })

    expect(outcome.status).toBe('not-enough-runs')
    expect(editor.warnings[0]).toContain('1 run')
  })

  it('refuses anything but two runs', async () => {
    const editor = anEditor(['run-1'])
    const { panel } = aPanel()

    const outcome = await compareRunsCommand({
      editor,
      panel,
      workspaceRoot: '/workspace/project',
      history: [aRunWith([aStep()], { id: 'run-1' }), aRunWith([aStep()], { id: 'run-2' })],
    })

    expect(outcome.status).toBe('refused')
    expect(editor.warnings[0]).toContain('needs two runs')
  })

  it('refuses a run that is not in this project\'s history', async () => {
    const editor = anEditor(['run-1', 'run-from-elsewhere'])
    const { panel } = aPanel()

    const outcome = await compareRunsCommand({
      editor,
      panel,
      workspaceRoot: '/workspace/project',
      history: [aRunWith([aStep()], { id: 'run-1' }), aRunWith([aStep()], { id: 'run-2' })],
    })

    expect(outcome.status).toBe('refused')
    expect(editor.warnings[0]).toContain('history')
  })

  it('shows the two runs in the panel, side by side', async () => {
    const editor = anEditor(['run-1', 'run-2'])
    const { panel, posted } = aPanel()

    const outcome = await compareRunsCommand({
      editor,
      panel,
      workspaceRoot: '/workspace/project',
      history: [
        aRunWith([aStep({ status: 'passed' })], { id: 'run-1', startedAt: 1000 }),
        aRunWith([aStep({ status: 'failed' })], { id: 'run-2', startedAt: 2000 }),
      ],
    })

    expect(outcome.status).toBe('compared')
    const message = posted[0] as {
      type: string
      before: { runId: string }
      after: { runId: string }
      steps: { before?: string; after?: string }[]
    }
    expect(message.type).toBe('comparison')
    expect(message.before.runId).toBe('run-1')
    expect(message.after.runId).toBe('run-2')
    expect(message.steps[0]?.before).toBe('passed')
    expect(message.steps[0]?.after).toBe('failed')
  })
})
