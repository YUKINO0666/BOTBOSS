import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { describe, expect, it } from 'vitest'

import { GameNav } from '@/app/_components/game-nav'
import { ARENA_DOORS } from '@/domain/arena/doors'
import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The shared **navigation bar** (GAME.md §7.9).
 *
 * The PM's row: *"no screen has a shared navigation bar — every screen has
 * to be reached from its own link."* The bar lives in the root layout, so
 * every screen carries the same doors.
 *
 * **The rules proved here** — each one a guard that can be broken on purpose:
 *
 * - **the doors are one list** ✅ ✅ — the domain's ✅ ✅, so a door cannot be
 *   called one thing on one screen and another thing on another ✅ ✅ ✅;
 * - **every door is drawn, in both languages** ✅ ✅ — the room is bilingual ✅
 *   ✅, and the game's text is always English and Thai ✅ ✅ ✅;
 * - **the hunt's Thai is the vocabulary's word** ✅ ✅ — it was spelled two ways
 *   once ✅ ✅, and the vocabulary is where the spelling lives ✅ ✅ ✅;
 * - **the layout draws it** ✅ ✅ — every screen carries it ✅ ✅ ✅;
 * - and it **follows the design's own rules** ✅ ✅ — movement is by link ✅ ✅,
 *   a link that stands alone is a target ✅ ✅, and bold belongs to a title ✅
 *   ✅ ✅.
 */

const LAYOUT = readFileSync(
  fileURLToPath(new URL('../../src/app/layout.tsx', import.meta.url)),
  'utf-8',
)

const NAV = readFileSync(
  fileURLToPath(new URL('../../src/app/_components/game-nav.tsx', import.meta.url)),
  'utf-8',
)

describe("the arena's doors", () => {
  it('is one list, and the hunt is first', () => {
    // Mutation: the hunt moving out of the first place makes this red — the
    // bar would start with something other than the thing the player came
    // for.
    expect(ARENA_DOORS[0]?.id).toBe('hunt')
    // **And every door leads somewhere** ✅ ✅.
    for (const door of ARENA_DOORS) {
      expect(door.href.startsWith('/'), `${door.id} does not lead anywhere`).toBe(true)
    }
  })

  it('names the hunt in the vocabulary’s own word', () => {
    // Mutation: the hunt's Thai spelled out in the doors makes this red — the
    // spelling would live in two places, and it drifted once already.
    expect(ARENA_DOORS[0]?.th).toBe(GAME_WORDS.hunt.th)
  })

  it('gives every door both languages', () => {
    // Mutation: a door losing its Thai makes this red — a half-word is a
    // word the player cannot read.
    for (const door of ARENA_DOORS) {
      expect(door.en.trim().length, `${door.id} has no English`).toBeGreaterThan(0)
      expect(door.th.trim().length, `${door.id} has no Thai`).toBeGreaterThan(0)
    }
  })
})

describe('the shared navigation bar', () => {
  it('draws every door, in both languages', () => {
    // Mutation: a door going missing from the bar makes this red — the bar
    // would be the old gap: a screen reached only from its own link.
    const markup = renderToStaticMarkup(createElement(GameNav))

    expect(markup).toContain('data-testid="game-nav"')
    for (const door of ARENA_DOORS) {
      expect(markup, `the bar does not carry "${door.id}"`).toContain(
        `data-testid="game-nav-${door.id}"`,
      )
      expect(markup, `the bar does not say "${door.en}"`).toContain(door.en)
      // **And the Thai is marked as Thai** ✅ ✅ — a screen reader reads it in
      // Thai ✅ ✅ ✅.
      expect(markup, `the bar does not say "${door.th}"`).toContain(door.th)
      expect(markup).toContain(`lang="th">${door.th}</span>`)
    }
  })

  it('names the landmark, so a screen reader can tell it from another bar', () => {
    // Mutation: the nav losing its name makes this red — two bars on one
    // page would be two landmarks the reader could not tell apart.
    const markup = renderToStaticMarkup(createElement(GameNav))

    // **The apostrophe is escaped in the rendered markup** ✅ — so the
    // assertion takes either spelling ✅, and still fails when the name is
    // gone ✅ ✅.
    expect(markup).toMatch(/aria-label="The arena(?:&#x27;|')s doors"/)
    expect(markup).toContain('<nav')
  })

  it('is drawn by the layout, so every screen carries it', () => {
    // Mutation: the layout not drawing the bar makes this red — every screen
    // would have to be reached from its own link again.
    expect(LAYOUT).toContain('<GameNav />')
    expect(LAYOUT).toContain("import { GameNav } from './_components/game-nav'")
  })

  it('follows the design’s own rules for a link', () => {
    // Mutation: the door losing its hit area makes this red — a link that
    // stands alone is a target, and a thumb has to find it.
    expect(NAV).toContain('min-h-6')
    // **Movement is by link** ✅ ✅ — the doors are links ✅ ✅.
    expect(NAV).toContain('<Link')
    // **And bold belongs to a title** ✅ ✅ — a door is a label ✅ ✅.
    expect(NAV).not.toContain('font-bold')
  })

  it('asks the domain for the words', () => {
    // Mutation: the bar spelling a door's name itself makes this red — a word
    // that is copied into a second file is a word that can drift.
    expect(NAV).toContain('ARENA_DOORS')
    for (const door of ARENA_DOORS) {
      expect(NAV, `the bar writes "${door.en}" itself`).not.toContain(`'${door.en}'`)
    }
  })
})
