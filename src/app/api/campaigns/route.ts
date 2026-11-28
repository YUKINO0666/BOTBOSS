import { arenaDatabase } from '@/db/database'
import { readCampaignView } from '@/db/read-campaign'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { checkLocalRequest } from '@/runner/http/same-origin'
import { defaultCaller, type CallerIdentifier } from '@/app/_lib/caller'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { browserExecution } from '@/runner/orchestrator/browser-execution'
import { persistToArenaDatabase } from '@/runner/orchestrator/arena-persistence'
import { resetDemoShop } from '@/runner/shop/reset-shop'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The campaign: the hunt, the market and the proof.
 *
 * D-052 is the shape this route serves: *"the player spends a shared pool of
 * 150 actions on probes from a market of thirty leads; each raid has its own
 * shield; a finding is a shield broken; and a raid that finishes without a
 * finding gives up a clue."*
 *
 * ## Seven actions
 *
 * - **`start`** — open a hunt. The pool is 150 actions and there are five
 *   raids.
 * - **`buy`** — show a probe from the market, with its price. **Nothing
 *   runs.** The plan comes back as the player will see it before approving it.
 * - **`peek`** — the same, for a **quick look** (D-125): a two-action peek
 *   that claims nothing, so it can never break a shield and can never become
 *   a finding. It is still approved by a person, because it still walks the
 *   real shop.
 * - **`confirm`** — the player names the probe they approve, and it runs.
 *   The pool is claimed before the run and settled after it.
 * - **`reverify`** — take a failed check and **prove it again**, from a clean
 *   shop. The answer is the two verdicts side by side: reproduced, or not
 *   reproduced.
 *
 * ## Why the browser never sends the plan back
 *
 * The same rule as the mission door (D-044): the server keeps the plan and
 * the browser names it by id. The digest is a hash, not a secret, so a client
 * that could send the plan *and* the digest could send a plan of its own
 * making and the approval would be a formality.
 *
 * ## What the route will not do
 *
 * - It will not run a probe the pool cannot pay for — and it says how much is
 *   left, so the player can decide what to do about it.
 * - It will not run anything without a name on the approval.
 * - It will not accept a request from another site, or from another machine
 *   (the shared guard in `src/runner/http/same-origin.ts`).
 * - It will not show the market which defect a probe is aimed at. The market
 *   shows what a probe *looks at* (D-023 rule 3).
 *
 * Server-only. This route launches a browser.
 */

/** This route launches a browser and must not be cached. */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** What the browser asked for. */
type CampaignRequestBody =
  | { action: 'start'; name: string }
  | { action: 'buy'; leadId: string }
  | { action: 'peek'; lookId: string }
  | { action: 'peek-run'; lookId: string; by: string }
  | { action: 'confirm'; planId: string; by: string }
  | { action: 'reverify'; runId: string; checkIndex: number; by: string }
  | { action: 'accept'; runId: string; checkIndex: number; by: string }
  | { action: 'reject'; runId: string; checkIndex: number; by: string }

/**
 * The campaign's service and the market that spends its pool.
 *
 * **Built on first use, not at import.** A module that opens the arena's
 * database the moment it is loaded is a module that touches the arena's own
 * rows whenever anything imports it — a test that only wanted the route's
 * parsing would open the real database to do it. The application behaves the
 * same either way: the database is opened once, on the first request, and
 * `arenaDatabase()` keeps it for the process.
 */
let theService: CampaignService | undefined
let theMarket: LeadMarket | undefined

function campaignService(): CampaignService {
  theService ??= new CampaignService({ db: arenaDatabase() })
  return theService
}

function leadMarket(): LeadMarket {
  theMarket ??= new LeadMarket({
    target: DEMO_TARGET,
    campaigns: campaignService(),
    execute: browserExecution,
    persist: persistToArenaDatabase(),
    // A raid's first wave, and every re-verification, start from a clean shop.
    resetShop: resetDemoShop,
  })
  return theMarket
}

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/**
 * The route, as a function of the market it drives.
 *
 * The handler takes its `CampaignService` and its `LeadMarket` as arguments,
 * so a test can hand it ones whose executor never opens a browser — the
 * route's own decisions (who may call it, what it accepts, what it refuses)
 * are then testable on their own.
 *
 * The **caller** is injected the same way (D-071): on loopback the caller is
 * the machine's own operator, and in the room it is whoever signed in. A test
 * can hand in a caller that is nobody, and watch the route refuse.
 */
