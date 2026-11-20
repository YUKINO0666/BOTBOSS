import { describe, expect, it } from 'vitest'

import {
  EMPTY_BOARD,
  boardStorageKey,
  legacyBoardStorageKey,
  readBoard,
  writeBoard,
  type Board,
  type BoardStorage,
} from '@/domain/campaign/board-store'

/**
 * The board is per person (M8, D-071).
 *
 * The PM's question was: *"the board is in the browser — is it per browser or
 * per person?"* The answer is **per person**, and this file proves it: two
 * people in one browser, one hunt, one storage — and neither board holds the
 * other's notes.
 *
 * ## Why the rules are in the domain and not in the page
 *
 * The board is a **person's own notes** (D-052's second rule): not evidence,
 * never in the report, and it lives in the browser. The part worth getting
 * right is **whose** notes it is, and that is a question with an answer — so
 * the answer is made here, in pure code, with the storage handed in from
 * outside. The page is the only place that knows about `window`.
 *
 * ## What the board was before
 *
 * The old key named the **hunt** alone, and the hunt belonged to one person
 * (M8-T2), so the board was that person's own notes — but only **by
 * accident**. Nothing had leaked, and the key now names the person as well,
 * so the guarantee does not depend on the hunt staying private.
 *
 * ## And nobody
 *
 * A caller that belongs to **nobody** — the empty id — has no board at all:
 * nothing is handed over and nothing is written down. Two people who are
 * both signed out on one machine would otherwise share the board under the
 * empty id.
 */

/** A storage that is a map, so a test can see exactly what was written. */
function fakeStorage(): BoardStorage & { items: Map<string, string> } {
  const items = new Map<string, string>()
  return {
    items,
    getItem: (key: string): string | null => items.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      items.set(key, value)
    },
  }
}

/** A storage that refuses everything, the way a locked-down browser does. */
function refusingStorage(): BoardStorage {
  return {
    getItem: (): string | null => {
      throw new Error('the browser will not hand over its storage')
    },
    setItem: (): void => {
      throw new Error('the browser will not hand over its storage')
    },
  }
}

/** One note, so a board is not empty. */
function aBoard(text: string): Board {
  return { notes: [{ id: 'note-1', text, at: 1 }], pins: [] }
}

describe("the detective's board is per person", () => {
  it('gives two people two boards, in one browser, for one hunt', () => {
    const storage = fakeStorage()
    const hunt = 'hunt-one'

    writeBoard(storage, 'ada', hunt, aBoard('ada saw it first'))
    writeBoard(storage, 'grace', hunt, aBoard('grace saw something else'))

    expect(readBoard(storage, 'ada', hunt).notes[0]?.text).toBe('ada saw it first')
    expect(readBoard(storage, 'grace', hunt).notes[0]?.text).toBe('grace saw something else')
  })

  it('shows a person nothing of another person’s notes', () => {
    const storage = fakeStorage()
    const hunt = 'hunt-one'

    writeBoard(storage, 'ada', hunt, aBoard('ada saw it first'))

    // Grace has written nothing, so Grace's board is empty — and empty means
    // "you have not written anything", not "here is Ada's".
    expect(readBoard(storage, 'grace', hunt)).toEqual(EMPTY_BOARD)
  })

  it('gives one person two boards for two hunts', () => {
    const storage = fakeStorage()

    writeBoard(storage, 'ada', 'hunt-one', aBoard('the first hunt'))
    writeBoard(storage, 'ada', 'hunt-two', aBoard('the second hunt'))

    expect(readBoard(storage, 'ada', 'hunt-one').notes[0]?.text).toBe('the first hunt')
    expect(readBoard(storage, 'ada', 'hunt-two').notes[0]?.text).toBe('the second hunt')
  })

  it('names the person and the hunt in the key', () => {
    const key = boardStorageKey('ada', 'hunt-one')

    expect(key).toContain('ada')
    expect(key).toContain('hunt-one')
    expect(boardStorageKey('ada', 'hunt-one')).toBe(key)
    expect(boardStorageKey('grace', 'hunt-one')).not.toBe(key)
    expect(boardStorageKey('ada', 'hunt-two')).not.toBe(key)
  })

  it('cannot be made ambiguous by a separator inside a part', () => {
    // Without encoding, (a:b, c) and (a, b:c) would be the same key, and two
    // people would share one board.
    expect(boardStorageKey('a:b', 'c')).not.toBe(boardStorageKey('a', 'b:c'))
    expect(boardStorageKey('a/b', 'c')).not.toBe(boardStorageKey('a', 'b/c'))
  })
})

describe("the board that was kept before", () => {
  it('is adopted by the person who owns the hunt', () => {
    const storage = fakeStorage()
    // The old key: the hunt's id alone.
    storage.items.set(legacyBoardStorageKey('hunt-one'), JSON.stringify(aBoard('an old note')))

    expect(readBoard(storage, 'ada', 'hunt-one').notes[0]?.text).toBe('an old note')
  })

  it('gives way to the board that is already under the person’s own key', () => {
    const storage = fakeStorage()
    storage.items.set(legacyBoardStorageKey('hunt-one'), JSON.stringify(aBoard('an old note')))
    writeBoard(storage, 'ada', 'hunt-one', aBoard('a new note'))

    expect(readBoard(storage, 'ada', 'hunt-one').notes[0]?.text).toBe('a new note')
  })

  it('is never written to again', () => {
    const storage = fakeStorage()

    writeBoard(storage, 'ada', 'hunt-one', aBoard('a note'))

    // A board that was per person must not go back to a key two people share.
    expect(storage.items.has(legacyBoardStorageKey('hunt-one'))).toBe(false)
    expect(storage.items.has(boardStorageKey('ada', 'hunt-one'))).toBe(true)
  })

  it('is left where it is, and is not deleted', () => {
    const storage = fakeStorage()
    storage.items.set(legacyBoardStorageKey('hunt-one'), JSON.stringify(aBoard('an old note')))

    readBoard(storage, 'ada', 'hunt-one')

    expect(storage.items.has(legacyBoardStorageKey('hunt-one'))).toBe(true)
  })
})

