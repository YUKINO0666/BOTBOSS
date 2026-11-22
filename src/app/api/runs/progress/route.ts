import { checkLocalRead } from '@/runner/http/same-origin'
import {
  actionsInFlight,
  campaignScope,
  consoleInFlight,
  levelScope,
  missionScope,
  objectiveScope,
  runInFlight,
  screenshotInFlight,
} from '@/runner/orchestrator/run-progress'
import { scopeOf } from '@/domain/people/scope'
import { defaultCaller, type CallerIdentifier } from '@/app/_lib/caller'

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
 * ## The screen belongs to a person (M8-T5, D-071)
 *
 * The mission door is **not one screen** — it is one screen **per person**.
 * Two people in the room may have the same mission open at the same time, and
 * a scope that named only the mission would be a screen shared by everybody:
 * the evidence panel of one person would show the other person's steps, the
 * other person's checks and the other person's console.
 *
 * So the scope this route reads is built from **the person the request
 * belongs to** and the screen the request names, and the person is not
 * something the request may choose — it is what the request's own cookie
 * proves.
 *
 * ## What it will not do
 *
 * - It will not read a run that is not in flight. The answer is a 404 with a
 *   reason, so a page that polls learns that the run is over rather than
 *   showing an empty panel and calling it "nothing happened".
 * - It will not read **somebody else's** run. Another person's screen is
 *   another person's scope, and this one is not there to be found.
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

/**
 * The route, as a function of who is calling.
 *
 * The caller is **injected** (D-071), so a test can hand in a person, or
 * **nobody**, and watch the route refuse — without a browser, without a
 * database, and without the arena's own session key.
 */
export function createProgressHandler(
  identify: CallerIdentifier = defaultCaller,
): (request: Request) => Promise<Response> {
  return async function handle(request: Request): Promise<Response> {
    const guard = checkLocalRead(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    // The room's door (D-071): in the room, a request with no session belongs
    // to nobody, and nobody reads a run.
    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }

    const url = new URL(request.url)
    const mission = url.searchParams.get('mission')
    const campaign = url.searchParams.get('campaign')
    const level = url.searchParams.get('level')
    // **The objective door** (M11-T1) — the screen the person's own question
    // runs on ✅ ✅. The value is not the question ✅ ✅: a screen is a **key**
    // ✅ ✅, and a key made of the person's words would put their question in
    // a URL ✅ ⚠️ ✅.
    const objective = url.searchParams.get('objective')

    const named = [mission, campaign, level, objective].filter((value) => value !== null)
    if (named.length === 0) {
      return json(
        { ok: false, reason: 'the request does not say which run to look at' },
        400,
      )
    }
    if (named.length > 1) {
      return json(
        {
          ok: false,
          reason:
            'the request names more than one run, and a run is one or the other',
        },
        400,
      )
    }

    // **Whose screen** (M8-T5). The person is the one the cookie proved; the
    // screen is the one the request named. Neither is the request's to choose.
    const person = scopeOf(caller).personId
    const scope =
      mission !== null
        ? missionScope(person, mission)
        : campaign !== null
          ? campaignScope(person, campaign)
          : objective !== null
            ? objectiveScope(person)
            : levelScope(person, level as string)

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
}

/** The route the application serves. */
export async function GET(request: Request): Promise<Response> {
  return createProgressHandler()(request)
}
