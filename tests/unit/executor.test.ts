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
/** Every request the test site received, as "METHOD /path". */
let siteHits: string[] = []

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
    paths: {
      allowed: [
        '/',
        '/hop',
        '/cookie',
        '/pixel.png',
        '/with-image',
        '/vanishing',
        '/formaway',
      ],
    },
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
    siteHits.push(`${req.method} ${req.url ?? ''}`)
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/hop') {
      res.writeHead(302, { location: `http://127.0.0.1:${elsewherePort}/elsewhere` })
      res.end()
      return
    }
    // A page that hands the browser a cookie whose flags are the finding.
    if (url.pathname === '/cookie') {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'set-cookie': 'session=super-secret-value; Path=/; HttpOnly; SameSite=Lax',
      })
      res.end('<!doctype html><title>Cookie</title><h1>Cookie</h1>')
      return
    }
    // A sub-resource of the site itself, so "the last response" and "the
    // response of the page" are two different things.
    if (url.pathname === '/pixel.png') {
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end(Buffer.from('89504e470d0a1a0a', 'hex'))
      return
    }
    if (url.pathname === '/with-image') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(
        '<!doctype html><title>With image</title><h1>With image</h1><img src="/pixel.png" alt="a pixel from here" />',
      )
      return
    }
    // A page whose own script deletes a piece of its markup: what the server
    // sent and what the DOM holds are two different things.
    if (url.pathname === '/vanishing') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><title>Vanishing</title>
<div id="gone">the-server-only-marker</div>
<script>document.getElementById('gone').remove()</script>`)
      return
    }
    // A form that posts somewhere the target does not list. The browser will
    // try to go, and the guard will refuse it — which is what a refused
    // *navigation* looks like from inside an action.
    if (url.pathname === '/formaway') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><title>Form away</title>
<h1>Form away</h1>
<form method="post" action="/away"><button id="go">Go away</button></form>`)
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
  siteHits = []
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
          return { saved: true, path: `/tmp/${label}.png` }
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
    'says so when the evidence sink refuses the screenshot',
    async () => {
      const executor = await openExecutor(demoTarget(), {
        saveScreenshot: async () => ({
          saved: false,
          reason: 'the store is full',
        }),
      })
      await executor.execute({ type: 'navigate', url: `${demoBase()}/` })

      const outcome = await executor.execute({ type: 'screenshot', label: 'the-shop' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'screenshot') return
      // A screenshot that was refused is evidence that does not exist, and
      // the run says which it was rather than pointing at nothing.
      expect(outcome.result.savedAs).toBeUndefined()
      expect(outcome.result.saveRefused).toBe('the store is full')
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
    'refuses an action that is not one of the permitted actions',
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

  it(
    'calls a click whose form the guard refused a failure, not a success',
    async () => {
      // The click itself works — the browser does what it was told — but the
      // form it submitted was refused, so the run never got where it was
      // going. Writing that down as a success would be a success that did
      // nothing, and a report built on it would claim a journey that never
      // happened.
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/formaway` })

      const outcome = await executor.execute({ type: 'click', selector: '#go' })

      expect(outcome.status).toBe('failed')
      if (outcome.status !== 'failed') return
      expect(outcome.code).toBe('BLOCKED')
      expect(outcome.reason).toContain('/away')

      // And the place the page wanted to send the browser is kept. A
      // security check reads it to see whether the target tried to hand the
      // browser to a place the run was not allowed to go (D-049) — a refused
      // navigation that did not say where it was going would say nothing.
      expect(outcome.chain).toEqual([`${siteBase()}/away`])

      // And the request never left the browser.
      expect(siteHits).not.toContain('POST /away')
    },
    60_000,
  )

  it(
    'calls a page that merely lost a picture a page, not a failure',
    async () => {
      // The other half of the same rule: a refused *decoration* is not a
      // refused journey. The picture was refused; the page is still there.
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/` })

      const refused = executor.refusals.find((refusal) => refusal.url.includes('pixel.png'))
      expect(refused).toBeDefined()
      expect(refused?.navigation).toBe(false)

      const read = await executor.execute({ type: 'read_text', selector: 'h1' })
      expect(read.status).toBe('ok')
      if (read.status !== 'ok' || read.result.type !== 'read_text') return
      expect(read.result.text).toBe('Site')
    },
    60_000,
  )
})

