import { afterEach, describe, expect, it } from 'vitest'

import { runPanelBridge } from '../src/commands/panel'
import { excerptOf } from '../src/core/reports/excerpt'
import { buildProblems, headlineFor, isAProblem } from '../src/core/reports/problems'
import { buildRunReport } from '../src/core/reports/build-report'
import { toMarkdown, toPlain } from '../src/core/reports/export'
import { openArenaPanel, forgetPanel } from '../src/ui/panel'
import { panelDocument } from '../src/ui/panel-document'
import { openExtensionDatabase } from '../src/store/database'
import { readEvidence, writeRunRecords, type StoredEvidence, type StoredRun, type StoredStep } from '../src/store/records'
import type { FileReader } from '../src/core/project/detector'
import type { GitRunner } from '../src/core/git/diff-reader'
import { panels, reset } from './stubs/vscode'
import { panelMessage } from './stubs/panel-messages'

/**
 * **What went wrong, in the reader's words** (D-179).
 *
 * > A report that says *"a command failed"* and stops there asks the reader to
 * > go and find out why.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The excerpt is the command's own words**, cut to a limit that says so.
 * 2. **A problem is a step that did not pass** — and a step that was declined
 *    on purpose, or that never ran because the plan stopped, is **not** one.
 * 3. **The headline says the same thing the problems say** — one line, before
 *    anything else, and the numbers are the rows' own.
 * 4. **The excerpt is in the row** — so the report read back from the
 *    database says what the live report said.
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

/** A run, as the store holds it. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'failed',
    startedAt: 1000,
    completedAt: 2000,
    durationMs: 1000,
    approvedBy: 'Ploy',
    summary: "the project's own commands, in 2 steps",
    ...overrides,
  }
}

/** A step, as the store holds it. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'run-1-step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    exitCode: 0,
    detail: 'the command exited with 0, which is the code the project says means success',
    ...overrides,
  }
}

/** A piece of evidence, as the store holds it. */
function anEvidence(overrides: Partial<StoredEvidence> = {}): StoredEvidence {
  return {
    id: 'run-1-step-1-stdout',
    runId: 'run-1',
    stepId: 'run-1-step-1',
    kind: 'stdout',
    reference: 'run-1/step-1.stdout.txt',
    bytes: 10,
    digest: 'abcdef0123456789',
    truncated: false,
    ...overrides,
  }
}

describe('the excerpt is the output, cut to a limit that says so', () => {
  it('keeps every line of an output that is short enough', () => {
    const excerpt = excerptOf('one\ntwo\nthree')
    expect(excerpt.text).toBe('one\ntwo\nthree')
    expect(excerpt.total).toBe(3)
  })

  it('does not count the newline every output ends with', () => {
    // **A trailing newline is not a line** — otherwise every short output
    // would claim one more line than it has.
    expect(excerptOf('one\ntwo\n').total).toBe(2)
  })

  it('strips the escape codes a terminal writes', () => {
    // **A reader must never see `[31m`** — those codes are not text.
    expect(excerptOf('\u001B[31mred\u001B[39m').text).toBe('red')
    // **And the whole CSI sequence**, not only the colour one.
    expect(excerptOf('\u001B[2Kcleared').text).toBe('cleared')
  })

  it('keeps the head and the tail, and says how many lines are between', () => {
    const lines = Array.from({ length: 100 }, (_, index) => `line ${index + 1}`)
    const excerpt = excerptOf(lines.join('\n'))

    expect(excerpt.total).toBe(100)
    // **The first failure is at the top** and **the last one is at the
    // bottom** — so both ends are kept.
    expect(excerpt.text.startsWith('line 1\n')).toBe(true)
    expect(excerpt.text.endsWith('line 100')).toBe(true)
    // **And the cut says what it cut.**
    expect(excerpt.text).toContain('… 80 lines in between …')
  })

  it('has nothing to say about an output that was empty', () => {
    expect(excerptOf('').text).toBe('')
    expect(excerptOf('').total).toBe(0)
  })
})

