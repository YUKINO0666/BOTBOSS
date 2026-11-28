import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { NextMoveCard } from '@/app/_components/next-move-card'
import { NEXT_MOVE_ACTION_LABELS, type NextMove } from '@/domain/arena/next-move'

/**
 * The **next-move card** — one card, at the top of the screen (GAME.md §8
 * item A).
 *
 * ## What this file holds
 *
 * Two things ✅ ✅: the card **draws what the domain said** ✅ ✅, and the
 * screens **draw the card** ✅ ✅. The second half is a **source** guard ✅
 * ✅ — the house's own pattern (M1545 ✅ ✅) ✅ ✅ — because a card that is
 * built and never drawn is a card nobody sees ✅ ✅ ✅.
 *
 * ## The words are the domain's
 *
 * **Every sentence on the card is looked up** ✅ ✅ — the state, the one
 * action and the button's label all come from
 * `src/domain/arena/next-move.ts` ✅ ✅ — and the card **adds none of its
 * own** ✅ ✅ ✅.
 */

/** The hunt's screen. */
const CLIENT = readFileSync(
  fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url)),
  'utf-8',
)

/** The mission door. */
const PAGE = readFileSync(
  fileURLToPath(new URL('../../src/app/arena/[missionId]/page.tsx', import.meta.url)),
  'utf-8',
)

/** The mission door's own card. */
const MISSION_CARD = readFileSync(
  fileURLToPath(new URL('../../src/app/arena/[missionId]/next-move.tsx', import.meta.url)),
  'utf-8',
)

/** A card, in one state, for the drawing tests. */
function aMove(overrides: Partial<NextMove> = {}): NextMove {
  return {
    state: 'choose-probe',
    action: { kind: 'choose-probe', region: 'campaign-market' },
    phrase: { en: 'Choose a probe in the market.', th: 'เลือกเบาะในตลาด' },
    actionLabel: NEXT_MOVE_ACTION_LABELS['choose-probe'],
    otherLabel: { en: 'See the other options', th: 'ดูตัวเลือกอื่น' },
    ...overrides,
  }
}

