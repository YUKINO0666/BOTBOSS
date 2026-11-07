import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer, request as upstreamRequest } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { server as demoServer, reset } from '../../demo/server.mjs'
import { scriptedSuggestions } from '@/domain/exploration/scripted-suggestions'
import type { SuggestionOrigin } from '@/domain/exploration/suggestion'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { confirmPlan, type TestPlan } from '@/domain/plans/plan'
import { missionPlan } from '@/domain/plans/mission-plans'
import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { fingerprint } from '@/runner/evidence/digest'
import {
  ArenaSuggestions,
  clearPendingSuggestions,
  type ExecutePlan,
} from '@/runner/orchestrator/arena-suggestions'
import { RunOrchestrator, type OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { clearRunRecords, recordRun } from '@/runner/orchestrator/run-records'

/**
 * The ten shipped suggestions, proved against a shop that works **and** a shop
 * that does not.
 *
 * `src/domain/exploration/mission-suggestions.ts` promises this file:
 *
 * > Each suggestion below is proved against a **broken shop** — a proxy in
 * > front of the demo that rewrites one thing in the response — so the named
 * > check goes red when the thing it checks is wrong, and green when it is
 * > right.
 *
 * That is rule 9 — *a check that cannot fail is not a check* — applied to the
 * suggestions rather than to the mission plans. A suggestion whose check
 * always passes would send a person to look at a bug that is not there, and
 * the ten suggestions are the ones the project ships, so they are the ones that
 * have to be able to go red.
 *
 * ## The broken shop
 *
 * A `node:http` proxy in front of the demo. It forwards the method, the path,
 * the headers and the body; it passes the relative `location` and the
 * `set-cookie` of a redirect through; and it **rewrites one thing** in the
 * response when a break is armed. The break is the smallest wrong thing that
 * could be wrong:
 *
 * - the shipping line says ฿50 when the shop's own rule says ฿0;
 * - the refusal notice is not a refusal notice any more;
 * - the header says the door opened for a stranger;
 * - the form's own rule about the password is worded differently;
 * - the order the shop wrote down is not where the shop says it is;
 * - the shop never forgets what a customer took out of the basket;
 * - a product the shop has is offered under another name;
 * - a search that found nothing says it found something;
 * - a field does not name itself;
 * - the Remove control that names one product is really another product's.
 *
 * ## What the two halves prove
 *
 * - **The shop that works.** Every check of the suggestion passes. A
 *   suggestion that complained about a correct shop would be a suggestion
 *   nobody could trust.
 * - **The broken shop.** The named check **fails** — not `inconclusive`. A
 *   check that could not be judged would be a check that proved nothing, and
 *   the difference matters: the verifier says `fail` only when it looked and
 *   the thing was not there.
 *
 * ## The run the suggestion follows
 *
 * A suggestion is bounded by **the actions the run it follows had left**
 * (M3-T4), so every case here runs a real mission plan first, records it, and
 * asks for the suggestion against that record. The bound is therefore a real
 * number and not a number in a comment — and the numbers are asserted, so the
 * comment in `mission-suggestions.ts` cannot drift away from the plans
 * without this file going red.
 *
 * ## The shop's state is shared, and it is reset
 *
 * The basket, the accounts, the orders and the stock belong to the shop and
 * not to the run (D-038), so the two halves of a case see the same shop: the
 * half that works builds the state, and the broken half is shown the same
 * state with one thing wrong in it. Every test starts from a reset shop.
 */

let demoPort = 0
let proxyPort = 0
let browser: Browser
let runBrowser: RunBrowser
let testRoot = ''

/** The break the broken shop has. */
type Break = {
  /** The method the break applies to. */
  method: string
  /** The path the break applies to. */
  path: string
  /** What the break does to the body the shop sent. */
  rewrite?: (body: string) => string
  /** What the proxy answers instead of forwarding the request at all. */
  answer?: { status: number; headers: Record<string, string>; body: string }
}

/** The break that is armed, if any. */
let armed: Break | undefined

/**
 * The broken shop: a proxy in front of the demo.
 *
 * It forwards everything, so a run cannot tell it from the shop — and it
 * rewrites exactly one thing when a break is armed.
 */
const proxy = createServer((request, response) => {
  const chunks: Buffer[] = []
  request.on('data', (chunk: Buffer) => chunks.push(chunk))
  request.on('end', () => {
    const body = Buffer.concat(chunks)
    const requestPath = (request.url ?? '/').split('?')[0] ?? '/'
    const brk = armed

    // A break that answers the request itself: the shop is never asked, so
    // the shop never learns.
    if (
      brk !== undefined &&
      brk.method === request.method &&
      brk.path === requestPath &&
      brk.answer !== undefined
    ) {
      response.writeHead(brk.answer.status, brk.answer.headers)
      response.end(brk.answer.body)
      return
    }

    const upstream = upstreamRequest(
      {
        host: '127.0.0.1',
        port: demoPort,
        method: request.method,
        path: request.url ?? '/',
        headers: { ...request.headers, host: `127.0.0.1:${demoPort}` },
      },
      (upstreamResponse) => {
        const out: Buffer[] = []
        upstreamResponse.on('data', (chunk: Buffer) => out.push(chunk))
        upstreamResponse.on('end', () => {
          let payload = Buffer.concat(out)

          const headers: Record<string, string | string[]> = {}
          for (const [key, value] of Object.entries(upstreamResponse.headers)) {
            if (value === undefined) continue
            // The body may be about to change size, and the length and the
            // framing of the answer are not the shop's to keep.
            if (key === 'content-length' || key === 'transfer-encoding') continue
            headers[key] = value
          }

          if (
            brk !== undefined &&
            brk.method === request.method &&
            brk.path === requestPath &&
            brk.rewrite !== undefined
          ) {
            payload = Buffer.from(brk.rewrite(payload.toString('utf8')), 'utf8')
          }

          response.writeHead(upstreamResponse.statusCode ?? 502, headers)
          response.end(payload)
        })
      },
    )

    upstream.on('error', () => {
      response.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
      response.end('the shop did not answer')
    })

    if (body.length > 0) upstream.write(body)
    upstream.end()
  })
})

/** The shop that works, as a run is allowed to see it. */
function realTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${demoPort}`,
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

/** The broken shop, as a run is allowed to see it. */
function brokenTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${proxyPort}`,
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

/**
 * Give one product's row a Remove control that announces another product.
 *
 * The rows are split out of the page first, so the button that is renamed is
 * the one **in that product's own row** — the control an agent acts on is
 * named by the row it belongs to, and a break that renamed the wrong button
 * would prove nothing.
 */
function announceControlAfter(body: string, productName: string, announced: string): string {
  let done = false

  return body
    .split(/(?=<tr>)/)
    .map((part) => {
      if (done) return part
      if (!part.includes(productName)) return part
      if (!part.includes('action="/cart/remove"')) return part

      done = true
      return part.replace(
        /<button type="submit" class="secondary"[^>]*>Remove<\/button>/,
        `<button type="submit" class="secondary" aria-label="${announced}">Remove</button>`,
      )
    })
    .join('')
}

/** One suggestion, and the shop it is proved against. */
type Case = {
  /** The mission the suggestion follows. */
  missionId: string
  /** Which role proposed it. */
  origin: SuggestionOrigin
  /** A phrase of the title, so the test knows which suggestion it was given. */
  title: string
  /** The verdicts the checks must give against the shop that works. */
  real: readonly string[]
  /** The verdicts the checks must give against the broken shop. */
  broken: readonly string[]
  /** How many actions the mission's run had left. */
  remaining: number
  /** The break the broken shop has. */
  brk: Break
}

/**
 * The ten suggestions, and the break that makes each of them go red.
 *
 * The `remaining` numbers are the ones `mission-suggestions.ts` writes down:
 * the five mission plans use 11, 25, 22, 28 and 11 of the 30 actions, so
 * **19, 5, 8, 2 and 19** are what a suggestion may spend. Two of the
 * suggestions use every action their mission has left, which is the bound
 * doing its job.
 */
const CASES: readonly Case[] = [
  {
    missionId: 'm1-price-check',
    origin: 'explorer',
    title: 'must not be charged for delivery',
    real: ['pass'],
    broken: ['fail'],
    remaining: 19,
    brk: {
      method: 'GET',
      path: '/cart',
      // The basket is over the shop's own ฿2,000 line, so the shipping row
      // says ฿0 — and the broken shop charges ฿50 for it anyway.
      rewrite: (body) =>
        body.replace(/(<td>Shipping[^<]*<\/td><td class="num">)฿0(<\/td>)/, '$1฿50$2'),
    },
  },
  {
    missionId: 'm1-price-check',
    origin: 'chaos',
    title: 'must be refused',
    real: ['pass'],
    broken: ['fail'],
    remaining: 19,
    brk: {
      method: 'GET',
      path: '/cart',
      // The refusal is still there — it is just not a refusal any more.
      rewrite: (body) => body.replace('class="err"', 'class="ok"'),
    },
  },
  {
    missionId: 'm1-guard-the-gate',
    origin: 'explorer',
    title: 'must not open the door',
    real: ['pass'],
    broken: ['fail'],
    remaining: 5,
    brk: {
      method: 'GET',
      path: '/login',
      // The header says the door opened for a stranger.
      rewrite: (body) =>
        body.replace(
          '<a href="/login">Sign in</a> · <a href="/signup">Sign up</a>',
          'Signed in as <strong>nobody-at-all@example.com</strong>',
        ),
    },
  },
  {
    missionId: 'm1-guard-the-gate',
    origin: 'chaos',
    title: 'too short must be refused',
    real: ['pass'],
    broken: ['fail'],
    remaining: 5,
    brk: {
      method: 'GET',
      path: '/signup',
      // The form still refuses the short password — it just no longer says
      // which rule it broke, so the rule the shop published is unchecked.
      rewrite: (body) =>
        body.replace('Password must be at least 8 characters', 'Password is not long enough'),
    },
  },
  {
    missionId: 'm1-double-charge',
    origin: 'explorer',
    title: "own record of the order",
    real: ['pass'],
    broken: ['fail'],
    remaining: 8,
    brk: {
      method: 'GET',
      path: '/orders',
      // The order is still written down — it is just not where the shop says
      // its orders are.
      rewrite: (body) => body.replace('<div class="card">', '<div class="order">'),
    },
  },
  {
    missionId: 'm1-double-charge',
    origin: 'chaos',
    title: 'must forget what was taken out of it',
    real: ['pass', 'pass'],
    broken: ['pass', 'fail'],
    remaining: 8,
    brk: {
      method: 'POST',
      path: '/cart/remove',
      // The shop is never asked to forget: the proxy answers the removal
      // itself, and the basket keeps what was taken out of it.
      answer: {
        status: 303,
        headers: { location: '/cart?msg=Item removed' },
        body: '',
      },
    },
  },
  {
    missionId: 'm1-invisible-inventory',
    origin: 'explorer',
    title: 'must still be offered',
    real: ['pass'],
    broken: ['fail'],
    remaining: 2,
    brk: {
      method: 'GET',
      path: '/',
      // The product the shop says it has is offered under another name.
      rewrite: (body) => body.replace('Steel V60 Dripper', 'Steel V60 Filter'),
    },
  },
  {
    missionId: 'm1-invisible-inventory',
    origin: 'chaos',
    title: 'must find nothing',
    real: ['pass'],
    broken: ['fail'],
    remaining: 2,
    brk: {
      method: 'GET',
      path: '/',
      // A search that found nothing says it found something.
      rewrite: (body) => body.replace('<h2>0 products</h2>', '<h2>1 product</h2>'),
    },
  },
  {
    missionId: 'm1-indistinguishable-buttons',
    origin: 'explorer',
    title: 'other controls must name themselves',
    real: ['pass', 'pass', 'pass'],
    broken: ['fail', 'pass', 'pass'],
    remaining: 19,
    brk: {
      method: 'GET',
      path: '/',
      // One field stops naming itself. The other two are untouched, so the
      // break is aimed: it must fail the check it names and no other.
      rewrite: (body) =>
        body.replace(
          '<label for="q">Search products</label>',
          '<label for="q">Type here</label>',
        ),
    },
  },
  {
    missionId: 'm1-indistinguishable-buttons',
    origin: 'chaos',
    title: 'must remove nothing',
    real: ['pass'],
    broken: ['fail'],
    remaining: 19,
    brk: {
      method: 'GET',
      path: '/cart',
      // The control that names Filter Papers is Doi Tang Kolo's: a customer
      // who asks for a product the basket does not hold takes another one
      // away instead.
      rewrite: (body) =>
        announceControlAfter(body, 'Doi Tang Kolo', 'Remove Filter Papers'),
    },
  },
]

beforeAll(async () => {
  await new Promise<void>((resolve) => demoServer.listen(0, '127.0.0.1', resolve))
  demoPort = (demoServer.address() as AddressInfo).port

  await new Promise<void>((resolve) => proxy.listen(0, '127.0.0.1', resolve))
  proxyPort = (proxy.address() as AddressInfo).port

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) =>
    demoServer.close((error) => (error ? reject(error) : resolve())),
  )
  await new Promise<void>((resolve, reject) =>
    proxy.close((error) => (error ? reject(error) : resolve())),
  )
})

