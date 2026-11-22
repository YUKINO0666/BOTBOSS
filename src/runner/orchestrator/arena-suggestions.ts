import { findMission } from '@/domain/missions/catalog'
import { judgeTeamOrder, type TeamOrderRefusalCode } from '@/domain/arena/team-order'
import {
  judgeSuggestion,
  type SuggestionConfirmation,
  type SuggestionOrigin,
  type SuggestionRefusalCode,
} from '@/domain/exploration/suggestion'
import type {
  SuggestionEvidence,
  SuggestionSource,
  SuggestionSourceRefusalCode,
} from '@/domain/exploration/suggestion-source'
import {
  describeSuggestionForApproval,
  type PreparedSuggestion,
  type RefusedSuggestion,
} from '@/domain/exploration/suggestion-view'
import { missionSuggestionsAvailability } from '@/domain/exploration/mission-suggestions'
import { confirmPlan, planDigest, type Fingerprint, type PlannerMode, type TestPlan } from '@/domain/plans/plan'
import { describePlanForApproval, type RunSummary } from '@/domain/plans/plan-view'
import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import { scopeOwns, unownedScope, type PersonScope } from '@/domain/people/scope'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { summariseRun, type ExecutePlan, type PersistRun } from '@/runner/orchestrator/arena-runs'
import { fingerprint } from '@/runner/evidence/digest'
import { findRunRecord, recordRun } from '@/runner/orchestrator/run-records'
import { findWorld } from '@/runner/orchestrator/shop-worlds'
import {
  beginRun,
  endRun,
  isRunInFlight,
  missionScope,
  publishAction,
  publishConsole,
  runInFlight,
} from '@/runner/orchestrator/run-progress'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'

/**
 * How a confirmed suggestion is run.
 *
 * Re-exported here because this is the module that takes it: a follow-up run
 * is a plan that is run, and the seam is the same one the arena's own runs
 * use.
 */
export type { ExecutePlan }

/**
 * The arena's suggestions: what a run found, and what could be tried next.
 *
 * M3-T4 is *"Explorer + Chaos Tester suggestions, bounded by scope + budget +
 * human confirmation for ambiguous actions"*, and this module is where the
 * three bounds become the product:
 *
 * 1. **The scope** — a suggestion that leaves the target is refused
 *    (`judgeSuggestion`, `OUT_OF_SCOPE`).
 * 2. **The budget** — a suggestion is bounded by **the actions the run it
 *    follows had left**, and the follow-up run is given that same number as
 *    its budget. The bound is not a promise; it is the limit the runner
 *    enforces.
 * 3. **The confirmation** — every suggestion needs a person to say yes, and a
 *    suggestion that is ambiguous or may change the target's state needs an
 *    **explicit** one: a name *and* a reason saying why.
 *
 * ## The two steps, and the order they happen in
 *
 * - **`suggest`** — the source is asked what could be tried next, and every
 *   answer is judged before it is shown. The ones that may run are shown as
 *   they would run; **the ones that may not are shown too**, with the reason,
 *   because a suggestion that was refused for a reason the person can read is
 *   more useful than a suggestion that quietly did not appear.
 * - **`confirm`** — the person names the suggestion they approve, and the
 *   browser runs **the server's own copy** of it, as a plan, inside the
 *   budget the run had left.
 *
 * ## The server keeps the suggestion
 *
 * The same rule the plans follow (D-044): the browser names a suggestion by
 * its id, and the server runs the copy it issued. A client that could send a
 * suggestion *and* its id could send a suggestion of its own making, and the
 * approval would be a formality.
 *
 * ## No browser here
 *
 * The executor is injected, so this module can be tested without launching
 * anything (see `tests/unit/arena-suggestions.test.ts`).
 */

/** Why a suggestion was refused. */
export type SuggestRefusalCode =
  /** No run has that id, or it has expired. */
  | 'UNKNOWN_RUN'
  /** The run did not say which mission it was for. */
  | 'UNKNOWN_MISSION'
  /** The source could not answer. */
  | SuggestionSourceRefusalCode
  /** The answer was not a suggestion this project can run. */
  | SuggestionRefusalCode

/** A suggestion that may not run, and why. */
export type { RefusedSuggestion }

