'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

import type { InspectedAction } from '@/domain/arena/evidence-view'
import type { PreparedSuggestion, RefusedSuggestion } from '@/domain/exploration/suggestion-view'
import type { PlannerMode } from '@/domain/plans/plan'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'

/**
 * The arena's run, and the two things a person does with it.
 *
 * The state lives here because it is shown in three places — the status strip
 * in the header, the controls in the command area, and the evidence panel —
 * and the three have to agree: a strip that says *"Completed"* above an
 * evidence panel that says *"No evidence collected yet"* is a lie in one of
 * them, and the reader cannot tell which.
 *
 * Two actions, and the order they happen in is D-035's:
 *
 * 1. **Prepare** — the arena asks the server for a plan and shows it. Nothing
 *    runs. The server keeps the plan; the browser only sees how it looks.
 * 2. **Confirm** — the browser says which plan it approves, and the server
 *    runs the copy it issued.
 *
 * The browser never sends a plan. The digest is not a secret, so a client that
 * could send a plan with a matching digest could send a plan of its own making
 * and the approval would be a formality. See `src/app/api/runs/route.ts`.
 *
 * ## And then the suggestions
 *
 * Once a run has finished, the Explorer and the Chaos Tester may be asked what
 * could be tried **next** (M3-T4). The same shape follows: the browser asks,
 * the server answers with the suggestions as they would run, the browser names
 * the one it approves, and the server runs **its own copy** of it — inside the
 * actions the run it follows had left.
 *
 * A suggestion that may change the target's state needs a **reason** with the
 * approval. That is the "explicit" confirmation: the person says not only
 * *"yes"* but *"yes, and this is why I want it"*.
 */

/** Where the run is. */
export type RunPhase =
  /** Nothing has been asked for. */
  | { kind: 'idle' }
  /** A plan is being asked for. */
  | { kind: 'preparing' }
  /** A plan is on the table, waiting for an approval. */
  | { kind: 'prepared'; prepared: PreparedPlan }
  /** The plan was approved and the run is happening. */
  | { kind: 'running'; prepared: PreparedPlan }
  /** The run is over, and what it found is known. */
  | { kind: 'done'; prepared: PreparedPlan; run: RunSummary; followUp?: RunSummary }
  /** Something was refused, and it is said in words. */
  | { kind: 'failed'; prepared?: PreparedPlan; reason: string }

/** Where the suggestions are. */
export type SuggestionPhase =
  /** Nobody has asked. */
  | { kind: 'none' }
  /** The Explorer and the Chaos Tester are being asked. */
  | { kind: 'asking' }
  /** The suggestions are on the table. */
  | {
      kind: 'asked'
      /** Where they came from (rule 8). */
      mode: PlannerMode
      /** The ones that may be approved. */
      suggestions: PreparedSuggestion[]
      /** The ones that were refused, and why. */
      refused: RefusedSuggestion[]
      /** How many actions the run had left. */
      remainingActions: number
    }
  /** Something was refused, and it is said in words. */
  | { kind: 'failed'; reason: string }

/**
 * The last action, when the player asked to look at it.
 *
 * The shape lives in the domain layer, because the hunt asks the same
 * question on its own screen and the two cannot describe the same action
 * differently.
 */
export type { InspectedAction }

/** What the arena's run area can do. */
export type RunContextValue = {
  /** Where the run is. */
  phase: RunPhase
  /** Ask the server for a plan. */
  prepare: () => Promise<void>
  /** Approve a prepared plan and run it. */
  confirm: (prepared: PreparedPlan, by: string) => Promise<void>
  /** Put the run back to where it started. */
  reset: () => void
  /** Where the suggestions are. */
  suggestions: SuggestionPhase
  /** Ask what could be tried next. */
  askForSuggestions: () => Promise<void>
  /** Approve a suggestion and run it. */
  confirmSuggestion: (suggestion: PreparedSuggestion, by: string, reason: string) => Promise<void>
  /** Show the last action the browser took (M4-T2). */
  inspectPrevious: () => void
  /** The last action, when the player asked to look at it. */
  inspected?: InspectedAction
}

const RunContext = createContext<RunContextValue | null>(null)

/**
 * The provider the three run regions share.
 *
 * `children` are the server-rendered parts of the arena — the mission header,
 * the Web World, the rest of the page — and they are passed through
 * untouched. The client boundary is only around the state, not around the
 * page.
 */
