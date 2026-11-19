import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { hookResponseText, parseHookRequest, runHook } from '../src/core/hook'
import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import { main, parseArgs } from '../src/headless'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import type { SpawnRunner } from '../src/core/execution/executor'

/**
 * The hook's door (E6-T2).
 *
 * > **JSON in, JSON out** — the seam a future Claude Code hook calls
 *
 * ## What this file exists to keep
 *
 * 1. **The request is strict** — a field the hook does not know is refused,
 *    so a door that runs what it is handed is not a door.
 * 2. **The name travels in the request** — and without it **nothing runs**:
 *    the refusal asserts that the spawner was **never called**, not merely
 *    that the answer said no.
 * 3. **The answer is JSON** — one object, and a refusal is an object too.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a request with an unknown field, a request
 * with no name, a request that is not JSON, and a request whose ceiling
 * nobody can read.
 */

/** A git that shows no changes. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

/** A project with one test command. */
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

/** A spawner that records what it was asked to run. */
function recordingSpawn() {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return { code: 0, stdout: '1 passed', stderr: '', durationMs: 3 }
  }
  return { calls, spawn }
}

describe('the request is read', () => {
  it('reads the request', () => {
    const parsed = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy' }),
    )

    expect('error' in parsed).toBe(false)
    if ('error' in parsed) return
    expect(parsed.cwd).toBe('/workspace/project')
    expect(parsed.approve).toBe('Ploy')
  })

  it('refuses a request that is not JSON', () => {
    const parsed = parseHookRequest('not json at all')

    expect('error' in parsed).toBe(true)
    if (!('error' in parsed)) return
    expect(parsed.error).toContain('JSON')
  })

  it('refuses a field it does not know', () => {
    // **Strict** — a request that carried a field this build does not know
    // could be a request that carried a **command**, and a door that runs
    // what it is handed is not a door.
    const parsed = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy', command: 'rm -rf /' }),
    )

    expect('error' in parsed).toBe(true)
    if (!('error' in parsed)) return
    expect(parsed.error).toContain('command')
  })

  it('does not repeat the request in the reason', () => {
    // **The reason never carries the request** — a request could hold a
    // credential, and echoing it would put it on the hook's stderr.
    const parsed = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy', secret: 'sk-ant-1234' }),
    )

    expect('error' in parsed).toBe(true)
    if (!('error' in parsed)) return
    expect(parsed.error).not.toContain('sk-ant-1234')
  })

  it('refuses a range with only one commit', () => {
    const parsed = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy', scope: 'range', from: 'a' }),
    )

    expect('error' in parsed).toBe(true)
    if (!('error' in parsed)) return
    expect(parsed.error).toContain('two commits')
  })
})

describe('the name travels in the request', () => {
  it('refuses a request with no name, and runs nothing', async () => {
    const { calls, spawn } = recordingSpawn()
    const request = parseHookRequest(JSON.stringify({ cwd: '/workspace/project' }))
    if ('error' in request) throw new Error('the request should have parsed')

    const response = await runHook({
      request,
      readFile,
      git: quietGit,
      spawn,
    })

    expect(response.ok).toBe(false)
    if (response.ok) return
    expect(response.reason).toContain('nobody approved')
    // **And nothing ran** — the spawner was never called, not merely that the
    // answer said no.
    expect(calls).toHaveLength(0)
  })

  it('refuses a request whose name is only spaces', async () => {
    const { calls, spawn } = recordingSpawn()
    const request = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: '   ' }),
    )
    if ('error' in request) throw new Error('the request should have parsed')

    const response = await runHook({ request, readFile, git: quietGit, spawn })

    expect(response.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('runs what the request approved', async () => {
    const { calls, spawn } = recordingSpawn()
    const request = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy', runId: 'run-hook' }),
    )
    if ('error' in request) throw new Error('the request should have parsed')

    const response = await runHook({ request, readFile, git: quietGit, spawn })

    expect(response.ok).toBe(true)
    if (!response.ok) return
    expect(response.run.id).toBe('run-hook')
    expect(response.run.approvedBy).toBe('Ploy')
    expect(calls).toHaveLength(1)
  })

  it('refuses a ceiling nobody can read', async () => {
    // **The request's schema does not allow it** — and the refusal says why.
    const request = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy', covers: 'catastrophic' }),
    )

    expect('error' in request).toBe(true)
  })

  it('judges the ceiling again, because the schema is a hint', async () => {
    // **The extension ships JavaScript** ✅ ✅ — so the schema is a hint, not
    // a guard ✅ ✅, and a caller that is not a TypeScript caller can hand a
    // ceiling this build does not know ✅ ✅.
    const { calls, spawn } = recordingSpawn()

    const response = await runHook({
      request: {
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
        covers: 'catastrophic' as never,
      },
      readFile,
      git: quietGit,
      spawn,
    })

    // **The journey refuses it** ✅ ✅ — with the reason ✅ ✅ — and nothing
    // ran ✅ ✅.
    expect(response.ok).toBe(false)
    if (response.ok) return
    expect(response.reason).toContain('not a risk class')
    expect(calls).toHaveLength(0)
  })
})