/**
 * The three observation actions.
 *
 * These are what a vulnerability scan needs and what a mission does not: the
 * *response* rather than the rendered page. The status code, the headers and
 * the raw source are where "the cookie has no `Secure` flag" and "the
 * payload came back unescaped" live — neither of them is visible in the text
 * a user can read.
 */
describe('the executor and the response', () => {
  it(
    'reads the status and the headers of the page it is on',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/` })

      const outcome = await executor.execute({ type: 'read_response' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_response') return
      expect(outcome.result.of).toBe('navigation')
      expect(outcome.result.url).toBe(`${siteBase()}/`)
      expect(outcome.result.status).toBe(200)
      expect(outcome.result.statusText).toBe('OK')
      expect(outcome.result.headers['content-type']).toContain('text/html')
    },
    60_000,
  )

  it(
    'redacts the cookie’s value and keeps its flags',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/cookie` })

      const outcome = await executor.execute({ type: 'read_response' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_response') return
      const setCookie = outcome.result.headers['set-cookie']
      expect(setCookie).toBe('session=<redacted>; Path=/; HttpOnly; SameSite=Lax')
      // The value never leaves the runner — not in the header, not anywhere
      // else in the result.
      expect(JSON.stringify(outcome.result)).not.toContain('super-secret-value')
    },
    60_000,
  )

  it(
    'reads the most recent response of any kind when asked for the last one',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/with-image` })

      const outcome = await executor.execute({ type: 'read_response', of: 'last' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_response') return
      expect(outcome.result.of).toBe('last')
      // The image, not the page: "the last response" is the most recent one of
      // any kind, and a scan that only ever saw the document would miss a
      // sub-resource that answers with something interesting.
      expect(outcome.result.url).toBe(`${siteBase()}/pixel.png`)
      expect(outcome.result.headers['content-type']).toBe('image/png')
    },
    60_000,
  )

  it(
    'says so when there is no response to read',
    async () => {
      const executor = await openExecutor(siteTarget())

      const navigation = await executor.execute({ type: 'read_response' })
      expect(navigation.status).toBe('failed')
      if (navigation.status !== 'failed') return
      expect(navigation.code).toBe('NOT_FOUND')
      expect(navigation.reason).toContain('has not navigated')

      const last = await executor.execute({ type: 'read_response', of: 'last' })
      expect(last.status).toBe('failed')
      if (last.status !== 'failed') return
      expect(last.code).toBe('NOT_FOUND')
      expect(last.reason).toContain('has not made a request')
    },
    60_000,
  )
})

describe('the executor and the source', () => {
  it(
    'finds a needle in the source, and says it found it',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/vanishing` })

      const outcome = await executor.execute({
        type: 'read_source',
        contains: 'the-server-only-marker',
      })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_source') return
      expect(outcome.result.found).toBe(true)
      expect(outcome.result.text).toContain('the-server-only-marker')
    },
    60_000,
  )

  it(
    'reads what the server sent, not what the page’s own script left behind',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/vanishing` })

      // The page deleted the marker from the DOM as soon as it parsed, so the
      // live document no longer holds it…
      const inDom = await executor.execute({ type: 'read_text', selector: '#gone' })
      expect(inDom.status).toBe('failed')
      if (inDom.status !== 'failed') return
      expect(inDom.code).toBe('NOT_FOUND')

      // …but the server did send it, and the source still has it.
      const source = await executor.execute({
        type: 'read_source',
        contains: 'the-server-only-marker',
      })
      expect(source.status).toBe('ok')
      if (source.status !== 'ok' || source.result.type !== 'read_source') return
      expect(source.result.found).toBe(true)
    },
    60_000,
  )

  it(
    'says so when the needle is not there',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/` })

      const outcome = await executor.execute({
        type: 'read_source',
        contains: 'a-needle-that-is-not-in-the-page',
      })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_source') return
      expect(outcome.result.found).toBe(false)
      expect(outcome.result.text).toBe('')
    },
    60_000,
  )

  it(
    'cuts the source short at the limit, and says that it did',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/vanishing` })

      const outcome = await executor.execute({ type: 'read_source', maxLength: 50 })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_source') return
      expect(outcome.result.text).toHaveLength(50)
      expect(outcome.result.length).toBeGreaterThan(50)
      expect(outcome.result.truncated).toBe(true)
    },
    60_000,
  )
})

describe('the executor and the cookies', () => {
  it(
    'shows the flags and a digest, never the value',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/cookie` })

      const outcome = await executor.execute({ type: 'read_cookies' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_cookies') return
      expect(outcome.result.cookies).toHaveLength(1)

      const cookie = outcome.result.cookies[0]
      expect(cookie?.name).toBe('session')
      expect(cookie?.domain).toBe('127.0.0.1')
      expect(cookie?.path).toBe('/')
      expect(cookie?.httpOnly).toBe(true)
      // The store serves plain HTTP, and the cookie does not say `Secure` —
      // which is exactly the kind of thing a scan is for.
      expect(cookie?.secure).toBe(false)
      expect(cookie?.sameSite).toBe('Lax')

      // A digest, enough to tell two cookies apart and not enough to use one.
      expect(cookie?.valueFingerprint).toMatch(/^[0-9a-f]{16}$/)
      expect(JSON.stringify(outcome.result)).not.toContain('super-secret-value')
    },
    60_000,
  )

  it(
    'reads only the cookies of the domain it was asked about',
    async () => {
      const executor = await openExecutor(siteTarget())
      await executor.execute({ type: 'navigate', url: `${siteBase()}/cookie` })

      const mine = await executor.execute({ type: 'read_cookies', domain: '127.0.0.1' })
      expect(mine.status).toBe('ok')
      if (mine.status !== 'ok' || mine.result.type !== 'read_cookies') return
      expect(mine.result.cookies).toHaveLength(1)

      const theirs = await executor.execute({ type: 'read_cookies', domain: 'example.com' })
      expect(theirs.status).toBe('ok')
      if (theirs.status !== 'ok' || theirs.result.type !== 'read_cookies') return
      expect(theirs.result.cookies).toEqual([])
    },
    60_000,
  )

  it(
    'reads the demo shop’s own session cookie after a sign-up',
    async () => {
      const executor = await openExecutor(demoTarget())
      await executor.execute({ type: 'navigate', url: `${demoBase()}/signup` })
      await executor.execute({ type: 'fill', selector: '#name', text: 'Tester' })
      await executor.execute({
        type: 'fill',
        selector: '#email',
        text: 'tester@example.com',
      })
      await executor.execute({
        type: 'fill',
        selector: '#password',
        text: 'hunter2hunter2',
      })
      await executor.execute({
        type: 'click',
        selector: 'form[action="/signup"] button[type="submit"]',
      })

      const outcome = await executor.execute({ type: 'read_cookies' })

      expect(outcome.status).toBe('ok')
      if (outcome.status !== 'ok' || outcome.result.type !== 'read_cookies') return
      const session = outcome.result.cookies.find((cookie) => cookie.name === 'session')
      expect(session).toBeDefined()
      expect(session?.httpOnly).toBe(true)
      expect(session?.sameSite).toBe('Lax')
      expect(session?.valueFingerprint).toMatch(/^[0-9a-f]{16}$/)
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
