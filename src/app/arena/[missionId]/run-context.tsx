'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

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
  | { kind: 'done'; prepared: PreparedPlan; run: RunSummary }
  /** Something was refused, and it is said in words. */
  | { kind: 'failed'; prepared?: PreparedPlan; reason: string }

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

  const prepare = useCallback(async (): Promise<void> => {
    setPhase({ kind: 'preparing' })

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

  const reset = useCallback((): void => {
    setPhase({ kind: 'idle' })
  }, [])

  const value = useMemo<RunContextValue>(
    () => ({ phase, prepare, confirm, reset }),
    [phase, prepare, confirm, reset],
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
