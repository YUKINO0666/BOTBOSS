import type { Metadata } from 'next'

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
      <body>{children}</body>
    </html>
  )
}