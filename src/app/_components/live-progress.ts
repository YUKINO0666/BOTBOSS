'use client'

import { useEffect, useState } from 'react'

import type {
  EvidenceAction,
  EvidenceConsoleLine,
  LiveProgress,
} from '@/domain/arena/evidence-view'
import type { PreparedCheck, PreparedStep } from '@/domain/plans/plan-view'

/**
 * What the run is doing, as the browser watches it (M4-T3).
 *
 * The run publishes each action as it happens; this hook asks the arena for
 * that publication while the run is going, and stops asking when it is over.
 *
 * ## Why a poll and not a socket
 *
 * The arena is a local, single-process application and the run takes seconds.
 * A poll every few hundred milliseconds is simple, costs nothing, and cannot
 * leave a page hanging on a connection that the server has already closed.
 * The route answers **404** when the run is over, so the panel knows to stop
 * rather than show a stale picture of a run that has finished.
 *
 * ## Nothing here invents anything
 *
 * The panel shows what the route answered. If the route is unreachable, the
 * panel says the run's state is **unknown** — it does not fall back to the
 * last thing it saw and call that current.
 */

/** How often the panel asks. */
const POLL_MS = 400

/**
 * Which run the panel is watching.
 *
 * Three kinds, because there are **three doors**: the mission's, the hunt's and
 * the level's (M9-T10). The level's door is a screen of its own — a level is
 * not a mission and not a hunt, and a panel that watched the wrong one would
 * show another run's actions.
 */
export type ProgressKind = 'mission' | 'campaign' | 'level'

/** What the progress route answers when a run is in flight. */
export type ProgressPayload = {
  ok: true
  runId: string
  missionId: string
  startedAt: number
  phase: 'running'
  steps: PreparedStep[]
  checks: PreparedCheck[]
  /**
   * How many actions the run is allowed.
   *
   * Optional because the arena must not draw a gauge from a number it has
   * not been given: a payload without it leaves the fuel gauge blank, which
   * is true, rather than a full bar over a run nobody measured.
   */
  maxActions?: number
  actions: EvidenceAction[]
  console: EvidenceConsoleLine[]
  screenshot?: string
}

/**
 * Watch a run while it happens.
 *
 * `kind` and `id` are separate arguments on purpose: an object would be a
 * new value on every render, and the effect that polls would start again
 * every render.
 */
export function useLiveProgress(
  kind: ProgressKind | undefined,
  id: string | undefined,
  active: boolean,
): LiveProgress | undefined {
  const [live, setLive] = useState<LiveProgress | undefined>(undefined)

  useEffect(() => {
    if (!active || kind === undefined || id === undefined) return

    let stopped = false
    const query =
      kind === 'mission'
        ? `mission=${encodeURIComponent(id)}`
        : kind === 'campaign'
          ? `campaign=${encodeURIComponent(id)}`
          : `level=${encodeURIComponent(id)}`

    const poll = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/runs/progress?${query}`, { cache: 'no-store' })
        if (stopped) return

        // A 404 means the run is over. The panel stops asking rather than
        // showing an empty history and calling it "nothing happened".
        if (!response.ok) {
          setLive(undefined)
          return
        }

        const body = (await response.json().catch(() => null)) as ProgressPayload | null
        if (stopped) return
        if (body?.ok !== true) {
          setLive(undefined)
          return
        }

        setLive({
          runId: body.runId,
          actions: body.actions ?? [],
          console: body.console ?? [],
          ...(body.screenshot === undefined ? {} : { screenshot: body.screenshot }),
          ...(body.maxActions === undefined ? {} : { maxActions: body.maxActions }),
        })
      } catch {
        if (!stopped) setLive(undefined)
      }
    }

    void poll()
    const timer = setInterval(() => {
      void poll()
    }, POLL_MS)

    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [kind, id, active])

  // When the run is over the panel shows nothing from the live poll — the
  // run's own summary takes over.
  return active ? live : undefined
}
