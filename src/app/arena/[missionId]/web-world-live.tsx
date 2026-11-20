'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import { frameVerdict, WEB_WORLD_FRAME, type FrameObservation } from '@/domain/missions/web-world'

/**
 * What the browser could read about the frame's document.
 *
 * Reading the frame is the browser's job and only the browser's: the server
 * cannot see into the frame, so it cannot know what the frame holds. The rule
 * about what that means lives in the domain — `frameVerdict` — so it can be
 * held by a unit test without racing a page load.
 */
function observe(frame: HTMLIFrameElement | null): FrameObservation | null {
  try {
    const doc = frame?.contentDocument
    if (!doc) return null
    return { readyState: doc.readyState, href: doc.location.href }
  } catch {
    // A frame on another origin: the browser will not let the page read it, so
    // there is nothing to claim either way.
    return null
  }
}

/**
 * What the browser knows about the frame's document.
 *
 * - `undecided` — the browser has not looked yet. The server drew the waiting
 *   state, but the server cannot see into the frame: only the browser can.
 * - `waiting` — the browser looked, and the store's page has not arrived.
 * - `answered` — the frame has the store's page on screen.
 */
type FrameDecision = 'undecided' | 'waiting' | 'answered'

/**
 * The Web World's frame, and the wait that goes with it.
 *
 * ## Why the wait belongs to the browser and not to the server
 *
 * The pending state used to be the server's Suspense fallback, so it lasted
 * exactly as long as the server's probe: the moment the probe came back,
 * React swapped the fallback for the frame. That swap is a DOM mutation React
 * defers to an animation frame, and the arena's stylesheet is
 * render-blocking — so on a slow connection the browser fires *no* animation
 * frame until the whole document has arrived. The route boundary's swap and
 * the Web World's swap were then both queued, and both applied in the same
 * frame: the pending markup was inserted and removed inside one task, so it
 * was never painted and never seen. The state existed and no one could see it.
 *
 * The honest shape of the wait is the browser's: the arena says "checking"
 * while the browser is still fetching the store's page, and stops saying it
 * when the store's page is really on screen. That is the frame's `load`
 * event, and it is what the sentence has always said — *"No frame is drawn
 * until it does."* A state that outlives the check it names is a lie; a state
 * that ends before the thing it waits for has arrived is the same lie the
 * other way round.
 *
 * ## Why the frame is in the document the whole time
 *
 * The browser starts fetching the store's page as soon as it parses the
 * frame, so the frame is here from the start and the pending state covers it
 * until the store has answered. The cover takes no pointer events: the store
 * may be mid-load, and a click meant for it should reach it rather than a
 * label lying on top of it.
 *
 * ## Why the decision is published
 *
 * The waiting state is drawn by the **server** as well as by the browser — the
 * server renders it because it does not yet know what the frame holds — so
 * "the waiting state is in the document" is true before the browser has
 * looked at anything, and a check that only looks for that markup is racing
 * the browser's decision rather than observing it.
 *
 * So the decision itself is published, on the frame, as
 * `data-web-world-state`: `undecided` before the browser looks, then
 * `waiting` or `answered`. It says what the browser knows, which is the only
 * thing that can end the wait. It is an attribute on the real element, not a
 * test-only hook: the Web World region already publishes its state this way
 * (`data-reason` on the offline state), and the state a reader can inspect is
 * a state a reader can trust.
 */
export function WebWorldLive({ src, waiting }: { src: string; waiting: ReactNode }) {
  // The first render must match the server's, so the decision starts
  // undecided on both sides; the browser's own look is what decides it.
  const [decision, setDecision] = useState<FrameDecision>('undecided')
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    // The frame may have finished loading before this component hydrated — in
    // which case the `load` event has already been and nobody was listening
    // for it. The document's own state is then the honest answer to "has the
    // store answered?", and it is the same condition `load` reports.
    setDecision(frameVerdict(observe(frame.current)))
  }, [])

  return (
    <div className="relative">
      {/*
        The frame holds the target's own pages, in the target's own colours —
        they must not be restyled to fit the game, because the player
        reproduces the defect by hand (D-023 rule 3).

        The chrome around the frame is the arena's, and it says what the frame
        is. A white page dropped straight into a dark game read as a hole in
        the game rather than as a screen in it (GAME.md §7.7), and the player's
        eye went to the one part of the screen that is not the game. A bar, a
        bezel and the arena's own colours make the white page read as the
        target's screen instead.
      */}
      <div
        data-testid="web-world-screen"
        className="overflow-hidden rounded-md border border-arena-border bg-arena-inset"
      >
        <div className="flex items-baseline justify-between gap-3 border-b border-arena-border px-3 py-1.5">
          <span className="text-xs font-semibold text-slate-300">{WEB_WORLD_FRAME.labelEn}</span>
          <span className="text-xs text-slate-400" lang="th">
            {WEB_WORLD_FRAME.labelTh}
          </span>
        </div>
        <iframe
          ref={frame}
          title="Demo store under test"
          src={src}
          className="h-[28rem] w-full bg-arena-inset"
          data-testid="web-world-frame"
          data-web-world-state={decision}
          onLoad={() => {
            // `load` fires for the frame's first, empty document as well; only the
            // store's own page ends the wait.
            if (frameVerdict(observe(frame.current)) === 'answered') setDecision('answered')
          }}
        />
      </div>
      {decision === 'answered' ? null : (
        <div className="pointer-events-none absolute inset-0">{waiting}</div>
      )}
    </div>
  )
}
