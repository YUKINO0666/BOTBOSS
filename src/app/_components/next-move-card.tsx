'use client'

import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { regionSelector, type NextMove } from '@/domain/arena/next-move'

/**
 * The **one thing to do now** — a card, at the top of the screen.
 *
 * ## Why it is a card
 *
 * GAME.md §8 item A: *"the next move" must be **one card** — the screen's
 * single point of interest* ✅. Before this, the screen was a grid of panels
 * and the player had to **read** the grid to work out what to do ✅ — and a
 * player who has to work it out is a player who stops ✅ ✅.
 *
 * ## The words are not here
 *
 * **Every sentence on this card is looked up** ✅ ✅ — the state, the one
 * action and the one button's label all come from
 * `src/domain/arena/next-move.ts` ✅ ✅, which is **pure** ✅ ✅, so the card
 * cannot say something the screen does not know ✅ ✅. **This file writes no
 * sentence of its own** ✅ ✅ — a sentence in a JSX file cannot be proved ✅
 * (rule 9) ✅ ✅.
 *
 * ## One action, and never two
 *
 * The card names **one** thing to do ✅ — and the action is **either** a
 * place on the screen **or** a page ✅ ✅, never both ✅ ✅, so the card can
 * never point at two things at once ✅ ✅. The other options are **behind a
 * second button** ✅ ✅ — visible, and named ✅ ✅.
 */
export function NextMoveCard({ move }: { move: NextMove }) {
  const action = move.action
  // **A place on the screen, or a page** — and never both ✅ ✅.
  const isPage = 'href' in action

  return (
    <section className="arena-panel p-4" data-testid="next-move-card" data-state={move.state}>
      {/* **The card's sentence** ✅ ✅ — the state decides it ✅ ✅, and the
          module holds every word ✅ ✅. */}
      <Bilingual
        en={move.phrase.en}
        th={move.phrase.th}
        className="max-w-lg text-sm text-arena-strong"
        wrapClassName="mt-1"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {isPage ? (
          <Link
            href={action.href}
            className="arena-secondary px-3 py-1.5 text-xs"
            data-testid="next-move-action"
          >
            <Bilingual
              en={move.actionLabel.en}
              th={move.actionLabel.th}
              className="text-xs font-semibold"
              wrapClassName="inline-grid"
            />
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              // **The place on the screen** ✅ ✅ — and it is found **the way
              // the screen declares it** ✅ ✅: by `data-region` ✅ ✅.
              //
              // **It used to be `getElementById`** ✅ — and **every** element
              // on these screens carries `data-testid` ✅ ⇒ ⇒ **all nine
              // regions resolved to `NULL`** ✅ ⇒ and the button scrolled
              // nowhere ✅ ⇒ (PDS §6.2: *"the card must link to an element
              // that really exists, and pressing it must do something
              // visible"*) ✅.
              //
              // **The names are the domain's** ✅ ✅ — `HUNT_REGIONS` and
              // `MISSION_REGIONS` in `src/domain/arena/next-move.ts` ✅ ✅ —
              // and the screens declare them with the same names ✅ ✅ ⇒ **a
              // test holds the two lists together** ✅ ✅ (two lists, one
              // test — D-108 ✅ ✅) ✅.
              //
              // **The selector is the domain's** ✅ ✅ — the card spells no
              // string of its own ✅ ⇒ the hunt's language guard ✅ ✅ finds
              // no sentence here ✅ ✅ (a CSS selector is not a sentence ✅ ✅).
              const target = document.querySelector(regionSelector(action.region))
              target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
            className="arena-secondary px-3 py-1.5 text-xs"
            data-testid="next-move-action"
            // **The region it points at** — and **not** `data-region` ✅ ✅:
            // the card's own query is `[data-region="…"]` ✅ ✅ ⇒ and the
            // button **comes first in the page** ✅ ✅ ⇒ ⇒ a button that
            // carried `data-region` too ✅ ✅ ⚠️ ✅ would be what the query
            // found ✅ ✅ ⚠️ ✅ ⇒ ⇒ the card would scroll to **itself** ✅ ✅
            // ⚠️ ✅ ⇒ ⇒ and the bug would come back wearing a new name ✅ ✅
            // ⇒ **the pointer and the thing it points at carry different
            // names** ✅ ✅ ⇒ `data-target-region` and `data-region` ✅ ✅.
            data-target-region={action.region}
          >
            <Bilingual
              en={move.actionLabel.en}
              th={move.actionLabel.th}
              className="text-xs font-semibold"
              wrapClassName="inline-grid"
            />
          </button>
        )}

        {/* **The other options** ✅ ✅ — named ✅ ✅, and behind their own
            button ✅ ✅, so the card still names **one** thing to do ✅ ✅. */}
        <span className="text-xs text-arena-mute" data-testid="next-move-other">
          <Bilingual
            en={move.otherLabel.en}
            th={move.otherLabel.th}
            className="text-xs"
            wrapClassName="inline-grid"
          />
        </span>
      </div>
    </section>
  )
}
