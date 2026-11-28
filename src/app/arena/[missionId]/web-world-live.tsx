'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { selectorFrom, type ElementPart } from '@/domain/arena/click-plan'
import { frameVerdict, WEB_WORLD_FRAME, type FrameObservation } from '@/domain/missions/web-world'

import { useRun } from './run-context'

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
 * A click the player made **in the shop**.
 *
 * The shop is the target under test, and a click in it used to do nothing
 * (GAME.md §7.7). The PM's answer (D-152): the click becomes a **proposal** —
 * the arena shows what it would do, and the person confirms it as they
 * confirm any other plan (D-035).
 *
 * **The three things the browser knows** ✅ ✅ and the server does not ✅ ✅:
 * the page the click was on ✅ ✅, the element that was clicked ✅ ✅, and the
 * shop's own words for it ✅ ✅. The **selector** ✅ ✅ is what the runner will
 * look for ✅ ✅ — and it is built from the element's **own** attributes ✅ ✅
 * (`id`, `name` and `value` ✅ ✅) before its place in the page ✅ ✅, because
 * the arena serves the shop under its own prefix ✅ ✅ (D-071 §4 ✅) and the
 * proxy rewrites the shop's **links** ✅ ✅ — so a selector that named a link
 * would match the frame and not the shop ✅ ✅ ✅.
 */
type ShopClick = {
  /** The page the click was on, as the browser saw it. */
  path: string
  /** The selector of the element that was clicked. */
  selector: string
  /** What the player clicked, in the shop's own words. */
  label: string
}

/** How long a shop's own words may be in the card. */
const LABEL_LIMIT = 80

/**
 * The elements on the way to the one that was clicked.
 *
 * **The browser describes them** ✅ ✅ and the domain **builds the selector**
 * ✅ ✅ — so the rule that names an element is pure ✅ ✅ and can be checked
 * without a browser ✅ ✅.
 *
 * The walk stops at the body ✅ ✅, because a path that walks the whole
 * document is a path no reader can check ✅ ✅.
 */
function partsOf(element: Element): ElementPart[] {
  const parts: ElementPart[] = []
  let current: Element | null = element

  while (current !== null && current.tagName !== 'BODY' && parts.length < 6) {
    const parent: Element | null = current.parentElement
    const sameTag: Element[] =
      parent === null
        ? []
        : [...parent.children].filter((child) => child.tagName === current?.tagName)
    const id = current.getAttribute('id')
    const name = current.getAttribute('name')
    const value = current.getAttribute('value')

    parts.unshift({
      tag: current.tagName.toLowerCase(),
      ...(id === null ? {} : { id }),
      ...(name === null ? {} : { name }),
      ...(value === null ? {} : { value }),
      ...(sameTag.length > 1 ? { index: sameTag.indexOf(current) + 1, sameTag: sameTag.length } : {}),
    })

    current = parent
  }

  return parts
}