beforeEach(async () => {
  reset()
  armed = undefined
  clearPendingSuggestions()
  clearRunRecords()
  testRoot = await mkdtemp(path.join(tmpdir(), 'bot-boss-suggestion-'))
})

afterEach(async () => {
  armed = undefined
  if (testRoot !== '') await rm(testRoot, { recursive: true, force: true })
  testRoot = ''
})

/** Run a plan against a target, the way the arena runs one. */
async function runAgainst(
  runId: string,
  plan: TestPlan,
  budget: RunBudget = DEFAULT_RUN_BUDGET,
  shop?: { worldId: string },
): Promise<OrchestratedRun> {
  const store = await EvidenceStore.open({ root: path.join(testRoot, runId) })
  const orchestrator = new RunOrchestrator({ browser: runBrowser, evidence: store, budget })

  return orchestrator.run({
    runId,
    request: {
      plan,
      confirmation: confirmPlan(plan, 'the mission plans', Date.now(), fingerprint).confirmation,
    },
    plannerMode: 'scripted',
    budget,
    // The shop's world this run stands in (D-079). A run that follows another
    // run is given that run's world, so it can see what the first run left
    // behind.
    ...(shop === undefined ? {} : { shop }),
  })
}

/** Run a shipped mission plan against the shop that works. */
async function runMission(runId: string, missionId: string): Promise<OrchestratedRun> {
  const plan = missionPlan(missionId, realTarget())
  expect(plan, `no plan for ${missionId}`).toBeDefined()
  if (plan === undefined) throw new Error(`no plan for ${missionId}`)

  return runAgainst(runId, plan)
}

