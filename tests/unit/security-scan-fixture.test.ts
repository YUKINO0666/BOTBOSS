import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import type { Action } from '@/domain/actions/action-schema'
import type { PlanCheck } from '@/domain/verification/checks'
import { verifyPlan } from '@/domain/verification/verifier'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { PlanRunner } from '@/runner/plan/plan-runner'
import { confirmedRequest } from './helpers/plan'

/**
 * The security catalogue, against a real target (M3-T5, D-049).
 *
 * The unit tests prove the checks judge an outcome. This file proves the
 * **whole path**: a real server, a real browser, the real runner, the real
 * verifier — and the checks are read out of what the target actually sent.
 *
 * The target is a **fixture**, written here, and not the demo store. The demo
 * store keeps its contract — the shipped state is correct except where a
 * mission needs otherwise — so a security fixture does not belong in it, and
 * a mission is not needed to prove a catalogue.
 *
 * The fixture comes in two states, and the **same plan** is run against both:
 *
 * - the **correct** one sends the hardening headers, sets a cookie with
 *   `HttpOnly` and `SameSite=Lax`, keeps the stack trace out of its body and
 *   redirects inside its own origin;
 * - the **broken** one sends none of that: no `x-content-type-options`, a
 *   `server` header that names it, a cookie without `HttpOnly` and without
 *   `SameSite`, a stack trace in the body, and a redirect that points at
 *   another origin.
 *
 * Every check has to pass on the first and fail on the second. A check that
 * passes on both is a check that cannot fail, and a check that fails on both
 * is a check that measures nothing (rule 9).
 */

let fixture: Server
let browser: Browser
let runBrowser: RunBrowser
let port = 0

/** Whether the fixture is in its broken state. */
let broken = false

/** The body the broken fixture serves: a stack trace, as an error page would. */
const STACK_TRACE = 'Error: boom\n    at Object.<anonymous> (/srv/app/index.js:1:1)'

/** The fixture, as a run is allowed to see it. */
function fixtureTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${port}`,
    addresses: ['127.0.0.1'],
    paths: { allowed: ['/', '/redirect'] },
  }
}

const base = () => `http://127.0.0.1:${port}`

beforeAll(async () => {
  fixture = createServer((request, response) => {
    const url = request.url ?? '/'

    if (url.startsWith('/redirect')) {
      response.writeHead(302, {
        location: broken ? 'http://127.0.0.1:1/away' : '/',
      })
      response.end()
      return
    }

    const headers: Record<string, string> = { 'content-type': 'text/html; charset=utf-8' }

    if (broken) {
      // A server that names itself, and no hardening headers at all.
      headers['server'] = 'fixture/1.0'
    } else {
      headers['x-content-type-options'] = 'nosniff'
      headers['x-frame-options'] = 'DENY'
    }

    // The broken cookie has no `HttpOnly`, and a `SameSite` that is not the
    // one the scan expects. (A cookie with no `SameSite` at all would not do:
    // Chromium treats a missing attribute as `Lax` — the Lax-by-default rule
    // — so the jar would say `Lax` and the check would have nothing to find.)
    headers['set-cookie'] = broken
      ? 'session=fixture-value; Path=/; SameSite=Strict'
      : 'session=fixture-value; Path=/; HttpOnly; SameSite=Lax'

    // The broken fixture answers with an error page: the wrong status, and a
    // stack trace in the body.
    response.writeHead(broken ? 500 : 200, headers)
    response.end(
      broken
        ? `<html><body><h1>Fixture</h1><pre>${STACK_TRACE}</pre></body></html>`
        : '<html><body><h1>Fixture</h1></body></html>',
    )
  })

  await new Promise<void>((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  port = (fixture.address() as AddressInfo).port

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) =>
    fixture.close((error) => (error ? reject(error) : resolve())),
  )
})

beforeEach(() => {
  broken = false
})

/** The steps of the scan. */
function scanSteps(): Action[] {
  return [
    { type: 'navigate', url: `${base()}/` },
    { type: 'read_response', of: 'navigation' },
    { type: 'read_cookies' },
    { type: 'read_source' },
    { type: 'navigate', url: `${base()}/redirect` },
  ]
}

/** The checks the scan makes. */
function scanChecks(): PlanCheck[] {
  return [
    { kind: 'header_present', step: 1, header: 'x-content-type-options' },
    { kind: 'header_absent', step: 1, header: 'server' },
    { kind: 'status_is', step: 1, status: 200 },
    { kind: 'cookie_flagged', step: 2, cookie: 'session', flag: 'HttpOnly' },
    { kind: 'cookie_samesite', step: 2, cookie: 'session', sameSite: 'Lax' },
    { kind: 'source_lacks', step: 3, text: 'at Object.<anonymous>' },
    { kind: 'location_within_origin', step: 4, origin: `http://127.0.0.1:${port}` },
  ]
}

/** Run the scan against the fixture and verify it. */
async function scan() {
  const run = await runBrowser.openContext(`scan-${Math.random().toString(36).slice(2)}`)
  const executor = await ActionExecutor.open(run.context, { target: fixtureTarget() })

  try {
    const request = confirmedRequest(scanSteps(), {
      target: fixtureTarget(),
      checks: scanChecks(),
    })

    const result = await new PlanRunner(executor, {
      budget: { maxActions: 20, maxDurationMs: 30_000 },
    }).run(request)

    const report = verifyPlan({ plan: request.plan, outcomes: result.outcomes })
    return { report, result }
  } finally {
    await run.context.close()
  }
}

describe('the security catalogue against a real target', () => {
  it(
    'finds nothing on a target that gets it right',
    async () => {
      const { report, result } = await scan()

      expect(result.outcomes.every((outcome) => outcome.status === 'ok')).toBe(true)
      expect(report.outcome).toBe('no_finding')
      // A run that found nothing carries no classification at all: the
      // vocabulary of §6 stage 5 is a vocabulary of failures.
      expect(report.classification).toBeUndefined()
      expect(report.checks.map((check) => check.verdict.verdict)).toEqual(
        Array(7).fill('pass'),
      )
    },
    60_000,
  )

  it(
    'finds every one of them on a target that gets it wrong',
    async () => {
      broken = true
      const { report } = await scan()

      expect(report.outcome).toBe('finding')
      // Every check failed, and each one failed for its own reason.
      expect(report.checks.map((check) => check.verdict.verdict)).toEqual(
        Array(7).fill('fail'),
      )
      // All of them are values: the plan wrote down what it expected, and the
      // target differs from it. Only a person can say which of the two is
      // wrong (D-041, D-049).
      expect(report.classification).toBe('suspected_defect')
    },
    60_000,
  )

  it(
    'sees the redirect the guard refused, and says where it pointed',
    async () => {
      broken = true
      const { report } = await scan()

      const redirect = report.checks[6]
      expect(redirect?.verdict.verdict).toBe('fail')
      if (redirect?.verdict.verdict !== 'fail') return
      // The guard stopped the hop before the browser requested it, so the
      // refused chain is where the open redirect shows up.
      expect(redirect.verdict.reason).toContain('127.0.0.1:1')
    },
    60_000,
  )
})
