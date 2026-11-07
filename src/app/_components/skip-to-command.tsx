'use client'

import { useEffect, useState } from 'react'

/**
 * The skip link.
 *
 * It is the first thing in the document, so it is the first thing a keyboard
 * reaches — and on the arena the first thing a keyboard reached was a button
 * inside the preview of the store under test, eight stops before the action
 * the person came for.
 *
 * Where it goes is measured, not assumed:
 *
 * - On the screens that **have** a command area, it goes there. That is the
 *   thing the person came to do, and on a phone it used to sit two thousand
 *   pixels down the page.
 * - On the screens that do not, it goes to the main content, which is the
 *   ordinary meaning of a skip link.
 *
 * The choice is made from the document rather than from a list of routes, so
 * a screen that grows a command area later is followed automatically. The
 * first render is the safe one — the main content always exists — so the
 * link never points at nothing.
 */
export function SkipToCommand() {
  const [target, setTarget] = useState<{ href: string; label: string }>({
    href: '#main',
    label: 'Skip to the main content',
  })

  useEffect(() => {
    // The page's own DOM is not there when this renders, so the question
    // "does this screen have a command area?" can only be answered after the
    // page has painted. One frame is enough, and the link is already on the
    // screen by then — pointing at the main content, which always exists.
    const frame = requestAnimationFrame(() => {
      if (document.getElementById('command') === null) return
      setTarget({ href: '#command', label: 'Skip to your command' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <a href={target.href} className="arena-skip-link" data-testid="skip-link">
      {target.label}
    </a>
  )
}
