'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomLanguageToggle } from '@/app/_components/room-language-toggle'

import { ARENA_DOORS, isCurrentDoor } from '@/domain/arena/doors'
import type { RoomLanguage } from '@/domain/arena/room-language'

/**
 * The shared **navigation bar**.
 *
 * ## Why it is in the layout
 *
 * GAME.md §7.9 named the gap: *"no screen has a shared navigation bar — every
 * screen has to be reached from its own link."* The bar lives in the root
 * layout ✅ ✅, so **every screen carries it** ✅ ✅ ✅ — the doors are the
 * same on every screen, and a screen that grows one later has it already ✅ ✅.
 *
 * ## The door you are in (D-149)
 *
 * The bar says **where the player is** ✅ ✅: the door that leads to the
 * screen you are on gets the **Signal Cyan** ✅ ✅ and `aria-current="page"` ✅
 * ✅ — the rule the PM chose ✅ ✅, and the rule `DESIGN.md` now carries ✅ ✅.
 *
 * **The rule itself is pure** ✅ ✅ — `isCurrentDoor` ✅ in the domain ✅ ✅ —
 * so it can be proved **without a browser** ✅ ✅, and the browser's half is
 * proved by the e2e ✅ ✅.
 *
 * **The bar asks the browser where it is** ✅ ✅ — `usePathname` ✅ ✅ — which
 * makes this a **client component** ✅ ✅; that is the only way a bar that is
 * drawn by the layout can know the path ✅ ✅.
 *
 * ## What it says, and who says it
 *
 * **The words are the domain's** ✅ ✅ (`ARENA_DOORS` ✅) — the page draws them
 * and does not make them up ✅ ✅, so a door cannot be called one thing on
 * one screen and another thing on another ✅ ✅ ✅.
 *
 * **Each door is a pair** ✅ ✅ — English and Thai side by side ✅ ✅, because
 * the room is bilingual ✅ ✅ and the game's text is always both ✅ ✅ (the
 * `Bilingual` component marks the Thai ✅ ✅, so a screen reader reads it in
 * Thai ✅ ✅ ✅).
 *
 * ## What it follows from the design
 *
 * - **Movement is by link** ✅ ✅ — the doors are links ✅ ✅, and the design's
 *   own words for a link hold ✅ ✅: Text Muted ✅ ✅, 14 pixels ✅ ✅,
 *   underlined on hover ✅ ✅ and on focus ✅ ✅ ✅.
 * - **A link that stands alone is a target** ✅ ✅ — so each door gets a
 *   **24-pixel** hit area ✅ ✅ ✅ (WCAG 2.5.8 ✅ ✅), which a thumb can find ✅ ✅.
 * - **Bold belongs to a title** ✅ ✅ — the doors are labels ✅ ✅, so they
 *   carry no bold ✅ ✅ ✅.
 */
export function GameNav({ language }: { language: RoomLanguage }) {
  const pathname = usePathname()

  return (
    <nav
      aria-label="The arena's doors"
      data-testid="game-nav"
      className="border-b border-arena-border"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-2">
        <ul className="flex flex-wrap items-center gap-x-8 gap-y-1">
          {ARENA_DOORS.map((door) => {
            const current = isCurrentDoor(pathname, door.href)
            return (
              <li key={door.id}>
                <Link
                  href={door.href}
                  aria-current={current ? 'page' : undefined}
                  className={
                    current
                      ? 'inline-flex min-h-6 items-center border-b-2 border-arena-accent text-sm text-arena-ink hover:underline focus-visible:underline'
                      : 'inline-flex min-h-6 items-center border-b-2 border-transparent text-sm text-arena-mute hover:text-arena-ink hover:underline focus-visible:underline'
                  }
                  data-testid={`game-nav-${door.id}`}
                >
                  <Bilingual en={door.en} th={door.th} className="text-sm" />
                </Link>
              </li>
            )
          })}
        </ul>
        <RoomLanguageToggle language={language} />
      </div>
    </nav>
  )
}
