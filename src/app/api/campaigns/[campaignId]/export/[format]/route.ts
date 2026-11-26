import { cookies } from 'next/headers'

import { arenaDatabase } from '@/db/database'
import {
  DEFAULT_ROOM_LANGUAGE,
  parseRoomLanguage,
  ROOM_LANGUAGE_COOKIE,
  type RoomLanguage,
} from '@/domain/arena/room-language'
import { readCampaignReport } from '@/db/read-campaign'
import { exportCampaignReport } from '@/domain/campaign/campaign-export'
import { deployment } from '@/runner/http/deployment'
import type { CampaignReport } from '@/domain/campaign/campaign-report'
import { isExportFormat } from '@/domain/reports/export'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { defaultCaller, type CallerIdentifier } from '@/app/_lib/caller'
import { checkLocalRead } from '@/runner/http/same-origin'

/**
 * The hunt's report, as a file (M9-T28 — D-114's second half).
 *
 * ## What this route is
 *
 * The **export** ✅ — the hunt's report the page shows, leaving the arena as
 * **JSON** ✅ (the machine's copy ✅) or as **Markdown** ✅ (the person's copy
 * ✅ ✅).
 *
 * The report itself is **built by the same builder** the page uses ✅
 * (`readCampaignReport` → `buildCampaignReport` ✅), so the file and the page
 * cannot disagree ✅ — and the export module is a **view** of that report ✅,
 * never a second answer ✅ ✅.
 *
 * ## The locks, in the order they are asked
 *
 * 1. **The shared guard** ✅ (`src/runner/http/same-origin.ts` ✅) — a request
 *    from another site is refused ✅.
 * 2. **The room's door** ✅ (D-071 ✅) — a request with no session belongs to
 *    **nobody** ✅, and nobody exports a hunt's report ✅.
 * 3. **The format** ✅ — a format nobody wrote is **refused** ✅, not guessed at
 *    ✅ ✅.
 * 4. **Whose hunt** ✅ (M8-T2, M8-T5 ✅) — the report is read **through the
 *    caller's scope** ✅, so a hunt that belongs to somebody else is **not
 *    there** ✅: the answer is **404** ✅, exactly as the hunt's report page
 *    answers ✅ — *the id is not the question, the owner is* ✅ ✅.
 *
 * ## The same four locks as the run's export
 *
 * **One rule, two routes** ✅ ✅: the run's export asks them in this order ✅,
 * and so does this one ✅ ✅. A second order would be a second answer ✅ ✅ —
 * and a guard a test cannot tell apart is a guard no test can fail ✅ (rule 9
 * ✅ ✅).
 *
 * ## What it will not do
 *
 * - It will not **invent** a report ✅ — the report is the rows' ✅.
 * - It will not carry anything the report does not hold ✅ — no player's notes
 *   ✅ (D-052's second rule ✅ ✅), no boss's family ✅ (D-072 §5 ✅), no typed
 *   text ✅ (D-036 ✅ ✅).
 * - It will not be **cached** ✅ — the file is the reader's own rows ✅ ✅.
 *
 * Server-only, like everything in `src/runner/`.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * The report the route exports — **the seam** the route asks.
 *
 * It is a function of the hunt's id and the caller's **scope** ✅, because the
 * scope is the question ✅ (M8-T2 ✅): a reader who forgets whose rows they
 * want must not compile ✅ ✅.
 */
export type CampaignReportReader = (
  campaignId: string,
  scope: PersonScope,
) => CampaignReport | undefined

/** The reader the application sees: the rows, read through the caller's scope. */
const defaultReader: CampaignReportReader = (campaignId, scope) =>
  readCampaignReport(arenaDatabase(), campaignId, scope)

/**
 * The route, as a function of the reader it asks.
 *
 * The reader is injected ✅ so a test can say whose report a request sees
 * without opening the arena's database ✅ — and, more importantly, so the
 * route's **refusals** are testable on their own ✅: a hunt that belongs to
 * somebody else has to be refused ✅ ✅, and a test that cannot make that
 * happen proves nothing ✅ ✅.
 */
export function createCampaignExportHandler(
  read: CampaignReportReader = defaultReader,
  identify: CallerIdentifier = defaultCaller,
): (
  request: Request,
  params: { campaignId: string; format: string },
  language?: RoomLanguage,
) => Promise<Response> {
  return async function handle(
    request: Request,
    params: { campaignId: string; format: string },
    language: RoomLanguage = DEFAULT_ROOM_LANGUAGE,
  ): Promise<Response> {
    // **The shared guard** — the same one the picture route, the reset route
    // and the run's export ask ✅ ✅.
    const guard = checkLocalRead(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    // **The room's door** (D-071): a request with no session belongs to
    // nobody, and nobody sees a hunt's report.
    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }

    // **The format** — a format nobody wrote is refused, not guessed at.
    if (!isExportFormat(params.format)) {
      return json({ ok: false, reason: 'that is not a format this export knows' }, 400)
    }

    // **Whose hunt** (M8-T2): the report is read through the caller's scope, so
    // another person's hunt is not there at all.
    const report = read(params.campaignId, scopeOf(caller))
    if (report === undefined) {
      return json({ ok: false, reason: 'there is nothing to show for that id here' }, 404)
    }

    const exported = exportCampaignReport(
      report,
      params.format,
      deployment().brand.nameEn,
      language,
    )

    return new Response(exported.body, {
      status: 200,
      headers: {
        'content-type': exported.contentType,
        'content-disposition': `attachment; filename="${exported.filename}"`,
        // The file is the reader's own rows, and it must not be cached by a
        // proxy or left in a shared cache.
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  }
}

/** The route the application serves. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ campaignId: string; format: string }> },
): Promise<Response> {
  const resolved = await params
  // **The reader's language** ✅ ✅ — the file is written in **one** language ✅
  // ✅ ⇒ the one the reader chose ✅ ✅ ⇒ and the **JSON** ✅ ✅ is the
  // machine's copy ✅ ✅ ⇒ and it is the **same** for both ✅ ✅ ✅ ✅.
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  return createCampaignExportHandler()(request, resolved, language)
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}
