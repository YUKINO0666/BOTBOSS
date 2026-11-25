'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

import { useLiveProgress } from '@/app/_components/live-progress'
import type { InspectedAction, LiveProgress } from '@/domain/arena/evidence-view'
import type { AgentRole } from '@/domain/arena/agent-role'
import type { PreparedSuggestion, RefusedSuggestion } from '@/domain/exploration/suggestion-view'
import type { PlannerMode } from '@/domain/plans/plan'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'
import type { RoomCopy } from '@/domain/arena/room-copy'
import { ARENA_UNREACHABLE, reasonOf } from '@/domain/arena/failure-reason'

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
  /** An agent's run is happening. */
  | {
      kind: 'running'
      prepared: PreparedPlan
      /** Which agent is working right now (M7). */
      agent: AgentRole
      /** The runs that have already finished, oldest first. */
      team: readonly TeamRun[]
    }
  /** The run is over, and what it found is known. */
  | { kind: 'done'; prepared: PreparedPlan; team: readonly TeamRun[] }
  /**
   * Something was refused, and it is said in words ✅ ✅ — **in both
   * languages** ✅ ✅, because the card quotes it ✅ ✅ and the error line ✅ ✅
   * draws it ✅ ✅ ✅ ✅.
   */
  | { kind: 'failed'; prepared?: PreparedPlan; reason: RoomCopy }

/**
 * One run of the team, and the agent that made it (M7).
 *
 * The team's runs are **separate** — separate browser contexts, separate
 * evidence, separate budgets — so the panel shows each one on its own card
 * and the second never overwrites the first (D-061).
 */