export function RunProvider({
  missionId,
  children,
}: {
  missionId: string
  children: ReactNode
}) {
  const [phase, setPhase] = useState<RunPhase>({ kind: 'idle' })
  const [suggestions, setSuggestions] = useState<SuggestionPhase>({ kind: 'none' })
  const [inspected, setInspected] = useState<InspectedAction | undefined>(undefined)

  const prepare = useCallback(async (): Promise<void> => {
    setPhase({ kind: 'preparing' })
    setSuggestions({ kind: 'none' })

    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'prepare', missionId }),
      })
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string; prepared?: PreparedPlan }
        | null

      if (!response.ok || body?.ok !== true || body.prepared === undefined) {
        setPhase({
          kind: 'failed',
          reason: body?.reason ?? `the arena answered ${response.status}`,
        })
        return
      }

      setPhase({ kind: 'prepared', prepared: body.prepared })
    } catch {
      setPhase({ kind: 'failed', reason: 'the arena could not be reached' })
    }
  }, [missionId])

  const confirm = useCallback(async (prepared: PreparedPlan, by: string): Promise<void> => {
    setPhase({ kind: 'running', prepared })
    setSuggestions({ kind: 'none' })

    let outcome: RunSummary
    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', planId: prepared.id, by }),
      })
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string; run?: RunSummary }
        | null

      if (!response.ok || body?.ok !== true || body.run === undefined) {
        setPhase({
          kind: 'failed',
          prepared,
          reason: body?.reason ?? `the arena answered ${response.status}`,
        })
        return
      }

      outcome = body.run
    } catch {
      setPhase({ kind: 'failed', prepared, reason: 'the arena could not be reached' })
      return
    }

    setPhase({ kind: 'done', prepared, run: outcome })
  }, [])

  const askForSuggestions = useCallback(async (): Promise<void> => {
    if (phase.kind !== 'done') return

    const runId = (phase.followUp ?? phase.run).runId
    setSuggestions({ kind: 'asking' })

    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'suggest', runId }),
      })
      const body = (await response.json().catch(() => null)) as
        | {
            ok?: boolean
            reason?: string
            mode?: PlannerMode
            suggestions?: PreparedSuggestion[]
            refused?: RefusedSuggestion[]
            remainingActions?: number
          }
        | null

      if (!response.ok || body?.ok !== true) {
        setSuggestions({
          kind: 'failed',
          reason: body?.reason ?? `the arena answered ${response.status}`,
        })
        return
      }

      setSuggestions({
        kind: 'asked',
        mode: body.mode ?? 'scripted',
        suggestions: body.suggestions ?? [],
        refused: body.refused ?? [],
        remainingActions: body.remainingActions ?? 0,
      })
    } catch {
      setSuggestions({ kind: 'failed', reason: 'the arena could not be reached' })
    }
  }, [phase])

  const confirmSuggestion = useCallback(
    async (suggestion: PreparedSuggestion, by: string, reason: string): Promise<void> => {
      if (phase.kind !== 'done') return

      try {
        const response = await fetch('/api/runs', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'confirm-suggestion',
            suggestionId: suggestion.id,
            by,
            ...(reason.trim() === '' ? {} : { reason }),
          }),
        })
        const body = (await response.json().catch(() => null)) as
          | { ok?: boolean; reason?: string; run?: RunSummary }
          | null

        if (!response.ok || body?.ok !== true || body.run === undefined) {
          setPhase({
            kind: 'failed',
            prepared: phase.prepared,
            reason: body?.reason ?? `the arena answered ${response.status}`,
          })
          return
        }

        setPhase({ kind: 'done', prepared: phase.prepared, run: phase.run, followUp: body.run })
        setSuggestions({ kind: 'none' })
      } catch {
        setPhase({ kind: 'failed', prepared: phase.prepared, reason: 'the arena could not be reached' })
        return
      }
    },
    [phase],
  )

  const reset = useCallback((): void => {
    setPhase({ kind: 'idle' })
    setSuggestions({ kind: 'none' })
    setInspected(undefined)
  }, [])

  /**
   * Look at the last action the browser took.
   *
   * A real workflow, not a button that does nothing: it puts the last action
   * of the run — and what came back — where the player can read it.
   */
  const inspectPrevious = useCallback((): void => {
    if (phase.kind !== 'done') return

    const run = phase.followUp ?? phase.run
    const last = run.steps[run.steps.length - 1]
    if (last === undefined) {
      setInspected(undefined)
      return
    }

    setInspected({
      index: last.index + 1,
      action: last.action,
      ...(last.target === undefined ? {} : { target: last.target }),
      status: last.status,
      ...(last.reason === undefined ? {} : { reason: last.reason }),
    })
  }, [phase])

  const value = useMemo<RunContextValue>(
    () => ({
      phase,
      prepare,
      confirm,
      reset,
      suggestions,
      askForSuggestions,
      confirmSuggestion,
      inspectPrevious,
      ...(inspected === undefined ? {} : { inspected }),
    }),
    [
      phase,
      prepare,
      confirm,
      reset,
      suggestions,
      askForSuggestions,
      confirmSuggestion,
      inspectPrevious,
      inspected,
    ],
  )

  return <RunContext.Provider value={value}>{children}</RunContext.Provider>
}

/** The run's state, for the regions that show it. */
export function useRun(): RunContextValue {
  const value = useContext(RunContext)
  if (value === null) {
    throw new Error('useRun was called outside a RunProvider')
  }
  return value
}
