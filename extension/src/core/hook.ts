import { z } from 'zod'

import type { GitRunner } from './git/diff-reader'
import type { SpawnRunner } from './execution/executor'
import type { FileProbe } from './evidence/collector'
import type { RiskClass } from './planning/command-policy'
import { NO_APPROVAL_REASON } from './planning/gate'
import type { SecretFileReader } from './project/env-secrets'
import type { FileReader } from './project/detector'
import type { DirectoryReader } from './project/workspace'
import type { RunReport } from './reports/build-report'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../store/records'

import {
  journeyCeiling,
  prepareVerificationJourney,
  runVerificationJourney,
} from './run/verification-journey'
import type { OutputWriter } from './run/plan-runner'

/**
 * The hook's door (E6-T2).
 *
 * > **JSON in, JSON out** — the seam a future Claude Code hook calls
 *
 * ## What this module is
 *
 * **The entry point a caller outside the editor comes through** ✅ ✅ — a
 * request on **stdin** ✅, an answer on **stdout** ✅, and nothing else ✅ ✅.
 *
 * **The hook itself is P1** ✅ — the plan says so ✅ — **and the entry point
 * is not** ✅ ✅: a hook that arrives before the tool is ready must find a
 * door that is **already there** ✅ ✅, and a door that is written later is a
 * door that was never tested ✅ ✅.
 *
 * ## The request is **strict**
 *
 * **Every field is known, or the request is refused** ✅ ✅ — the same rule
 * the arena's API routes follow ✅ ✅. A request that carried a field the
 * hook does not understand could be a request that carried a **command** ✅ —
 * and a door that runs what it is handed is not a door ✅ ✅.
 *
 * ## The name is in the request, and nothing runs without it
 *
 * **The PM's answer (2026-11-19): the hook may run** ✅ ✅, and **the
 * person's name travels in the request** ✅ ✅. So a request with no name is
 * **refused with the reason** ✅ — the same refusal every other door gives ✅
 * ✅ — and **the spawner is never called** ✅ ✅.
 *
 * ## The journey is **one**
 *
 * **The hook walks the same journey the panel and the headless walk** ✅ ✅ —
 * so the records it leaves are the same rows ✅ ✅, and a second
 * implementation of the consent boundary would be a second boundary ✅ ✅.
 */

/** The request a hook sends — **strict**: no field it does not know. */
export const HookRequestSchema = z
  .object({
    /** The project's root — where the change is read from. */
    cwd: z.string().min(1),
    /** Which changes to read. */
    scope: z.enum(['working-tree', 'staged', 'range']).default('working-tree'),
    /** The first commit of a range. */
    from: z.string().min(1).optional(),
    /** The second commit of a range. */
    to: z.string().min(1).optional(),
    /**
     * **The person's name.**
     *
     * **Without it, nothing runs** ✅ ✅ — and the refusal says so ✅ ✅.
     */
    approve: z.string().min(1).optional(),
    /**
     * **The strongest thing the approval covers.**
     *
     * **Absent** → the plan's own strongest risk ✅ ✅ (D-068 §7) — and it can
     * never be **raised** silently ✅ ✅.
     */
    covers: z.enum(['read', 'write', 'destructive']).optional(),
    /** The run's own id — so a caller can name the run it is asking about. */
    runId: z.string().min(1).optional(),
  })
  .strict()

/** The request, as the hook sent it. */
export type HookRequest = z.infer<typeof HookRequestSchema>

/** The answer the hook gets back. */
export type HookResponse =
  | {
      readonly ok: true
      /** The run's own row. */
      readonly run: StoredRun
      /** The steps, in order. */
      readonly steps: readonly StoredStep[]
      /** The evidence that was gathered. */
      readonly evidence: readonly StoredEvidence[]
      /** The risk hypotheses. */
      readonly hypotheses: readonly StoredHypothesis[]
      /** The report — a function of the rows above. */
      readonly report: RunReport
    }
  | {
      readonly ok: false
      /** Why nothing ran, in words a person can be shown. */
      readonly reason: string
    }

/**
 * Read a request.
 *
 * **A request that is not a request is refused** ✅ ✅ — and the reason says
 * what was wrong with it ✅ ✅, so a caller can fix it ✅ ✅.
 *
 * **The reason never carries the request** ✅ — a request could hold a
 * credential in a field this build does not know ✅, and echoing it would
 * put it on the hook's stderr ✅ ✅.
 */