/** What the player clicked, in the shop's own words. */
function labelOf(element: Element): string {
  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (text !== '') return text.length > LABEL_LIMIT ? `${text.slice(0, LABEL_LIMIT - 1)}…` : text

  // **A field says what it is by the label the shop wrote for it** ✅ ✅ — the
  // shop's own words ✅ ✅, and the frame's document is a different realm ✅ ✅,
  // so the check is by **shape** ✅ ✅ and not by `instanceof` ✅ ✅.
  const labels = (element as { labels?: NodeListOf<HTMLLabelElement> | null }).labels
  if (labels !== undefined && labels !== null && labels.length > 0) {
    const said = (labels[0]?.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (said !== '') return said.length > LABEL_LIMIT ? `${said.slice(0, LABEL_LIMIT - 1)}…` : said
  }

  // **An element that has no words of its own** ✅ ✅ — a picture ✅ ✅ — says
  // what it is by the words the shop gave it ✅ ✅.
  for (const attribute of ['aria-label', 'alt', 'title', 'placeholder', 'name']) {
    const said = element.getAttribute(attribute)
    if (said !== null && said.trim() !== '') {
      return said.length > LABEL_LIMIT ? `${said.slice(0, LABEL_LIMIT - 1)}…` : said
    }
  }
  return element.tagName.toLowerCase()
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
  // **The frame's document changes** when the shop navigates ✅ ✅ — and the
  // listener has to be on the **new** document ✅ ✅, so the version is
  // counted ✅ ✅ and the effect follows it ✅ ✅.
  const [version, setVersion] = useState(0)
  const [clicked, setClicked] = useState<ShopClick | undefined>(undefined)
  const frame = useRef<HTMLIFrameElement>(null)
  const { prepareClick, phase } = useRun()

  useEffect(() => {
    // The frame may have finished loading before this component hydrated — in
    // which case the `load` event has already been and nobody was listening
    // for it. The document's own state is then the honest answer to "has the
    // store answered?", and it is the same condition `load` reports.
    setDecision(frameVerdict(observe(frame.current)))
  }, [])

  /**
   * **The click the player made in the shop** ✅ ✅.
   *
   * The shop is served from the arena's own origin ✅ ✅ (D-071 §4 ✅), so the
   * page may read the frame's document ✅ ✅ and know what was clicked ✅ ✅ —
   * the server cannot ✅ ✅, and does not need to ✅ ✅.
   */
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (doc === undefined || doc === null) return

    const onClick = (event: MouseEvent): void => {
      const target = event.target as Element | null
      // **The frame is another realm** ✅ ✅ — its `Element` is not this
      // page's `Element` ✅ ✅, so `instanceof` would say **false** for every
      // element in it ✅ ⚠️ ✅. The check is by **shape** ✅ ✅ instead ✅ ✅.
      if (target === null || typeof target.tagName !== 'string') return
      setClicked({
        path: doc.location.pathname,
        selector: selectorFrom(partsOf(target)),
        label: labelOf(target),
      })
    }

    doc.addEventListener('click', onClick)
    return () => {
      doc.removeEventListener('click', onClick)
    }
  }, [version])

  const look = useCallback((): void => {
    if (clicked === undefined) return
    void prepareClick({ path: clicked.path, selector: clicked.selector })
  }, [clicked, prepareClick])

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
          {/* **The bar says what the frame is, in one language** ✅ ✅ ⇒ ⇒
              and the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅)
              ⇒ ⇒ ⇒ — so the two halves are a **pair** ✅ ✅ ⇒ ⇒ ⇒ and the
              room's CSS hides the half the reader is not reading ✅ ✅ ⇒ ⇒ ⇒
              ⇒ ⇒ ⇒ and a Thai reader is not left with an English label ✅ ✅
              ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒. */}
          <Bilingual
            en={WEB_WORLD_FRAME.labelEn}
            th={WEB_WORLD_FRAME.labelTh}
            className="text-xs font-semibold text-arena-body"
          />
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
            setVersion((count) => count + 1)
            if (frameVerdict(observe(frame.current)) === 'answered') setDecision('answered')
          }}
        />
      </div>
      {decision === 'answered' ? null : (
        <div className="pointer-events-none absolute inset-0">{waiting}</div>
      )}
      {/*
        **The click becomes a proposal** (D-152, GAME.md §7.7). The card says
        what the player clicked ✅ ✅ — in the shop's own words ✅ ✅ — and offers
        to make a plan of it ✅ ✅. **Nothing runs from the card** ✅ ✅: the
        plan is shown and confirmed like any other plan ✅ ✅ (D-035 ✅ ✅).
      */}
      {clicked === undefined ? null : (
        <div
          data-testid="web-world-click"
          className="mt-3 rounded-md border border-arena-border bg-arena-inset p-3"
        >
          <p className="text-xs font-semibold text-arena-strong">
            You clicked <span className="text-arena-ink">{clicked.label}</span>
          </p>
          <Bilingual
            en="The arena can make a plan that looks at it. Nothing runs until you approve the plan."
            th="สนามสามารถทำแผนเพื่อไปดูสิ่งนั้นได้ จะยังไม่มีอะไรรันจนกว่าคุณจะอนุมัติแผน"
            className="mt-1 max-w-md text-xs text-arena-mute"
            wrapClassName="mt-1"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={look}
              disabled={phase.kind === 'preparing' || phase.kind === 'running'}
              className="rounded-lg border border-arena-border px-3 py-1.5 text-xs text-arena-strong disabled:opacity-50"
              data-testid="web-world-click-look"
            >
              Make a plan for this
            </button>
            <button
              type="button"
              onClick={() => setClicked(undefined)}
              className="rounded-lg border border-arena-border px-3 py-1.5 text-xs text-arena-mute"
              data-testid="web-world-click-dismiss"
            >
              Never mind
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
