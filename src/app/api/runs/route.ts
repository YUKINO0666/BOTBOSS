import { DEMO_TARGET } from '@/runner/target/target-url'
import { checkLocalRequest } from '@/runner/http/same-origin'
import { scopeOf } from '@/domain/people/scope'
import { parseObjectiveBrief } from '@/domain/objectives/brief'
import { defaultCaller, type CallerIdentifier } from '@/app/_lib/caller'
import { ArenaRuns, type ConfirmOutcome, type PrepareOutcome } from '@/runner/orchestrator/arena-runs'
import {
  ArenaSuggestions,
  type ConfirmSuggestionOutcome,
  type SuggestOutcome,
} from '@/runner/orchestrator/arena-suggestions'
import { browserExecution } from '@/runner/orchestrator/browser-execution'
import { persistToArenaDatabase } from '@/runner/orchestrator/arena-persistence'
import { createPlanner } from '@/runner/orchestrator/planner-factory'
import { createSuggestionSource } from '@/runner/orchestrator/suggestion-factory'
import { equipFromInventory } from '@/runner/orchestrator/item-inventory'
import { SUGGESTION_ORIGINS, type SuggestionOrigin } from '@/domain/exploration/suggestion'

/**
 * Start a run from the arena.
 *
 * This is the route M3's gate is about: *"AI-assisted runs execute against the
 * demo without bypassing the action policy."* Until now nothing in the product
 * could start one — the planner, the gate, the orchestrator, the evidence
 * store and the verifier were all built, and none of them was reachable from a
 * page. The arena showed *"Awaiting runner"* and *"Not started"* forever.
 *
 * ## Two actions, and the order they happen in
 *
 * - **`prepare`** — the planner is asked for a plan, the plan is validated
 *   (M3-T3), and the plan comes back **as shown to a person**: every step with
 *   what it may do and why, and every check the plan expects to make.
 *   **Nothing runs.** The plan that was prepared is kept by the server, and
 *   the browser is given its id.
 * - **`confirm`** — the browser names the plan it approves, and the run
 *   happens. The plan that runs is the server's own copy of the plan that was
 *   shown, so what the person approved is exactly what runs.
 *
 * The separation is D-035's: *"the plan is shown to the user before anything
 * is executed, and the run does not start until the user confirms it. A plan
 * is never confirmed on the user's behalf."* A single route that took a plan
 * and ran it would have no point at which a person could say yes.
 *
 * ## Why the browser never sends the plan back
 *
 * The digest is not a secret — it is a hash, and anybody can compute one — so
 * a client that sent the plan and the digest with it could send a plan of its
 * own making with a digest to match, and the confirmation would be a
 * formality. So the browser says *"I approve plan 7"*, and the server runs
 * the plan it issued as plan 7. The approval is bound to a digest (D-035) and
 * the gate checks that binding again before a browser is opened.
 *
 * ## What the route will not do
 *
 * - It will not run a plan that was never prepared, and it will not run one
 *   for a mission the project ships no plan for.
 * - It will not run anything without a name on the confirmation.
 * - It will not run a plan that was not validated: a plan that is not a plan
 *   is refused before a browser is opened (M3-T3).
 * - It will not accept a request from another site, or from another machine
 *   (the shared guard in `src/runner/http/same-origin.ts`).
 *
 * Server-only. This route launches a browser, which is why it lives on the
 * server and not in a client component.
 */

/** A run reads no request body it cannot parse, and must not be cached. */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** What the browser asked for. */
type RunRequestBody =
  | {
      action: 'prepare'
      missionId: string
      itemId?: string
      /**
       * The click in the shop that became the plan (D-152).
       *
       * **The browser names what was clicked** ✅ ✅ and the server builds the
       * plan ✅ ✅ — the body never carries a plan ✅ ✅ (D-044 ✅ ✅).
       */
      click?: { path: string; selector: string }
    }
  | {
      /**
       * **The objective door** (M11-T1) — the question a person wrote.
       *
       * The browser names **the question** ✅ ✅ and the server builds the
       * plan ✅ ✅ — the body never carries a plan ✅ ✅ (D-044 ✅ ✅). The
       * words are the person's ✅ ✅, in the language they wrote them in ✅ ✅.
       */
      action: 'prepare'
      objective: string
      expectations?: string[]
    }
  | { action: 'confirm'; planId: string; by: string }
  | { action: 'suggest'; runId: string; origin?: SuggestionOrigin }
  | { action: 'confirm-suggestion'; suggestionId: string; by: string; reason?: string }

