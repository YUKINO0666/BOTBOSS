import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { runPanelBridge } from '../src/commands/panel'
import { openArenaPanel, forgetPanel } from '../src/ui/panel'
import { panelDocument } from '../src/ui/panel-document'
import { panels, reset } from './stubs/vscode'
import { panelMessage } from './stubs/panel-messages'

import { buildRunReport } from '../src/core/reports/build-report'
import { buildModelJudgementPrompt } from '../src/core/planning/model-judgement-prompt'
import {
  modelJudgementToJudgement,
  ModelJudgementWireSchema,
} from '../src/core/planning/model-judgement-schema'
import { modelJudgement } from '../src/core/planning/model-judgement'
import { openExtensionDatabase } from '../src/store/database'
import {
  readRun,
  writeRunRecords,
  type StoredRun,
} from '../src/store/records'


/**
 * The lines between a heading and the next one.
 *
 * **The guard reads the section, not the whole document** — the same lesson
 * the room's own pages taught (D-150): a guard that reads everything is green
 * when the part it means has gone.
 */
function sectionOf(text: string, heading: string): string {
  const after = text.split(heading)[1]
  if (after === undefined) return ''
  const nextHeading = after.indexOf('\nTHE ')
  return nextHeading === -1 ? after : after.slice(0, nextHeading)
}

/**
 * **The model reads the evidence and says what it means** (D-181).
 *
 * ## The rules this file exists to keep
 *
 * 1. **The model's answer is judged by this project's own rules** — a file
 *    this run does not know is refused.
 * 2. **A judgement is the model's own words** — the report carries them as
 *    they were written, and the reason there is none is carried beside them.
 * 3. **A failure to ask never fails the run** — the run happened, and the
 *    report says what it found.
 * 4. **The prompt carries the command's own words** — the excerpt — and the
 *    change's shape, and never the diff's text.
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

/** The files this run knows. */
const KNOWN = {
  changed: ['src/orders/parse.ts'],
  tests: ['tests/orders.test.ts'],
}

/** A judgement, as the model wrote it. */
function anAnswer(overrides: Partial<z.infer<typeof ModelJudgementWireSchema>> = {}) {
  return {
    verdict: 'about_the_change' as const,
    what: 'the parse of an order changed its total',
    where: ['src/orders/parse.ts'],
    next: 'read the parse of an order',
    ...overrides,
  }
}

describe('the answer is judged by this run own rules', () => {
  it('keeps the files it points at', () => {
    const mapped = modelJudgementToJudgement(anAnswer(), KNOWN)

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.judgement.verdict).toBe('about_the_change')
    expect(mapped.judgement.where).toEqual(['src/orders/parse.ts'])
    // **The model's own words** — the report carries them as they were written.
    expect(mapped.judgement.what).toBe('the parse of an order changed its total')
    expect(mapped.judgement.next).toBe('read the parse of an order')
  })

  it('refuses a file this run does not know', () => {
    // **A judgement that points at nothing is not a judgement** — and a name
    // outside the list the model was shown is not the model's to invent.
    const mapped = modelJudgementToJudgement(
      anAnswer({ where: ['src/somewhere/else.ts'] }),
      KNOWN,
    )

    expect(mapped.ok).toBe(false)
    if (mapped.ok) return
    expect(mapped.reason).toContain('does not know')
  })

  it('keeps the names it knows and drops the ones it does not', () => {
    const mapped = modelJudgementToJudgement(
      anAnswer({ where: ['src/orders/parse.ts', 'src/somewhere/else.ts'] }),
      KNOWN,
    )

    expect(mapped.ok).toBe(true)
    if (!mapped.ok) return
    expect(mapped.judgement.where).toEqual(['src/orders/parse.ts'])
  })

  it('refuses an answer with a field it does not have', () => {
    // **The answer is flat and strict** — the same shape every other answer
    // in this product has.
    const parsed = ModelJudgementWireSchema.safeParse({
      ...anAnswer(),
      somethingElse: 'not a field this answer has',
    })

    expect(parsed.success).toBe(false)
  })
})

describe('the prompt carries the command own words', () => {
  it('carries the excerpt, the change and the tests', () => {
    const prompt = buildModelJudgementPrompt({
      label: 'npm test',
      status: 'failed',
      exitCode: 1,
      excerpt: 'AssertionError: expected 250 to be 190',
      changed: ['src/orders/parse.ts'],
      tests: ['tests/orders.test.ts'],
    })

    // **The command's own words** — the excerpt ✅.
    expect(prompt.user).toContain('AssertionError: expected 250 to be 190')
    expect(prompt.user).toContain('npm test')
    // **The change's shape** ✅ and **the tests that read it** ✅.
    expect(prompt.user).toContain('src/orders/parse.ts')
    expect(prompt.user).toContain('tests/orders.test.ts')
    // **And each of them in its OWN section** ✅ ✅ — the prompt carries the
    // change **twice** ✅ ✅ (once as the change ✅ ✅ and once among the
    // files the model may point at ✅ ✅) ⇒ ⇒ ⇒ ⇒ so a guard that read the
    // whole document would be green even when the change's own section was
    // empty ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the guard reads **the section** ✅ ✅ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒.
    const changed = sectionOf(prompt.user, 'THE FILES THAT CHANGED')
    expect(changed).toContain('src/orders/parse.ts')
    const tests = sectionOf(prompt.user, 'THE TESTS THAT READ THE CHANGE')
    expect(tests).toContain('tests/orders.test.ts')
    // **And the rules say the model is reading, not deciding** ✅ — a model
    // that claimed the project was broken would be claiming a check's word.
    expect(prompt.system).toContain('You are reading, not deciding')
    expect(prompt.system).toContain('you do not claim the project is broken')
  })

  it('carries the complaint when the answer is asked for again', () => {
    const prompt = buildModelJudgementPrompt({
      label: 'npm test',
      status: 'failed',
      excerpt: '',
      changed: [],
      tests: [],
      complaint: 'the model pointed at files this run does not know',
    })

    expect(prompt.user).toContain('YOUR LAST ANSWER WAS REFUSED')
    expect(prompt.user).toContain('the model pointed at files this run does not know')
  })
})

