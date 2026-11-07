import type { Metadata } from 'next'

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
        {children}
      </body>
    </html>
  )
}