describe('a problem is a step that did not pass', () => {
  it('is one for a step that failed, and carries the row own words', () => {
    const problems = buildProblems(
      [
        aStep({
          status: 'failed',
          exitCode: 1,
          detail: 'the command exited with 1, and the project says 0 means success',
        }),
      ],
      [
        anEvidence({
          kind: 'stderr',
          id: 'run-1-step-1-stderr',
          reference: 'run-1/step-1.stderr.txt',
          excerpt: 'FAIL tests/unit/thing.test.ts\nAssertionError: expected 1 to be 2',
        }),
      ],
    )

    expect(problems).toHaveLength(1)
    const problem = problems[0]
    // **The command's own words about what happened.**
    expect(problem?.what).toContain('the command exited with 1')
    expect(problem?.what).toContain('did not succeed')
    // **And what to do about it.**
    expect(problem?.whatToDo).not.toBe('')
    // **And the output itself.**
    expect(problem?.excerpts).toHaveLength(1)
    expect(problem?.excerpts[0]?.text).toContain('AssertionError')
    expect(problem?.excerpts[0]?.reference).toBe('run-1/step-1.stderr.txt')
  })

  it('is not one for a step that passed', () => {
    expect(buildProblems([aStep({ status: 'passed' })], [])).toHaveLength(0)
  })

  it('is not one for a step that was deliberately skipped', () => {
    // **A step that was declined on purpose** belongs in *"What was not
    // checked"* — it is not something that went wrong.
    expect(buildProblems([aStep({ status: 'skipped' })], [])).toHaveLength(0)
  })

  it('is not one for a step that never ran because the plan stopped', () => {
    expect(buildProblems([aStep({ status: 'not_verified' })], [])).toHaveLength(0)
  })

  it('is one for a step the machine stopped', () => {
    const problems = buildProblems(
      [aStep({ status: 'infrastructure_failure', detail: 'the process was killed before it finished' })],
      [],
    )
    expect(problems).toHaveLength(1)
    // **Nothing was established about the project** — and the sentence says
    // so, because a machine that stops is not the project's fault.
    expect(problems[0]?.what).toContain('nothing was established')
    expect(problems[0]?.whatToDo).toContain('the machine stopped it')
  })

  it('leaves a status this build does not know out of it', () => {
    // **This build cannot look up a sentence for a status it does not know**
    // — so it does not write one.
    expect(buildProblems([aStep({ status: 'something-new' })], [])).toHaveLength(0)
    expect(isAProblem('something-new' as never)).toBe(false)
  })
})

describe('the headline says the same thing the problems say', () => {
  it('counts the problems against the steps', () => {
    const steps = [
      aStep({ id: 'run-1-step-1', sequence: 1, status: 'passed' }),
      aStep({ id: 'run-1-step-2', sequence: 2, status: 'failed' }),
      aStep({ id: 'run-1-step-3', sequence: 3, status: 'failed' }),
    ]
    const problems = buildProblems(steps, [])
    expect(headlineFor('failed', steps, problems)).toBe(
      '2 of 3 steps did not pass — what went wrong is below',
    )
  })

  it('says every step passed when every step passed', () => {
    const steps = [aStep({ status: 'passed' })]
    expect(headlineFor('passed', steps, buildProblems(steps, []))).toBe(
      'every step passed (1 of 1)',
    )
  })
})

describe('the report carries them, and it carries them from the rows', () => {
  it('has the headline and the problems', () => {
    const report = buildRunReport({
      run: aRun(),
      steps: [
        aStep({ id: 'run-1-step-1', sequence: 1, status: 'passed' }),
        aStep({
          id: 'run-1-step-2',
          sequence: 2,
          status: 'failed',
          exitCode: 1,
          detail: 'the command exited with 1, and the project says 0 means success',
        }),
      ],
      evidence: [
        anEvidence({
          id: 'run-1-step-2-stderr',
          stepId: 'run-1-step-2',
          kind: 'stderr',
          reference: 'run-1/step-2.stderr.txt',
          excerpt: 'AssertionError: expected 1 to be 2',
        }),
      ],
    })

    expect(report.headline).toBe('1 of 2 steps did not pass — what went wrong is below')
    expect(report.problems).toHaveLength(1)
    expect(report.problems[0]?.label).toBe('npm test')
    expect(report.problems[0]?.excerpts[0]?.text).toContain('AssertionError')
  })

  it('says the same thing when the report is read back from the database', () => {
    // **The excerpt is in the row** — so the report read back from the
    // database carries the same words the live report carried. A report that
    // quoted output the rows did not hold would be a report about a run
    // nobody could read back.
    const db = openExtensionDatabase(':memory:')
    try {
      writeRunRecords(db, {
        run: aRun(),
        steps: [
          aStep({
            id: 'run-1-step-2',
            sequence: 2,
            status: 'failed',
            exitCode: 1,
            detail: 'the command exited with 1, and the project says 0 means success',
          }),
        ],
        evidence: [
          anEvidence({
            id: 'run-1-step-2-stderr',
            stepId: 'run-1-step-2',
            kind: 'stderr',
            reference: 'run-1/step-2.stderr.txt',
            excerpt: 'AssertionError: expected 1 to be 2',
          }),
        ],
      })

      const readBack = buildRunReport({
        run: aRun(),
        steps: [
          aStep({
            id: 'run-1-step-2',
            sequence: 2,
            status: 'failed',
            exitCode: 1,
            detail: 'the command exited with 1, and the project says 0 means success',
          }),
        ],
        evidence: readEvidence(db, 'run-1'),
      })

      expect(readBack.problems).toHaveLength(1)
      expect(readBack.problems[0]?.excerpts[0]?.text).toContain('AssertionError')
    } finally {
      db.close()
    }
  })
})