/**
 * The arena's runs, and the arena's suggestions.
 *
 * One instance of each for the process: the prepared plans and the prepared
 * suggestions live in stores that are shared, so a request that prepares one
 * and a later request that confirms it find each other.
 *
 * The planner and the source of suggestions are chosen from the environment:
 * the **scripted** ones when no model is configured, the **model** ones when
 * there is (D-004). There is no fallback between them — a model path that
 * could not produce a plan says so, rather than quietly producing a scripted
 * one and calling it `llm` (rule 8). See
 * `src/runner/orchestrator/planner-factory.ts` and
 * `src/runner/orchestrator/suggestion-factory.ts`.
 */
const arenaRuns = new ArenaRuns({
  target: DEMO_TARGET,
  execute: browserExecution,
  planner: createPlanner(),
  // The run's records are written down when it finishes (M5), so the report
  // page can be read afterwards without anybody having to copy anything.
  persist: persistToArenaDatabase(),
  // **The item the run carries** (M9-T14, D-073 §3, D-100). The browser names the
  // item by its id and the server looks it up in the caller's own inventory —
  // a person can only carry what they earned.
  equip: equipFromInventory(),
})

const arenaSuggestions = new ArenaSuggestions({
  target: DEMO_TARGET,
  execute: browserExecution,
  source: createSuggestionSource(),
  // A follow-up run is a run, and it is written down like one.
  persist: persistToArenaDatabase(),
})

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

/**
 * The route, as a function of the runs it drives.
 *
 * The handler takes its `ArenaRuns` and its `ArenaSuggestions` as arguments,
 * so a test can hand it ones whose executor never opens a browser — the
 * route's own decisions (who may call it, what it accepts, what it refuses)
 * are then testable on their own, without a browser in the room. The default
 * instances below are the ones the application uses.
 *
 * The **caller** is injected the same way (D-071): on loopback the caller is
 * the machine's own operator, and in the room it is whoever signed in. A test
 * can hand in a caller that is nobody, and watch the route refuse.
 */
export function createRunsHandler(
  runs: ArenaRuns,
  suggestions: ArenaSuggestions,
  identify: CallerIdentifier = defaultCaller,
): (request: Request) => Promise<Response> {
  return async function handle(request: Request): Promise<Response> {
    const guard = checkLocalRequest(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }

    // The room's door (D-071): in the room, a request with no session belongs
    // to nobody, and nobody drives a browser.
    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }

    // **Whose rows this request touches** (M8-T2). The scope is carried from
    // here down into the repositories, so a plan, a run and a suggestion are
    // all the caller's own — and a run that is somebody else's is not there to
    // be suggested about.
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

    if (parsed.body.action === 'prepare') {
      // **The objective door** (M11-T1) — the person's own question ✅.
      //
      // The two doors share the action and differ in what the body carries ✅
      // — a **mission id** ✅ or an **objective** ✅ — and the question is
      // what tells them apart ✅ ✅.
      if ('objective' in parsed.body) {
        const outcome: PrepareOutcome = await runs.prepareObjective(
          { objective: parsed.body.objective, expectations: parsed.body.expectations ?? [] },
          scope,
        )
        if (!outcome.ok) {
          return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
        }
        return json({ ok: true, prepared: outcome.prepared }, 200)
      }

      const outcome: PrepareOutcome = await runs.prepare(
        parsed.body.missionId,
        scope,
        parsed.body.itemId,
        parsed.body.click,
      )
      if (!outcome.ok) {
        return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
      }
      return json({ ok: true, prepared: outcome.prepared }, 200)
    }

    if (parsed.body.action === 'suggest') {
      const outcome: SuggestOutcome = await suggestions.suggest(
        parsed.body.runId,
        parsed.body.origin,
        scope,
      )
      if (!outcome.ok) {
        return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
      }
      return json(
        {
          ok: true,
          mode: outcome.mode,
          suggestions: outcome.suggestions,
          refused: outcome.refused,
          remainingActions: outcome.remainingActions,
        },
        200,
      )
    }

    if (parsed.body.action === 'confirm-suggestion') {
      const outcome: ConfirmSuggestionOutcome = await suggestions.confirm(
        parsed.body.suggestionId,
        parsed.body.by,
        parsed.body.reason,
        scope,
      )
      if (!outcome.ok) {
        return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
      }
      return json({ ok: true, run: outcome.run }, 200)
    }

    const outcome: ConfirmOutcome = await runs.confirm(parsed.body.planId, parsed.body.by, scope)
    if (!outcome.ok) {
      return json({ ok: false, code: outcome.code, reason: outcome.reason }, 422)
    }
    return json({ ok: true, run: outcome.run }, 200)
  }
}