/** What asking for a suggestion and approving it came to. */
type Asked = {
  /** The verdict of every check the suggestion made. */
  verdicts: string[]
  /** How many actions the run the suggestion follows had left. */
  remainingActions: number
  /** What the run's verification stage concluded. */
  classification: string | undefined
  /** The id of the run that was made — where its evidence is. */
  runId: string
}

/**
 * Ask for a suggestion, approve it as a person would, and run it.
 *
 * The seam is the real one: the arena judges the suggestion, keeps its own
 * copy, and runs **that** copy when the suggestion is approved.
 */
async function askAndRun(
  wanted: { origin: SuggestionOrigin; title: string },
  target: TargetDeclaration,
  followsRunId: string,
): Promise<Asked> {
  let ranRunId = ''
  const execute: ExecutePlan = async (input) => {
    ranRunId = input.runId
    return runAgainst(
      input.runId,
      input.plan,
      input.budget ?? DEFAULT_RUN_BUDGET,
      input.shop,
    )
  }

  const arena = new ArenaSuggestions({ target, execute, source: scriptedSuggestions() })

  const asked = await arena.suggest(followsRunId, wanted.origin)
  if (!asked.ok) throw new Error(`the arena refused to suggest anything: ${asked.reason}`)

  const prepared = asked.suggestions.find((suggestion) => suggestion.title.includes(wanted.title))
  if (prepared === undefined) {
    throw new Error(
      `no suggestion titled "${wanted.title}" was offered; the ones offered were: ${asked.suggestions
        .map((suggestion) => suggestion.title)
        .join(' | ')}`,
    )
  }

  const confirmed = await arena.confirm(
    prepared.id,
    'the tester',
    'because the shop has to be right',
  )
  if (!confirmed.ok) throw new Error(`the arena refused the approval: ${confirmed.reason}`)

  return {
    verdicts: confirmed.run.checks.map((check) => check.verdict),
    remainingActions: asked.remainingActions,
    classification: confirmed.run.classification,
    runId: ranRunId,
  }
}