describe('nobody has no board', () => {
  it('is given no board', () => {
    const storage = fakeStorage()
    writeBoard(storage, 'ada', 'hunt-one', aBoard('ada saw it first'))

    // The empty id is the project's spelling of "nobody" (the third one,
    // beside a row's NULL and a value's undefined), and a caller that owns
    // nothing owns no board.
    expect(readBoard(storage, '', 'hunt-one')).toEqual(EMPTY_BOARD)
  })

  it('is not handed the board that was kept before', () => {
    const storage = fakeStorage()
    storage.items.set(legacyBoardStorageKey('hunt-one'), JSON.stringify(aBoard('an old note')))

    // The old board belonged to the person who owned the hunt. A caller that
    // owns nothing does not own the hunt either, so it gets nothing.
    expect(readBoard(storage, '', 'hunt-one')).toEqual(EMPTY_BOARD)
  })

  it('writes nothing', () => {
    const storage = fakeStorage()

    writeBoard(storage, '', 'hunt-one', aBoard('a note'))

    // Two people who are both signed out on one machine would otherwise
    // share the board under the empty id, and the second would read the
    // first's notes.
    expect(storage.items.size).toBe(0)
  })

  it('is not the local operator', () => {
    const storage = fakeStorage()

    // The operator on loopback is a person with a name — `local` — and keeps
    // a board of their own like anybody else.
    writeBoard(storage, 'local', 'hunt-one', aBoard("the operator's note"))

    expect(readBoard(storage, 'local', 'hunt-one').notes[0]?.text).toBe("the operator's note")
    expect(readBoard(storage, '', 'hunt-one')).toEqual(EMPTY_BOARD)
  })
})

describe('a board that cannot be read or written', () => {
  it('is empty rather than an exception', () => {
    expect(readBoard(refusingStorage(), 'ada', 'hunt-one')).toEqual(EMPTY_BOARD)
  })

  it('does not throw when it cannot be written', () => {
    expect(() => writeBoard(refusingStorage(), 'ada', 'hunt-one', aBoard('a note'))).not.toThrow()
  })

  it('says it kept the board', () => {
    // **The write says what it did** ✅ ✅ — a board that cannot be written
    // used to fail quietly, and the player was left typing into a page that
    // was throwing their words away ✅ ✅ ✅.
    expect(writeBoard(fakeStorage(), 'ada', 'hunt-one', aBoard('a note'))).toEqual({ kept: true })
  })

  it('says it could not keep it, and why', () => {
    // **The browser had storage and said no** ✅ ✅.
    expect(writeBoard(refusingStorage(), 'ada', 'hunt-one', aBoard('a note'))).toEqual({
      kept: false,
      reason: 'refused',
    })
    // **And the browser would not give the page its storage at all** ✅ ✅ —
    // a privacy mode, or a page that is not the browser ✅ ✅ ✅.
    expect(writeBoard(null, 'ada', 'hunt-one', aBoard('a note'))).toEqual({
      kept: false,
      reason: 'no_storage',
    })
    // **And there is nobody the board could belong to** ✅ ✅.
    expect(writeBoard(fakeStorage(), '', 'hunt-one', aBoard('a note'))).toEqual({
      kept: false,
      reason: 'no_person',
    })
  })

  it('is empty when there is no storage at all', () => {
    expect(readBoard(null, 'ada', 'hunt-one')).toEqual(EMPTY_BOARD)
  })

  it('is empty when what was stored is not a board', () => {
    const storage = fakeStorage()
    storage.items.set(boardStorageKey('ada', 'hunt-one'), 'not json at all')
    expect(readBoard(storage, 'ada', 'hunt-one')).toEqual(EMPTY_BOARD)

    storage.items.set(boardStorageKey('ada', 'hunt-one'), '"a string"')
    expect(readBoard(storage, 'ada', 'hunt-one')).toEqual(EMPTY_BOARD)

    storage.items.set(boardStorageKey('ada', 'hunt-one'), '{"notes":"not an array"}')
    expect(readBoard(storage, 'ada', 'hunt-one')).toEqual(EMPTY_BOARD)
  })

  it('holds nothing but notes and pins', () => {
    const storage = fakeStorage()

    writeBoard(storage, 'ada', 'hunt-one', aBoard('a note'))

    // The report is a function of the rows; the board must not be able to add
    // a third kind of thing that a reader could mistake for a finding.
    const stored = JSON.parse(storage.items.get(boardStorageKey('ada', 'hunt-one')) ?? '{}') as {
      notes?: unknown
      pins?: unknown
    }
    expect(Object.keys(stored).sort()).toEqual(['notes', 'pins'])
  })
})