/** The route the application serves. */
export async function POST(request: Request): Promise<Response> {
  return createRunsHandler(arenaRuns, arenaSuggestions)(request)
}

/**
 * What the browser asked for, or why it cannot be understood.
 *
 * The body is checked here rather than trusted, because it comes from the
 * browser: an action nobody wrote is refused (M3-T3's rule, applied to the
 * request rather than to the plan).
 *
 * **The body is strict.** A request that carries a field nobody asked for is
 * refused, for the same reason every action schema in the project is
 * `.strict()`: nothing may ride along with an otherwise-valid request. A
 * request that carries a `plan` of its own making is the case that matters —
 * the route takes a plan *id*, and a body that also carries a plan is a
 * request trying to supply one.
 */
function parseBody(body: unknown): { ok: true; body: RunRequestBody } | { ok: false; reason: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, reason: 'the request body is not an object' }
  }

  const raw = body as Record<string, unknown>

  if (raw.action === 'prepare') {
    const extra = Object.keys(raw).filter(
      (key) =>
        key !== 'action' &&
        key !== 'missionId' &&
        key !== 'itemId' &&
        key !== 'click' &&
        key !== 'objective' &&
        key !== 'expectations',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a prepare request does not have`,
      }
    }

    // **The objective door** (M11-T1). The request names **the question** —
    // the person's own words ✅ — and the server builds the plan for it ✅
    // (D-044: the browser names, the server looks up ✅).
    //
    // **One door or the other** ✅: a request that names a mission **and** an
    // objective ✅ is a request that does not know which question it is
    // asking ✅ ✅, and one that names neither ✅ is a request that asks
    // nothing ✅ ✅.
    const objective = raw.objective
    if (objective !== undefined) {
      if (raw.missionId !== undefined) {
        return {
          ok: false,
          reason:
            'the request names a mission and an objective, and a run is for one question or the other',
        }
      }
      if (raw.itemId !== undefined || raw.click !== undefined) {
        return {
          ok: false,
          reason:
            'the request asks for an item to be carried or a click to be looked at, and an objective is the person\'s own question',
        }
      }
      if (typeof objective !== 'string' || objective.trim() === '') {
        return { ok: false, reason: 'the request carries an objective that says nothing' }
      }

      // **What the person expects** (M11-T1) — optional ✅, and a list of
      // lines ✅. The brief's own schema has the last word on what an
      // expectation may be ✅, so the body is checked there ✅ ✅.
      const expectations = raw.expectations
      if (expectations !== undefined && !Array.isArray(expectations)) {
        return { ok: false, reason: 'the request carries expectations that are not a list' }
      }
      if (
        Array.isArray(expectations) &&
        expectations.some((line) => typeof line !== 'string')
      ) {
        return { ok: false, reason: 'the request carries an expectation that is not a line of text' }
      }

      const brief = parseObjectiveBrief({
        objective,
        expectations: Array.isArray(expectations) ? expectations : [],
      })
      if (!brief.ok) {
        return { ok: false, reason: brief.reason }
      }

      return {
        ok: true,
        body: { action: 'prepare', objective: brief.brief.objective, expectations: brief.brief.expectations },
      }
    }

    const missionId = raw.missionId
    if (typeof missionId !== 'string' || missionId.trim() === '') {
      return { ok: false, reason: 'the request does not say which mission to plan for' }
    }

    // **The item to carry** (M9-T14, D-073 §3). It is the item's **id** —
    // the browser names it and the server looks it up (D-044) — and a body
    // that carried the item *itself* would be a request trying to supply one.
    const itemId = raw.itemId
    if (itemId !== undefined && (typeof itemId !== 'string' || itemId.trim() === '')) {
      return { ok: false, reason: 'the request names an item to carry, and a name cannot be empty' }
    }

    // **The click in the shop** (D-152, GAME.md §7.7). The player clicked
    // something in the target under test, and the click becomes the plan's
    // subject — the browser says **what** was clicked, and the server builds
    // the plan (D-044: the browser names, the server looks up).
    //
    // **Two fields, and no more** — the page and the selector. A body that
    // carried a **plan** would be a request supplying one ✗.
    const click = raw.click
    if (click !== undefined) {
      if (itemId !== undefined) {
        return {
          ok: false,
          reason: 'the request asks for an item to be carried and a click to be looked at, and a run carries one or the other',
        }
      }
      if (typeof click !== 'object' || click === null || Array.isArray(click)) {
        return { ok: false, reason: 'the request carries a click that is not a click' }
      }
      const carried = click as Record<string, unknown>
      const carriedExtra = Object.keys(carried).filter(
        (key) => key !== 'path' && key !== 'selector',
      )
      if (carriedExtra.length > 0) {
        return {
          ok: false,
          reason: `the click carries ${carriedExtra.join(' and ')}, which a click does not have`,
        }
      }
      if (typeof carried.path !== 'string' || carried.path.trim() === '') {
        return { ok: false, reason: 'the click does not say which page it was on' }
      }
      if (typeof carried.selector !== 'string' || carried.selector.trim() === '') {
        return { ok: false, reason: 'the click does not say what was clicked' }
      }
    }

    return {
      ok: true,
      body: {
        action: 'prepare',
        missionId,
        ...(itemId === undefined ? {} : { itemId }),
        ...(click === undefined
          ? {}
          : {
              click: {
                path: (click as Record<string, unknown>).path as string,
                selector: (click as Record<string, unknown>).selector as string,
              },
            }),
      },
    }
  }

  if (raw.action === 'confirm') {
    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'planId' && key !== 'by',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a confirm request does not have`,
      }
    }

    const planId = raw.planId
    if (typeof planId !== 'string' || planId.trim() === '') {
      return { ok: false, reason: 'the request does not say which plan it approves' }
    }
    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the plan' }
    }
    return { ok: true, body: { action: 'confirm', planId, by } }
  }

  if (raw.action === 'suggest') {
    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'runId' && key !== 'origin',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a suggest request does not have`,
      }
    }

    const runId = raw.runId
    if (typeof runId !== 'string' || runId.trim() === '') {
      return { ok: false, reason: 'the request does not say which run it wants suggestions for' }
    }

    // The origin is optional: absent means "both roles", and the arena shows
    // them side by side. A name nobody wrote is refused rather than ignored.
    const origin = raw.origin
    if (origin !== undefined) {
      if (typeof origin !== 'string' || !(SUGGESTION_ORIGINS as readonly string[]).includes(origin)) {
        return {
          ok: false,
          reason: `the request asks for the "${String(origin)}" role, and the roles are ${SUGGESTION_ORIGINS.join(' and ')}`,
        }
      }
    }

    return {
      ok: true,
      body: {
        action: 'suggest',
        runId,
        ...(origin === undefined ? {} : { origin: origin as SuggestionOrigin }),
      },
    }
  }

  if (raw.action === 'confirm-suggestion') {
    const extra = Object.keys(raw).filter(
      (key) =>
        key !== 'action' && key !== 'suggestionId' && key !== 'by' && key !== 'reason',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the request carries ${extra.join(' and ')}, which a confirm-suggestion request does not have`,
      }
    }

    const suggestionId = raw.suggestionId
    if (typeof suggestionId !== 'string' || suggestionId.trim() === '') {
      return { ok: false, reason: 'the request does not say which suggestion it approves' }
    }
    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the suggestion' }
    }
    // The reason is optional here: whether one is **required** depends on
    // what the suggestion may do, and the arena knows that — not the request.
    const reason = raw.reason
    if (reason !== undefined && typeof reason !== 'string') {
      return { ok: false, reason: 'the request says why, and it must be words' }
    }
    return {
      ok: true,
      body: {
        action: 'confirm-suggestion',
        suggestionId,
        by,
        ...(reason === undefined ? {} : { reason }),
      },
    }
  }

  return {
    ok: false,
    reason: `the request asks for ${JSON.stringify(raw.action ?? null)}, and this route knows only "prepare", "confirm", "suggest" and "confirm-suggestion"`,
  }
}