describe('the shipped suggestions, against a shop that works and a shop that does not', () => {
  it.each(CASES)(
    '$title',
    async (testCase) => {
      // The run the suggestion follows: a real mission plan, really run, so
      // the bound the suggestion is given is a real number.
      const mission = await runMission(`mission-${testCase.missionId}`, testCase.missionId)
      expect(mission.stop.reason, 'the mission plan did not finish').toBe('plan_complete')
      recordRun(mission, Date.now())

      // The shop that works: every check passes, and there is nothing to
      // report.
      const real = await askAndRun(
        { origin: testCase.origin, title: testCase.title },
        realTarget(),
        mission.runId,
      )

      expect(real.remainingActions, 'the actions the run had left').toBe(testCase.remaining)
      expect(real.verdicts, 'the shop that works').toEqual([...testCase.real])
      expect(real.classification, 'a run that found nothing has no classification').toBeUndefined()

      // The broken shop: the same suggestion, the same shop, one thing wrong.
      armed = testCase.brk
      const broken = await askAndRun(
        { origin: testCase.origin, title: testCase.title },
        brokenTarget(),
        mission.runId,
      )

      expect(broken.verdicts, 'the broken shop').toEqual([...testCase.broken])
      // A failed value is a suspicion, not a confirmed bug: the strength of
      // a check is a property of its kind, and a plan cannot promote its own
      // guess into a confirmed failure.
      expect(broken.classification, 'the finding the broken shop earns').toBe('suspected_defect')
    },
    180_000,
  )
})

describe('what a suggestion types', () => {
  it('never reaches the evidence', async () => {
    // The gate suggestion tries to sign in with an address that has no
    // account. The password it types is the thing D-036 keeps out of the
    // evidence — and a suggestion is a proposal, so its typed text has to be
    // kept out exactly as a plan's is.
    const mission = await runMission('mission-m1-guard-the-gate', 'm1-guard-the-gate')
    expect(mission.stop.reason, 'the mission plan did not finish').toBe('plan_complete')
    recordRun(mission, Date.now())

    const asked = await askAndRun(
      { origin: 'explorer', title: 'must not open the door' },
      realTarget(),
      mission.runId,
    )

    const runDir = path.join(testRoot, asked.runId, 'runs', asked.runId)
    const files = await readdir(runDir)
    expect(files.length, 'the run wrote some evidence').toBeGreaterThan(0)

    for (const name of files) {
      const written = await readFile(path.join(runDir, name), 'utf8')
      expect(written, `${name} holds the password the suggestion typed`).not.toContain(
        'not-the-password',
      )
    }
  })
})
