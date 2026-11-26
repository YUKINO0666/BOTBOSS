import { DEFAULT_BRAND_NAME_EN } from '@/domain/arena/brand'
import { describe, expect, it } from 'vitest'

import { createCampaignExportHandler } from '../../src/app/api/campaigns/[campaignId]/export/[format]/route'
import { buildCampaignReport } from '@/domain/campaign/campaign-report'
import {
  toExportedCampaignJson,
  toExportedCampaignMarkdown,
} from '@/domain/campaign/campaign-export'
import type { CampaignReport } from '@/domain/campaign/campaign-report'
import type { StoredBugReport, StoredCampaign, StoredCheck, StoredRun } from '@/domain/reports/records'
import type { PersonScope } from '@/domain/people/scope'
import type { CallerIdentifier } from '@/app/_lib/caller'

/**
 * The **hunt's export route** (M9-T28 — D-114's second half).
 *
 * ## What is being held here
 *
 * The export itself is held in `tests/unit/report-campaign-export.test.ts` ✅.
 * This file holds the **route** ✅ — and it has **the same four locks** the
 * run's export route has ✅ ✅, asked **in the same order** ✅ ✅:
 *
 * 1. **The shared guard** ✅ (`src/runner/http/same-origin.ts` ✅) — a request
 *    from another site is refused ✅.
 * 2. **The room's door** ✅ (D-071 ✅) — a request with no session belongs to
 *    **nobody** ✅, and nobody exports a hunt's report ✅.
 * 3. **The format** ✅ — a format nobody wrote is **refused** ✅, not guessed at
 *    ✅ ✅.
 * 4. **Whose hunt** ✅ (M8-T2 ✅) — the report is read **through the caller's
 *    scope** ✅, so another person's hunt is **not there** ✅ ✅.
 *
 * ## Why this file exists at all
 *
 * Because the e2e cannot check the refusals ✅: it walks in from the arena's
 * own page ✅, which is by definition a same-origin request from a signed-in
 * person ✅. The refusals are the half of the route nobody would otherwise
 * walk ✅ ✅.
 *
 * ## The reader is a seam
 *
 * The route is handed the report reader ✅, so a test can say whose report a
 * request sees ✅ without opening the arena's database ✅ — and, more
 * importantly, so the route's **refusals** are testable on their own ✅ ✅.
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

  return new Request('http://localhost/api/campaigns/hunt-1/export/json', {
    method: 'GET',
    headers: Object.fromEntries(headers.entries()),
  })
}

/** The hunt's own row. */
const campaign: StoredCampaign = {
  id: 'hunt-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: 150,
  actionsUsed: 20,
  actionsReserved: 0,
  status: 'active',
}

/** The hunt's one wave. */
const run: StoredRun = {
  id: 'run-1',
  campaignId: 'hunt-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verified',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 12,
  resultSummary: 'the total did not match the lines above it',
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran out of actions after 12',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the tester',
}

/** The rule that failed. */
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

/** The report the hunt filed. */
const filed: StoredBugReport = {
  id: 'report-run-1',
  runId: 'run-1',
  title: "the cart's total did not match the lines above it",
  description: 'the hunt found the total and the lines disagreeing',
  severity: 'high',
  confidence: 0.9,
  verificationStatus: 'verified',
  reproductionSteps: ['open the cart', 'read the total'],
  expectedBehavior: 'the total is the sum of the lines above it',
  actualBehavior: 'the total was ฿823.90 and the lines add up to ฿873.90',
  evidenceIds: [],
  createdAt: 1_700_000_001_000,
}

/** The report the route exports. */
function theReport(): CampaignReport {
  return buildCampaignReport({
    campaign,
    runs: [run],
    checks: [check],
    reports: [filed],
  })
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
  const read = (campaignId: string, scope: PersonScope): CampaignReport | undefined => {
    seen.push(scope)
    if (scope.personId !== 'person-1') return undefined
    if (campaignId !== 'hunt-1') return undefined
    return theReport()
  }
  return { read, seen }
}

describe('the hunt’s export route', () => {
  it('refuses a request that came from another site', async () => {
    const { read, seen } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    const response = await handler(browserRequest({ origin: 'http://evil.example' }), {
      campaignId: 'hunt-1',
      format: 'json',
    })

    expect(response.status).toBe(403)
    // **The report was never read** ✅ — a refused request must not touch the
    // rows ✅ ✅.
    expect(seen).toEqual([])
  })

  it('refuses a request that belongs to nobody', async () => {
    const { read, seen } = aReader()
    const handler = createCampaignExportHandler(read, nobody)

    const response = await handler(browserRequest(), { campaignId: 'hunt-1', format: 'json' })

    expect(response.status).toBe(401)
    expect(seen).toEqual([])
  })

  it('refuses a format nobody wrote', async () => {
    const { read, seen } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { campaignId: 'hunt-1', format: 'pdf' })

    expect(response.status).toBe(400)
    expect(seen).toEqual([])
  })

  it('answers "not found" for a hunt that is not the caller’s', async () => {
    const { read } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { campaignId: 'hunt-of-another', format: 'json' })

    expect(response.status).toBe(404)
  })

  it('reads the report through the caller’s own scope', async () => {
    const { read, seen } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    await handler(browserRequest(), { campaignId: 'hunt-1', format: 'json' })

    // **The scope is the question** ✅ (M8-T2 ✅): the route asked for the
    // caller's rows ✅, and nobody else's ✅ ✅.
    expect(seen).toEqual([{ personId: 'person-1', includesUnowned: false }])
  })

  it('hands the owner the report as JSON', async () => {
    const { read } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { campaignId: 'hunt-1', format: 'json' })
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(body).toBe(toExportedCampaignJson(theReport()))
  })

  it('hands the owner the report as Markdown', async () => {
    const { read } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    const response = await handler(
      browserRequest(),
      { campaignId: 'hunt-1', format: 'markdown' },
      'en',
    )
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/markdown')
    expect(body).toBe(toExportedCampaignMarkdown(theReport(), DEFAULT_BRAND_NAME_EN, 'en'))
  })

  it('offers the file under a name, and does not let a proxy keep it', async () => {
    const { read } = aReader()
    const handler = createCampaignExportHandler(read, aCaller)

    const response = await handler(browserRequest(), { campaignId: 'hunt-1', format: 'json' })

    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="hunt-hunt-1-report.json"',
    )
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })
})
