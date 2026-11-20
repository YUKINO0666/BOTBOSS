import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { WEB_WORLD_FRAME } from '@/domain/missions/web-world'

/**
 * The Web World's screen (GAME.md §7.7).
 *
 * The frame holds the **target under test** — the shop's own pages, in the
 * shop's own colours. They must not be restyled to fit the game, because the
 * player reproduces the defect by hand (D-023 rule 3).
 *
 * But a white page dropped straight into a dark game read as a **hole in the
 * game** rather than as a screen in it, and the player's eye went to the one
 * part of the screen that is not the game. That is the defect this test
 * holds.
 *
 * **The rules proved here** — each one a guard that can be broken on purpose:
 *
 * - the frame sits inside the arena's own screen: a bezel, the arena's
 *   colours, and a bar that says what the frame is;
 * - the frame itself no longer paints a white box — the arena's inset shows
 *   while the target's page is still on its way;
 * - the bar's words come from the domain, in both languages of the room — the
 *   page never writes its own copy, and a bar with no Thai is a bar that
 *   only half of the room can read.
 */

const COMPONENT = fileURLToPath(
  new URL('../../src/app/arena/[missionId]/web-world-live.tsx', import.meta.url),
)

const source = readFileSync(COMPONENT, 'utf-8')

describe('the words on the frame’s bar', () => {
  it('says what the frame is, in both languages', () => {
    // Mutation: the Thai label being dropped makes this red — a bar that
    // only half of the room can read is not a bilingual bar.
    expect(WEB_WORLD_FRAME.labelEn.trim().length).toBeGreaterThan(0)
    expect(WEB_WORLD_FRAME.labelTh.trim().length).toBeGreaterThan(0)
  })

  it('does not print the same words twice', () => {
    // Mutation: the Thai label being copied from the English makes this red —
    // the two languages of the room are not the same words twice.
    expect(WEB_WORLD_FRAME.labelTh).not.toBe(WEB_WORLD_FRAME.labelEn)
    expect(WEB_WORLD_FRAME.labelTh).not.toBe(WEB_WORLD_FRAME.labelEn.toUpperCase())
  })
})

describe('the frame, and the screen it sits in', () => {
  it('sits inside the arena’s own screen', () => {
    // Mutation: the screen being taken away makes this red — the white page
    // would be a hole in the game again.
    expect(source).toContain('data-testid="web-world-screen"')
    expect(source).toContain('border-arena-border')
    expect(source).toContain('bg-arena-inset')
  })

  it('no longer paints a white box', () => {
    // Mutation: the frame’s own background being white again makes this red —
    // a white box is what the eye went to.
    expect(source).not.toContain('bg-white')
  })

  it('says on the bar what the domain says', () => {
    // Mutation: the page writing its own words makes this red — the domain
    // holds the wording, so the page cannot drift from it.
    expect(source).toContain('WEB_WORLD_FRAME.labelEn')
    expect(source).toContain('WEB_WORLD_FRAME.labelTh')
    // **And the frame's own title still says what a reader needs** — the
    // frame is announced by name to a screen reader, not only by the bar.
    expect(source).toContain('title="Demo store under test"')
  })

  it('keeps the frame’s own waiting state on top of the screen', () => {
    // Mutation: the waiting state being taken off the screen makes this red —
    // a state that says what it waits for must cover the frame it waits for.
    expect(source).toContain('pointer-events-none absolute inset-0')
    expect(source).toContain('{waiting}')
  })
})