/** What asking for suggestions came to. */
export type SuggestOutcome =
  | {
      ok: true
      /** Where the suggestions came from (rule 8). */
      mode: PlannerMode
      /** The suggestions that may be approved. */
      suggestions: PreparedSuggestion[]
      /** The suggestions that were refused, and why. */
      refused: RefusedSuggestion[]
      /** How many actions the run had left. */
      remainingActions: number
    }
  | { ok: false; code: SuggestRefusalCode; reason: string }

/** Why a confirmation was refused. */
export type ConfirmSuggestionRefusalCode =
  /** No prepared suggestion has that id, or it has expired. */
  | 'UNKNOWN_SUGGESTION'
  /** The confirmation names nobody. */
  | 'NO_NAME'
  /** The suggestion needs an explicit confirmation, and none was given. */
  | 'NO_REASON'
  /** This arena has no runner, so there is nothing that could run a suggestion. */
  | 'NO_RUNNER'
  /**
   * The team's order would be broken (M7-T2, D-061).
   *
   * The second agent runs after the first, and never at the same time as
   * anything else — the team works one world at a time (D-079).
   */
  | TeamOrderRefusalCode

/** What a confirmation came to. */
export type ConfirmSuggestionOutcome =
  | { ok: true; run: RunSummary }
  | { ok: false; code: ConfirmSuggestionRefusalCode; reason: string }

/**
 * A suggestion the arena issued, waiting to be approved.
 *
 * The suggestion itself is **not** kept here — the plan that will run is, and
 * the plan is built from the suggestion's own steps and checks. What is kept
 * is what the person was shown: the id, the confirmation it needs, and the
 * budget it may use.
 */
type PendingSuggestion = {
  /** The handle the approval comes back with. */
  id: string
  /**
   * Whose suggestion this is.
   *
   * Absent means it belongs to **nobody**. The room has more than one person
   * in it (D-071), and a suggestion built from one person's run must not be
   * approvable by another.
   */
  ownerId?: string
  /** The mission it follows. */
  missionId: string
  /**
   * The run it follows — the run whose evidence it was built from.
   *
   * This is what makes the suggestion **a team member** (D-061, M7): the
   * follow-up run belongs to the same team as the run it follows, and the
   * ordering guard asks about *this* run by name.
   */
  parentRunId: string
  /**
   * Which role proposed it — `explorer` or `chaos`.
   *
   * The role that proposed a suggestion is the agent that **runs** it, so the
   * follow-up's row says which agent it belongs to. A chaos suggestion is the
   * Chaos Tester's own work: it pushes at the seams the Explorer found.
   */
  origin: SuggestionOrigin
  /** The plan that will run — the server's copy, never the browser's. */
  plan: TestPlan
  /** Where the suggestion came from (rule 8). */
  mode: PlannerMode
  /** The confirmation it needs. */
  confirmation: SuggestionConfirmation
  /** How many actions the run it follows had left. */
  remainingActions: number
  /** When the suggestion was prepared. */
  preparedAt: number
}

/**
 * How long a suggestion waits for an approval.
 *
 * The same window the plans get: long enough for a person to read it and
 * decide, short enough that the store does not accumulate suggestions nobody
 * will ever approve.
 */
export const PENDING_SUGGESTION_TTL_MS = 15 * 60 * 1000

/**
 * The suggestions this process is holding.
 *
 * On `globalThis`, so the store survives a module reload: the dev server
 * reloads a route module when its source changes, and a suggestion that
 * vanished with the reload would be a suggestion the player approved and
 * could not run.
 */
const PENDING_SUGGESTION_KEY = '__botBossPendingSuggestions'

type PendingSuggestionStore = Map<string, PendingSuggestion>

function pendingStore(): PendingSuggestionStore {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[PENDING_SUGGESTION_KEY]
  if (existing instanceof Map) return existing as PendingSuggestionStore

  const store: PendingSuggestionStore = new Map()
  holder[PENDING_SUGGESTION_KEY] = store
  return store
}

/** Forget every prepared suggestion. For tests. */
export function clearPendingSuggestions(): void {
  pendingStore().clear()
}

/** How the arena's suggestions are set up. */
export type ArenaSuggestionsOptions = {
  /** Where the suggestions come from. The scripted one, unless said otherwise. */
  source?: SuggestionSource
  /** The target every suggestion may go to. */
  target: TargetDeclaration
  /** How a confirmed suggestion is run. */
  execute?: ExecutePlan
  /** The clock. Injected so a test can decide what "now" means. */
  now?: () => number
  /** The digest used to bind an approval to a plan. */
  fingerprint?: Fingerprint
  /** How long a suggestion waits for an approval. */
  pendingTtlMs?: number
  /** How a run's id is made. Injected so a test can predict it. */
  runId?: () => string
  /**
   * Where a finished follow-up run's records are written (M5).
   *
   * The same seam the arena's own runs use: a follow-up run is a run, and it
   * is written down like one.
   */
  persist?: PersistRun
}