export type TeamRun = {
  /** Which agent made it. */
  agent: AgentRole
  /** The run, as the arena shows it. */
  run: RunSummary
}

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
  /** Something was refused, and it is said in words ✅ ✅ — in both languages ✅ ✅. */
  | { kind: 'failed'; reason: RoomCopy }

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
  /**
   * Ask the server for the plan a **click in the shop** becomes (D-152).
   *
   * The click names the page and the element ✅ ✅; the server builds the plan
   * ✅ ✅ and shows it the way it shows every plan ✅ ✅ — and nothing runs
   * until the person confirms it ✅ ✅ (D-035 ✅ ✅).
   */
  prepareClick: (click: { path: string; selector: string }) => Promise<void>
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
  /**
   * What the run is publishing right now, while it is running.
   *
   * The **one** place the arena watches the run: the status strip's fuel gauge
   * and the evidence panel both read this, so the number under the gauge and
   * the history beside it are the same run's numbers and not two polls that
   * happened to agree.
   */
  live?: LiveProgress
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

  // The one watch on the run. It asks only while the run is happening, and it
  // stops when the run is over — the route answers 404 then, and the panel
  // stops asking rather than showing a stale picture of a finished run.
  const live = useLiveProgress('mission', missionId, phase.kind === 'running')

  /**
   * Ask the server for a plan, and show it.
   *
   * **One request, two subjects** ✅ ✅ — the mission's own plan ✅ ✅, and the
   * plan a **click in the shop** becomes ✅ ✅ (D-152 ✅ ✅). The click is the
   * plan's subject ✅ ✅, so the request carries the click ✅ ✅ and the server
   * builds the plan ✅ ✅ — the browser never carries a plan of its own making
   * ✅ ✅ (D-044 ✅ ✅).
   */
  const askForPlan = useCallback(
    async (what: { click?: { path: string; selector: string } }): Promise<void> => {
      setPhase({ kind: 'preparing' })
      setSuggestions({ kind: 'none' })

      try {
        const response = await fetch('/api/runs', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'prepare',
            missionId,
            ...(what.click === undefined ? {} : { click: what.click }),
          }),
        })
        const body = (await response.json().catch(() => null)) as
          | { ok?: boolean; reason?: string; reasonTh?: string; prepared?: PreparedPlan }
          | null

        if (!response.ok || body?.ok !== true || body.prepared === undefined) {
          setPhase({
            kind: 'failed',
            reason: reasonOf(body?.reason, body?.reasonTh, response.status),
          })
          return
        }

        setPhase({ kind: 'prepared', prepared: body.prepared })
      } catch {
        setPhase({ kind: 'failed', reason: ARENA_UNREACHABLE })
      }
    },
    [missionId],
  )

  const prepare = useCallback(async (): Promise<void> => {
    await askForPlan({})
  }, [askForPlan])

  /**
   * The plan a **click in the shop** becomes (D-152).
   */
  const prepareClick = useCallback(
    async (click: { path: string; selector: string }): Promise<void> => {
      await askForPlan({ click })
    },
    [askForPlan],
  )

  const confirm = useCallback(async (prepared: PreparedPlan, by: string): Promise<void> => {
    // The **Explorer** is the first agent (D-061): the team starts with the
    // run that walks the journey and finds the seams.
    setPhase({ kind: 'running', prepared, agent: 'explorer', team: [] })
    setSuggestions({ kind: 'none' })

    let outcome: RunSummary
    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', planId: prepared.id, by }),
      })
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string; reasonTh?: string; run?: RunSummary }
        | null

      if (!response.ok || body?.ok !== true || body.run === undefined) {
        setPhase({
          kind: 'failed',
          prepared,
          reason: reasonOf(body?.reason, body?.reasonTh, response.status),
        })
        return
      }

      outcome = body.run
    } catch {
      setPhase({ kind: 'failed', prepared, reason: ARENA_UNREACHABLE })
      return
    }

    // The server says which agent made the run; the panel must not guess.
    const agent = outcome.agentRole ?? 'explorer'
    setPhase({ kind: 'done', prepared, team: [{ agent, run: outcome }] })
  }, [])

  const askForSuggestions = useCallback(async (): Promise<void> => {
    if (phase.kind !== 'done') return

    // The suggestions follow the **latest** run — the one that just finished.
    const latest = phase.team[phase.team.length - 1]
    if (latest === undefined) return
    const runId = latest.run.runId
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
            reasonTh?: string
            mode?: PlannerMode
            suggestions?: PreparedSuggestion[]
            refused?: RefusedSuggestion[]
            remainingActions?: number
          }
        | null

      if (!response.ok || body?.ok !== true) {
        setSuggestions({
          kind: 'failed',
          reason: reasonOf(body?.reason, body?.reasonTh, response.status),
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
      setSuggestions({ kind: 'failed', reason: ARENA_UNREACHABLE })
    }
  }, [phase])

  const confirmSuggestion = useCallback(
    async (suggestion: PreparedSuggestion, by: string, reason: string): Promise<void> => {
      if (phase.kind !== 'done') return

      // The second agent works **after** the first, and the panel shows it
      // working: the team's runs are one after the other, and the run that
      // finished stays on its own card (D-061).
      //
      // Which agent this is, the suggestion says — the role that proposed it
      // is the agent that runs it — and the server has the last word, because
      // the server is what runs it.
      const agent = suggestion.origin
      const team = phase.team
      setPhase({ kind: 'running', prepared: phase.prepared, agent, team })
      setSuggestions({ kind: 'none' })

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
          | { ok?: boolean; reason?: string; reasonTh?: string; run?: RunSummary }
          | null

        if (!response.ok || body?.ok !== true || body.run === undefined) {
          setPhase({
            kind: 'failed',
            prepared: phase.prepared,
            reason: reasonOf(body?.reason, body?.reasonTh, response.status),
          })
          return
        }

        setPhase({
          kind: 'done',
          prepared: phase.prepared,
          team: [...team, { agent: body.run.agentRole ?? agent, run: body.run }],
        })
      } catch {
        setPhase({ kind: 'failed', prepared: phase.prepared, reason: ARENA_UNREACHABLE })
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

    // The **latest** run — the one that just finished.
    const latest = phase.team[phase.team.length - 1]
    if (latest === undefined) return
    const run = latest.run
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
      prepareClick,
      confirm,
      reset,
      suggestions,
      askForSuggestions,
      confirmSuggestion,
      inspectPrevious,
      ...(inspected === undefined ? {} : { inspected }),
      ...(live === undefined ? {} : { live }),
    }),
    [
      phase,
      prepare,
      prepareClick,
      confirm,
      reset,
      suggestions,
      askForSuggestions,
      confirmSuggestion,
      inspectPrevious,
      inspected,
      live,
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

/**
 * The team's **latest** run, when there is one.
 *
 * The latest is the run the panel talks about: the one that just finished is
 * the one the reader is looking at. The team's other runs keep their own
 * cards, and the panel shows them there.
 */
export function lastOf(team: readonly TeamRun[]): TeamRun | undefined {
  return team[team.length - 1]
}
