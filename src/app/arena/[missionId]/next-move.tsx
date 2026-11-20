'use client'

import { NextMoveCard } from '@/app/_components/next-move-card'
import { nextMoveForMission } from '@/domain/arena/next-move'
import { lastOf, useRun } from './run-context'

/**
 * The mission door's **next move** — the card in the slot the page leaves
 * for it (GAME.md §8 items A and I).
 *
 * ## What it is
 *
 * **One card, at the top of the screen** ✅ ✅ — the thing the player wants
 * to know before anything else ✅ ✅: *"what do I do now?"* ✅ ✅.
 *
 * ## The words are not here
 *
 * **Every sentence comes from `src/domain/arena/next-move.ts`** ✅ ✅ — which
 * is **pure** ✅ ✅, so the card cannot say something the run does not know ✅
 * ✅. **This file writes no sentence of its own** ✅ ✅ ✅ — a sentence in a
 * JSX file cannot be proved ✅ (rule 9) ✅ ✅.
 *
 * ## What it reads
 *
 * The **run's own state** ✅ ✅ — the same context the commands and the
 * evidence panel read ✅ ✅ — so the card and the panels below it cannot
 * disagree about what the run is doing ✅ ✅ ✅.
 */
export function MissionNextMove({ nextRaidHref }: { nextRaidHref?: string }) {
  const { phase, live } = useRun()

  const reportHref = phase.kind === 'done' ? `/runs/${lastOf(phase.team)?.run.runId ?? ''}` : undefined

  const move = nextMoveForMission({
    phase: phase.kind,
    step:
      live === undefined
        ? undefined
        : { current: live.actions.length, total: live.maxActions ?? live.actions.length },
    ...(reportHref === undefined ? {} : { reportHref }),
    ...(nextRaidHref === undefined ? {} : { nextRaidHref }),
  })

  return <NextMoveCard move={move} />
}