export function parseHookRequest(text: string): HookRequest | { readonly error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { error: 'the request was not JSON, and the hook speaks JSON' }
  }

  const result = HookRequestSchema.safeParse(parsed)
  if (!result.success) {
    // **The first problem, in the schema's own words** ✅ ✅ — and never the
    // request itself ✅ ✅.
    const first = result.error.issues[0]
    const where = first?.path.length === 0 ? 'the request' : `"${first?.path.join('.') ?? ''}"`
    return { error: `${where}: ${first?.message ?? 'the request is not one this hook knows'}` }
  }

  if (result.data.scope === 'range' && (result.data.from === undefined || result.data.to === undefined)) {
    return { error: 'a range needs two commits — "from" and "to"' }
  }

  return result.data
}

/** The seams the hook's journey takes — the same ones every door takes. */
export type HookInput = {
  /** The request, already read. */
  readonly request: HookRequest
  /** How a file is read. */
  readonly readFile: FileReader
  /** How a directory is listed. */
  readonly listDirectory?: DirectoryReader
  /** How git is run. */
  readonly git: GitRunner
  /** How the project's own secret files are read — the model path's only. */
  readonly readSecretFile?: SecretFileReader
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. */
  readonly writeOutput?: OutputWriter
  /** The environment to read. */
  readonly env?: Record<string, string | undefined>
  /** Where the run's records are written. */
  readonly records?: (rows: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    readonly hypotheses: readonly StoredHypothesis[]
  }) => Promise<void>
  /** The clock — so a test can hold the timestamps. */
  readonly now?: () => number
}

/**
 * **Run the hook** — the journey, with the request's own seams.
 *
 * **The answer is always JSON** ✅ ✅ — a refusal is an answer too ✅ ✅, so
 * a caller never has to tell "the hook printed an error" from "the hook
 * failed" ✅ ✅.
 */
export async function runHook(input: HookInput): Promise<HookResponse> {
  const { request } = input

  // **No name, no run** ✅ ✅ — and the refusal comes **before** anything is
  // read ✅ ✅, because a request with nobody on it cannot become a run ✅ ✅.
  //
  // **The reason is the gate's own** ✅ ✅ — the same sentence every other
  // door gives ✅ ✅, so the three doors cannot disagree about what a refusal
  // was ✅ ✅.
  if (request.approve === undefined || request.approve.trim() === '') {
    return { ok: false, reason: NO_APPROVAL_REASON }
  }

  const preparation = await prepareVerificationJourney({
    workspaceRoot: request.cwd,
    readFile: input.readFile,
    ...(input.listDirectory === undefined ? {} : { listDirectory: input.listDirectory }),
    git: input.git,
    scope: request.scope,
    ...(request.scope === 'range' && request.from !== undefined && request.to !== undefined
      ? { range: { from: request.from, to: request.to } }
      : {}),
    ...(input.env === undefined ? {} : { env: input.env }),
    ...(input.readSecretFile === undefined
      ? {}
      : { readSecretFile: input.readSecretFile }),
    ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
    ...(input.probe === undefined ? {} : { probe: input.probe }),
    ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
    ...(input.now === undefined ? {} : { now: input.now }),
  })

  if (!preparation.ok) {
    return { ok: false, reason: preparation.reason }
  }

  // **The ceiling is judged before anything runs** ✅ ✅ — and the same
  // function every other door uses ✅ ✅ (D-068 §7).
  const ceiling = journeyCeiling(preparation.plan, request.covers as RiskClass | undefined)
  if (!ceiling.ok) {
    return { ok: false, reason: ceiling.reason }
  }

  const outcome = await runVerificationJourney({
    preparation,
    journey: {
      workspaceRoot: request.cwd,
      readFile: input.readFile,
      git: input.git,
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      ...(input.probe === undefined ? {} : { probe: input.probe }),
      ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
      ...(input.now === undefined ? {} : { now: input.now }),
    },
    runId: request.runId ?? `run-${Date.now()}`,
    // **The name travels in the request** ✅ ✅ — and it was checked above ✅
    // ✅, so here it is a name ✅ ✅.
    approve: request.approve,
    covers: ceiling.ceiling,
    ...(input.records === undefined ? {} : { records: input.records }),
  })

  if (!outcome.ok) {
    return { ok: false, reason: outcome.reason }
  }

  return {
    ok: true,
    run: outcome.run,
    steps: outcome.steps,
    evidence: outcome.evidence,
    hypotheses: outcome.hypotheses,
    report: outcome.report,
  }
}

/**
 * The answer, as the hook's stdout carries it.
 *
 * **One line of JSON** ✅ ✅ — so a caller can read it with one `read` ✅ ✅,
 * and a report with a newline in it does not become two answers ✅ ✅.
 */
export function hookResponseText(response: HookResponse): string {
  return JSON.stringify(response)
}
