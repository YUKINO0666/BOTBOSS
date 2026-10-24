import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { server as demoServer, reset } from '../../demo/server.mjs'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor, type ExecutorOptions } from '@/runner/executor/executor'

/**
 * The executor, against a real browser and a real shop.
 *
 * The unit tests in `action-policy.test.ts` prove the rules; this file proves
 * the runner *obeys* them. A rule that is written down but never exercised is
 * a rule that nothing enforces.
 *
 * Three servers are involved, and each one is there for a different reason:
 *
 * - the **demo store** — the shop under test, on a random port;
 * - the **elsewhere** server — a different origin on the same machine, which
 *   records every request it receives. It is what "off-target" looks like;
 * - the **test site** — a page that redirects off-target and writes to the
 *   console, because the demo shop does neither.
 */

let demoPort = 0
let elsewherePort = 0
let sitePort = 0

let browser: Browser
let runBrowser: RunBrowser

/** Every request the demo store received. */
let demoHits: string[] = []
/** Every request the elsewhere server received. */
let elsewhereHits: string[] = []

let elsewhereServer: Server
let siteServer: Server

/** The shop, as a run is allowed to see it. */
function demoTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${demoPort}`,
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

/** The test site, which has pages of its own. */
function siteTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${sitePort}`,
    addresses: ['127.0.0.1'],
    paths: { allowed: ['/', '/hop'] },
  }
}

const demoBase = () => `http://127.0.0.1:${demoPort}`
const siteBase = () => `http://127.0.0.1:${sitePort}`

/** Start a server on a random loopback port and say which one. */
async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address() as AddressInfo
  return address.port
}

