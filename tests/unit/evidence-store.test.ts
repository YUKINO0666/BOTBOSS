import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { MAX_CONSOLE_LINES } from '@/domain/evidence/console-log'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { EvidenceStore } from '@/runner/evidence/evidence-store'

/**
 * The evidence store, on a real disk.
 *
 * The plan's test for this task is two sentences: *"cap enforced; storage path
 * is inside the controlled dir."* These are those two sentences, made into
 * assertions that can fail.
 *
 * The store is opened on a temporary directory that is thrown away afterwards,
 * so a test that writes evidence does not leave any behind.
 */

let root = ''

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-evidence-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** A log entry, with the parts that matter filled in. */
function entry(at: number, selector: string): ActionLogEntry {
  return {
    at,
    action: { type: 'click', selector },
    outcome: { status: 'ok', result: { type: 'click', selector } },
  }
}

describe('the evidence store', () => {
  it('writes a screenshot inside the store', async () => {
    const store = await EvidenceStore.open({ root })

    const saved = await store.writeScreenshot('run-1', 'the shop', Buffer.from('a picture'))

    expect(saved.saved).toBe(true)
    if (!saved.saved) return
    expect(saved.path.startsWith('runs/run-1/screenshots/')).toBe(true)

    const full = path.resolve(root, saved.path)
    expect(full.startsWith(path.resolve(root) + path.sep)).toBe(true)
    expect((await stat(full)).isFile()).toBe(true)
    expect(await readFile(full, 'utf8')).toBe('a picture')
  })

  it('refuses a run id that could climb out of the store', async () => {
    const store = await EvidenceStore.open({ root })

    const saved = await store.writeScreenshot('../../escape', 'x', Buffer.from('nope'))

    expect(saved.saved).toBe(false)
    if (saved.saved) return
    expect(saved.reason).toContain('name')
    // Nothing was written anywhere near the escape.
    expect(store.list()).toHaveLength(0)
  })

  it('cannot be walked out of the store by a screenshot label', async () => {
    const store = await EvidenceStore.open({ root })

    // Four levels of `..` climb out of the store entirely, if the label were
    // used as it was given.
    const saved = await store.writeScreenshot('run-1', '../../../../escape', Buffer.from('nope'))

    expect(saved.saved).toBe(true)
    if (!saved.saved) return

    const full = path.resolve(root, saved.path)
    expect(full.startsWith(path.resolve(root) + path.sep)).toBe(true)
    expect(full).toContain(path.join('runs', 'run-1', 'screenshots'))

    // And nothing was written above the store either.
    await expect(stat(path.resolve(root, '..', 'escape.png'))).rejects.toThrow()
  })

  it('appends the action log as JSON Lines, and reads it back', async () => {
    const store = await EvidenceStore.open({ root })

    expect(await store.appendAction('run-1', entry(1, '#a'))).toBe(true)
    expect(await store.appendAction('run-1', entry(2, '#b'))).toBe(true)

    const text = await store.readActionLog('run-1')
    expect(text).toBeDefined()
    const lines = (text ?? '').trim().split('\n')
    expect(lines).toHaveLength(2)
    const first = JSON.parse(lines[0] ?? '') as ActionLogEntry
    expect(first.action.selector).toBe('#a')
    expect(first.at).toBe(1)
  })

  it('enforces the quota by pruning the oldest run first', async () => {
    const store = await EvidenceStore.open({
      root,
      quota: { maxTotalBytes: 1_000, maxRunBytes: 1_000 },
    })

    const old = await store.writeScreenshot('old-run', 'old', Buffer.alloc(600, 1))
    expect(old.saved).toBe(true)

    // 600 + 600 is more than the store holds, so the old run's evidence goes.
    const fresh = await store.writeScreenshot('new-run', 'new', Buffer.alloc(600, 1))
    expect(fresh.saved).toBe(true)

    const items = store.list()
    expect(items.map((item) => item.runId)).toEqual(['new-run'])
    expect(store.bytes).toBeLessThanOrEqual(1_000)

    if (!old.saved) return
    await expect(stat(path.resolve(root, old.path))).rejects.toThrow()
  })

  it('refuses a piece of evidence that cannot fit even in an empty store', async () => {
    const store = await EvidenceStore.open({
      root,
      quota: { maxTotalBytes: 1_000, maxRunBytes: 100 },
    })

    const saved = await store.writeScreenshot('run-1', 'big', Buffer.alloc(500, 1))

    expect(saved.saved).toBe(false)
    if (saved.saved) return
    expect(saved.reason).toContain('100')
    // The refusal is recorded, not swallowed.
    expect(store.refusals).toHaveLength(1)
    expect(store.refusals[0]?.reason).toContain('100')
  })

  it('prunes the running run’s own evidence before another run’s', async () => {
    const store = await EvidenceStore.open({
      root,
      quota: { maxTotalBytes: 700, maxRunBytes: 700 },
    })

    await store.writeScreenshot('old-run', 'old', Buffer.alloc(300, 1))
    await store.writeScreenshot('live-run', 'first', Buffer.alloc(300, 1))

    // The store holds 700 and this would make 900. The old run goes first.
    const fresh = await store.writeScreenshot('live-run', 'second', Buffer.alloc(300, 1))

    expect(fresh.saved).toBe(true)
    const items = store.list()
    expect(items.map((item) => item.runId)).toEqual(['live-run', 'live-run'])
    expect(items.every((item) => item.kind === 'screenshot')).toBe(true)
  })

  it('never prunes the file it is writing', async () => {
    const store = await EvidenceStore.open({
      root,
      quota: { maxTotalBytes: 1_000, maxRunBytes: 1_000 },
    })

    // Another run's evidence fills the store...
    await store.writeScreenshot('other-run', 'old', Buffer.alloc(600, 1))

    // ...and this run's action log has to make room for itself. The file
    // being written is never the thing that is pruned, so the log keeps
    // every line it was given.
    for (let index = 0; index < 6; index += 1) {
      expect(await store.appendAction('live-run', entry(index, `#${index}`))).toBe(true)
    }

    const text = (await store.readActionLog('live-run')) ?? ''
    const lines = text.trim().split('\n')
    expect(lines).toHaveLength(6)
    expect(store.bytes).toBeLessThanOrEqual(1_000)
  })

  it('keeps the console messages, and says how many it did not keep', async () => {
    const store = await EvidenceStore.open({ root })

    for (let index = 0; index < MAX_CONSOLE_LINES + 5; index += 1) {
      await store.appendConsole('run-1', { type: 'error', text: `message ${index}` })
    }
    await store.close()

    const text = await store.readConsoleLog('run-1')
    expect(text).toBeDefined()
    const lines = (text ?? '').trim().split('\n')
    // The 200 messages, plus the note that says five were dropped.
    expect(lines).toHaveLength(MAX_CONSOLE_LINES + 1)
    const note = JSON.parse(lines[lines.length - 1] ?? '') as { type: string; text: string }
    expect(note.type).toBe('dropped')
    expect(note.text).toContain('5')
  })

  it('reads what is already in the store when it opens', async () => {
    const first = await EvidenceStore.open({ root })
    await first.writeScreenshot('run-1', 'the shop', Buffer.from('a picture'))
    await first.appendAction('run-1', entry(1, '#a'))
    await first.appendConsole('run-1', { type: 'error', text: 'boom' })
    await first.close()

    const second = await EvidenceStore.open({ root })

    const items = second.list()
    expect(items.map((item) => item.kind).sort()).toEqual([
      'action-log',
      'console-log',
      'screenshot',
    ])
    expect(second.bytes).toBeGreaterThan(0)
    expect(await second.readActionLog('run-1')).toContain('#a')
  })

  it('writes two different pictures under the same label', async () => {
    const store = await EvidenceStore.open({ root })

    const first = await store.writeScreenshot('run-1', 'shop', Buffer.from('one'))
    const second = await store.writeScreenshot('run-1', 'shop', Buffer.from('two'))

    expect(first.saved && second.saved).toBe(true)
    if (!first.saved || !second.saved) return
    expect(first.path).not.toBe(second.path)
    expect(store.list()).toHaveLength(2)
  })
})
