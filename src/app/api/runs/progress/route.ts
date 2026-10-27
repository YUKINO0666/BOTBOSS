import { checkLocalRead } from '@/runner/http/same-origin'
import {
  actionsInFlight,
  campaignScope,
  consoleInFlight,
  missionScope,
  runInFlight,
  screenshotInFlight,
} from '@/runner/orchestrator/run-progress'

/**
 * What the run is doing right now.
 *
 * M4-T3 wants the evidence panel to show the **current browser action** while
 * the run is going. The run publishes what it does as it does it (see
 * `src/runner/orchestrator/run-progress.ts`), and this route reads that
 * publication.
 *
 * ## Why a read route needs its own guard
 *
 * `checkLocalRequest` refuses a request with no `Origin` header — and a
 * same-origin `GET` **does not send one**. So the read guard
 * (`checkLocalRead`) is a different question with a different answer: the
 * host must still be a loopback name, a cross-site request is still refused,
 * and a request that names an origin must name this one.
 *
 * ## What it will not do
 *
 * - It will not read a run that is not in flight. The answer is a 404 with a
 *   reason, so a page that polls learns that the run is over rather than
 *   showing an empty panel and calling it "nothing happened".
 * - It will not run anything. Nothing here opens a browser.
 * - It will not show the plan's **text**. The plan's steps come back as the
 *   action and what it acted on — and a `fill` shows its field and not the
 *   text it typed (D-036).
 *
 * Server-only, like everything in `src/runner/`.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/** The route the application serves. */
export async function GET(request: Request): Promise<Response> {
  const guard = checkLocalRead(request)
  if (!guard.ok) {
    return json({ ok: false, reason: guard.reason }, guard.status)
  }

  const url = new URL(request.url)
  const mission = url.searchParams.get('mission')
  const campaign = url.searchParams.get('campaign')

  if (mission === null && campaign === null) {
    return json(
      { ok: false, reason: 'the request does not say which run to look at' },
      400,
    )
  }
  if (mission !== null && campaign !== null) {
    return json(
      {
        ok: false,
        reason:
          'the request names both a mission and a campaign, and a run is one or the other',
      },
      400,
    )
  }

  const scope = mission !== null ? missionScope(mission) : campaignScope(campaign as string)
  const run = runInFlight(scope)
  if (run === undefined) {
    return json({ ok: false, reason: 'no run is in flight right now' }, 404)
  }

  const screenshot = screenshotInFlight(scope)

  return json(
    {
      ok: true,
      runId: run.runId,
      missionId: run.missionId,
      startedAt: run.startedAt,
      phase: 'running',
      steps: run.steps,
      checks: run.checks,
      maxActions: run.maxActions,
      actions: actionsInFlight(scope),
      console: consoleInFlight(scope),
      ...(screenshot === undefined ? {} : { screenshot }),
    },
    200,
  )
}
