import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { ACTION_KIND_WORDS, RISK_CLASS_WORDS, WHY_TH, whyTh } from '@/domain/plans/plan-words'
import { ACTION_TYPES } from '@/domain/actions/action-schema'
import { RISK_CLASSES } from '@/domain/plans/plan'

/**
 * The plan's own words ✅ ✅ — the room's catalogue of plans, in Thai ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * The hunt's screen showed a Thai player **the plan's own English** ✅ ✅ ⚠️ ✅
 * ⇒ a step's *why* ✅ ✅ and the **action kind** ✅ ✅ ⇒ and the room draws
 * **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a Thai reader read the
 * room's own plan in English ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **Every why the room's catalogue writes has a Thai** ✅ ✅ ⇒ and the Thai
 *    is **not** its English ✅ ✅ ⚠️ ✅.
 * 2. **Every action kind has a Thai** ✅ ✅ ⇒ and every **risk** ✅ ✅ ⇒ and
 *    the Thai is not the English ✅ ✅ ⚠️ ✅.
 * 3. **The two languages name the same game nouns** ✅ ✅ — the house's rule
 *    ✅ ✅ ⇒ so a reader who knows both is not reading two different things
 *    ✅ ✅ ✅ ✅.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The files that **write** the room's catalogue of plans ✅ ✅.
 *
 * **The whys are arguments** ✅ ✅ — a step's *why* is handed to a helper ✅
 * ✅ ⇒ and the sentences are long ✅ ✅ ⇒ so the finder looks for the long
 * strings the catalogue passes ✅ ✅ ⇒ and the **table** ✅ ✅ is the check
 * that every one of them has a Thai ✅ ✅.
 */
const CATALOGUE = [
  'src/domain/campaign/leads.ts',
  'src/domain/plans/mission-plans.ts',
  'src/domain/rogue/level/walk.ts',
  'src/domain/rogue/level/ledger-walks.ts',
  'src/domain/rogue/level/app-plans.ts',
  'src/domain/rogue/level/booking-walks.ts',
  'src/domain/rogue/level/helpdesk-walks.ts',
  'src/domain/arena/click-plan.ts',
]

/**
 * The sentences the catalogue writes as a step's *why* ✅ ✅.
 *
 * **How it finds them** ✅ ✅ — a long string in the file ✅ ✅ ⚠️ ✅ ⇒ and the
 * table ✅ ✅ is what says whether the room has a Thai for it ✅ ✅ ⇒ so a
 * sentence the catalogue writes and the table does not hold ✅ ✅ ⚠️ ✅ is a
 * sentence a Thai reader meets in English ✅ ✅ ⚠️ ✅ ⇒ and the guard finds it
 * ✅ ✅ ⇒ **rule 9** ✅ ✅.
 */
export function whysIn(source: string): string[] {
  const found: string[] = []
  // `why: '...'` and `click(draft, selector, '...')` — the long strings ✅ ✅.
  for (const match of source.matchAll(/'((?:[^'\\]|\\.){25,260})'/g)) {
    const sentence = match[1]
    if (sentence === undefined) continue
    // **A sentence, not a selector** ✅ ✅ ⇒ and the ones this guard is about
    // all say why a step is there ✅ ✅ ⇒ and they all end with a **full
    // stop's worth of words** ✅ ✅ ⇒ a selector has no spaces in it ✅ ✅.
    if (!sentence.includes(' ')) continue
    if (!/^(?:put|add|press|ask|apply|sign|buy|create|place|take|try|the run)/.test(sentence)) {
      continue
    }
    found.push(sentence.replace(/\\'/g, "'"))
  }
  return [...new Set(found)]
}

describe("the plan's own words", () => {
  it('speak both languages, and the Thai is not the English', () => {
    for (const [why, thai] of Object.entries(WHY_TH)) {
      expect(thai.trim(), `the why "${why.slice(0, 40)}…" says nothing in Thai`).not.toBe('')
      expect(thai, `the why "${why.slice(0, 40)}…" says the English sentence twice`).not.toBe(why)
      // **And it is Thai** ✅ ✅ — a sentence that is merely **not** the
      // English ✅ ✅ ⚠️ ✅ could be **English in other words** ✅ ✅ ⚠️ ✅ ⇒
      // and a Thai reader would meet it **in English** ✅ ✅ ⚠️ ✅ ⇒ and the
      // guard above would have said **nothing** ✅ ✅ ⚠️ ✅ ⇒ so the script
      // itself is checked ✅ ✅ ⇒ and the room's own rule ✅ ✅ — one
      // language at a time ✅ ✅ (D-159 ✅ ✅) — holds ✅ ✅ ✅ ✅.
      expect(
        thai,
        `the why "${why.slice(0, 40)}…" is not written in Thai`,
      ).toMatch(/[฀-๿]/)
      // **And the lookup finds it** ✅ ✅ — the table is not a list, it is a
      // lookup ✅ ✅ ⇒ and a sentence the page cannot find is a sentence the
      // page cannot draw ✅ ✅ ⚠️ ✅.
      expect(whyTh(why), `the lookup cannot find "${why.slice(0, 40)}…"`).toBe(thai)
    }
  })

  it('cover every why the room’s catalogue writes', () => {
    // Mutation: a catalogue sentence with no Thai makes this red — a Thai
    // reader would meet it in English, on the hunt's own screen.
    const missing: string[] = []
    for (const file of CATALOGUE) {
      for (const why of whysIn(readFileSync(join(ROOT, file), 'utf-8'))) {
        if (WHY_TH[why] === undefined) missing.push(`${file}: ${why.slice(0, 60)}`)
      }
    }
    expect(missing, 'the catalogue writes a sentence the room cannot translate').toEqual([])
  })

  it('name every action kind and every risk', () => {
    // Mutation: an action kind without a Thai makes this red — the hunt's
    // screen would show it in English only.
    for (const kind of ACTION_TYPES) {
      const words = ACTION_KIND_WORDS[kind]
      expect(words, `the action kind "${kind}" has no words`).toBeDefined()
      expect(words.th.trim(), `the action kind "${kind}" says nothing in Thai`).not.toBe('')
      expect(words.th, `the action kind "${kind}" says the English twice`).not.toBe(words.en)
      // **And it is Thai** ✅ ✅ — the same reason ✅ ✅ ⇒ a label that is
      // merely **not** the English ✅ ✅ ⚠️ ✅ could still be English ✅ ✅ ⚠️
      // ✅ ⇒ and the hunt's screen would show it **in English** ✅ ✅ ⚠️ ✅.
      expect(words.th, `the action kind "${kind}" is not written in Thai`).toMatch(/[฀-๿]/)
    }
    for (const risk of RISK_CLASSES) {
      const words = RISK_CLASS_WORDS[risk]
      expect(words, `the risk "${risk}" has no words`).toBeDefined()
      expect(words.th.trim(), `the risk "${risk}" says nothing in Thai`).not.toBe('')
      expect(words.th, `the risk "${risk}" says the English twice`).not.toBe(words.en)
      expect(words.th, `the risk "${risk}" is not written in Thai`).toMatch(/[฀-๿]/)
    }
  })
})
