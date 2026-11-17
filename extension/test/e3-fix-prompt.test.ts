import { describe, expect, it } from 'vitest'

import { buildRunReport } from '../src/core/reports/build-report'
import { buildFixPrompt, type ChangeShape } from '../src/core/reports/fix-prompt'
import { toJson, toMarkdown } from '../src/core/reports/export'
import type { StoredEvidence, StoredRun, StoredStep } from '../src/store/records'

/**
 * The fix prompt (E3-T5, FR-08).
 *
 * > **Fix Prompt.** For a failed check, a prompt the developer can hand to an
 * > AI coding agent: the failing check, the evidence, the diff context, the
 * > reason.
 *
 * ## The rules this file exists to keep
 *
 * 1. **A prompt with no reason is refused.** A prompt that says *"this
 *    failed"* and gives nobody a reason to act on it invites a change nobody
 *    chose.
 * 2. **Only a failed check gets one.** A check that was skipped, that could
 *    not be judged, or that the machine failed on says nothing about the
 *    project.
 * 3. **No source code travels.** The change is carried as its **shape** — the
 *    files, the kinds, the counts, the declarations — and never as its text.
 *    The extension's own rule (E3-T2) is that no source leaves the machine,
 *    and this prompt is meant to be handed to something else entirely.
 * 4. **No output text travels either.** The evidence is carried **by
 *    reference**: a command's stdout can hold a credential, and a prompt
 *    that travels is a place a credential travels to.
 * 5. **The report and the export carry the same prompt** — one builder, two
 *    views — and a **refusal is shown**, not hidden.
 */

/** A run, in the shape the builder reads. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'failed',
    startedAt: 1000,
    completedAt: 1500,
    durationMs: 500,
    approvedBy: 'Ploy',
    summary: "the project's own commands, declared in package.json, in 1 step",
    ...overrides,
  }
}

/** A step, in the shape the builder reads. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    argv: '["npm","test"]',
    cwd: '/workspace/project',
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'failed',
    exitCode: 1,
    durationMs: 400,
    detail: 'the command exited with 1, and the code the project says means success is 0',
    ...overrides,
  }
}

/** A piece of evidence, in the shape the builder reads. */
function anEvidence(overrides: Partial<StoredEvidence> = {}): StoredEvidence {
  return {
    id: 'evidence-1',
    runId: 'run-1',
    stepId: 'step-1',
    kind: 'stdout',
    reference: 'run-1/step-1.stdout.txt',
    bytes: 120,
    digest: 'abcdef0123456789',
    truncated: false,
    ...overrides,
  }
}

/** The change, as the shape the prompt may carry it. */
const aChange: ChangeShape = {
  files: [
    {
      path: 'src/orders/parse.ts',
      kind: 'modified',
      additions: 12,
      deletions: 3,
      symbols: ['parseOrder'],
    },
  ],
}

describe('a prompt with no reason is refused', () => {
  it('refuses a step with no reason', () => {
    const built = buildFixPrompt({
      step: {
        id: 'step-1',
        label: 'npm test',
        kind: 'command',
        reason: '',
        detail: 'the command exited with 1',
        statusLabel: 'Failed',
      },
      evidence: [],
    })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason.length).toBeGreaterThan(0)
  })

  it('refuses a step whose reason is only whitespace', () => {
    const built = buildFixPrompt({
      step: {
        id: 'step-1',
        label: 'npm test',
        kind: 'command',
        reason: '   ',
        detail: 'the command exited with 1',
        statusLabel: 'Failed',
      },
      evidence: [],
    })

    expect(built.ok).toBe(false)
  })

  it('refuses a step with no reason in the report, and says which one', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep({ reason: '' })],
      evidence: [anEvidence()],
    })

    expect(report.fixPrompts).toEqual([])
    expect(report.fixPromptRefusals.length).toBe(1)
    expect(report.fixPromptRefusals[0]?.stepId).toBe('step-1')
    expect(report.fixPromptRefusals[0]?.reason.length).toBeGreaterThan(0)
  })
})

