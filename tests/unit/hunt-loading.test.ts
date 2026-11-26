import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { describe, expect, it } from 'vitest'

import CampaignLoading from '@/app/campaign/loading'
import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The hunt's **loading state** (GAME.md §7.9).
 *
 * The hunt is the game's **main screen** ✅ ✅ — the door the player comes
 * through to play the whole thing ✅ ✅ ✅ — and until now it said **nothing**
 * while it was coming ✅ ✅: no `loading.tsx` ✅ ✅, so the page went from
 * blank to everything ✅ ✅ ✅.
 *
 * **The rules proved here** — each one a guard that can be broken on purpose:
 *
 * - the state **exists** ✅ ✅, and it has the **same landmarks** as the hunt
 *   it stands in for ✅ ✅ — so the skip link and the keyboard's way in still
 *   work ✅ ✅ ✅;
 * - it **mirrors the hunt's two columns** ✅ ✅ — the command area on the
 *   narrow side ✅ ✅, the hunt's panels on the wide one ✅ ✅ — so nothing
 *   moves when the real screen arrives ✅ ✅ ✅;
 * - it **never answers to the real regions' names** ✅ ✅ — a locator that
 *   meant *"the hunt's command area"* ✅ ✅ must not land on a **skeleton**
 *   ✅ ✅ ✅;
 * - it **says what it is waiting for** ✅ ✅ — a loading state that names
 *   nothing is a spinner with better manners ✅ ✅ ✅;
 * - and it **shows no number** ✅ ✅ — a shape must never be mistakable for a
 *   finding ✅ ✅ ✅.
 */

const SKELETON = fileURLToPath(new URL('../../src/app/campaign/loading.tsx', import.meta.url))

const HUNT = fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url))

/** The room's own copy ✅ ✅ — **one home** ✅ ✅ for the room's words ✅ ✅. */
const COPY = fileURLToPath(new URL('../../src/domain/arena/room-copy.ts', import.meta.url))

const source = readFileSync(SKELETON, 'utf-8')
const hunt = readFileSync(HUNT, 'utf-8')
const copy = readFileSync(COPY, 'utf-8')

/** The hunt's own regions — the names a skeleton must not answer to. */
const REAL_REGIONS = [
  'campaign-command-area',
  'campaign-pool',
  'campaign-boss-bar',
  'campaign-market',
  'next-move-card',
]

describe("the hunt's loading state", () => {
  it('exists, and stands in the same landmarks', () => {
    // Mutation: the state going away makes this red — the hunt's main
    // screen says nothing while it is coming.
    expect(source).toContain('data-testid="campaign-loading"')
    // **The same landmarks** ✅ ✅ — the skip link points at `#main` ✅ ✅ and
    // the keyboard's way in is `tabIndex={-1}` ✅ ✅ ✅.
    expect(source).toContain('id="main"')
    expect(source).toContain('tabIndex={-1}')
    expect(source).toContain('<main')
  })

  it('mirrors the hunt’s two columns', () => {
    // Mutation: the skeleton showing one column makes this red — the page
    // would move when the real screen arrives.
    expect(source).toContain('lg:grid-cols-[1fr_2fr]')
    // **And the hunt itself really is two columns** ✅ ✅ — the skeleton is
    // not guessing at a shape the hunt does not have ✅ ✅ ✅.
    expect(hunt).toContain('lg:grid-cols-[1fr_2fr]')
  })

  it('never answers to the real regions’ names', () => {
    // Mutation: the skeleton taking one of the hunt's own names makes this
    // red — two states answering to one id is how a state that says what it
    // waits for ends up looking like one that does not.
    for (const region of REAL_REGIONS) {
      expect(source, `the skeleton answers to "${region}"`).not.toContain(`data-testid="${region}"`)
    }
  })

  it('says what it is waiting for', () => {
    // Mutation: the sentence going away makes this red — a loading state
    // that names nothing is a spinner with better manners.
    //
    // **The guard moved with the sentence** ✅ ✅ (rule 10 ✅ ✅) — the state
    // wrote its own sentence ✅ ✅ ⚠️ ✅ ⇒ and now **asks** the room's copy
    // ✅ ✅ ⇒ ⇒ and the room's copy is **one home** ✅ ✅ ⇒ so the state asks
    // ✅ ✅ ⇒ and the copy holds it ✅ ✅ ⇒ ⇒ and **both** are held here ✅ ✅
    // ⇒ ⇒ and either going away makes this red ✅ ✅ ✅ ✅.
    expect(source, 'the state does not ask the room’s copy').toContain('theHuntIsLoading')
    expect(copy, 'the room’s copy has no sentence for the hunt’s loading state').toContain(
      'theHuntIsLoading',
    )
    expect(copy, 'the room’s copy does not say the hunt’s name in English').toContain(
      'Loading the hunt',
    )
    // **And it says it in both languages** ✅ ✅ — the room is bilingual ✅ ✅.
    // **The rendered markup** ✅ ✅, not the source ✅ ✅ — the state **asks**
    // the room's copy ✅ ✅ (D-175 ✅ ✅) and the **screen** says it ✅ ✅ ✅.
    const markup = renderToStaticMarkup(createElement(CampaignLoading))
    expect(markup, 'the state does not say the hunt’s name in Thai').toContain(GAME_WORDS.hunt.th)
    expect(copy, 'the room’s copy does not ask the vocabulary for the hunt’s word').toContain(
      'GAME_WORDS.hunt.th',
    )
  })

  it('shows no number that could be mistaken for the hunt’s', () => {
    // Mutation: the skeleton printing a number makes this red — a reader
    // must never take a shape for a finding.
    const numbers = source.match(/>\d+</g) ?? []
    expect(numbers, `the skeleton prints a number: ${numbers.join(', ')}`).toEqual([])
  })
})