describe('the answer is JSON', () => {
  it('is one object, and it parses', async () => {
    const { spawn } = recordingSpawn()
    const request = parseHookRequest(
      JSON.stringify({ cwd: '/workspace/project', approve: 'Ploy', runId: 'run-hook' }),
    )
    if ('error' in request) throw new Error('the request should have parsed')

    const response = await runHook({ request, readFile, git: quietGit, spawn })
    const text = hookResponseText(response)

    // **One line** — so a caller can read it with one read, and a report with
    // a newline in it does not become two answers.
    expect(text.includes('\n')).toBe(false)
    const parsed = JSON.parse(text) as { ok: boolean }
    expect(parsed.ok).toBe(true)
  })

  it('is an object when it is a refusal too', async () => {
    const request = parseHookRequest(JSON.stringify({ cwd: '/workspace/project' }))
    if ('error' in request) throw new Error('the request should have parsed')

    const response = await runHook({ request, readFile, git: quietGit })
    const parsed = JSON.parse(hookResponseText(response)) as { ok: boolean; reason: string }

    expect(parsed.ok).toBe(false)
    expect(parsed.reason).toContain('nobody approved')
  })
})

describe('the command speaks JSON', () => {
  it('reads the request on stdin and answers with one object', async () => {
    // **The command writes the run's records to the extension's own
    // database** ✅ ✅ — and that database lives beside the process ✅ ✅ — so
    // the test runs in **a directory of its own** ✅ ✅, and the rows it
    // writes go there ✅ ✅ and not into the checkout's storage ✅ ✅.
    const directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-arena-e6-hook-'))
    const before = process.cwd()
    process.chdir(directory)
    try {
      const lines: string[] = []
      const code = await main(['hook'], {
        write: (text) => lines.push(text),
        readStdin: async () =>
          JSON.stringify({
            cwd: '/workspace/project',
            approve: 'Ploy',
            runId: 'run-hook',
          }),
      })

      // **The exit code says what happened** — a run that passed is `0` ✅ ✅.
      expect(code).toBe(0)
      // **And stdout carries the answer, and nothing else** ✅ ✅.
      expect(lines).toHaveLength(1)
      const parsed = JSON.parse(lines[0] as string) as { ok: boolean; run: { id: string } }
      expect(parsed.ok).toBe(true)
      expect(parsed.run.id).toBe('run-hook')
    } finally {
      process.chdir(before)
      await rm(directory, { recursive: true, force: true })
    }
  })

  it('answers a request it cannot read, in JSON, and refuses', async () => {
    const lines: string[] = []
    const code = await main(['hook'], {
      write: (text) => lines.push(text),
      readStdin: async () => 'this is not JSON',
    })

    // **The usage code** — the request was wrong ✅ ✅ — and the answer is
    // still JSON ✅ ✅, so a caller never has to tell "the hook printed an
    // error" from "the hook failed" ✅ ✅.
    expect(code).toBe(HEADLESS_EXIT.usage)
    const parsed = JSON.parse(lines[0] as string) as { ok: boolean; reason: string }
    expect(parsed.ok).toBe(false)
    expect(parsed.reason).toContain('JSON')
  })

  it('is a mode of its own, and the core speaks the other shape', async () => {
    // **The hook is the CLI's own door** ✅ ✅ — and the core speaks **lines
    // of text** ✅ ✅ while the hook speaks **JSON** ✅ ✅.
    const parsed = parseArgs(['hook'])
    expect('error' in parsed).toBe(false)
    if ('error' in parsed) return
    expect(parsed.mode).toBe('hook')

    const outcome = await runHeadless({
      options: { mode: 'verify', cwd: '/workspace/project', scope: 'working-tree' },
      readFile,
      git: quietGit,
    })

    // **The core's answer is lines** ✅ ✅ — and it says the workspace, not a
    // JSON object ✅ ✅.
    expect(outcome.lines.join('\n')).toContain('workspace: /workspace/project')
  })
})
