import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { runPlan } from '@/runner/plan/plan-runner'
import { confirmedRequest } from './helpers/plan'

/**
 * The evidence a real run leaves behind.
 *
 * The other evidence tests are about the rules; this one is about the whole
 * thing working: a plan that runs in a real browser against a real page, and
 * what is on the disk afterwards.
 *
 * The page under test is a small one of its own, because the demo shop does
 * not print to the console and the console log needs something to catch.
 */

let sitePort = 0
let browser: Browser
let runBrowser: RunBrowser
let siteServer: Server
let root = ''

/** The page, as a run is allowed to see it. */
function siteTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${sitePort}`,
    addresses: ['127.0.0.1'],
    paths: { allowed: ['/', '/after'] },
  }
}

const siteBase = () => `http://127.0.0.1:${sitePort}`

beforeAll(async () => {
  siteServer = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/after') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><title>After</title><h1>After the click</h1>')
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><title>Site</title>
<h1>The page</h1>
<input id="name" name="name" />
<button id="go" onclick="console.error('the page printed this')">Go</button>`)
  })
  await new Promise<void>((resolve) => siteServer.listen(0, '127.0.0.1', resolve))
  sitePort = (siteServer.address() as AddressInfo).port

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) =>
    siteServer.close((err) => (err ? reject(err) : resolve())),
  )
})

afterEach(async () => {
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

let runCounter = 0

describe('a run that leaves evidence behind', () => {
  it(
    'writes the screenshot, the action log and the console log',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-evidence-run-'))
      const store = await EvidenceStore.open({ root })

      runCounter += 1
      const runId = `evidence-${runCounter}`
      const run = await runBrowser.openContext(runId)

      const secret = 'a name nobody should find in the log'
      const result = await runPlan(
        run,
        confirmedRequest([
          { type: 'navigate', url: `${siteBase()}/` },
          { type: 'fill', selector: '#name', text: secret },
          { type: 'click', selector: '#go' },
          { type: 'screenshot', label: 'after the click' },
          { type: 'read_console' },
        ], { target: siteTarget() }),
        {
          budget: { maxActions: 10, maxDurationMs: 30_000 },
          executor: { target: siteTarget() },
          evidence: store,
          // The plan has a `click` in it, so the run is allowed to change the
          // target's state. A run is read-only until somebody says otherwise
          // (spec §4) — see `plan-runner.test.ts` for the refusal.
          authorisesStateChanges: true,
        },
      )

      expect(result.stop.reason).toBe('plan_complete')
      expect(result.evidence.logged).toBe(5)
      expect(result.evidence.refused).toBe(0)

      // The screenshot is a real file, on the disk, inside the store.
      const shots = store.list().filter((item) => item.kind === 'screenshot')
      expect(shots).toHaveLength(1)
      const shot = shots[0]
      expect(shot).toBeDefined()
      if (shot === undefined) return
      const shotBytes = await readFile(path.resolve(root, shot.path))
      expect(shotBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      expect((await stat(path.resolve(root, shot.path))).size).toBeGreaterThan(0)

      // The action log has one line per action.
      const log = await store.readActionLog(runId)
      expect(log).toBeDefined()
      const entries = (log ?? '')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as ActionLogEntry)
      expect(entries).toHaveLength(5)
      expect(entries.map((entry) => entry.action.type)).toEqual([
        'navigate',
        'fill',
        'click',
        'screenshot',
        'read_console',
      ])

      // The text the runner typed is nowhere in the log — only its length and
      // a digest.
      expect(log).not.toContain(secret)
      const fill = entries[1]
      expect(fill?.action.type).toBe('fill')
      if (fill?.action.type !== 'fill') return
      expect(fill.action.typed?.length).toBe(secret.length)
      expect(fill.action.typed?.fingerprint).toMatch(/^[0-9a-f]{16}$/)

      // The console message the page printed is in the console log.
      const consoleLog = await store.readConsoleLog(runId)
      expect(consoleLog).toContain('the page printed this')
    },
    60_000,
  )

  it(
    'says where the screenshot went, in the outcome and in the log',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-evidence-run-'))
      const store = await EvidenceStore.open({ root })

      runCounter += 1
      const runId = `evidence-path-${runCounter}`
      const run = await runBrowser.openContext(runId)

      const result = await runPlan(
        run,
        confirmedRequest([
          { type: 'navigate', url: `${siteBase()}/` },
          { type: 'screenshot', label: 'the page' },
        ], { target: siteTarget() }),
        {
          budget: { maxActions: 5, maxDurationMs: 30_000 },
          executor: { target: siteTarget() },
          evidence: store,
        },
      )

      const shot = result.outcomes[1]
      expect(shot?.status).toBe('ok')
      if (shot?.status !== 'ok' || shot.result.type !== 'screenshot') return
      expect(shot.result.savedAs).toBeDefined()
      expect(shot.result.savedAs?.startsWith(`runs/${runId}/screenshots/`)).toBe(true)
      expect(shot.result.saveRefused).toBeUndefined()

      const log = await store.readActionLog(runId)
      expect(log).toContain(shot.result.savedAs ?? 'nothing')
    },
    60_000,
  )

  it(
    'records a failed action in the log, with the reason',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-evidence-run-'))
      const store = await EvidenceStore.open({ root })

      runCounter += 1
      const runId = `evidence-failure-${runCounter}`
      const run = await runBrowser.openContext(runId)

      await runPlan(
        run,
        confirmedRequest([
          { type: 'navigate', url: `${siteBase()}/` },
          { type: 'read_text', selector: '#nothing-here' },
        ], { target: siteTarget() }),
        {
          budget: { maxActions: 5, maxDurationMs: 30_000 },
          executor: { target: siteTarget() },
          evidence: store,
        },
      )

      const log = await store.readActionLog(runId)
      expect(log).toContain('NOT_FOUND')
      expect(log).toContain('#nothing-here')
    },
    60_000,
  )
})