/**
 * The arena's suggestions.
 *
 * One instance is enough: the suggestions live in the process-wide store
 * above, so a request that asks for suggestions and a later request that
 * confirms one find each other.
 */
export class ArenaSuggestions {
  readonly #source: SuggestionSource | undefined
  readonly #target: TargetDeclaration
  readonly #execute: ExecutePlan | undefined
  readonly #now: () => number
  readonly #fingerprint: Fingerprint
  readonly #pendingTtlMs: number
  readonly #runId: () => string
  readonly #persist: PersistRun | undefined

  constructor(options: ArenaSuggestionsOptions) {
    this.#source = options.source
    this.#target = options.target
    this.#execute = options.execute
    this.#now = options.now ?? Date.now
    this.#fingerprint = options.fingerprint ?? fingerprint
    this.#pendingTtlMs = options.pendingTtlMs ?? PENDING_SUGGESTION_TTL_MS
    this.#runId = options.runId ?? (() => newRunId(this.#now()))
    this.#persist = options.persist
  }

  /**
   * Ask what could be tried next, and show it.
   *
   * The run is named by its id: the browser never says how many actions the
   * run used, because that number is the bound, and a bound the browser may
   * state is not a bound.
   *
   * **The scope says whose run it is** (D-071, M8-T2). A run that belongs to
   * somebody else is not found — the run's id is not the question, the owner
   * is — so one person in the room cannot ask what could be tried next about
   * another person's run, and the evidence behind the answer stays theirs.
   */
  async suggest(
    runId: string,
    origin?: SuggestionOrigin,
    scope?: PersonScope,
  ): Promise<SuggestOutcome> {
    if (this.#source === undefined) {
      return {
        ok: false,
        code: 'NO_SUGGESTION',
        reason: 'this arena has no source of suggestions, so there is nothing to suggest',
      }
    }

    const record = findRunRecord(runId, this.#now(), scope ?? unownedScope())
    if (record === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_RUN',
        reason:
          'no run has that id — it may have expired, or the page may be showing a run from another session',
      }
    }

    // **The mission this run was for** ✅ ✅ — looked up **once** ✅ ✅, so the
    // answer below is the **same** one whichever source is asked ✅ ✅.
    const mission =
      record.missionId === undefined ? undefined : findMission(record.missionId)
    if (record.missionId === undefined || mission === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_MISSION',
        reason:
          'the run did not say which mission it was for, so there is nothing to suggest for',
      }
    }

    // **The Explorer's eyes are the target's pages** ✅ ✅ — and for a mission
    // of another app ✅ ✅ those pages are another app's ✅ ✅, which the arena
    // does not read ✅ ✅ ✅. So the source is asked for nothing at all ✅ ✅ —
    // and the answer is the **same** whichever source is configured ✅ ✅ (rule
    // 8 ✅ ✅).
    const availability = missionSuggestionsAvailability(mission)
    if (!availability.ok) {
      return { ok: false, code: 'NO_SUGGESTION', reason: availability.reason }
    }

    const evidence: SuggestionEvidence = {
      missionId: record.missionId,
      checks: record.checks,
      stop: record.stop,
      actionsUsed: record.actionsUsed,
      maxActions: record.maxActions,
      visited: record.visited,
    }

