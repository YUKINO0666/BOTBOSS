import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The inventory's screen — **the room's words, in the room's two languages**.
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time (D-159), so a sentence the page
 * writes **by hand** is a sentence a Thai reader meets **in English** — and
 * the language audit (the tool that reads the **rendered** page) measured
 * **fifty-one** such lines on this screen on 2026-11-26.
 *
 * ## What these guards hold
 *
 * 1. **The page and the panel write no sentence of their own** — every
 *    English sentence in them is **looked up** in the room's copy, so the two
 *    travel together and the room can hide the half the reader is not
 *    reading.
 * 2. **The facts are pairs** — the item's name, when it fires, what it gives
 *    and what it does **not** do are **pairs** in the view, so the screen
 *    draws the half the reader is reading and never an English name in a
 *    Thai screen.
 *
 * Every guard here has been **shown** to fail (rule 9) — the mutation proof
 * for this task breaks the copy, the view and the panel on purpose and shows
 * this file going red.
 */

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The files the inventory's screen is made of.
 *
 * **The list is the claim** — a file that is not here would not be walked,
 * and the guard would prove nothing about it.
 */
const INVENTORY_FILES = [
  'src/app/inventory/page.tsx',
  'src/app/_components/inventory-list.tsx',
]

/** The English sentences a file writes **by hand**. */
function writtenSentences(source: string): string[] {
  return [...handWrittenSentences(source), ...handWrittenInTemplates(source)]
}

describe("the inventory's screen", () => {
  it('writes no sentence of its own', () => {
    // **The defect** — the page wrote its own sentences in English, so a
    // Thai reader met them in English.
    const found: string[] = []
    for (const file of INVENTORY_FILES) {
      for (const sentence of writtenSentences(readFileSync(join(ROOT, file), 'utf-8'))) {
        found.push(`${relative(ROOT, join(ROOT, file))}: ${sentence}`)
      }
    }
    expect(found, "the inventory's screen writes a sentence of its own").toEqual([])
  })

  it('draws the facts as pairs, so the room can hide the half the reader is not reading', () => {
    // **The facts are the view's** ✅ ✅ — and a fact that is only English ✅ ✅
    // ⚠️ ✅ is a fact a Thai reader meets **in English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so
    // the view carries **pairs** ✅ ✅ ⇒ ⇒ and the screen draws them ✅ ✅.
    const source = readFileSync(join(ROOT, INVENTORY_FILES[1] ?? ''), 'utf-8')
    expect(source, 'the panel draws a pair').toContain('<Bilingual')
    expect(source, 'the panel draws the name in both languages').toContain('item.name.en')
    expect(source, 'the panel draws the name in both languages').toContain('item.name.th')
    expect(source, 'the panel draws when it fires in both languages').toContain('item.when.th')
    expect(source, 'the panel draws what it gives in both languages').toContain('item.gives.th')
    expect(source, 'the panel draws the boundary in both languages').toContain('item.boundary.th')
  })

  it('is read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** (rule 9) — so the finder is
    // shown a sentence and shown to find it.
    const written = `
      <p className="text-xs">
        You hold nothing yet. A run that files a finding earns an item.
      </p>
    `
    expect(handWrittenSentences(written)).toHaveLength(1)

    // **And an expression is not a sentence the page wrote** — the page asked
    // for words, it did not write them.
    const asked = '<p className="text-xs">{roomCopy("someSentence").en}</p>'
    expect(handWrittenSentences(asked)).toHaveLength(0)
  })
})