export function createCampaignsHandler(
  service: CampaignService,
  theMarket: LeadMarket,
  identify: CallerIdentifier = defaultCaller,
): (request: Request) => Promise<Response> {
  return async function handle(request: Request): Promise<Response> {
    const guard = checkLocalRequest(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    // The room's door (D-071): in the room, a request with no session belongs
    // to nobody, and nobody buys a probe.
    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }

    // **Whose hunt this request touches** (M8-T2). The scope is carried into
    // the service and into the market, so the pool that is claimed, settled and
    // released is the caller's own — and a hunt that belongs to somebody else
    // is not there to be bought from.
    const scope = scopeOf(caller)

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json({ ok: false, reason: 'the request body was not JSON' }, 400)
    }

    const parsed = parseBody(body)
    if (!parsed.ok) {
      return json({ ok: false, reason: parsed.reason }, 400)
    }

    if (parsed.body.action === 'start') {
      const campaign = service.start(parsed.body.name, scope)
      return json({ ok: true, campaign: campaignView(service, scope, campaign.id) }, 200)
    }

    if (parsed.body.action === 'buy') {
      const outcome = theMarket.prepare(parsed.body.leadId, scope)
      if (!outcome.ok) {
        // **The refusal carries both languages** ✅ ✅ — the room draws one at
        // a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ and a refusal that only had the
        // English ⇒ ⇒ showed a Thai player a sentence they cannot read ⇒ ⇒
        // ⇒ **so the second one travels too** ✅ ✅ ⇒ ⇒ and a refusal without
        // it ⇒ ⇒ falls back to the English ✅ ✅ ⇒ ⇒ and says so ✅ ✅.
        return json(
          { ok: false, code: outcome.code, reason: outcome.reason, reasonTh: outcome.reasonTh },
          422,
        )
      }
      return json(
        {
          ok: true,
          item: outcome.item,
          cost: outcome.cost,
          remainingAfter: outcome.remainingAfter,
          prepared: outcome.prepared,
        },
        200,
      )
    }

    // **A quick look is bought the way a probe is** (D-125): it is priced,
    // it is reserved from the pool, and **nothing runs** — the plan comes back
    // as the player will see it before approving it. What it claims is
    // nothing at all, so it can never become a finding.
    if (parsed.body.action === 'peek') {
      const outcome = theMarket.prepareLook(parsed.body.lookId, scope)
      if (!outcome.ok) {
        return json(
          { ok: false, code: outcome.code, reason: outcome.reason, reasonTh: outcome.reasonTh },
          422,
        )
      }
      return json(
        {
          ok: true,
          item: outcome.item,
          cost: outcome.cost,
          remainingAfter: outcome.remainingAfter,
          prepared: outcome.prepared,
        },
        200,
      )
    }

    if (parsed.body.action === 'peek-run') {
      // **A quick look, in one click** (M10-T8, GAME.md §8 ข้อ G — the PM's
      // answer: *"one click, and the button says what is going to happen
      // first"*). The **plan was shown on the card** ✅ ✅ — the view carries
      // the look's own steps ✅ ✅ — and the click is the approval ✅ ✅, so
      // the market still prepares the plan ✅ ✅, still checks it ✅ ✅, still
      // reserves it from the pool ✅ ✅ and still runs it under a **named**
      // confirmation bound to that plan's digest ✅ ✅ (D-035 ✅ ✅).
      const outcome = await theMarket.peekAndRun(parsed.body.lookId, parsed.body.by, scope)
      if (!outcome.ok) {
        return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
      }
      return json(
        {
          ok: true,
          item: outcome.item,
          cost: outcome.cost,
          remainingAfter: outcome.remainingAfter,
          prepared: outcome.prepared,
          run: outcome.run,
          campaign: campaignView(service, scope),
        },
        200,
      )
    }

    if (parsed.body.action === 'confirm') {
      const outcome = await theMarket.confirm(parsed.body.planId, parsed.body.by, scope)
      if (!outcome.ok) {
        return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
      }
      return json({ ok: true, run: outcome.run, campaign: campaignView(service, scope) }, 200)
    }

    if (parsed.body.action === 'accept' || parsed.body.action === 'reject') {
      const review = await theMarket.review({
        runId: parsed.body.runId,
        checkIndex: parsed.body.checkIndex,
        decision: parsed.body.action,
        by: parsed.body.by,
        scope,
      })
      if (!review.ok) {
        return json(
          { ok: false, code: review.code, reason: review.reason, reasonTh: review.reasonTh },
          422,
        )
      }
      return json({ ok: true, status: review.status, campaign: campaignView(service, scope) }, 200)
    }

    const outcome = await theMarket.reverify(
      parsed.body.runId,
      parsed.body.checkIndex,
      parsed.body.by,
      scope,
    )
    if (!outcome.ok) {
      return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
    }
    return json(
      {
        ok: true,
        comparison: outcome.comparison,
        run: outcome.run,
        campaign: campaignView(service, scope),
      },
      200,
    )
  }
}

/** The route the application serves. */
export async function POST(request: Request): Promise<Response> {
  return createCampaignsHandler(campaignService(), leadMarket())(request)
}

/**
 * The hunt, as the browser is shown it.
 *
 * **The caller's own hunt.** The campaign is read through the caller's scope,
 * so two people in the room each see their own — and a request that belongs
 * to nobody is refused rather than answered with somebody else's hunt.
 */