beforeAll(async () => {
  demoPort = await listen(demoServer)
  demoServer.on('request', (req) => {
    demoHits.push(req.url ?? '')
  })

  elsewhereServer = createServer((req, res) => {
    elsewhereHits.push(req.url ?? '')
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><title>Elsewhere</title><h1>Elsewhere</h1>')
  })
  elsewherePort = await listen(elsewhereServer)

  siteServer = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/hop') {
      res.writeHead(302, { location: `http://127.0.0.1:${elsewherePort}/elsewhere` })
      res.end()
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><title>Site</title>
<h1>Site</h1>
<a id="hop" href="/hop">Hop</a>
<select id="pick"><option value="a">A</option><option value="b">B</option></select>
<input id="text" />
<img src="http://127.0.0.1:${elsewherePort}/pixel.png" alt="a pixel from elsewhere" />
<script>console.error('the page said so'); console.log('and this too');</script>`)
  })
  sitePort = await listen(siteServer)

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) =>
    elsewhereServer.close((err) => (err ? reject(err) : resolve())),
  )
  await new Promise<void>((resolve, reject) =>
    siteServer.close((err) => (err ? reject(err) : resolve())),
  )
  await new Promise<void>((resolve, reject) =>
    demoServer.close((err) => (err ? reject(err) : resolve())),
  )
})

beforeEach(() => {
  reset()
  demoHits = []
  elsewhereHits = []
})

afterEach(async () => {
  await runBrowser.closeAll()
})

let runCounter = 0

/** Open a context and an executor on it. */
async function openExecutor(
  target: TargetDeclaration,
  options: ExecutorOptions = {},
): Promise<ActionExecutor> {
  runCounter += 1
  const run = await runBrowser.openContext(`run-${runCounter}`)
  return ActionExecutor.open(run.context, { target, ...options })
}

describe('the executor against the demo shop', () => {
  it(
    'navigates to a page of the target',
    async () => {
      const executor = await openExecutor(demoTarget())

      const outcome = await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'navigate') return
      expect(outcome.result.finalUrl).toBe(`${demoBase()}/`)
      expect(outcome.result.hops).toEqual([`${demoBase()}/`])
      expect(executor.currentUrl).toBe(`${demoBase()}/`)
    },
    60_000,
  )

  it(
    'refuses a path the target does not list — and never asks for it',
    async () => {
      const executor = await openExecutor(demoTarget())

      const outcome = await executor.execute({
        type: 'navigate',
        url: `${demoBase()}/__test__/reset`,
      })

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('BLOCKED')
      // The refusal happened before the request: the store never saw it.
      expect(demoHits).not.toContain('/__test__/reset')
    },
    60_000,
  )

  it(
    'refuses another origin on the same machine — and never asks for it',
    async () => {
      const executor = await openExecutor(demoTarget())

      const outcome = await executor.execute({
        type: 'navigate',
        url: `http://127.0.0.1:${elsewherePort}/elsewhere`,
      })

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('BLOCKED')
      expect(elsewhereHits).toEqual([])
    },
    60_000,
  )

  it(
    'clicks a link and follows it',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const outcome = await executor.execute({ type: 'click', selector: 'a[href="/cart"]' })

      expect(outcome.status).toBe('ok')
      // The click really moved the page — and the page was still readable
      // afterwards, which is the thing a race would break.
      expect(executor.currentUrl).toBe(`${demoBase()}/cart`)
      const read = await executor.execute({ type: 'read_text', selector: 'h1' })
      expect(read.status).toBe('ok')
      if (read.status !== 'ok' || read.result.type !== 'read_text') return
      expect(read.result.text).toBe('Cart')
    },
    60_000,
  )

  it(
    'says so when the element is not on the page',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const outcome = await executor.execute({ type: 'click', selector: '#no-such-thing' })

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('NOT_FOUND')
      expect(outcome.reason).toContain('#no-such-thing')
    },
    60_000,
  )

  it(
    'types into a field, and the form carries the value',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const filled = await executor.execute({
        type: 'fill',
        selector: '#q',
        text: 'chocolate',
      })
      expect(filled.status).toBe('ok')

      // The search form's own button — the shop's product cards have one
      // submit button each, and a selector that matches several is refused
      // by the browser's strict mode.
      const submitted = await executor.execute({
        type: 'click',
        selector: 'form[action="/"] button[type="submit"]',
      })
      expect(submitted.status).toBe('ok')

      // The value the runner typed is the value the shop received.
      expect(executor.currentUrl).toContain('q=chocolate')
    },
    60_000,
  )

  it(
    'chooses an option in a select, and the form carries the value',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const selected = await executor.execute({
        type: 'select',
        selector: '#category',
        value: 'gear',
      })
      expect(selected.status).toBe('ok')

      // The search form's own button — the shop's product cards have one
      // submit button each, and a selector that matches several is refused
      // by the browser's strict mode.
      const submitted = await executor.execute({
        type: 'click',
        selector: 'form[action="/"] button[type="submit"]',
      })
      expect(submitted.status).toBe('ok')

      expect(executor.currentUrl).toContain('category=gear')
    },
    60_000,
  )

  it(
    'reads the text of an element',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const outcome = await executor.execute({ type: 'read_text', selector: 'h1' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_text') return
      expect(outcome.result.text).toBe('Shop')
    },
    60_000,
  )

  it(
    'takes a screenshot and hands it to the evidence sink',
    async () => {
      const saved: { label: string; bytes: number }[] = []
      const executor = await openExecutor(demoTarget(), {
        saveScreenshot: async (label, bytes) => {
          saved.push({ label, bytes: bytes.length })
          return `/tmp/${label}.png`
        },
      })
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const outcome = await executor.execute({ type: 'screenshot', label: 'the-shop' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'screenshot') return
      expect(outcome.result.savedAs).toBe('/tmp/the-shop.png')
      expect(saved).toHaveLength(1)
      expect(saved[0]?.bytes).toBeGreaterThan(0)
    },
    60_000,
  )

  it(
    'waits for an element, and for a length of time',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const forElement = await executor.execute({ type: 'wait_for', selector: 'h1' })
      expect(forElement.status).toBe('ok')

      const forTime = await executor.execute({ type: 'wait_for', timeoutMs: 250 })
      expect(forTime.status).toBe('ok')
      if (forTime.status !== 'ok' || forTime.result.type !== 'wait_for') return
      expect(forTime.result.waitedMs).toBe(250)
    },
    60_000,
  )

  it(
    'gives up on a wait that never comes, and says it timed out',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const startedAt = Date.now()
      const outcome = await executor.execute({
        type: 'wait_for',
        selector: '#never-appears',
        timeoutMs: 1_000,
      })
      const elapsed = Date.now() - startedAt

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('TIMED_OUT')
      // The action's own timeout is the one that applies — not the type's
      // default of ten seconds, and not the wall clock of the whole run.
      expect(elapsed).toBeLessThan(5_000)
    },
    60_000,
  )

  it(
    'refuses an action that is not one of the eight',
    async () => {
      const executor = await openExecutor(demoTarget())

      const outcome = await executor.execute({
        type: 'evaluate',
        script: 'document.cookie',
      } as unknown as Parameters<ActionExecutor['execute']>[0])

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('UNSUPPORTED_ACTION')
    },
    60_000,
  )

  it(
    'refuses an action that carries a payload',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      // A click, with something extra attached. The schema is strict, so the
      // action is refused before the browser is asked to do anything.
      const outcome = await executor.execute({
        type: 'click',
        selector: 'h1',
        script: 'document.cookie',
      } as unknown as Parameters<ActionExecutor['execute']>[0])

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('UNSUPPORTED_ACTION')
    },
    60_000,
  )
})

