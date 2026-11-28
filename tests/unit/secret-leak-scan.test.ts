import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { scanRunEvidence, watchedSecrets } from '@/runner/evidence/secret-scan'
import { RunOrchestrator } from '@/runner/orchestrator/run-orchestrator'
import { confirmedRequest } from './helpers/plan'

/**
 * The secret-leak scan, over a run that really happened (M3-T7).
 *
 * The unit tests prove the scanner reads a text correctly. This file proves
 * the thing that matters: **a run's evidence does not hold the arena's
 * credential**, and the scan that says so is a scan that *can* fail.
 *
 * The proof has two halves, and both are needed:
 *
 * 1. **The leak is real and the scan finds it.** A key is written into the
 *    store by hand — the way a bug in the harness would write it — and the
 *    scan must find it, say where, and not repeat it. A scan that cannot go
 *    red proves nothing (rule 9).
 * 2. **The leak does not happen.** A real run, in a real browser, against a
 *    real page, with the arena's key set to a fake one — and the key is
 *    nowhere in the store afterwards.
 *
 * The page under test deliberately **does not echo** what was typed into it.
 * That is not to protect the typed text (the target's own words are kept, by
 * design — D-036 rule 4); it is to keep the two secrets in this file apart:
 * the **arena's key**, which must never be anywhere, and the **plan's typed
 * text**, which is digested and must never be written down either.
 */

let sitePort = 0
let browser: Browser
let runBrowser: RunBrowser
let siteServer: Server
let root = ''

/** The arena's credential, for the test. It is fake, and it is watched. */
const FAKE_KEY = 'sk-ant-fake-key-0123456789'

/** What the plan types into the page. Also fake, and also a secret. */
const TYPED = 'the-password-the-plan-typed'

function siteTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${sitePort}`,
    addresses: ['127.0.0.1'],
    paths: { allowed: ['/'] },
  }
}

const siteBase = () => `http://127.0.0.1:${sitePort}`

