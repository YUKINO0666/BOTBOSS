import { DEFAULT_BRAND_NAME_EN } from '@/domain/arena/brand'
import { describe, expect, it } from 'vitest'

import { createExportHandler } from '../../src/app/api/runs/[runId]/export/[format]/route'
import { buildRunReport } from '@/domain/reports/build-report'
import { toExportedJson, toExportedMarkdown } from '@/domain/reports/export'
import type { RunReport } from '@/domain/reports/report'
import type { StoredCheck, StoredMission, StoredRun } from '@/domain/reports/records'
import type { PersonScope } from '@/domain/people/scope'
import type { CallerIdentifier } from '@/app/_lib/caller'

/**
 * The **export's route** (M9-T26, D-114).
 *
 * ## What is being held here
 *
 * The export itself is held in `tests/unit/report-export.test.ts` ✅. This file
 * holds the **route** — the seam between the browser and the report ✅ — and
 * the route has four locks of its own ✅:
 *
 * 1. **The shared guard** ✅ (`src/runner/http/same-origin.ts` ✅) — a request
 *    from another site is refused ✅.
 * 2. **The room's door** ✅ (D-071 ✅) — a request with no session belongs to
 *    **nobody** ✅, and nobody exports a run's report ✅.
 * 3. **The format** ✅ — a format nobody wrote is **refused** ✅, not guessed
 *    at ✅.
 * 4. **Whose run** ✅ (M8-T2 ✅) — the report is read **through the caller's
 *    scope** ✅, so another person's run is **not there** ✅.
 *
 * ## Why this file exists at all
 *
 * Because the e2e cannot check the refusals ✅: it walks in from the arena's
 * own page ✅, which is by definition a same-origin request from a signed-in
 * person ✅. The refusals are the half of the route nobody would otherwise
 * walk ✅.
 *
 * ## The reader is a seam
 *
 * The route is handed the report reader ✅, so a test can say whose report a
 * request sees ✅ without opening the arena's database ✅ — and, more
 * importantly, so the route's **refusals** are testable on their own ✅: a run
 * that belongs to somebody else has to be refused ✅, and a test that cannot
 * make that happen proves nothing ✅.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'

/**
 * A request shaped the way a browser sends it.
 *
 * The route compares the `Origin` header with the `Host` header, never
 * `request.url`; see `src/runner/http/same-origin.ts` for why that distinction
 * is load-bearing.
 */
function browserRequest(
  options: { origin?: string | null; host?: string; secFetchSite?: string } = {},
): Request {
  const headers = new Headers()
  if (options.origin !== null) headers.set('origin', options.origin ?? ARENA_ORIGIN)
  headers.set('host', options.host ?? '127.0.0.1:3025')
  if (options.secFetchSite) headers.set('sec-fetch-site', options.secFetchSite)

  return new Request('http://localhost/api/runs/run-1/export/json', {
    method: 'GET',
    headers: Object.fromEntries(headers.entries()),
  })
}

const mission: StoredMission = {
  id: 'm1-price-check',
  title: 'The Price is Right',
  description: 'the price mission',
  objective: 'check whether the total shown is the total paid',
  targetType: 'demo',
  difficulty: 'easy',
  createdAt: 1_700_000_000_000,
}

const run: StoredRun = {
  id: 'run-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verifying',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 7,
  resultSummary: 'the total did not match the lines above it',
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran out of actions after 7',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the tester',
}

const check: StoredCheck = {
  id: 'check-1',
  runId: 'run-1',
  index: 1,
  kind: 'amounts_match',
  strength: 'rule',
  verdict: 'fail',
  reason: 'the total was ฿823.90 but the lines above it add up to ฿873.90',
  evidenceCount: 2,
}

/** The report the route exports. */
function theReport(): RunReport {
  return buildRunReport({ run, mission, steps: [], checks: [check], evidence: [] })
}

/** A caller that is somebody — the person the request belongs to. */
const aCaller: CallerIdentifier = () => ({ id: 'person-1', name: 'the tester', isLocal: false })

/** A request that belongs to nobody. */
const nobody: CallerIdentifier = () => null

/**
 * The reader the route asks: it hands the report to the caller's own scope
 * and to nobody else's.
 */
function aReader() {
  const seen: PersonScope[] = []
  const read = (runId: string, scope: PersonScope): RunReport | undefined => {
    seen.push(scope)
    if (scope.personId !== 'person-1') return undefined
    if (runId !== 'run-1') return undefined
    return theReport()
  }
  return { read, seen }
}

describe('the export route', () => {
  it('refuses a request that came from another site', async () => {
    const { read, seen } = aReader()
    const handler = createExportHandler(read, aCaller)

    const response = await handler(browserRequest({ origin: 'http://evil.example' }), {
      runId: 'run-1',
      format: 'json',
    })

    expect(response.status).toBe(403)
    // **The report was never read** ✅ — a refused request must not touch the
    // rows ✅.
    expect(seen).toEqual([])
  })

  it('refuses a request that belongs to nobody', async () => {
    const { read, seen } = aReader()
    const handler = createExportHandler(read, nobody)

    const response = await handler(browserRequest(), { runId: 'run-1', format: 'json' })

    expect(response.status).toBe(401)
    expect(seen).toEqual([])
  })

  it('refuses a format nobody wrote', async () => {
    const { read, seen } = aReader()
    const handler = createExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { runId: 'run-1', format: 'pdf' })

    expect(response.status).toBe(400)
    expect(seen).toEqual([])
  })

  it('answers "not found" for a run that is not the caller’s', async () => {
    const { read } = aReader()
    const handler = createExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { runId: 'run-of-another', format: 'json' })

    expect(response.status).toBe(404)
  })

  it('reads the report through the caller’s own scope', async () => {
    const { read, seen } = aReader()
    const handler = createExportHandler(read, aCaller)

    await handler(browserRequest(), { runId: 'run-1', format: 'json' })

    // **The scope is the question** ✅ (M8-T2 ✅): the route asked for the
    // caller's rows ✅, and nobody else's ✅.
    expect(seen).toEqual([{ personId: 'person-1', includesUnowned: false }])
  })

  it('hands the owner the report as JSON', async () => {
    const { read } = aReader()
    const handler = createExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { runId: 'run-1', format: 'json' })
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(body).toBe(toExportedJson(theReport()))
  })

  it('hands the owner the report as Markdown', async () => {
    const { read } = aReader()
    const handler = createExportHandler(read, aCaller)

    const response = await handler(
      browserRequest(),
      { runId: 'run-1', format: 'markdown' },
      'en',
    )
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/markdown')
    expect(body).toBe(toExportedMarkdown(theReport(), DEFAULT_BRAND_NAME_EN, 'en'))
  })

  it('offers the file under a name, and does not let a proxy keep it', async () => {
    const { read } = aReader()
    const handler = createExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { runId: 'run-1', format: 'json' })

    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="run-run-1-report.json"',
    )
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })
})