    const outcome = await this.#source.suggest({
      missionId: record.missionId,
      target: this.#target,
      evidence,
      ...(origin === undefined ? {} : { origin }),
    })

    if (!outcome.ok) {
      return { ok: false, code: outcome.code, reason: outcome.reason }
    }

    // The bound: the actions the run it follows had left.
    const budget: RunBudget = {
      maxActions: record.maxActions,
      maxDurationMs: DEFAULT_RUN_BUDGET.maxDurationMs,
    }
    const spend = { actionsUsed: record.actionsUsed, elapsedMs: record.elapsedMs }

    const suggestions: PreparedSuggestion[] = []
    const refused: RefusedSuggestion[] = []

    for (const suggestion of outcome.suggestions) {
      // Every suggestion is judged, whatever wrote it. The judge is the
      // project's own, so a scripted suggestion and a model's suggestion are
      // held to the same rules.
      const verdict = judgeSuggestion({
        suggestion,
        target: this.#target,
        spend,
        budget,
      })

      if (!verdict.ok) {
        refused.push({
          title: titleOf(suggestion),
          origin: originOf(suggestion),
          code: verdict.code,
          reason: verdict.reason,
        })
        continue
      }

      const id = newSuggestionId(this.#now())
      const plan: TestPlan = {
        missionId: record.missionId,
        target: this.#target,
        steps: verdict.suggestion.steps,
        checks: verdict.suggestion.checks,
      }

      pendingStore().set(id, {
        id,
        ...(scope === undefined ? {} : { ownerId: scope.personId }),
        missionId: record.missionId,
        parentRunId: runId,
        origin: originOf(verdict.suggestion),
        plan,
        mode: outcome.mode,
        confirmation: verdict.confirmation,
        remainingActions: verdict.remainingActions,
        preparedAt: this.#now(),
      })

      suggestions.push(
        describeSuggestionForApproval(verdict.suggestion, {
          id,
          missionId: record.missionId,
          mode: outcome.mode,
          confirmation: verdict.confirmation,
          needs: verdict.needs,
          actions: verdict.actions,
          remainingActions: verdict.remainingActions,
        }),
      )
    }

    return {
      ok: true,
      mode: outcome.mode,
      suggestions,
      refused,
      remainingActions: record.maxActions - record.actionsUsed,
    }
  }

  /**
   * Approve a suggestion and run it.
   *
   * The suggestion that runs is the server's own copy, as a plan, and the
   * approval is bound to that plan's digest — the same binding the plans
   * have (D-035). The run is given the budget the run it follows had left,
   * so the bound is enforced and not merely announced.
   *
   * **The scope says whose suggestion it is** (D-071, M8-T2). A suggestion
   * prepared for somebody else is not found by its id.
   */
  async confirm(
    suggestionId: string,
    by: string,
    reason?: string,
    scope?: PersonScope,
  ): Promise<ConfirmSuggestionOutcome> {
    const name = by.trim()
    if (name === '') {
      return {
        ok: false,
        code: 'NO_NAME',
        reason: 'the confirmation names nobody, and a confirmation with nobody on it is not one',
      }
    }

    const pending = this.#find(suggestionId, scope)
    if (pending === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_SUGGESTION',
        reason:
          'no prepared suggestion has that id — it may have expired, or the page may be showing a suggestion from another session',
      }
    }

    // The explicit confirmation: a suggestion that is ambiguous or that may
    // change the target's state is confirmed with a **reason**, so the person
    // has to say what they are expecting from it.
    if (pending.confirmation === 'explicit') {
      const said = reason?.trim() ?? ''
      if (said === '') {
        return {
          ok: false,
          code: 'NO_REASON',
          reason:
            'this suggestion may change the target, so it needs a reason saying why you want it — an approval without one is not an approval of this',
        }
      }
    }

    if (this.#execute === undefined) {
      return {
        ok: false,
        code: 'NO_RUNNER',
        reason: 'this arena has no runner, so no suggestion can be run',
      }
    }

    // **The team's order** (M7-T2, D-061). The second agent runs after the
    // first, and never at the same time as anything else: the shop is one
    // world, and two runs at once read each other's writes.
    //
    // The judgement is pure and lives in `src/domain/arena/team-order.ts`; the
    // facts come from the server — the run's own record, and the live-run
    // registry that knows what is in the shop right now.
    //
    // Two scopes live here, and they are not the same thing: `shopScope` is
    // the **screen** the run is on — the mission's door, and the person
    // standing at it (M8-T5, D-071) — and `scope` is the **person** the run
    // belongs to.
    const shopScope = missionScope(scope?.personId ?? '', pending.missionId)
    const order = judgeTeamOrder({
      parentRunId: pending.parentRunId,
      parentKnown:
        findRunRecord(pending.parentRunId, this.#now(), scope ?? unownedScope()) !== undefined,
      parentRunning: isRunInFlight(pending.parentRunId),
      anotherInFlight: runInFlight(shopScope) !== undefined,
    })
    if (!order.ok) {
      return { ok: false, code: order.code, reason: order.reason }
    }

    // **The world the run it follows stood in** (D-079). The suggestion is
    // prepared from that run and confirmed by the person it belongs to, so
    // this is the caller's own world and nobody else's.
    const parentWorld = findWorld(pending.parentRunId, this.#now())

    const confirmation = confirmPlan(
      pending.plan,
      name,
      this.#now(),
      this.#fingerprint,
    ).confirmation

    const budget: RunBudget = {
      maxActions: pending.remainingActions,
      maxDurationMs: DEFAULT_RUN_BUDGET.maxDurationMs,
    }

    // The panel is told about the run while it is happening (M4-T3). The
    // shop scope is claimed **before** the browser opens — there is no await
    // between the check above and the claim here, so no other request can slip
    // in between them.
    const runId = this.#runId()
    const shown = describePlanForApproval(pending.plan, {
      id: pending.id,
      digest: planDigest(pending.plan, this.#fingerprint),
      preparedAt: pending.preparedAt,
      plannerMode: pending.mode,
    })
    beginRun(shopScope, {
      runId,
      missionId: pending.missionId,
      startedAt: this.#now(),
      steps: shown.steps,
      checks: shown.checks,
      // The bound is the actions the run it follows had left — the same number
      // the suggestion was judged against.
      maxActions: pending.remainingActions,
    })

    let run: OrchestratedRun
    let persisted: { saved: boolean; reason?: string } | undefined
    try {
      run = await this.#execute({
        runId,
        plan: pending.plan,
        confirmation,
        plannerMode: pending.mode,
        budget,
        // **The world the run it follows stood in** (D-079). The suggestion
        // follows that run, so it has to follow it into the same shop: a
        // suggestion that says "the customer has a record of their own order"
        // is a suggestion about *that* customer's shop, and a follow-up run in
        // a fresh world would find nothing — and report the nothing as a
        // finding.
        //
        // When the parent is gone — its record expired, or it was never in a
        // world — the follow-up gets a world of its own, and says so by
        // finding nothing.
        ...(parentWorld === undefined ? {} : { shop: { worldId: parentWorld } }),
        onAction: (entry) => publishAction(runId, entry),
        onConsole: (message) => publishConsole(runId, message),
      })

      // The follow-up run's records are written down (M5), like any other
      // run's — and it says **which agent it was** and **which team it is in**
      // (D-061). The team is the run it follows: the root names no team, and
      // the members name the root.
      //
      // And the row says **whose** run it is (D-071, M8-T2).
      //
      // **The row is written before the live entry is released** (M8-T5), for
      // the same reason the mission door does it: the picture route asks the
      // live registry while a run is happening and the rows once it is over,
      // and the two must hand over rather than both say "I do not know".
      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: pending.origin,
        teamId: pending.parentRunId,
        ...(scope === undefined ? {} : { personId: scope.personId }),
      })
    } finally {
      endRun(runId)
    }

    // The follow-up run is recorded like any other, so a suggestion may follow
    // a suggestion.
    recordRun(run, this.#now(), scope?.personId)

    return { ok: true, run: summariseRun(run, persisted, pending.origin) }
  }

  /** The prepared suggestion with that id, when it is still there. */
  #find(suggestionId: string, scope?: PersonScope): PendingSuggestion | undefined {
    const store = pendingStore()
    const pending = store.get(suggestionId)
    if (pending === undefined) return undefined

    if (this.#now() - pending.preparedAt > this.#pendingTtlMs) {
      store.delete(suggestionId)
      return undefined
    }

    if (!scopeOwns(scope ?? unownedScope(), pending.ownerId)) return undefined

    return pending
  }
}

/** What a suggestion called itself, if it said. */
function titleOf(suggestion: unknown): string {
  if (typeof suggestion !== 'object' || suggestion === null) return '(a suggestion with no title)'
  const title = (suggestion as { title?: unknown }).title
  return typeof title === 'string' && title.trim() !== '' ? title : '(a suggestion with no title)'
}

/** Which role proposed a suggestion, if it said. */
function originOf(suggestion: unknown): SuggestionOrigin {
  if (typeof suggestion !== 'object' || suggestion === null) return 'explorer'
  const origin = (suggestion as { origin?: unknown }).origin
  return origin === 'chaos' ? 'chaos' : 'explorer'
}

/** A suggestion's id. */
function newSuggestionId(at: number): string {
  return `sug-${at.toString(36)}-${randomSuffix()}`
}

/** A run's id. */
function newRunId(at: number): string {
  return `run-${at.toString(36)}-${randomSuffix()}`
}

/** A few characters that make an id unique. */
function randomSuffix(): string {
  const bytes = new Uint8Array(3)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
