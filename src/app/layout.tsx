import type { Metadata } from 'next'

import { GameNav } from './_components/game-nav'
import { SkipToCommand } from './_components/skip-to-command'
import './globals.css'

export const metadata: Metadata = {
  title: 'BOT BOSS ARENA',
  description: 'Game-inspired AI software testing arena',
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {/* The first thing in the document, so the first thing a keyboard
            reaches. It is invisible until it is focused. */}
        <SkipToCommand />
        {/* **The shared navigation bar** (GAME.md §7.9) — every screen carries
            the same doors, so no screen has to be reached from its own link. */}
        <GameNav />
        {children}
      </body>
    </html>
  )
}
