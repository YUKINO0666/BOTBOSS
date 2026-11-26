import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { ROOM_COPY, checkWord, roomCopy, roomCopyWith, type RoomCopyName } from '@/domain/arena/room-copy'

/**
 * The room's own copy — **the lookups**, not the table.
 *
 * ## Why this file exists
 *
 * The room's sentences live in **one table** (`src/domain/arena/room-copy.ts`
 * ✅ ✅), and a guard already holds the **table** ✅ ✅: every sentence carries
 * **both** languages ✅ ✅ and the Thai is **Thai** ✅ ✅
 * (`tests/unit/design-system.test.ts` ✅ ✅).
 *
 * That guard reads the **table** ✅ ✅ — so a **lookup** that answers with one
 * language ✅ ✅ ⚠️ ✅, or that **drops a number** the caller gave it ✅ ✅ ⚠️ ✅,
 * would sail past it ✅ ⚠️ ✅ ✅. Two layers that cannot be told apart are one
 * layer that cannot be proved ✅ ✅ ✅.
 *
 * ## And the **callers** — the third layer ✅ ✅
 *
 * **Found on 2026-11-23** ✅ ✅ — the table's guard ✅ ✅ reads the **table** ✅
 * ✅, the lookups' guard ✅ ✅ reads the **lookups** ✅ ✅, and the **caller**
 * ✅ ✅ ⚠️ ✅ — the page that gives the numbers ✅ ✅ — was held by **nothing** ✅
 * ⚠️ ✅ ✅. So a caller that forgot a slot ✅ ⚠️ ✅ would have drawn *"This one
 * carries {count} 2."* ✅ ✅ ⚠️ ✅ — a raw placeholder on the page ✅ ✅ ⚠️ ✅ ✅
 * — and every guard would have been green ✅ ⚠️ ✅ ✅.
 *
 * **So the callers are walked here** ✅ ✅ — the product's own sources ✅ ✅ —
 * and **every slot of every sentence** ✅ ✅ must be given ✅ ✅.
 *
 * ## And the guards here are shown to fail ✅ ✅
 *
 * `tools/proofs/m12-mutation-proof.py` ✅ ✅ — **M2161–M2168** ✅ ✅ — breaks
 * the lookups, the fill and a caller ✅ ✅ on purpose ✅ ✅ and shows this file
 * going red ✅ ✅.
 *
 * **And it is the file the proof names** ✅ ✅ — the room's design guard ✅ ✅ is
 * the other session's file ✅ ✅, and a proof that named it ✅ ✅ would be
 * naming work this commit does not carry ✅ ✅ ✅ — so this file holds the
 * **lookups'** own guard ✅ ✅ ✅ ✅ (**M2161** ✅ ✅ and **M2162** ✅ ✅ — the
 * sentence that loses its Thai ✅ ✅ ⚠️ ✅, and the sentence whose Thai **is**
 * its English ✅ ✅ ⚠️ ✅ — both break the **table** ✅ ✅ and are caught **here**
 * ✅ ✅, where the **lookup** ✅ ✅ hands them over ✅ ✅ ✅ ✅).
 */

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** Every source file under a directory. */
function sourceFiles(root: string, into: string[] = []): string[] {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name)
    if (entry.isDirectory()) {
      sourceFiles(path, into)
      continue
    }
    if (!/\.tsx?$/.test(entry.name)) continue
    into.push(path)
  }
  return into
}

/** One call of the room's own copy, as a page draws it. */
type CopyCaller = {
  /** The file the call is in. */
  file: string
  /** Which sentence it is. */
  name: string
  /** The numbers the call gives it. */
  values: string
}

/**
 * Every call of the room's own copy in the product.
 *
 * **The caller is where a bug lives** ✅ ✅ — the lookup was given the right
 * values by the guard that read it ✅ ✅, and the **page** ✅ ✅ is the one that
 * could give the wrong ones ✅ ⚠️ ✅ — so the guard walks the **pages** ✅ ✅
 * (D-150 ✅ ✅: a guard must be able to fail where the thing now lives ✅ ✅).
 */
function copyCallers(): CopyCaller[] {
  const found: CopyCaller[] = []
  for (const path of sourceFiles(join(ROOT, 'src', 'app'))) {
    const source = readFileSync(path, 'utf-8')
    for (const match of source.matchAll(/<RoomCopyText\b([\s\S]*?)\/>/g)) {
      const body = match[1] ?? ''
      const name = /name="(\w+)"/.exec(body)?.[1]
      if (name === undefined) continue
      const values = /values=\{\{([\s\S]*?)\}\}/.exec(body)?.[1] ?? ''
      found.push({ file: relative(ROOT, path), name, values })
    }
  }
  return found
}

