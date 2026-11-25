import type { Metadata } from 'next'
import { cookies } from 'next/headers'

import { deployment } from '@/runner/http/deployment'
import { GameNav } from './_components/game-nav'
import { SkipToCommand } from './_components/skip-to-command'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import './globals.css'

/**
 * The room's own shell.
 *
 * ## The identity is the deployment's (M11-T3)
 *
 * The **name** the room shows and the **accent** it wears come from the
 * deployment ✅ — the same place the room's **mode** and **secret** come from
 * ✅ ✅ — so a deployment that renames the room renames it **everywhere** ✅:
 * the title in the browser's tab ✅, the heading on the landing page ✅, and
 * the accent every border and focus ring wears ✅ ✅.
 *
 * **The accent is a name, never a colour** ✅ — the room's stylesheet holds
 * the colours ✅ and the deployment names one of them ✅ ✅ — so a room can
 * never wear a colour the design never chose ✅ ✅ (rule 8 ✅ ✅).
 *
 * **And never the target's words** ✅ ✅ — the shop's copy ✅ and the words a
 * finding is read through ✅ are the shop's ✅ (D-085 ✅ ✅).
 */
export const dynamic = 'force-dynamic'

/** The room's name, for the browser's tab. */
export function generateMetadata(): Metadata {
  const brand = deployment().brand
  return {
    title: brand.nameEn,
    description: 'Game-inspired AI software testing arena',
  }
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // **The room's identity** ✅ (M11-T3 ✅) — read here ✅, so the accent the
  // stylesheet wears is the accent the deployment named ✅ ✅.
  const brand = deployment().brand

  // **The room's language** ✅ — the reader's own choice ✅ ✅, read on the
  // **server** ✅ ✅ so the first paint is already in their language ✅ ✅.
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  return (
    <html lang={language} data-accent={brand.accent} data-lang={language}>
      <body>
        {/* The first thing in the document, so the first thing a keyboard
            reaches. It is invisible until it is focused. */}
        <SkipToCommand />
        {/* **The shared navigation bar** (GAME.md §7.9) — every screen carries
            the same doors, so no screen has to be reached from its own link. */}
        <GameNav language={language} />
        {children}
      </body>
    </html>
  )
}