describe('the panel shows it, before the counts', () => {
  it('renders the headline and the problems, and the problems come first', () => {
    // **The panel's own document** — and the guard reads the **section it is
    // about**, not the whole file (D-150): a guard that reads a whole file
    // while its subject is in one sentence of it cannot go red.
    const document = panelDocument()

    expect(document).toContain('What went wrong')
    expect(document).toContain('message.headline')
    // **And the important part is first** — the headline and the problems
    // come before the counts, because a reader who has to hunt for what went
    // wrong is a reader who does not read it.
    expect(document.indexOf('What went wrong')).toBeLessThan(document.indexOf('The counts'))
  })

  it('tells the bridge the headline and the problems', async () => {
    // **The data path** — the bridge hands the panel the core's own words,
    // so the panel writes none of its own.
    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: ROOT,
      readFile,
      git: quietGit,
      // **The evidence writer** — because the excerpt lives in the evidence
      // row, and a row is only written when the output was written down
      // (rule 7: evidence that does not exist is never reported).
      writeOutput: async (input) => ({
        reference: `${input.runId}/${input.name}`,
        bytes: input.text.length,
        digest: 'abcdef0123456789',
      }),
      spawn: async () => ({
        code: 1,
        stdout: 'the tests ran and one of them failed',
        stderr: 'FAIL tests/unit/thing.test.ts\nAssertionError: expected 1 to be 2',
        durationMs: 5,
      }),
    })

    await untilTold(1)
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })
    await running

    const result = panelMessage<{
      type: string
      headline: string
      problems: {
        label: string
        what: string
        whatToDo: string
        excerpts: { kind: string; text: string }[]
      }[]
    }>('result')

    expect(result.type).toBe('result')
    expect(result.headline).toContain('did not pass')
    expect(result.problems).toHaveLength(1)
    // **The command's own words** — the reader does not have to open a file
    // to learn what failed.
    expect(result.problems[0]?.excerpts.some((e) => e.text.includes('AssertionError'))).toBe(true)
    expect(result.problems[0]?.whatToDo).not.toBe('')
  })
})

describe('the export says the same thing', () => {
  it('carries the headline and the problems', () => {
    // **The export is a view of the report**, never a second builder — so a
    // file that says something else from the screen is a file that lies.
    const report = buildRunReport({
      run: aRun(),
      steps: [
        aStep({
          id: 'run-1-step-2',
          sequence: 2,
          status: 'failed',
          exitCode: 1,
          detail: 'the command exited with 1, and the project says 0 means success',
        }),
      ],
      evidence: [
        anEvidence({
          id: 'run-1-step-2-stderr',
          stepId: 'run-1-step-2',
          kind: 'stderr',
          reference: 'run-1/step-2.stderr.txt',
          excerpt: 'AssertionError: expected 1 to be 2',
        }),
      ],
    })

    const plain = toPlain(report)
    expect(plain.headline).toBe(report.headline)
    expect(plain.problems).toHaveLength(1)
    expect(plain.problems[0]?.excerpts[0]?.text).toContain('AssertionError')

    const markdown = toMarkdown(report)
    expect(markdown).toContain(report.headline)
    expect(markdown).toContain('What went wrong')
    // **And the command's own words are in the file too** — a reader of the
    // file does not have to open the evidence to learn what failed.
    expect(markdown).toContain('AssertionError')
  })
})
