'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { agentNameOf, type AgentRole } from '@/domain/arena/agent-role'
import type { RoomCopy } from '@/domain/arena/room-copy'
import { useRun, type RunPhase } from './run-context'

/**
 * The AI Squad's fold (GAME.md §8 item I).
 *
 * ## Why the squad folds
 *
 * The PM's answer to *"order the screens by what the player wants right now"*
 * is: the **next move** on top, then **what you are doing** (the commands),
 * then the **web world**, then the **evidence**, and the **AI squad last, and
 * folded**. The squad is the only one of those five that is *about* the arena
 * rather than *for* the player — four cards of agent states are worth reading
 * and worth keeping, but they must not push the world and the evidence off
 * the screen.
 *
 * ## What folding does, and what it does not do
 *
 * Folding **hides the four cards** and leaves **one honest line** — what the
 * squad is doing right now — so a folded region is not a hole in the page.
 * Nothing is lost: the cards come back with one click.
 *
 * ## Why the fold starts open
 *
 * The four agent cards are what the arena's own tests look at (`agent-planner`,
 * `agent-explorer`, …). A region that starts hidden makes those assertions
 * fail for a reason that has nothing to do with the run, and a card that is
 * gone when the player arrives is a card the player has to go looking for.
 *
 * So the fold starts **open**, and the player's choice is **remembered** in
 * the browser: fold it once and it stays folded — here, and on the next
 * mission. The state is the browser's, and only the two pure functions
 * below — what the browser remembers, and what the folded region says — are
 * worth a test on their own.
 */

/** Where the browser remembers the player's choice. */
export const SQUAD_FOLD_KEY = 'bot-boss-arena:squad-folded'

/** What the browser remembers, and what it means. */
export function foldFromStored(stored: string | null): boolean {
  return stored === 'folded'
}

/** What the browser is told to remember. */
export function foldToStored(folded: boolean): string {
  return folded ? 'folded' : 'expanded'
}

/**
 * The fold, as an **external store** the browser holds.
 *
 * The state is the browser's memory, so the component reads it the way React
 * reads any external system (`useSyncExternalStore`) rather than copying it
 * into a `useState` on the way in — a copy would be a second answer, and the
 * page would have to write both.
 *
 * `remembered` is the session's copy of the memory: it is what makes the fold
 * work even in a browser that refuses to write to `localStorage` (a private
 * window, say), and it is dropped whenever another tab says the memory moved.
 */
let remembered: boolean | undefined

/** The event this page fires when it writes the memory itself. */
const FOLD_EVENT = 'bot-boss-arena:squad-fold-changed'

/** Read the browser's memory. */
function readFold(): boolean {
  if (remembered !== undefined) return remembered
  try {
    remembered = foldFromStored(window.localStorage.getItem(SQUAD_FOLD_KEY))
  } catch {
    // A browser that will not say is a browser that gets the default.
    remembered = false
  }
  return remembered
}

/** The server's answer: there is no memory on the server, so the fold is open. */
function serverFold(): boolean {
  return false
}

/** Watch the memory: this page's own writes, and another tab's. */
function subscribe(onChange: () => void): () => void {
  const onStorage = () => {
    remembered = undefined
    onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(FOLD_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(FOLD_EVENT, onChange)
  }
}

/** Write the memory, and say so. */
function writeFold(folded: boolean): void {
  remembered = folded
  try {
    window.localStorage.setItem(SQUAD_FOLD_KEY, foldToStored(folded))
  } catch {
    // The fold still works for this visit; it just will not be remembered.
  }
  window.dispatchEvent(new Event(FOLD_EVENT))
}

/**
 * What the folded region says about itself.
 *
 * It is a function of the run's own phase and of nothing else, so the line
 * under the fold cannot disagree with the cards it hides: the same run says
 * the same thing whether the squad is open or folded.
 */
export function squadFoldSummary(phase: {
  kind: RunPhase['kind']
  agent?: AgentRole
  reason?: RoomCopy
}): { en: string; th: string } {
  switch (phase.kind) {
    case 'idle':
      return {
        en: 'Nothing has run yet — the four roles are waiting.',
        th: 'ยังไม่มีรอบ — ทั้งสี่บทบาทกำลังรออยู่',
      }
    case 'preparing':
      return {
        en: 'The planner is writing the plan.',
        th: 'ผู้วางแผนกำลังเขียนแผน',
      }
    case 'prepared':
      return {
        en: 'A plan is waiting for your approval.',
        th: 'มีแผนหนึ่งรอการยืนยันจากคุณ',
      }
    case 'running':
      return {
        en: `The ${agentNameOf(phase.agent)} is working right now.`,
        th: `${agentNameOf(phase.agent)} กำลังทำงานอยู่ตอนนี้`,
      }
    case 'done':
      return {
        en: 'The last run is over.',
        th: 'รอบครั้งสุดท้ายจบแล้ว',
      }
    case 'failed':
      return {
        en:
          phase.reason === undefined
            ? 'The last run was refused, so nothing ran.'
            : `The last run was refused: ${phase.reason.en}`,
        th:
          phase.reason === undefined
            ? 'รอบครั้งสุดท้ายถูกปฏิเสธ จึงไม่มีอะไรได้รัน'
            : `รอบครั้งสุดท้ายถูกปฏิเสธ: ${phase.reason.th}`,
      }
  }
}

/**
 * The squad's region, with a fold.
 *
 * The four cards are the children, so the fold hides exactly them and nothing
 * else — and the page keeps its own section around it.
 */
export function SquadFold({ children }: { children: ReactNode }) {
  const { phase } = useRun()
  const folded = useSyncExternalStore(subscribe, readFold, serverFold)

  const toggle = () => {
    writeFold(!folded)
  }

  const summary = squadFoldSummary({
    kind: phase.kind,
    ...(phase.kind === 'running' ? { agent: phase.agent } : {}),
    ...(phase.kind === 'failed' ? { reason: phase.reason } : {}),
  })

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theSquad" className="text-sm font-semibold" />
        </h2>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!folded}
          aria-controls="squad-fold-body"
          data-testid="squad-fold-toggle"
          className="rounded-lg border border-arena-border px-3 py-1.5 text-xs font-semibold text-arena-body hover:border-arena-border-strong"
        >
          {/* **One word for the two states** ✅ ✅ ⇒ ⇒ and the room's own ✅ ✅
              ⇒ ⇒ and the page asks for it ✅ ✅ ⇒ ⇒ ⇒. */}
          <RoomCopyText
            name={folded ? 'showTheSquad' : 'foldTheSquad'}
            className="text-xs font-semibold text-arena-body"
          />
        </button>
      </div>

      {folded ? (
        <p className="mt-2" data-testid="squad-fold-summary">
          <Bilingual
            en={summary.en}
            th={summary.th}
            className="max-w-sm text-xs text-arena-mute"
          />
        </p>
      ) : null}

      <div id="squad-fold-body" hidden={folded} data-testid="squad-fold-body">
        {children}
      </div>
    </div>
  )
}
