import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { fileRunLog, memoryRunLog } from '../src/core/run-log'

/**
 * The run log (E1-T6's other half).
 *
 * > A command that was never approved does not run; **the refused command is
 * > recorded with its reason.**
 *
 * **What it holds is the decision, not the output.** The command's own stdout
 * is the evidence collector's business (E2), and a log that copied a test
 * suite's output would be a log that could carry a secret.
 *
 * ## Rule 9
 *
 * The log's own guards: it **appends** (a refusal that happened is a refusal
 * that happened), and it **holds no output**.
 */

let storage: string

beforeAll(async () => {
  storage = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-run-log-'))
})

afterAll(async () => {
  await rm(storage, { recursive: true, force: true })
})

describe('the run log on disk', () => {
  it('writes one line per decision, into the directory it was given', async () => {
    const log = fileRunLog(path.join(storage, 'runs'))

    await log({ at: '2026-11-02T00:00:00.000Z', kind: 'proposed', label: 'npm test', risk: 'write' })
    await log({
      at: '2026-11-02T00:00:01.000Z',
      kind: 'refused',
      label: 'npm test',
      reason: 'nobody said yes',
    })

    const written = await readFile(path.join(storage, 'runs', 'runs.jsonl'), 'utf8')
    const lines = written.trim().split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('"kind":"proposed"')
    expect(lines[1]).toContain('nobody said yes')
  })

  it('appends — it never rewrites what already happened', async () => {
    const log = fileRunLog(path.join(storage, 'append'))
    await log({ at: '2026-11-02T00:00:00.000Z', kind: 'proposed', label: 'npm test' })
    await log({ at: '2026-11-02T00:00:01.000Z', kind: 'approved', label: 'npm test', name: 'Ploy' })

    const written = await readFile(path.join(storage, 'append', 'runs.jsonl'), 'utf8')
    expect(written.trim().split('\n')).toHaveLength(2)
    expect(written).toContain('proposed')
    expect(written).toContain('approved')
  })

  it('holds the decision, not the output', async () => {
    const log = fileRunLog(path.join(storage, 'output'))

    await log({
      at: '2026-11-02T00:00:02.000Z',
      kind: 'ran',
      label: 'npm test',
      exitCode: 0,
      durationMs: 12,
    })

    const written = await readFile(path.join(storage, 'output', 'runs.jsonl'), 'utf8')
    expect(written).not.toContain('stdout')
    expect(written).not.toContain('stderr')
  })
})

describe('the run log in memory', () => {
  it('keeps what it was given, in order', async () => {
    const { writer, entries } = memoryRunLog()
    await writer({ at: '2026-11-02T00:00:00.000Z', kind: 'proposed', label: 'npm test' })
    await writer({ at: '2026-11-02T00:00:01.000Z', kind: 'refused', reason: 'no' })

    expect(entries.map((entry) => entry.kind)).toEqual(['proposed', 'refused'])
  })
})