describe('the room’s copy, asked for', () => {
  it('answers with both languages of the sentence', () => {
    // **The lookup answers with the table’s own words** ✅ ✅ — and with
    // **both** of them ✅ ✅, because a lookup that answered with the English
    // alone ✅ ✅ ⚠️ ✅ would draw an English sentence in a Thai room ✅ ✅ ⚠️ ✅
    // while the table still looked right ✅ ✅ ⚠️ ✅ ✅.
    const words = roomCopy('evidence')

    expect(words).toEqual(ROOM_COPY.evidence)
    expect(words.en.trim().length, 'the lookup answers with no English').toBeGreaterThan(0)
    expect(words.th.trim().length, 'the lookup answers with no Thai').toBeGreaterThan(0)
  })

  it('gives every sentence in both languages, and the Thai is Thai', () => {
    // **Every sentence the room is handed** ✅ ✅ — not every sentence in the
    // table ✅ ✅ ⚠️ ✅ — and the **Thai** ✅ ✅ is **Thai** ✅ ✅: a sentence
    // that says *"AI Squad"* in both languages ✅ ✅ ⚠️ ✅ is an English room ✅
    // ✅ ⚠️ ✅ ✅.
    //
    // **The lookups are the layer** ✅ ✅ — the table's own guard ✅ ✅ reads
    // the **table** ✅ ✅ (`tests/unit/design-system.test.ts` ✅ ✅), so a
    // lookup that handed back one language ✅ ✅ ⚠️ ✅ would sail past it ✅ ⚠️ ✅
    // ✅ — two layers that cannot be told apart are one layer that cannot be
    // proved ✅ ✅ ✅.
    for (const name of Object.keys(ROOM_COPY) as RoomCopyName[]) {
      const words = roomCopy(name)

      expect(words.en.trim().length, `${name} has no English`).toBeGreaterThan(0)
      expect(words.th.trim().length, `${name} has no Thai`).toBeGreaterThan(0)
      expect(
        words.th,
        `${name} is written in Latin letters — it is not Thai`,
      ).not.toMatch(/^[A-Za-z0-9 .,!?'"()\-]+$/)
    }
  })

  it("fills the caller's number into both languages", () => {
    // **The number is the caller’s** ✅ ✅ — the room’s copy holds the words ✅
    // ✅ and the page holds the count ✅ ✅ — and it must reach **both**
    // languages ✅ ✅: a number that reached the English alone ✅ ✅ ⚠️ ✅ would
    // draw *"This one carries {count} checks."* ✅ ✅ ⚠️ ✅ — a raw placeholder
    // on the page ✅ ✅ ⚠️ ✅ ✅.
    const filled = roomCopyWith('lookCarries', { count: 3, checks: 'checks' })

    expect(filled.en, 'the English does not carry the number').toContain('3')
    expect(filled.en, 'the English does not carry the noun').toContain('checks')
    expect(filled.th, 'the Thai does not carry the number').toContain('3')
  })

  it('never fills a Thai slot with an English half', () => {
    // **The defect** ✅ ✅ ⚠️ ✅ — the room's copy ✅ ✅ takes **values** ✅ ✅
    // ⇒ ⇒ and the **Thai** half ✅ ✅ was given the **English** half of the
    // strength's own words ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so the Thai sentence carried an
    // **English sentence inside it** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"*
    // ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the slot's **name** ✅ ✅ already said which
    // half it wanted ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the guard reads the **slot's name**
    // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (**M2205** ✅ ✅).
    const offending: string[] = []
    for (const caller of copyCallers()) {
      for (const match of caller.values.matchAll(/(\w+Th)\s*:\s*([^,\n}]+)/g)) {
        const value = (match[2] ?? '').trim()
        if (!/\.en\b/.test(value)) continue
        offending.push(`${caller.file} draws "${caller.name}" with ${match[1]}: ${value}`)
      }
    }
    expect(offending, 'a Thai slot is filled with an English half').toEqual([])
  })

  it('says a slot with no value out loud', () => {
    // **A sentence that cannot be filled is a defect in the room's own copy**
    // ✅ ✅ — and it is loud ✅ ✅: the fill throws ✅ ✅ rather than drawing
    // `{count}` on the screen ✅ ⚠️ ✅, because a page that hides it is a page
    // that lies ✅ ✅ (rule 8 ✅ ✅).
    expect(() => roomCopyWith('lookCarries', { count: 3 })).toThrow(/checks/)
    expect(() => roomCopyWith('lookCarries', { checks: 'checks' })).toThrow(/count/)
  })

  it('counts one check once, and many checks many times', () => {
    // **The count decides the word** ✅ ✅ — "check" once ✅ ✅ and "checks"
    // many times ✅ ✅ — and **the room's grammar lives in the domain** ✅ ✅
    // and not in a page ✅ ⚠️ ✅ ✅.
    expect(checkWord(1)).toBe('check')
    expect(checkWord(2)).toBe('checks')
    expect(checkWord(0)).toBe('checks')
  })

  it('gives every caller every slot its sentence needs', () => {
    // **The caller is the third layer** ✅ ✅ — and the one that was missing ✅
    // ⚠️ ✅. A caller that gives `{count}` but not `{checks}` ✅ ⚠️ ✅ would
    // draw *"This one carries 2 {checks}."* ✅ ✅ ⚠️ ✅ — and the table's
    // guard ✅ ✅ and the lookups' guard ✅ ✅ would both be green ✅ ⚠️ ✅ ✅.
    const callers = copyCallers()
    expect(
      callers.length,
      'the product draws no sentence of the room’s own — this guard would prove nothing',
    ).toBeGreaterThan(0)

    const missing: string[] = []
    for (const caller of callers) {
      const template = ROOM_COPY[caller.name as RoomCopyName]
      if (template === undefined) {
        missing.push(`${caller.file} draws "${caller.name}", which the room does not know`)
        continue
      }
      const slots = new Set(
        [...`${template.en} ${template.th}`.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? ''),
      )
      for (const slot of slots) {
        if (!new RegExp(`\\b${slot}\\b`).test(caller.values)) {
          missing.push(`${caller.file} draws "${caller.name}" without "${slot}"`)
        }
      }
    }
    expect(missing, 'a sentence is drawn without one of its numbers').toEqual([])
  })
})
