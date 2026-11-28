import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { roomCopyFor } from '@/domain/arena/room-copy'
import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The **three doors** — the level's ✅ ✅, the sign-in's ✅ ✅ and the
 * objective's ✅ ✅ — and **the room's voice** ✅ ✅.
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ so a
 * sentence a page writes **by hand** ✅ ✅ ⚠️ ✅ is a sentence a Thai reader
 * meets **in English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the language audit ✅ ✅ (the tool
 * that reads the **rendered** page ✅ ✅) measured exactly that on these three
 * screens ✅ ✅ ⚠️ ✅ — **sixteen** lines on the level's door ✅ ✅ ⚠️ ✅, **six**
 * on the sign-in's ✅ ✅ ⚠️ ✅ and **three** on the objective's ✅ ✅ ⚠️ ✅.
 *
 * So each door's own words now live in the room's **copy** ✅ ✅ ⇒ ⇒ and each
 * door **asks** for them ✅ ✅ ⇒ ⇒ and the room can hide the half the reader
 * is not reading ✅ ✅ ✅ ✅.
 *
 * ## What these guards hold
 *
 * 1. **The three doors write no sentence of their own** ✅ ✅ — not between the
 *    tags ✅ ✅ and not in a template literal ✅ ✅ ⇒ ⇒ so every word a reader
 *    meets is a word the copy holds in **both** languages ✅ ✅.
 * 2. **The words that live in an attribute are chosen** ✅ ✅ ⚠️ ✅ — a
 *    `<select>`'s option ✅ ✅ and an `aria-label` ✅ ✅ ⚠️ ✅ ⇒ ⇒ and CSS
 *    cannot hide an attribute ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the half the reader is reading
 *    is **picked** ✅ ✅ ⇒ ⇒ and never an English word in a Thai room ✅ ✅ ✅ ✅.
 *
 * Every guard here has been **shown** to fail ✅ ✅ (rule 9 ✅ ✅) — the
 * mutation proof for this task ✅ ✅ (`tools/proofs/m12-mutation-proof.py` ✅ ✅)
 * breaks the copy ✅ ✅ and the doors ✅ ✅ on purpose ✅ ✅ and shows this file
 * going red ✅ ✅.
 */

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The files the three doors are made of ✅ ✅.
 *
 * **The list is the claim** ✅ ✅ — a file that is not here would not be
 * walked ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the guard would prove nothing about it ✅ ✅ ⚠️ ✅
 * ✅ ✅.
 */
const DOOR_FILES = [
  'src/app/level/page.tsx',
  'src/app/level/level-panel.tsx',
  'src/app/signin/page.tsx',
  'src/app/_components/sign-in-form.tsx',
  'src/app/objective/page.tsx',
  'src/app/objective/objective-door.tsx',
]

/** The English sentences a file writes **by hand** ✅ ✅. */
function writtenSentences(source: string): string[] {
  return [...handWrittenSentences(source), ...handWrittenInTemplates(source)]
}

/** The source of one of the doors ✅ ✅. */
function sourceOf(file: string): string {
  return readFileSync(join(ROOT, file), 'utf-8')
}

describe("the room's three doors", () => {
  it('write no sentence of their own', () => {
    // **The defect** ✅ ✅ ⚠️ ✅ — the doors wrote their own sentences in
    // English ✅ ✅ ⚠️ ✅ ⇒ ⇒ so a Thai reader met them in English ✅ ✅ ⚠️ ✅.
    const found: string[] = []
    for (const file of DOOR_FILES) {
      for (const sentence of writtenSentences(sourceOf(file))) {
        found.push(`${relative(ROOT, join(ROOT, file))}: ${sentence}`)
      }
    }
    expect(found, "the room's doors write a sentence of their own").toEqual([])
  })

  it('choose the words that live in an attribute, because CSS cannot hide one', () => {
    // **An attribute is invisible to the room's rule** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the
    // word is **chosen** ✅ ✅ ⇒ ⇒ and the choice is the copy's own ✅ ✅.
    const level = sourceOf('src/app/level/level-panel.tsx')
    const objective = sourceOf('src/app/objective/objective-door.tsx')

    expect(level, "the item's list has no name for a screen reader").toContain(
      "roomCopyFor('levelItemTheRunCarries', language)",
    )
    expect(level, "the empty choice of the item is the room's own word").toContain(
      "roomCopyFor('levelCarryNothing', language)",
    )
    expect(level, "the approval's name field has no name for a screen reader").toContain(
      "roomCopyFor('planWhoConfirms', language)",
    )
    expect(objective, "the approval's name field has no name for a screen reader").toContain(
      "roomCopyFor('planWhoConfirms', language)",
    )

    // **And the chosen word is really the reader's language** ✅ ✅ — a copy
    // whose Thai is its English ✅ ✅ ⚠️ ✅ would leave the attribute in
    // English ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the guard would prove nothing ✅ ✅ ⚠️ ✅.
    for (const name of ['levelItemTheRunCarries', 'levelCarryNothing', 'planWhoConfirms'] as const) {
      expect(roomCopyFor(name, 'th'), `${name} has no Thai of its own`).not.toBe(
        roomCopyFor(name, 'en'),
      )
    }
  })

  it('are read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** ✅ ✅ (rule 9 ✅ ✅) ⇒ ⇒ so
    // the finder is shown a sentence ✅ ✅ and shown to find it ✅ ✅.
    const written = `
      <p className="text-xs">
        The door cannot open without its key.
      </p>
    `
    expect(handWrittenSentences(written)).toHaveLength(1)

    // **And a template literal is read too** ✅ ✅ — the other place a word
    // can hide ✅ ✅ ⚠️ ✅.
    const templated = 'const words = `the arena answered ${response.status}`'
    expect(handWrittenInTemplates(templated)).toHaveLength(1)

    // **And an expression is not a sentence the door wrote** ✅ ✅ — the door
    // asked for words ✅ ✅ ⇒ ⇒ it did not write them ✅ ✅.
    const asked = '<p className="text-xs">{roomCopy("someSentence").en}</p>'
    expect(handWrittenSentences(asked)).toHaveLength(0)
  })
})
