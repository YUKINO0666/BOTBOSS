import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { ROOM_COPY } from '@/domain/arena/room-copy'
import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The **saved history** — `/runs`, the page the guide names as the record of
 * what has been done (the spec's P1, *"basic saved test history"*).
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time (D-159) ⇒ ⇒ so a sentence the page
 * writes **by hand** is a sentence a Thai reader meets **in English** ⇒ ⇒ —
 * and this page is the one a reader opens **after** the demo, to see what the
 * run left behind ⇒ ⇒ ⇒ so its words are the last ones of the day ⇒ ⇒ ⇒.
 *
 * They are the room's own words ⇒ ⇒ ⇒ so they live in the room's **copy**
 * ⇒ ⇒ ⇒ and the page **asks** for them ⇒ ⇒ ⇒ (D-182, D-197).
 *
 * ## What these guards hold
 *
 * 1. **The page writes no sentence of its own** — not between the tags, not in
 *    a template literal ⇒ ⇒ so every word a reader meets here is a word the
 *    copy holds.
 * 2. **The copy holds every one of them in both languages** — and the Thai
 *    half is **Thai** and is **not** the English ⇒ ⇒ — the guard a
 *    source-reading one cannot see, because a **swap** leaves both halves in
 *    place (D-187).
 * 3. **A word in an attribute is chosen** — the search box's **placeholder**
 *    is drawn by CSS, which cannot hide an attribute ⇒ ⇒ ⇒ so the half the
 *    reader is reading is **picked** ⇒ ⇒ ⇒ and never an English word in a
 *    Thai room ⇒ ⇒ ⇒ ⇒ (D-189).
 *
 * Every guard here is **shown to fail** (rule 9) — the mutation proof for
 * this task breaks the page and the copy on purpose and shows this file going
 * red.
 */

/** The repository's root — the guard walks the product's own sources. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The saved history's own file. */
const PAGE = join(ROOT, 'src/app/runs/page.tsx')

/** The page's own source. */
function pageSource(): string {
  return readFileSync(PAGE, 'utf-8')
}

/** The sentences the page writes by hand — the same finder the other doors use. */
function writtenSentences(source: string): string[] {
  return [...handWrittenSentences(source), ...handWrittenInTemplates(source)]
}

/** The names the page asks the copy for. */
function askedNames(source: string): string[] {
  const names: string[] = []
  for (const match of source.matchAll(/<RoomCopyText\b[^>]*?\bname="(\w+)"/g)) {
    names.push(match[1] ?? '')
  }
  for (const match of source.matchAll(/<RoomCopyText\b[^>]*?\bname=\{([^}]*)\}/g)) {
    for (const inner of (match[1] ?? '').matchAll(/(?:\?|:)\s*'(\w+)'/g)) {
      names.push(inner[1] ?? '')
    }
  }
  return names
}

/** A line that is only Latin letters, digits and punctuation is not Thai. */
const NOT_THAI = /^[A-Za-z0-9 .,!?'"()\-—–:;/]+$/

describe("the saved history's own words", () => {
  it('writes no sentence of its own', () => {
    // **The defect** — the page wrote the room's sentences in English alone,
    // so a Thai reader met them in English.
    const offending = writtenSentences(pageSource())
    expect(offending, 'the saved history writes a sentence of its own').toEqual([])
  })

  it('asks the copy for every one of them, and the copy holds both languages', () => {
    // **The swap** — the two halves exchanged — leaves both of them in place
    // ⇒ ⇒ and the guard above cannot see it ⇒ ⇒ ⇒ so the copy's own half is
    // held here ⇒ ⇒ ⇒ (D-187's own finding).
    const names = [...new Set(askedNames(pageSource()))]
    expect(names.length, 'the page asks for no sentence of the room').toBeGreaterThan(0)

    const offending: string[] = []
    for (const name of names) {
      const words = ROOM_COPY[name as keyof typeof ROOM_COPY]
      if (words === undefined) {
        offending.push(`${name}: the room does not know this sentence`)
        continue
      }
      if (words.th.trim().length === 0) offending.push(`${name} has no Thai`)
      if (NOT_THAI.test(words.th)) offending.push(`${name}: "${words.th}" is not Thai`)
      const th: string = words.th
      const en: string = words.en
      if (th === en) offending.push(`${name} is the same in both languages`)
    }
    expect(offending, 'a sentence of the saved history is not in Thai').toEqual([])
  })

  it('chooses the half of an attribute the reader reads', () => {
    // **The word in the attribute** ✅ ✅ — the **placeholder** ✅ ✅ is drawn
    // by CSS ✅ ✅ ⇒ ⇒ and CSS cannot hide an attribute ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒
    // so the half the reader is reading has to be **picked** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // — and a placeholder written **in the file** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ would
    // be English in a Thai room ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    const source = pageSource()
    expect(source, 'the placeholder is not chosen').toContain(
      "roomCopyFor('runsSearchPlaceholder', language)",
    )
    expect(source, 'the placeholder is written in the file').not.toContain(
      'placeholder="run id or mission id"',
    )
  })

  it('is read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** ⇒ ⇒ so the finder is shown a
    // sentence ✅ ✅ and shown to find it ✅ ✅.
    const written = `
      <p className="text-xs">
        Your runs
      </p>
    `
    expect(writtenSentences(written)).toHaveLength(1)
    expect(writtenSentences(written)[0]).toContain('Your runs')

    // **And an expression is not a sentence the page wrote** ⇒ ⇒ — the page
    // asked for words ⇒ ⇒ so it did not write them ⇒ ⇒.
    const asked = '<p className="text-xs">{roomCopyFor("runsShowing", language)}</p>'
    expect(writtenSentences(asked)).toHaveLength(0)
  })
})
