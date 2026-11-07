import { checkLocalRead } from '@/runner/http/same-origin'
import { arenaEvidenceStore } from '@/runner/evidence/evidence-store'
import { arenaDatabase } from '@/db/database'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { scopeOwnsRun } from '@/runner/orchestrator/run-ownership'
import { defaultCaller, type CallerIdentifier } from '@/app/_lib/caller'

/**
 * One picture, served from the evidence store.
 *
 * The evidence panel shows the run's screenshot (spec §5 D). The run's own
 * action log records where each picture was written, so the panel asks for
 * **that** path — the reader never names a file of its own, and a picture the
 * store refused to save is not in the log at all, so it is never shown
 * (rule 7: do not invent evidence).
 *
 * ## The second lock
 *
 * The store resolves every path **inside its root** and refuses one that would
 * leave it. That is the first lock, and it belongs to the store. This route
 * adds the second: the path must be **under the run the request named**, so a
 * path that is inside the store but belongs to a different run is refused
 * here. A run's evidence is its own.
 *
 * ## The third lock — whose run it is (M8-T5, D-071)
 *
 * The first two locks say *which file* may be served. They say nothing about
 * *whose* file it is, and in the room that is the question that matters: two
 * people run at the same time, and a picture of one person's run is that
 * person's evidence.
 *
 * So the route asks **who is calling** and then asks whether the run is
 * theirs. The run's owner is asked of the **live registry** while the run is
 * happening and of the **rows** once it is over — the same two authorities,
 * and the same question, that the report page asks. A run that belongs to
 * somebody else is refused, and a run that nobody can prove is the caller's is
 * refused too.
 *
 * ## What it will not do
 *
 * - It will not list the store. The reader asks for one path, and gets that
 *   path or nothing.
 * - It will not serve a file that is not a picture. Only the paths under a
 *   run's `screenshots/` directory are served, and they are served as
 *   `image/png`.
 * - It will not open the store for a request it refuses — not for another
 *   site's request, and not for another person's.
 *
 * Server-only, like everything in `src/runner/`.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The directory a run's pictures live in, inside the store. */
const SCREENSHOT_DIR = 'screenshots'

/**
 * The store, as the route needs it.
 *
 * The route reads one file and asks nothing else of the store, so the seam is
 * one method — and the route can then be tested without opening the arena's
 * own store on disk.
 */
export type PictureStore = {
  /** Read one artefact, or `undefined` when it is not there. */
  readArtifact: (relative: string) => Promise<Buffer | undefined>
}

/**
 * Who owns a run — the seam the route asks (M8-T5, D-071).
 *
 * Injected so a test can say who owns a run without opening the arena's
 * database — and, more importantly, so the route's **refusal** is testable
 * on its own: a run that belongs to somebody else has to be refused, and a
 * test that cannot make that happen proves nothing.
 */
export type RunOwnership = {
  /** Does this scope own the run? */
  owns: (runId: string, scope: PersonScope) => Promise<boolean>
}

/** The ownership the application sees: the live registry, and then the rows. */
const defaultOwnership: RunOwnership = {
  owns: (runId, scope) => scopeOwnsRun(() => arenaDatabase(), runId, scope),
}

/**
 * The route, as a function of the store it reads.
 *
 * The store is passed **lazily**, so a request that is refused — by the guard,
 * by the door, or by the ownership check — never opens the store at all.
 */
export function createScreenshotHandler(
  store: () => Promise<PictureStore>,
  identify: CallerIdentifier = defaultCaller,
  ownership: RunOwnership = defaultOwnership,
): (request: Request) => Promise<Response> {
  return async function handle(request: Request): Promise<Response> {
    const guard = checkLocalRead(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    // The room's door (D-071): a request with no session belongs to nobody,
    // and nobody sees a run's picture.
    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }

    const url = new URL(request.url)
    const run = url.searchParams.get('run')
    const path = url.searchParams.get('path')

    if (run === null || path === null) {
      return json(
        { ok: false, reason: 'the request does not say which run and which picture' },
        400,
      )
    }

    // The path must be the one the store wrote for **this** run. The store's
    // own resolution is the second lock; this is the first — the run's own
    // directory, and inside it the pictures.
    const expectedPrefix = `runs/${run}/`
    if (!path.startsWith(expectedPrefix)) {
      return json(
        { ok: false, reason: 'that picture does not belong to that run' },
        403,
      )
    }
    if (!path.startsWith(`${expectedPrefix}${SCREENSHOT_DIR}/`)) {
      return json(
        { ok: false, reason: 'that is not a picture of the run' },
        403,
      )
    }

    // **Whose run** (M8-T5). The path is the run's own, and the run is
    // somebody's: the caller's own run, or nobody's picture.
    const owned = await ownership.owns(run, scopeOf(caller))
    if (!owned) {
      return json({ ok: false, reason: 'that picture is not the run of the caller' }, 403)
    }

    const bytes = await (await store()).readArtifact(path)
    if (bytes === undefined) {
      // A picture that is not there is not evidence, and the panel says so
      // rather than showing a broken image (rule 7).
      return json({ ok: false, reason: 'that picture is not in the store' }, 404)
    }

    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'cache-control': 'no-store',
        // The arena serves a picture of a page it drove; nothing else may read
        // it, and it must not be cached by a proxy either.
        'x-content-type-options': 'nosniff',
      },
    })
  }
}

/** The route the application serves. */
export async function GET(request: Request): Promise<Response> {
  return createScreenshotHandler(arenaEvidenceStore)(request)
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}