beforeAll(async () => {
  siteServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(
      '<!doctype html><title>Site</title><h1>The page</h1><input id="name" name="name" /><p id="note">the page says hello</p>',
    )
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

describe('the secret-leak scan', () => {
  it(
    'finds a credential that was written into the evidence',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-leak-scan-'))
      const store = await EvidenceStore.open({ root })

      // The leak, written the way a bug in the harness would write it: into
      // the action log, as part of a failure message.
      await store.appendAction('leaky-run', {
        at: 1_700_000_000_000,
        action: { type: 'navigate', url: `${siteBase()}/` },
        outcome: {
          status: 'failed',
          type: 'navigate',
          code: 'BLOCKED',
          attribution: 'guard',
          reason: `the navigation was refused: ${FAKE_KEY}`,
        },
      })

      const scan = await scanRunEvidence(store, 'leaky-run', watchedSecrets({
        ANTHROPIC_API_KEY: FAKE_KEY,
      }))

      expect(scan.ok).toBe(true)
      expect(scan.findings).toHaveLength(1)
      const finding = scan.findings[0]
      expect(finding?.place).toBe('the action log')
      expect(finding?.secret).toBe("the model provider's API key")
      expect(finding?.occurrences).toBe(1)
      // The finding says which secret and where — and not what it is.
      expect(JSON.stringify(scan)).not.toContain(FAKE_KEY)
    },
    30_000,
  )

  it(
    'finds a credential in the console log',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-leak-console-'))
      const store = await EvidenceStore.open({ root })

      // The console log is the page's own words — and a page that prints a
      // key is a leak like any other.
      await store.appendConsole('console-run', {
        type: 'error',
        text: `the request carried ${FAKE_KEY}`,
      })

      const scan = await scanRunEvidence(
        store,
        'console-run',
        watchedSecrets({ ANTHROPIC_API_KEY: FAKE_KEY }),
      )

      expect(scan.findings.map((finding) => finding.place)).toContain('the console log')
      expect(JSON.stringify(scan)).not.toContain(FAKE_KEY)
    },
    30_000,
  )

  it('watches the key under the SDK\'s other name too', () => {
    // **The scan must not miss a credential because the machine named it the
    // SDK's other way** (D-180) — a scan that watched one name would report
    // *"nothing was found"* about a leak that is there.
    const secrets = watchedSecrets({ ANTHROPIC_AUTH_TOKEN: FAKE_KEY })

    expect(secrets.map((secret) => secret.value)).toContain(FAKE_KEY)
  })

  it('watches the key when it lives in a file (D-192)', async () => {
    // **The key may live in a file** (D-192) — and **a credential that the
    // scan does not watch is a credential that can leak** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-leak-keyfile-'))
    const file = path.join(directory, 'llm.env')
    await writeFile(file, `ANTHROPIC_AUTH_TOKEN=${FAKE_KEY}\n`, 'utf-8')

    const secrets = watchedSecrets({ BOT_BOSS_LLM_KEY_FILE: file })

    expect(secrets.map((secret) => secret.value)).toContain(FAKE_KEY)
  })

  it(
    'finds a credential in a screenshot’s bytes and in its name',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-leak-shot-'))
      const store = await EvidenceStore.open({ root })

      // A file whose bytes hold the key, and whose name holds it too.
      await store.writeScreenshot('shot-run', `picture-${FAKE_KEY}`, Buffer.from(`PNG-ish ${FAKE_KEY}`))

      const scan = await scanRunEvidence(store, 'shot-run', watchedSecrets({
        ANTHROPIC_API_KEY: FAKE_KEY,
      }))

      const places = scan.findings.map((finding) => finding.place)
      expect(places).toContain('a screenshot')
      expect(places).toContain('an artefact name')
      expect(JSON.stringify(scan)).not.toContain(FAKE_KEY)
    },
    30_000,
  )

  it(
    'says the arena holds no credential when there is none to look for',
    () => {
      const secrets = watchedSecrets({})
      expect(secrets).toHaveLength(0)
    },
  )

  it(
    'watches the base URL and the token hiding in it',
    () => {
      const secrets = watchedSecrets({
        ANTHROPIC_BASE_URL: 'http://127.0.0.1:1/v1?token=proxy-token-987654',
      })

      const labels = secrets.map((secret) => secret.label)
      expect(labels).toContain("the model provider's base URL")
      expect(labels).toContain("a token in the model provider's base URL")
      // The token is watched by its value, and its value is never printed.
      expect(secrets.map((secret) => secret.value)).toContain('proxy-token-987654')
    },
  )

  it(
    'says the scan failed when the evidence could not be read',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-leak-broken-'))
      const store = await EvidenceStore.open({ root })

      // A store whose read throws. The run has already happened by then, and
      // a reader must never be told "nothing was found" when nothing was
      // looked at — so the scan has to be able to say that it failed.
      const broken = new Proxy(store, {
        get(target, prop) {
          if (prop === 'readScreenshots') {
            return async () => {
              throw new Error('the disk is on fire')
            }
          }
          const value = Reflect.get(target, prop, target)
          return typeof value === 'function' ? value.bind(target) : value
        },
      }) as EvidenceStore

      runCounter += 1
      const runId = `leak-broken-${runCounter}`

      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence: broken,
        budget: { maxActions: 10, maxDurationMs: 30_000 },
        secrets: watchedSecrets({ ANTHROPIC_API_KEY: FAKE_KEY }),
      })

      const run = await orchestrator.run({
        runId,
        request: confirmedRequest(
          [
            { type: 'navigate', url: `${siteBase()}/` },
            { type: 'read_text', selector: '#note' },
          ],
          {
            target: siteTarget(),
            checks: [{ kind: 'text_is', step: 1, text: 'the page says hello' }],
          },
        ),
        plannerMode: 'scripted',
      })

      // The run finished and kept its result…
      expect(run.status).toBe('verifying')
      expect(run.verification?.outcome).toBe('no_finding')

      // …and the scan said it failed, rather than that it found nothing.
      expect(run.leakScan?.ok).toBe(false)
      expect(run.leakScan?.reason).toContain('could not be scanned')
      expect(run.leakScan?.findings).toHaveLength(0)
    },
    60_000,
  )

  it(
    'leaves no credential in the evidence of a run that really happened',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-leak-run-'))
      const store = await EvidenceStore.open({ root })

      runCounter += 1
      const runId = `leak-run-${runCounter}`

      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence: store,
        budget: { maxActions: 10, maxDurationMs: 30_000 },
        secrets: watchedSecrets({ ANTHROPIC_API_KEY: FAKE_KEY }),
      })

      const run = await orchestrator.run({
        runId,
        request: confirmedRequest(
          [
            { type: 'navigate', url: `${siteBase()}/` },
            { type: 'fill', selector: '#name', text: TYPED },
            { type: 'read_text', selector: '#note' },
            { type: 'screenshot', label: 'the page' },
          ],
          {
            target: siteTarget(),
            checks: [{ kind: 'text_is', step: 2, text: 'the page says hello' }],
          },
        ),
        plannerMode: 'scripted',
      })

      expect(run.status).toBe('verifying')
      expect(run.verification?.outcome).toBe('no_finding')

      // The scan ran, it looked, and it found nothing.
      expect(run.leakScan?.ok).toBe(true)
      expect(run.leakScan?.findings).toHaveLength(0)
      expect(run.leakScan?.watched).toBe(1)
      // And it looked at everything the run kept — the log, the record, the
      // verdict and the screenshot.
      expect(run.leakScan?.places).toContain('the action log')
      expect(run.leakScan?.places).toContain('the plan record')
      expect(run.leakScan?.places).toContain('the verification report')
      expect(run.leakScan?.places).toContain('a screenshot')
      expect(run.leakScan?.places).toContain('an artefact name')

      // And the credential is nowhere in the store — not in the action log,
      // not in the plan record, not in the verdict, not in the screenshot.
      for (const item of store.list()) {
        const bytes = await readFile(path.resolve(root, item.path))
        expect(bytes.toString('latin1')).not.toContain(FAKE_KEY)
      }

      // The plan's typed text is not written down either (D-036): it is a
      // length and a digest.
      for (const item of store.list()) {
        const bytes = await readFile(path.resolve(root, item.path))
        expect(bytes.toString('latin1')).not.toContain(TYPED)
      }
    },
    60_000,
  )
})