describe('the prompt carries what FR-08 names', () => {
  it('carries the failing check, the evidence, the change and the reason', () => {
    const built = buildFixPrompt({
      step: {
        id: 'step-1',
        label: 'npm test',
        kind: 'command',
        reason: 'the project declared it in package.json#scripts.test',
        detail: 'the command exited with 1',
        statusLabel: 'Failed',
      },
      evidence: [
        {
          kind: 'stdout',
          reference: 'run-1/step-1.stdout.txt',
          bytes: 120,
          digest: 'abcdef0123456789',
          truncated: false,
        },
      ],
      change: aChange,
    })

    expect(built.ok).toBe(true)
    if (!built.ok) return

    const text = built.prompt.text
    // **The failing check.**
    expect(text).toContain('npm test')
    expect(text).toContain('the command exited with 1')
    // **The reason.**
    expect(text).toContain('the project declared it in package.json#scripts.test')
    // **The evidence, by reference.**
    expect(text).toContain('run-1/step-1.stdout.txt')
    expect(text).toContain('abcdef0123456789')
    // **The change's shape.**
    expect(text).toContain('src/orders/parse.ts')
    expect(text).toContain('parseOrder')
  })

  it('carries no source code', () => {
    const built = buildFixPrompt({
      step: {
        id: 'step-1',
        label: 'npm test',
        kind: 'command',
        reason: 'the project declared it',
        detail: 'the command exited with 1',
        statusLabel: 'Failed',
      },
      evidence: [],
      change: aChange,
    })

    expect(built.ok).toBe(true)
    if (!built.ok) return
    // **The shape is names and counts** — and the prompt says that the code
    // stays on the machine, so a reader is not left wondering.
    expect(built.prompt.text).toContain('No source code is carried here')
  })

  it('says so when no change was read', () => {
    const built = buildFixPrompt({
      step: {
        id: 'step-1',
        label: 'npm test',
        kind: 'command',
        reason: 'the project declared it',
        detail: 'the command exited with 1',
        statusLabel: 'Failed',
      },
      evidence: [],
    })

    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.prompt.text).toContain('No change was read for this run')
  })
})

describe('only a failed check gets a prompt', () => {
  it('gives none to a check that passed', () => {
    const report = buildRunReport({
      run: aRun({ status: 'passed' }),
      steps: [aStep({ status: 'passed', detail: 'the command exited with 0' })],
      evidence: [anEvidence()],
    })

    expect(report.fixPrompts).toEqual([])
    expect(report.fixPromptRefusals).toEqual([])
  })

  it('gives none to a check that could not be judged', () => {
    const report = buildRunReport({
      run: aRun({ status: 'inconclusive' }),
      steps: [aStep({ status: 'inconclusive', detail: 'the command printed nothing' })],
      evidence: [anEvidence()],
    })

    expect(report.fixPrompts).toEqual([])
  })

  it('gives none to a check the machine failed on', () => {
    const report = buildRunReport({
      run: aRun({ status: 'infrastructure_failure' }),
      steps: [aStep({ status: 'infrastructure_failure', detail: 'the machine fell over' })],
      evidence: [anEvidence()],
    })

    expect(report.fixPrompts).toEqual([])
  })

  it('gives one to a check that failed', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [anEvidence()],
      change: aChange,
    })

    expect(report.fixPrompts.length).toBe(1)
    expect(report.fixPrompts[0]?.stepId).toBe('step-1')
    expect(report.fixPrompts[0]?.text).toContain('npm test')
  })
})

describe('the report and the export carry the same prompt', () => {
  it('the markdown carries it', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [anEvidence()],
      change: aChange,
    })

    const markdown = toMarkdown(report)
    expect(markdown).toContain('## The fix prompts')
    expect(markdown).toContain(report.fixPrompts[0]?.text ?? '')
  })

  it('the json carries it', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [aStep()],
      evidence: [anEvidence()],
      change: aChange,
    })

    const parsed = JSON.parse(toJson(report)) as {
      fixPrompts: { stepId: string; text: string }[]
    }
    expect(parsed.fixPrompts.length).toBe(1)
    expect(parsed.fixPrompts[0]?.text).toBe(report.fixPrompts[0]?.text)
  })

  it('the markdown says there are none when nothing failed', () => {
    const report = buildRunReport({
      run: aRun({ status: 'passed' }),
      steps: [aStep({ status: 'passed', detail: 'the command exited with 0' })],
      evidence: [anEvidence()],
    })

    const markdown = toMarkdown(report)
    expect(markdown).toContain('no check failed, so there is nothing to fix')
  })
})