describe('the next-move card', () => {
  it('draws the domain’s sentence, in both languages', () => {
    // Mutation: the card drawing a sentence of its own instead of the
    // domain's makes this red — a card that says something the run does not
    // know is a card that lies.
    const markup = renderToStaticMarkup(createElement(NextMoveCard, { move: aMove() }))

    expect(markup).toContain('Choose a probe in the market.')
    expect(markup).toContain('เลือกเบาะในตลาด')
    // **The pair stands together** ✅ ✅ — the design system's own rule ✅ ✅.
    expect(markup).toContain('data-bilingual="en-th"')
    // **Three pairs** ✅ ✅ — the card's **sentence** ✅ ✅, the **action's**
    // label ✅ ✅ and the **other options'** label ✅ ✅ ⇒ every sentence the
    // card draws carries **both** languages ✅ ✅ ⇒ a card that drew the
    // action's label in English only ✅ ✅ ⚠️ ✅ would show a Thai player a
    // button they cannot read ✅ ✅ ⚠️ ✅ (D-159 ✅ ✅).
    expect((markup.match(/lang="th"/g) ?? []).length).toBe(3)
    expect((markup.match(/lang="en"/g) ?? []).length).toBe(3)
    expect((markup.match(/data-bilingual="en-th"/g) ?? []).length).toBe(3)
  })

  it('names the one action, and the way back to the others', () => {
    // Mutation: the card dropping the action's label makes this red — a card
    // that points at something and says nothing is a puzzle, not a card.
    const markup = renderToStaticMarkup(createElement(NextMoveCard, { move: aMove() }))

    // **The button's own text** ✅ ✅ — and not the whole page ✅ ✅: the
    // card's **sentence** happens to begin with the same words ✅ ✅, so a
    // check that read the whole markup would pass even when the button said
    // nothing ✅ ⚠️ ✅ — and a check that cannot fail is not a check ✅ ✅
    // (rule 9) ✅ ✅.
    const button = /<button[^>]*data-testid="next-move-action"[^>]*>(.*?)<\/button>/s.exec(markup)
    expect(button?.[1] ?? '').toContain(NEXT_MOVE_ACTION_LABELS['choose-probe'].en)
    // **And in Thai** ✅ ✅ — the button's own text ✅ ✅, in both languages ✅
    // ✅ ⇒ the room draws one language at a time ✅ ✅ (D-159 ✅ ✅).
    expect(button?.[1] ?? '').toContain(NEXT_MOVE_ACTION_LABELS['choose-probe'].th)
    expect(markup).toContain('See the other options')
    expect(markup).toContain('ดูตัวเลือกอื่น')
    expect(markup).toContain('data-testid="next-move-action"')
  })

  it('points at a place on the screen, or at a page — and never at both', () => {
    // Mutation: the card turning a place into a link makes this red — and a
    // card that names two things at once is a card that points nowhere.
    const place = renderToStaticMarkup(createElement(NextMoveCard, { move: aMove() }))
    // **The pointer names the region it points at** ✅ ✅ — under **its own
    // name** ✅ ✅ (`data-target-region`, not `data-region`) ✅ ✅ ⇒ because
    // the card's own query is `[data-region="…"]` ✅ ✅ ⇒ and the button comes
    // first in the page ✅ ✅ ⇒ ⇒ a button that wore the target's name too
    // ✅ ✅ ⚠️ ✅ would be what the query found ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the card
    // would point at **itself** ✅ ✅ ⚠️ ✅ ⇒ ⇒ **the e2e found exactly that**
    // ✅ ✅ ⇒ ⇒ so the two names are apart ✅ ✅ (D-209 §6 ✅ ✅).
    expect(place).toContain('data-target-region="campaign-market"')
    expect(place).not.toContain('href=')

    const page = renderToStaticMarkup(
      createElement(NextMoveCard, {
        move: aMove({ action: { kind: 'read-the-report', href: '/runs/run-1' } }),
      }),
    )
    expect(page).toContain('href="/runs/run-1"')
    // **A page carries neither name** ✅ ✅ — it points at no region ✅ ✅ ⇒
    // and it must not wear the target's name either ✅ ✅ ⚠️ ✅ ⇒ because that
    // name means *"I am this region"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the card's query
    // would find it ✅ ✅ ⚠️ ✅ ⇒ ⇒ and scroll to itself ✅ ✅ ⚠️ ✅.
    expect(page).not.toContain('data-target-region=')
    expect(page).not.toContain('data-region=')
  })

  it('says which state it is in', () => {
    // Mutation: the card dropping its state makes this red — a card that
    // cannot be asked what it is cannot be tested.
    const markup = renderToStaticMarkup(createElement(NextMoveCard, { move: aMove() }))

    expect(markup).toContain('data-testid="next-move-card"')
    expect(markup).toContain('data-state="choose-probe"')
  })
})

describe('the screens draw the card', () => {
  it('the hunt draws it, above the market', () => {
    // Mutation: the hunt not drawing the card makes this red — a card that
    // is built and never drawn is a card nobody sees.
    expect(CLIENT).toContain("import { NextMoveCard } from '@/app/_components/next-move-card'")
    expect(CLIENT).toContain('<NextMoveCard move={nextMove} />')
    // **And the hunt asks the domain** ✅ ✅ — the card is not assembled by
    // the page ✅ ✅.
    expect(CLIENT).toContain('nextMoveForHunt({')
  })

  it('the mission door draws it, in the slot it left for it', () => {
    // Mutation: the mission door not drawing the card makes this red — the
    // slot was the place, and the card is the thing (GAME.md §8 item I).
    expect(PAGE).toContain('<MissionNextMove nextRaidHref={nextRaidHref} />')
    expect(PAGE).toContain('data-testid="next-move-slot"')
    expect(MISSION_CARD).toContain('nextMoveForMission({')
  })

  it('the card itself writes no sentence of its own', () => {
    // **No Thai in the card** ✅ ✅ — the room is bilingual ✅ ✅, and a Thai
    // written into a component is a sentence no test could fail ✅ ✅ (rule 9)
    // ✅ ✅. Every Thai on this card comes from the domain ✅ ✅.
    const card = readFileSync(
      fileURLToPath(new URL('../../src/app/_components/next-move-card.tsx', import.meta.url)),
      'utf-8',
    )
    expect(card).not.toMatch(/[฀-๿]/)
  })
})
