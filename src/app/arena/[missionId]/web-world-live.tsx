'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Has the frame really got the store's page?
 *
 * A frame that has fetched nothing yet still has a document: the initial
 * `about:blank`. That document is *complete*, and it fires a `load` event of
 * its own. Both signals therefore say "ready" while nothing has been asked of
 * the store — and a wait that ends on them ends before the thing it waits for
 * has happened.
 *
 * The document's own address is the honest signal: it is either the store's
 * page or it is nothing at all. A frame the browser will not let us read
 * (another origin) cannot be claimed either way, so it counts as "not yet".
 */
function showsTheStorePage(frame: HTMLIFrameElement | null): boolean {
  try {
    const doc = frame?.contentDocument
    if (!doc) return false
    if (doc.readyState !== 'complete') return false
    const href = doc.location?.href
    return typeof href === 'string' && href !== 'about:blank'
  } catch {
    return false
  }
}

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
 */
export function WebWorldLive({ src, waiting }: { src: string; waiting: ReactNode }) {
  const [answered, setAnswered] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    // The frame may have finished loading before this component hydrated — in
    // which case the `load` event has already been and nobody was listening
    // for it. The document's own state is then the honest answer to "has the
    // store answered?", and it is the same condition `load` reports.
    if (showsTheStorePage(frame.current)) setAnswered(true)
  }, [])

  return (
    <div className="relative">
      <iframe
        ref={frame}
        title="Demo store under test"
        src={src}
        className="h-[28rem] w-full bg-white"
        data-testid="web-world-frame"
        onLoad={() => {
          // `load` fires for the frame's first, empty document as well; only the
          // store's own page ends the wait.
          if (showsTheStorePage(frame.current)) setAnswered(true)
        }}
      />
      {answered ? null : <div className="pointer-events-none absolute inset-0">{waiting}</div>}
    </div>
  )
}
