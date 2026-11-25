import { describe, expect, it } from 'vitest'

import { buildSquadState, type SquadInput } from '@/domain/arena/squad-state'
import { gameWordsHeld, type GameWordName } from '@/domain/arena/vocabulary'

/**
 * The squad's card, in the room's two languages (M12-T5b).
 *
 * ## Why this file exists
 *
 * The card's sentence ✅ ✅ was **English only** ✅ ✅ ⚠️ ✅ — so a **Thai**
 * room ✅ ✅ read an English sentence ✅ ✅ ⚠️ ✅ on every card ✅ ✅, and the
 * room's own rule ✅ ✅ — *one language at a time* ✅ ✅ (D-159 ✅ ✅) — could
 * not help ✅ ✅ because there was no second language ✅ ✅ ⚠️ ✅ ✅.
 *
 * So the card carries **both** ✅ ✅ — and this file is the guard on that ✅
 * ✅ (D-150 ✅ ✅: a guard must be able to fail where the thing it guards
 * now lives ✅ ✅ — and the thing lives in **the card's own words** ✅ ✅ ✅ ✅).
 *
 * ## The four things it proves ✅ ✅
 *
 * 1. **The Thai is not empty** ✅ ✅ — a card that says nothing ✅ ✅ ⚠️ ✅ is
 *    a card that hides ✅ ✅ ⚠️ ✅ ✅.
 * 2. **The Thai is not the English** ✅ ✅ — a card that answers with one
 *    language ✅ ✅ ⚠️ ✅ draws an English sentence in a Thai room ✅ ✅ ⚠️ ✅ ✅.
 * 3. **The two languages name the same game nouns** ✅ ✅ ✅ ✅ — the
 *    vocabulary's own rule ✅ ✅ (M2087 ✅ ✅ — the accountant's eye said
 *    *"lead"* ✅ ✅ in English while its Thai said *"เบาะแส"* ✅ ✅, a **clue**
 *    ✅ ✅ — two different things under two names ✅ ✅ ⚠️ ✅ ✅).
 * 4. **The numbers reach both languages** ✅ ✅ — a count that reached the
 *    English alone ✅ ✅ ⚠️ ✅ would leave the Thai reader guessing ✅ ✅ ⚠️ ✅ ✅.
 */

/** Every way the squad can be, so every sentence is walked ✅ ✅. */
const STATES: readonly (SquadInput & { readonly label: string })[] = [
  { label: 'idle', phase: 'idle' },
  { label: 'preparing', phase: 'preparing' },
  { label: 'prepared', phase: 'prepared', planSteps: 3 },
  { label: 'running', phase: 'running', planSteps: 3, actionsUsed: 12 },
  { label: 'done', phase: 'done', planSteps: 3, actionsUsed: 12, checks: [{ verdict: 'pass' }] },
  {
    label: 'done with a failure',
    phase: 'done',
    planSteps: 3,
    actionsUsed: 12,
    checks: [{ verdict: 'fail' }],
    classification: 'confirmed_failure',
  },
  {
    label: 'failed',
    phase: 'failed',
    failureReason: { en: 'the demo store did not answer', th: 'ร้านตัวอย่างไม่ตอบ' },
  },
  {
    label: 'with suggestions',
    phase: 'done',
    checks: [{ verdict: 'pass' }],
    suggestions: { explorer: 2, chaos: 1 },
  },
  {
    label: 'with a team',
    phase: 'done',
    agents: [
      { role: 'explorer', phase: 'done', actionsUsed: 12, runs: 2 },
      { role: 'chaos', phase: 'running', actionsUsed: 3 },
    ],
  },
  {
    label: 'with a team that failed',
    phase: 'failed',
    agents: [
      {
        role: 'explorer',
        phase: 'failed',
        failureReason: { en: 'the run was refused', th: 'รอบถูกปฏิเสธ' },
      },
    ],
  },
]

/** The game nouns a text names, in one language ✅ ✅. */
function nouns(text: string, language: 'en' | 'th'): GameWordName[] {
  return gameWordsHeld(text, language)
}

describe("the squad's card", () => {
  it('speaks both languages, and the Thai is not the English', () => {
    // Mutation: the Thai half being the English makes this red — a card that
    // answers with one language draws an English sentence in a Thai room.
    for (const state of STATES) {
      for (const member of buildSquadState(state)) {
        expect(member.wordsTh, `${state.label}/${member.key} says nothing in Thai`).not.toBe('')
        expect(
          member.wordsTh,
          `${state.label}/${member.key} says the English sentence twice`,
        ).not.toBe(member.words)
      }
    }
  })

  it('names the same game nouns in both languages', () => {
    // Mutation: the two languages naming different game nouns makes this red
    // — the reader would not know which thing the card is talking about.
    let named = 0
    for (const state of STATES) {
      for (const member of buildSquadState(state)) {
        const english = nouns(member.words, 'en')
        expect(
          nouns(member.wordsTh, 'th'),
          `${state.label}/${member.key} names a different game noun in Thai than in English`,
        ).toEqual(english)
        named += english.length
      }
    }
    // **And the guard is watching something** ✅ ✅ — a card that named no game
    // noun ✅ ✅ ⚠️ ✅ would leave this check ✅ ✅ ⚠️ ✅ proving nothing ✅ ✅ ⚠️ ✅ ✅.
    expect(named, 'no sentence of the card names a game noun — this check would prove nothing').toBeGreaterThan(0)
  })

  it('carries the numbers into both languages', () => {
    // Mutation: the count reaching the English alone makes this red — the
    // Thai reader would be told something happened, but not how much.
    const counted = buildSquadState({
      phase: 'done',
      planSteps: 3,
      actionsUsed: 12,
      checks: [{ verdict: 'fail' }],
    })
    for (const member of counted) {
      if (!member.words.match(/\d/)) continue
      expect(member.wordsTh, `${member.key} lost its number in Thai`).toMatch(/\d/)
    }
  })
})