export async function GET(request: Request): Promise<Response> {
  const caller = defaultCaller(request)
  if (caller === null) {
    return json({ ok: false, reason: 'sign in first' }, 401)
  }
  return json({ ok: true, campaign: campaignView(campaignService(), scopeOf(caller)) }, 200)
}

/**
 * The campaign, as the browser is shown it.
 *
 * **One builder, two callers.** The page renders this and this route answers
 * with it, so the JSON and the HTML are the same campaign. Everything in it
 * is a fact about the rows the runs wrote, except the **market**, which is a
 * fact about the catalogue — the probes on sale and what they cost. The
 * market is never asked which defect a probe is aimed at: that is the answer
 * key, and the arena may not read it (D-023 rule 3).
 *
 * **The scope is required** (M8-T2): the campaign that is found is the
 * caller's own.
 */
export function campaignView(
  service: CampaignService,
  scope: PersonScope,
  campaignId?: string,
): unknown {
  const id = campaignId ?? service.current(scope)?.id
  if (id === undefined) return undefined

  return readCampaignView(service.database, id, scope, DEMO_TARGET)
}

/**
 * What the browser asked for, or why it cannot be understood.
 *
 * **The body is strict.** A request that carries a field nobody asked for is
 * refused, for the same reason every action schema in the project is
 * `.strict()`: nothing may ride along with an otherwise-valid request.
 */
function parseBody(body: unknown): { ok: true; body: CampaignRequestBody } | { ok: false; reason: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, reason: 'the request body is not an object' }
  }

  const raw = body as Record<string, unknown>

  if (raw.action === 'start') {
    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'name')
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a start request does not have`,
      }
    }

    const name = raw.name
    if (typeof name !== 'string') {
      return { ok: false, reason: 'the request does not say what the hunt is called' }
    }
    return { ok: true, body: { action: 'start', name } }
  }

  if (raw.action === 'buy') {
    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'leadId')
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a buy request does not have`,
      }
    }

    const leadId = raw.leadId
    if (typeof leadId !== 'string' || leadId.trim() === '') {
      return { ok: false, reason: 'the request does not say which probe it wants' }
    }
    return { ok: true, body: { action: 'buy', leadId } }
  }

  if (raw.action === 'peek') {
    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'lookId')
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a peek request does not have`,
      }
    }

    const lookId = raw.lookId
    if (typeof lookId !== 'string' || lookId.trim() === '') {
      return { ok: false, reason: 'the request does not say which quick look it wants' }
    }
    return { ok: true, body: { action: 'peek', lookId } }
  }

  if (raw.action === 'peek-run') {
    // **The strictness is the point** ✅ ✅ — a request that carries anything
    // else is refused ✅ ✅, exactly as every other action is ✅ ✅ (D-044 ✅
    // ✅). A request that could carry a plan of its own making would make
    // the approval a formality ✅ ✅.
    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'lookId' && key !== 'by')
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a peek-run request does not have`,
      }
    }

    const lookId = raw.lookId
    if (typeof lookId !== 'string' || lookId.trim() === '') {
      return { ok: false, reason: 'the request does not say which quick look it wants' }
    }
    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the look' }
    }
    return { ok: true, body: { action: 'peek-run', lookId, by } }
  }

  if (raw.action === 'confirm') {
    const extra = Object.keys(
      raw,
    ).filter((key) => key !== 'action' && key !== 'planId' && key !== 'by')
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a confirm request does not have`,
      }
    }

    const planId = raw.planId
    if (typeof planId !== 'string' || planId.trim() === '') {
      return { ok: false, reason: 'the request does not say which probe it approves' }
    }
    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the probe' }
    }
    return { ok: true, body: { action: 'confirm', planId, by } }
  }

  if (raw.action === 'reverify' || raw.action === 'accept' || raw.action === 'reject') {
    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'runId' && key !== 'checkIndex' && key !== 'by',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a ${raw.action} request does not have`,
      }
    }

    const runId = raw.runId
    if (typeof runId !== 'string' || runId.trim() === '') {
      return { ok: false, reason: 'the request does not say which run it wants proved' }
    }
    const checkIndex = raw.checkIndex
    if (typeof checkIndex !== 'number' || !Number.isInteger(checkIndex) || checkIndex < 0) {
      return { ok: false, reason: 'the request does not say which check it wants proved' }
    }
    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the proof' }
    }

    if (raw.action === 'reverify') {
      return { ok: true, body: { action: 'reverify', runId, checkIndex, by } }
    }
    return { ok: true, body: { action: raw.action, runId, checkIndex, by } }
  }

  return {
    ok: false,
    reason: `the request asks for ${JSON.stringify(raw.action ?? null)}, and this route knows only "start", "buy", "peek", "peek-run", "confirm", "reverify", "accept" and "reject"`,
  }
}
