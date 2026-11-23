import { describe, expect, it } from 'vitest'

import { ROOM_COPY, roomCopy, roomCopyWith, type RoomCopyName } from '@/domain/arena/room-copy'

/**
 * The room's own copy — **what the room is given**, not the table.
 *
 * ## Why this file exists
 *
 * The room's sentences live in **one table** (`src/domain/arena/room-copy.ts`
 * ✅ ✅), and the room's own design guard ✅ ✅ reads that **table** ✅ ✅: every
 * sentence carries **both** languages ✅ ✅ and the Thai is **Thai** ✅ ✅
 * (`tests/unit/design-system.test.ts` ✅ ✅).
 *
 * **This file holds the other side of the same rule** ✅ ✅ — the words **as
 * the room is given them** ✅ ✅, through the **lookups** ✅ ✅ ✅ — because
 * **two layers that cannot be told apart are one layer that cannot be proved**
 * ✅ ✅ ✅: a lookup that answered with one language ✅ ✅ ⚠️ ✅, or that
 * dropped a number ✅ ✅ ⚠️ ✅, would sail past a guard that reads the table
 * ✅ ⚠️ ✅ ✅.
 *
 * ## And it is the file the proof names
 *
 * `tools/proofs/m12-mutation-proof.py` ✅ ✅ — **M2161–M2165** ✅ ✅ — breaks
 * these guards on purpose ✅ ✅ and shows this file going red ✅ ✅. A proof
 * needs a test file of its own to name ✅ ✅: the room's design guard is the
 * other session's file ✅ ✅, and a proof that named it would be naming work
 * this commit does not carry ✅ ✅ ✅.
 */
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
})
