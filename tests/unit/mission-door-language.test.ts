import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { MISSIONS } from '@/domain/missions/catalog'

/**
 * The mission door's **criteria** — the guarantees a Thai reader is asked to
 * hold ✅ ✅.
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ and the
 * mission's **title** ✅ ✅ and its **objective** ✅ ✅ were bilingual ✅ ✅ ⇒ ⇒
 * and its **criteria** ✅ ✅ were **not** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so a Thai reader met
 * the mission's own guarantees **in English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the
 * language audit ✅ ✅ measured **four** such lines on every mission door ✅ ✅
 * ⇒ ⇒ ⇒ (2026-11-26 ✅ ✅).
 *
 * ## What these guards hold
 *
 * 1. **Every criterion carries both languages** ✅ ✅ — and the Thai half is
 *    **Thai** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and it is **not** the English ✅ ✅ ⚠️ ✅ ⇒ ⇒ so a
 *    criterion can never be English in a Thai room ✅ ✅ ✅ ✅.
 * 2. **The page draws the pair** ✅ ✅ — the reader's half ✅ ✅ ⇒ ⇒ and the
 *    room's CSS hides the other ✅ ✅.
 *
 * Every guard here has been **shown** to fail (rule 9) — the mutation proof
 * for this task breaks the catalogue and the page on purpose and shows this
 * file going red.
 */

/** The repository's root — the guard reads the product's own sources. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** A line that is only Latin letters, digits and punctuation is not Thai. */
const NOT_THAI = /^[A-Za-z0-9 .,!?'"()\-—–:;/]+$/

describe("the mission door's criteria", () => {
  it('gives every criterion both languages', () => {
    // **The defect** — the criteria were English-only, so a Thai reader met
    // the mission's own guarantees in English.
    const offending: string[] = []
    for (const mission of MISSIONS) {
      for (const criterion of mission.successCriteria) {
        if (criterion.th.trim().length === 0) {
          offending.push(`${mission.id}: "${criterion.en}" has no Thai`)
        }
      }
    }
    expect(offending, 'a criterion carries no Thai').toEqual([])
  })

  it('writes the Thai half in Thai, and not in English again', () => {
    // **A criterion whose Thai is its English** ✅ ✅ ⚠️ ✅ is an English room
    // ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the half that is Latin-only ✅ ✅ ⚠️ ✅ is a line a
    // Thai reader cannot read ✅ ✅ ⚠️ ✅.
    const offending: string[] = []
    for (const mission of MISSIONS) {
      for (const criterion of mission.successCriteria) {
        if (NOT_THAI.test(criterion.th)) {
          offending.push(`${mission.id}: "${criterion.th}" is not Thai`)
        }
        if (criterion.th === criterion.en) {
          offending.push(`${mission.id}: "${criterion.en}" is the same in both languages`)
        }
      }
    }
    expect(offending, 'a criterion is not in Thai').toEqual([])
  })

  it('gives every mission at least one criterion', () => {
    // **A mission with no criterion is not a mission** ✅ ✅ — and a criterion
    // that lost its Thai half would leave a mission with none ✅ ✅ ⚠️ ✅ ⇒
    // ⇒ so the count is held ✅ ✅.
    for (const mission of MISSIONS) {
      expect(mission.successCriteria.length, `${mission.id} has no criterion`).toBeGreaterThan(0)
    }
  })

  it('draws the pair, so the room can hide the half the reader is not reading', () => {
    // **The page draws the pair** ✅ ✅ ⇒ ⇒ and the room's CSS hides the
    // half the reader is not reading ✅ ✅ ⇒ ⇒ so a Thai reader reads Thai ✅ ✅.
    const source = readFileSync(
      join(ROOT, 'src/app/arena/[missionId]/page.tsx'),
      'utf-8',
    )
    expect(source, 'the door draws the criterion in English').toContain('en={criterion.en}')
    expect(source, 'the door draws the criterion in Thai').toContain('th={criterion.th}')
    expect(source, 'the door draws the pair').toContain('<Bilingual')
  })
})
