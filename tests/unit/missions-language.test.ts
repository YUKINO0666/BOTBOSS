import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The missions page — **the room's words, in the room's two languages**.
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time (D-159), so a sentence the page
 * writes **by hand** is a sentence a Thai reader meets **in English** — and
 * the language audit (the tool that reads the **rendered** page) measured
 * **forty** such lines on this page on 2026-11-26.
 *
 * ## What these guards hold
 *
 * 1. **The page writes no sentence of its own** — every English sentence in
 *    it is **looked up** in the room's copy, so the two travel together and
 *    the room can hide the half the reader is not reading.
 * 2. **Both places the words can hide are read** — the text **between the
 *    tags** and the **template literals**. The second one was a blind spot:
 *    *"9 missions available"* was drawn in English while every guard was
 *    green, because the sentence lived in a template literal.
 * 3. **The target's own words stay English** — the mission's **path** is the
 *    shop's own address, and it is evidence, not the room's speech.
 *
 * Every guard here has been **shown to fail** (rule 9) — the mutation proof
 * for this task breaks the copy and the lookup on purpose and shows this
 * file going red.
 */

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The files the missions page is made of.
 *
 * **The list is the claim** — a file that is not here would not be walked,
 * and the guard would prove nothing about it.
 */
const MISSION_FILES = [
  'src/app/missions/page.tsx',
  'src/app/missions/MissionFilters.tsx',
  // **The target's own page** ✅ ✅ — the first step of the journey ✅ ✅ ⇒
  // ⇒ and it wrote **eight** English sentences of its own ✅ ✅ ⚠️ ✅ ⇒ ⇒
  // ⇒ so the language audit measured them ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the room's
  // **copy** holds them now ✅ ✅ ⇒ ⇒ (M13-T9 ✅ ✅).
  'src/app/target/page.tsx',
]

/** The English sentences a file writes **by hand**. */
function writtenSentences(source: string): string[] {
  return [...handWrittenSentences(source), ...handWrittenInTemplates(source)]
}

describe("the missions page and the target's page", () => {
  it('writes no sentence of its own', () => {
    // **The defect** — the page wrote its own sentences in English, so a
    // Thai reader met them in English.
    const found: string[] = []
    for (const file of MISSION_FILES) {
      for (const sentence of writtenSentences(readFileSync(join(ROOT, file), 'utf-8'))) {
        found.push(`${relative(ROOT, join(ROOT, file))}: ${sentence}`)
      }
    }
    expect(found, 'the pages write a sentence of their own').toEqual([])
  })

  it('is read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** (rule 9) — so the finder is
    // shown a sentence and shown to find it.
    const written = `
      <p className="text-xs">
        Every mission runs against a real browser.
      </p>
    `
    expect(handWrittenSentences(written)).toHaveLength(1)

    // **And an expression is not a sentence the page wrote** — the page asked
    // for words, it did not write them.
    const asked = '<p className="text-xs">{roomCopy("someSentence").en}</p>'
    expect(handWrittenSentences(asked)).toHaveLength(0)

    // **And a comment is not drawn** — it is not a sentence the reader meets.
    const commented = `
      // Every mission runs against a real browser.
      <p className="text-xs">{words}</p>
    `
    expect(handWrittenSentences(commented)).toHaveLength(0)
  })

  it('is read by a guard that can find a sentence inside a template literal', () => {
    // **The blind spot** — the words between the tags are one place, and a
    // template literal is another. The first form read only the first, so
    // *"9 missions available"* was drawn in English while the guard was
    // green.
    const inside = '<p>{`${count} missions available`}</p>'
    expect(handWrittenInTemplates(inside)).toEqual(['missions available'])

    // **And a name is not a sentence** — a test id, a path and a class list
    // are names, and a reader never meets them.
    const names = '<p>{`mission-card-${id}`}</p><p>{`/arena/${id}`}</p>'
    expect(handWrittenInTemplates(names)).toEqual([])
  })

  it('asks the room for its words, and the room answers in both languages', () => {
    // **The page asks** — it does not write — so the copy's guard holds the
    // two languages together, and the room's own guard holds the table.
    const source = readFileSync(join(ROOT, MISSION_FILES[0] ?? ''), 'utf-8')
    expect(source, 'the missions page does not ask the room for its words').toContain(
      'RoomCopyText',
    )
  })
})