describe('the executor and the console', () => {
  it(
    'reads what the page wrote to the console',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/` })

      const errors = await executor.execute({ type: 'read_console', level: 'error' })
      expect(errors.status).toBe('ok')
      if (errors.status !== 'ok' || errors.result.type !== 'read_console') return
      expect(errors.result.messages.map((message) => message.text)).toContain('the page said so')

      const everything = await executor.execute({ type: 'read_console', level: 'info' })
      expect(everything.status).toBe('ok')
      if (everything.status !== 'ok' || everything.result.type !== 'read_console') return
      expect(everything.result.messages.map((message) => message.text)).toContain('and this too')
      // An error is not an "info" message.
      expect(everything.result.messages.map((message) => message.text)).not.toContain(
        'the page said so',
      )
    },
    60_000,
  )
})

describe('the executor and the page’s own requests', () => {
  it(
    'does not let a page pull a resource from another origin',
    async () => {
      const executor = await openExecutor(siteTarget())

      await executor.execute({ type: 'navigate', url: `${siteBase()}/` })

      // The page asked for a pixel on another origin. The request was refused
      // before it left, so the other server never saw it.
      expect(elsewhereHits).toEqual([])
      expect(executor.refusals.map((refusal) => refusal.url)).toContain(
        `http://127.0.0.1:${elsewherePort}/pixel.png`,
      )
    },
    60_000,
  )
})

describe('the executor and redirects', () => {
  it(
    'refuses a chain that leaves the target — without ever fetching the far end',
    async () => {
      const executor = await openExecutor(siteTarget())

      const outcome = await executor.execute({ type: 'navigate', url: `${siteBase()}/hop` })

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('BLOCKED')
      expect(outcome.reason).toContain('elsewhere')
      // The far end of the chain was never asked for. This is the difference
      // between refusing a navigation and noticing one afterwards.
      expect(elsewhereHits).toEqual([])
    },
    60_000,
  )

  it(
    'notices a redirect the page caused by itself',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/` })

      const outcome = await executor.execute({ type: 'click', selector: '#hop' })

      // The browser followed the redirect before the runner could judge it —
      // Playwright does not call a route handler for the hops of a chain — so
      // this refusal is a *notice*, not a prevention. The far end was asked
      // for, and the run was told.
      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('BLOCKED')
      expect(outcome.reason).toContain('elsewhere')
      expect(elsewhereHits).toEqual(['/elsewhere'])
    },
    60_000,
  )
})
