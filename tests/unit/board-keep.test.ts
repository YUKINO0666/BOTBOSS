import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { describe, expect, it } from 'vitest'

import { DetectiveBoard, type BoardApi } from '@/app/campaign/board'
import { type BoardPin } from '@/domain/campaign/board-store'

/**
 * The board **says what it did** (GAME.md §7.9).
 *
 * The PM's row: *"the board has no save button and no empty state of the
 * pinned list — it writes to `localStorage` silently."*
 *
 * Two things are proved here, and each one is a guard that can be broken on
 * purpose:
 *
 * - **The pinned list is always there** ✅ ✅ — a list that appears only when
 *   it has something in it tells the player nothing: the section was there
 *   and it was not, and the player cannot tell whether the board lost their
 *   pins or never had any ✅ ✅ ✅;
 * - and **the board says whether it kept what the player wrote** ✅ ✅ — a
 *   board that cannot be written used to fail quietly ✅ ✅, and the player
 *   was left typing into a page that was throwing their words away ✅ ✅ ✅.
 */

const PIN: BoardPin = {
  id: 'pin-run-1-0',
  runId: 'run-1',
  checkIndex: 0,
  says: 'the total does not match the lines above it',
  at: 1,
}

/** The page's own source — the wiring the browser honours. */
const source = readFileSync(
  fileURLToPath(new URL('../../src/app/campaign/board.tsx', import.meta.url)),
  'utf-8',
)

/** A board the page can draw. */
function aBoard(overrides: Partial<BoardApi> = {}): BoardApi {
  return {
    notes: [],
    pins: [],
    ready: true,
    write: undefined,
    addNote: () => undefined,
    removeNote: () => undefined,
    togglePin: () => undefined,
    unpin: () => undefined,
    isPinned: () => false,
    ...overrides,
  }
}

/** The board, as the page draws it. */
function draw(board: BoardApi): string {
  return renderToStaticMarkup(
    createElement(DetectiveBoard, {
      board,
      language: 'th',
      onAddNote: () => undefined,
      onRemoveNote: () => undefined,
      onUnpin: () => undefined,
    }),
  )
}

describe("the board's own answer", () => {
  it('shows the pinned list even when nothing is pinned', () => {
    // Mutation: the pinned list going away when it is empty makes this red —
    // the player cannot tell whether the board lost their pins or never had
    // any.
    const markup = draw(aBoard())

    expect(markup).toContain('data-testid="board-pins"')
    expect(markup).toContain('data-testid="board-pins-empty"')
    // **Both languages** ✅ ✅ — the room draws one language at a time ✅ ✅
    // (D-159 ✅ ✅) ⇒ a board that said only the English ✅ ✅ ⚠️ ✅ would
    // show a Thai player a sentence they cannot read ✅ ✅ ⚠️ ✅.
    //
    // **The words are pinned here** ✅ ✅ — **not** read back from the module
    // ✅ ✅ ⚠️ ✅ ⇒ a module whose Thai was emptied ✅ ✅ ⚠️ ✅ would still
    // satisfy a guard that asks the module ✅ ✅ ⚠️ ✅ ⇒ and the guard would
    // prove nothing ✅ ✅ ⚠️ ✅ ✅ ✅ (the same finding the vocabulary guard
    // had ✅ ✅ — *"the test now pins the **literal**"* ✅ ✅).
    expect(markup).toContain('Nothing pinned yet.')
    expect(markup).toContain('ยังไม่มีอะไรถูกปักหมุด')
  })

  it('says nothing is pinned, and lists what is', () => {
    // Mutation: the empty state showing while something is pinned makes this
    // red — the board would say "nothing pinned" while showing a pin.
    const withPin = draw(aBoard({ pins: [PIN] }))
    expect(withPin).toContain(PIN.says)
    expect(withPin).not.toContain('data-testid="board-pins-empty"')

    // **And the empty state is gone once there is a pin** ✅ ✅.
    const without = draw(aBoard())
    expect(without).not.toContain(PIN.says)
  })

  it('says it kept what the player wrote', () => {
    // Mutation: the kept line going away makes this red — the write is
    // silent again.
    const markup = draw(aBoard({ write: { kept: true } }))

    expect(markup).toContain('data-testid="board-kept"')
    expect(markup).toContain('Kept in this browser.')
    expect(markup).toContain('เก็บไว้ในเบราว์เซอร์นี้')
    expect(markup).not.toContain('data-testid="board-not-kept"')
  })

  it('says it could not keep it, and why', () => {
    // Mutation: the refused line going away makes this red — a board that
    // cannot be written fails quietly again, and the player loses their
    // notes without being told.
    const markup = draw(aBoard({ write: { kept: false, reason: 'no_storage' } }))

    expect(markup).toContain('data-testid="board-not-kept"')
    expect(markup).toContain('This browser will not keep a board')
    expect(markup).toContain('เบราว์เซอร์นี้จะไม่เก็บกระดานไว้')
    expect(markup).not.toContain('data-testid="board-kept"')
  })

  it('says nothing about a write that has not happened', () => {
    // Mutation: the board claiming it kept something before it wrote
    // anything makes this red — a label that can lie is worse than no label.
    const markup = draw(aBoard())

    expect(markup).not.toContain('data-testid="board-kept"')
    expect(markup).not.toContain('data-testid="board-not-kept"')
  })

  it('keeps the notes list the way it was', () => {
    // **The notes list already had an empty state** ✅ ✅ — this change must
    // not take it away ✅ ✅ ✅.
    const markup = draw(aBoard())

    expect(markup).toContain('data-testid="board-notes"')
    expect(markup).toContain('data-testid="board-notes-empty"')
  })

  it('hands the write’s answer to the page', () => {
    // **The wiring** ✅ ✅ — the board's own answer has to reach the page,
    // and the page is the only place that knows about the browser ✅ ✅ ✅.
    // **The browser honours it in the e2e** ✅ ✅ (`e2e/board.spec.ts`) ✅ ✅ ✅.
    expect(source).toContain('setWrite(saveBoard(')
  })
})