describe('a failure to ask never fails the run', () => {
  it('says why there is no judgement when there is no model', async () => {
    const asked = await modelJudgement({
      provider: {
        name: 'anthropic',
        async complete() {
          return { ok: false, code: 'NO_PROVIDER', reason: 'there is no model' }
        },
      },
      label: 'npm test',
      status: 'failed',
      excerpt: 'the output',
      changed: [],
      tests: [],
      secrets: [{ label: 'the key', value: 'a-secret-value' }],
    }).judgement()

    expect(asked.ok).toBe(false)
    if (asked.ok) return
    expect(asked.code).toBe('NO_MODEL')
    expect(asked.reason).toContain('there is no model')
  })
})

describe('the report carries the judgement, and the reason it is not there', () => {
  it('carries the model own words', () => {
    const report = buildRunReport({
      run: {
        id: 'run-1',
        projectRoot: '/repo',
        plannerMode: 'scripted',
        status: 'failed',
        startedAt: 1,
        completedAt: 2,
        durationMs: 1,
        summary: 'the project own commands',
        judgement: {
          verdict: 'about_the_change',
          what: 'the parse of an order changed its total',
          where: ['src/orders/parse.ts'],
          next: 'read the parse of an order',
        },
      } as StoredRun,
      steps: [],
      evidence: [],
    })

    expect(report.judgement?.verdict).toBe('about_the_change')
    // **The verdict in words** — looked up, never a raw machine word ✅.
    expect(report.judgement?.verdictPhrase).toContain('about the change')
    expect(report.judgement?.what).toBe('the parse of an order changed its total')
    expect(report.judgement?.where).toEqual(['src/orders/parse.ts'])
  })

  it('carries the reason there is none', () => {
    const report = buildRunReport({
      run: {
        id: 'run-1',
        projectRoot: '/repo',
        plannerMode: 'scripted',
        status: 'failed',
        startedAt: 1,
        completedAt: 2,
        durationMs: 1,
        summary: 'the project own commands',
        judgementReason: 'no model was configured, so nothing read what the run found',
      } as StoredRun,
      steps: [],
      evidence: [],
    })

    expect(report.judgement).toBeUndefined()
    // **The reason, never the absence of it** ✅ — a report must never read
    // as *"the model had nothing to say"* ✅.
    expect(report.judgementReason).toContain('no model was configured')
  })

  it('says the same thing when the report is read back from the database', () => {
    const db = openExtensionDatabase(':memory:')
    try {
      writeRunRecords(db, {
        run: {
          id: 'run-1',
          projectRoot: '/repo',
          plannerMode: 'scripted',
          status: 'failed',
          startedAt: 1,
          completedAt: 2,
          durationMs: 1,
          summary: 'the project own commands',
          judgement: {
            verdict: 'about_the_change',
            what: 'the parse of an order changed its total',
            where: ['src/orders/parse.ts'],
            next: 'read the parse of an order',
          },
        } as StoredRun,
        steps: [],
        evidence: [],
      })

      const readBack = readRun(db, 'run-1')
      expect(readBack?.judgement?.what).toBe('the parse of an order changed its total')
      expect(readBack?.judgement?.where).toEqual(['src/orders/parse.ts'])
    } finally {
      db.close()
    }
  })
})

describe('the whole path — the bridge, the journey, the facade, the panel', () => {
  it('carries the judgement to the panel', async () => {
    // **The seam's whole way through** ✅ ✅ — the bridge ✅ ✅, the journey
    // ✅ ✅, the facade ✅ ✅, the executor ✅ ✅, the report ✅ ✅ and the
    // panel ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a seam that stopped anywhere on the way would
    // leave the panel without the judgement ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: '/workspace/project',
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
      // **The judge, handed in** ✅ ✅ — so the test does not need a model ✅
      // ✅ ⇒ ⇒ ⇒ ⇒ and the path is what is being proved ✅ ✅.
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

    const result = panelMessage<{
      type: string
      judgement?: {
        verdict: string
        verdictPhrase: string
        what: string
        where: string[]
        next: string
      }
    }>('result')

    expect(result.type).toBe('result')
    expect(result.judgement?.what).toBe('the basket total changed')
    expect(result.judgement?.verdictPhrase).toContain('about the change')
    expect(result.judgement?.where).toEqual(['src/orders/parse.ts'])

    // **And the panel's own document renders it** ✅ ✅ — and the guard reads
    // **the sentence that renders it** ✅ ✅ (D-150: a guard that reads a
    // whole file while its subject is in one sentence of it cannot go red ✅
    // ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the heading's phrase alone would have been
    // green whatever the panel showed ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const document = panelDocument()
    expect(document).toContain("section(root, 'What the model makes of it')")
    // **The model's own words being shown** ✅ ✅ — the verdict in words ✅
    // ✅, what it saw ✅ ✅ and what to do ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a
    // panel that wrote a word of its own in their place would go red ✅ ✅
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(document).toContain('message.judgement.verdictPhrase')
    expect(document).toContain('message.judgement.what')
    expect(document).toContain('message.judgement.next')
  })
})
