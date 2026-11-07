import type { PlannerMode } from '@/domain/plans/plan'
import type { RunStatus } from '@/domain/runs/run-status'
import type { SuggestionCheckEvidence } from '@/domain/exploration/suggestion-source'
import { scopeOwns, unownedScope, type PersonScope } from '@/domain/people/scope'
import { describeCheck } from '@/domain/verification/checks'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'

/**
 * What the server remembers about a run that has finished.
 *
 * M3-T4's bound is **the budget the run had left**, so a suggestion may only
 * use the actions the run did not. That number has to come from somewhere the
 * browser cannot touch — otherwise a client could ask for a suggestion with
 * `actionsUsed: 0` and buy itself a whole second run's worth of actions.
 *
 * So the run's own record is kept **here**, on the server, and the browser
 * names the run it wants suggestions for. The browser never says how many
 * actions the run used; it says *which run* ✓ — the same rule the plans follow
 * (D-044): the server keeps the copy, and the client names it by id.
 *
 * The record also holds the run's **checks and what came of them** — the
 * evidence a proposer is shown. Not the run's conclusion: a proposer is handed
 * what the run *saw*, not what the run *decided*, so it cannot be handed a
 * finding it did not make.
 *
 * The records are held in the process, and they expire: a run's suggestion
 * follows the run closely, and a store that kept every run forever would be a
 * store nobody could reason about.
 */

/** What the server remembers about one run. */
export type RunRecord = {
  /** The run's own name. */
  runId: string
  /**
   * Whose run this is.
   *
   * Absent means the record belongs to **nobody** — which is what a record
   * made before the room existed is, and what a record made by a caller that
   * named nobody is.
   */
  ownerId?: string
  /** Which mission the run was for. */
  missionId?: string
  /** Where the run's plan came from (rule 8). */
  plannerMode: PlannerMode
  /** Where the run got to. */
  status: RunStatus
  /** How many actions the run performed. */
  actionsUsed: number
  /** How many actions the run was allowed. */
  maxActions: number
  /** How long the run took, in milliseconds. */
  elapsedMs: number
  /** Where the run stopped, and why. */
  stop: { reason: string; detail: string }
  /** What the run checked, and what came of it. */
  checks: readonly SuggestionCheckEvidence[]
  /** The pages the run walked, in order. */
  visited: readonly string[]
  /** When the record was made. */
  recordedAt: number
}

/**
 * How long a run's record waits to be asked about.
 *
 * Long enough for a person to read the run, ask for a suggestion and approve
 * it; short enough that the store does not keep every run forever.
 */
export const RUN_RECORD_TTL_MS = 60 * 60 * 1000

/**
 * The run records this process is holding.
 *
 * On `globalThis`, so the records survive a module reload — the dev server
 * reloads a route module when its source changes, and a run whose record
 * vanished with the reload would be a run nobody could ask a question about.
 */
const RUN_RECORD_KEY = '__botBossRunRecords'

type RunRecordStore = Map<string, RunRecord>

function recordStore(): RunRecordStore {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[RUN_RECORD_KEY]
  if (existing instanceof Map) return existing as RunRecordStore

  const store: RunRecordStore = new Map()
  holder[RUN_RECORD_KEY] = store
  return store
}

/** Forget every run record. For tests. */
export function clearRunRecords(): void {
  recordStore().clear()
}

/**
 * Remember a run, so a suggestion can follow it.
 *
 * The record is made from the run the orchestrator returned, so it cannot
 * disagree with what actually happened.
 *
 * **The owner is remembered with it.** A record that names nobody belongs to
 * nobody, and a record that names a person belongs to that person — so a
 * second person in the room cannot ask what could be tried next about a run
 * that is not theirs.
 */
export function recordRun(run: OrchestratedRun, recordedAt: number, ownerId?: string): RunRecord {
  const record: RunRecord = {
    runId: run.runId,
    ...(ownerId === undefined ? {} : { ownerId }),
    ...(run.missionId === undefined ? {} : { missionId: run.missionId }),
    plannerMode: run.plannerMode,
    status: run.status,
    actionsUsed: run.actionsUsed,
    maxActions: run.budget.maxActions,
    elapsedMs: run.elapsedMs,
    stop: { reason: run.stop.reason, detail: run.stop.detail },
    checks: (run.verification?.checks ?? []).map((check) => ({
      kind: check.check.kind,
      says: describeCheck(check.check),
      verdict: check.verdict.verdict,
      reason: check.verdict.reason,
    })),
    visited: visitedPages(run),
    recordedAt,
  }

  recordStore().set(run.runId, record)
  return record
}

/**
 * The pages the run walked, in order.
 *
 * Taken from the run's own outcomes: the URL a `navigate` ended at. It is what
 * a proposer needs to know which pages have already been walked — the point of
 * a suggestion is the next question, not the same question again.
 *
 * The same URL twice is kept twice: the run may have gone back to a page, and
 * the order is part of what the run did.
 */
function visitedPages(run: OrchestratedRun): string[] {
  const urls: string[] = []
  for (const outcome of run.outcomes) {
    if (outcome.status !== 'ok') continue
    if (outcome.result.type !== 'navigate') continue
    urls.push(outcome.result.finalUrl)
  }
  return urls
}

/**
 * The record of a run, when it is still there.
 *
 * An expired record is **refused**, not returned: the person is asking about a
 * run from an hour ago, and the numbers in it may no longer describe the
 * store.
 *
 * **The scope says whose record it is** (M8-T2, D-071). A record that belongs
 * to somebody else is not found — the run's id is not the question, the owner
 * is. A caller that names no scope gets the narrowest reading: only the
 * records that belong to nobody.
 */
export function findRunRecord(
  runId: string,
  now: number,
  scope: PersonScope = unownedScope(),
  ttlMs: number = RUN_RECORD_TTL_MS,
): RunRecord | undefined {
  const store = recordStore()
  const record = store.get(runId)
  if (record === undefined) return undefined

  if (now - record.recordedAt > ttlMs) {
    store.delete(runId)
    return undefined
  }

  if (!scopeOwns(scope, record.ownerId)) return undefined

  return record
}
