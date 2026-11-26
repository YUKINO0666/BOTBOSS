'use client'

import { useCallback, useState, useSyncExternalStore } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { placeholderFor, roomCopy } from '@/domain/arena/room-copy'
import { roomCopyWithFor } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'

import {
  BOARD_WORDS,
  EMPTY_BOARD,
  boardStorageKey,
  readBoard,
  writeBoard,
  type Board,
  type BoardPin,
  type BoardStorage,
  type BoardWrite,
} from '@/domain/campaign/board-store'
import type { CampaignCardView } from '@/domain/campaign/campaign-view'

/**
 * The detective's board.
 *
 * D-052's second rule: *"the player's own notes and pinned evidence live in
 * the browser, never in the database, so the report cannot read them."*
 *
 * ## Why it is in the browser and not in the rows
 *
 * A note is **not evidence**. It is what the player suspects before the
 * evidence exists, or what they want to remember about a run that is not a
 * finding. If a note went into the database, then the report — which is a
 * function of the rows — would carry it, and a report that carries a
 * player's guess is a report that claims something nobody established.
 *
 * So the board lives in `localStorage`, and the report builder cannot read it
 * because the report builder has never heard of it. A note survives a reload
 * of the page, and it does not survive the arena's database — because the
 * arena's database never had it.
 *
 * ## The pins
 *
 * A **pin** is a pointer to a card: which run, which check, and what the
 * check was about. It is the same shape as a note in that it is the
 * player's own bookkeeping, and it names a card rather than claiming a
 * finding of its own.
 *
 * ## And whose board it is
 *
 * The board's **key names the person** and the hunt (M8, D-071), and the rules
 * that go with it live in `src/domain/campaign/board-store.ts` — where they
 * can be proved without a browser. This file is the part that has to be a
 * React part.
 */

/**
 * The boards this page has read, and the listeners waiting on them.
 *
 * `localStorage` does not tell a page when it changed, so the arena keeps its
 * own small store: one snapshot per board, and the listeners to tell when it
 * moves. The snapshot is a **stable object** — `useSyncExternalStore`
 * compares it by reference, and a store that returned a fresh object on every
 * read would re-render forever.
 *
 * The maps are keyed by the **board's own key**, so two people in one browser
 * do not share a snapshot: the key names the person and the hunt (M8, D-071).
 */
const snapshots = new Map<string, Board>()
const listeners = new Map<string, Set<() => void>>()

/** Tell everybody who is looking at this board that it moved. */
function announce(key: string): void {
  for (const listener of listeners.get(key) ?? []) listener()
}

/** Listen for the board moving. */
function subscribe(key: string, onChange: () => void): () => void {
  const set = listeners.get(key) ?? new Set<() => void>()
  set.add(onChange)
  listeners.set(key, set)

  return () => {
    set.delete(onChange)
  }
}

/**
 * The browser's own storage, when it will hand it over.
 *
 * `null` when there is no browser (the server-rendered page), and `null` when
 * the browser refuses — a privacy mode that will not give the page its
 * storage is a browser that cannot keep a board, and the page says so rather
 * than showing an empty board that looks like a lost one.
 */
function browserStorage(): BoardStorage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The board, as the page sees it. */
function snapshotOf(personId: string, campaignId: string): Board {
  const key = boardStorageKey(personId, campaignId)
  const known = snapshots.get(key)
  if (known !== undefined) return known

  const board = readBoard(browserStorage(), personId, campaignId)
  snapshots.set(key, board)
  return board
}

/** Write the board down, and tell the page. */
function saveBoard(personId: string, campaignId: string, board: Board): BoardWrite {
  const key = boardStorageKey(personId, campaignId)
  snapshots.set(key, board)
  const write = writeBoard(browserStorage(), personId, campaignId, board)
  announce(key)
  return write
}

/** What the board can do. */
export type BoardApi = Board & {
  /** Whether the board has been read back yet. */
  ready: boolean
  /**
   * What happened the last time the board was written down.
   *
   * `undefined` until the first write: the board has not been written yet, so
   * there is nothing to report. After that it is the last write's answer —
   * and a write that was **not** kept is a note the player would lose when
   * they close the page, so the board says so.
   */
  write: BoardWrite | undefined
  /** Write a note down. */
  addNote: (text: string) => void
  /** Take a note away. */
  removeNote: (id: string) => void
  /** Pin a card, or let it go. */
  togglePin: (card: CampaignCardView) => void
  /** Let a pinned card go. */
  unpin: (runId: string, checkIndex: number) => void
  /** Whether a card is pinned. */
  isPinned: (card: CampaignCardView) => boolean
}

/**
 * The board, held in the browser.
 *
 * The board is read through `useSyncExternalStore`, so the server-rendered
 * page and the browser never disagree about what it holds: the server knows
 * nothing about the board and renders an empty one, and the browser fills it
 * in once the page has mounted.
 *
 * **The person is an argument, not a guess.** The board's key names the
 * person who owns it, and the id comes from the caller's own cookie — the
 * page asks once (`src/app/_lib/scope.ts`) and hands the id down. Two people
 * in one browser get two boards, and neither board holds the other's notes.
 */
export function useBoard(campaignId: string, personId: string): BoardApi {
  const board = useSyncExternalStore(
    (onChange) => subscribe(boardStorageKey(personId, campaignId), onChange),
    () => snapshotOf(personId, campaignId),
    () => EMPTY_BOARD,
  )

  // **What the last write did.** It is the board's own answer, and it is
  // `undefined` until the first write — the board has not been written yet,
  // so there is nothing to report.
  const [write, setWrite] = useState<BoardWrite | undefined>(undefined)

  const save = useCallback(
    (next: Board): void => {
      setWrite(saveBoard(personId, campaignId, next))
    },
    [campaignId, personId],
  )

  const addNote = useCallback(
    (text: string): void => {
      const trimmed = text.trim()
      if (trimmed === '') return
      save({
        ...board,
        notes: [
          ...board.notes,
          { id: `note-${Date.now().toString(36)}`, text: trimmed, at: Date.now() },
        ],
      })
    },
    [board, save],
  )

  const removeNote = useCallback(
    (id: string): void => {
      save({ ...board, notes: board.notes.filter((note) => note.id !== id) })
    },
    [board, save],
  )

  const isPinned = useCallback(
    (card: CampaignCardView): boolean =>
      board.pins.some((pin) => pin.runId === card.runId && pin.checkIndex === card.checkIndex),
    [board],
  )

  const togglePin = useCallback(
    (card: CampaignCardView): void => {
      const already = board.pins.some(
        (pin) => pin.runId === card.runId && pin.checkIndex === card.checkIndex,
      )
      save({
        ...board,
        pins: already
          ? board.pins.filter(
              (pin) => !(pin.runId === card.runId && pin.checkIndex === card.checkIndex),
            )
          : [
              ...board.pins,
              {
                id: `pin-${card.runId}-${card.checkIndex}`,
                runId: card.runId,
                checkIndex: card.checkIndex,
                says: card.says ?? card.kind,
                at: Date.now(),
              },
            ],
      })
    },
    [board, save],
  )

  const unpin = useCallback(
    (runId: string, checkIndex: number): void => {
      save({
        ...board,
        pins: board.pins.filter(
          (pin) => !(pin.runId === runId && pin.checkIndex === checkIndex),
        ),
      })
    },
    [board, save],
  )

  return { ...board, ready: true, write, addNote, removeNote, togglePin, unpin, isPinned }
}

/**
 * The board, as it is drawn.
 *
 * The note says, in as many words, that this is the player's own: it is
 * never evidence and it never reaches the report.
 *
 * ## And what it says about itself
 *
 * **The write is not silent.** A board that cannot be written used to fail
 * quietly — the notes were on the page, the page said they lived in the
 * browser, and they were gone when the page closed. The board now says
 * whether it kept what the player wrote, and says so when the browser
 * refuses.
 *
 * **The pinned list is always there.** A list that appears only when it has
 * something in it tells the player nothing: the section was there and it was
 * not, and the player cannot tell whether the board lost their pins or never
 * had any.
 */
export function DetectiveBoard({
  board,
  language,
  onAddNote,
  onRemoveNote,
  onUnpin,
}: {
  board: BoardApi
  /**
   * The reader's language ✅ ✅ — so the **placeholder** ✅ ✅ ⚠️ ✅ says what
   * the rest of the field says ✅ ✅.
   */
  language: RoomLanguage
  onAddNote: (text: string) => void
  onRemoveNote: (id: string) => void
  onUnpin: (pin: BoardPin) => void
}) {
  const [draft, setDraft] = useState('')

  return (
    <section className="arena-panel p-4" data-testid="campaign-board">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="theDetectiveBoard" className="text-sm font-semibold" />
      </h2>
      <Bilingual
        en={roomCopy('theBoardInOneSentence').en}
        th={roomCopy('theBoardInOneSentence').th}
        className="mt-1 max-w-sm text-xs text-slate-400"
      />

      <div className="mt-3 space-y-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={2}
          placeholder={placeholderFor('theBoardNotePlaceholder', language)}
          className="w-full rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-slate-200"
          data-testid="board-note-input"
          aria-label="A note for your board"
        />
        <button
          type="button"
          onClick={() => {
            onAddNote(draft)
            setDraft('')
          }}
          disabled={draft.trim() === ''}
          className="arena-action rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
          data-testid="board-add-note"
        >
          <RoomCopyText name="pinTheNote" className="text-xs font-semibold" />
        </button>
      </div>

      <ul className="mt-3 space-y-1" data-testid="board-notes">
        {board.notes.map((note) => (
          <li key={note.id} className="flex items-start gap-2 max-w-sm text-xs text-slate-300">
            <span className="flex-1">{note.text}</span>
            <button
              type="button"
              onClick={() => onRemoveNote(note.id)}
              className="text-slate-400 hover:text-arena-warn"
              data-testid={`board-remove-note-${note.id}`}
              aria-label={roomCopyWithFor('boardTakeTheNoteAway', { text: note.text }, language)}
            >
              ×
            </button>
          </li>
        ))}
        {board.notes.length === 0 ? (
          <li className="max-w-sm text-xs text-slate-400" data-testid="board-notes-empty">
            <RoomCopyText name="noNoteYet" className="text-xs" />
          </li>
        ) : null}
      </ul>

      {/* **The pinned list is always there.** A list that appears only when it
          has something in it tells the player nothing: the section was there
          and it was not, and the player cannot tell whether the board lost
          their pins or never had any. */}
      <h3 className="mt-3 text-xs font-semibold text-slate-300">
        <RoomCopyText name="pinned" className="text-xs font-semibold" />
      </h3>
      <ul className="mt-1 space-y-1" data-testid="board-pins">
        {board.pins.map((pin) => (
          <li key={pin.id} className="flex items-start gap-2 max-w-sm text-xs text-slate-300">
            <span className="flex-1">{pin.says}</span>
            <button
              type="button"
              onClick={() => onUnpin(pin)}
              className="text-slate-400 hover:text-arena-warn"
              data-testid={`board-unpin-${pin.id}`}
              aria-label={roomCopyWithFor('boardUnpin', { text: pin.says }, language)}
            >
              ×
            </button>
          </li>
        ))}
        {board.pins.length === 0 ? (
          <li className="max-w-sm text-xs text-slate-400" data-testid="board-pins-empty">
            <Bilingual en={BOARD_WORDS.emptyPins.en} th={BOARD_WORDS.emptyPins.th} className="text-xs" />
          </li>
        ) : null}
      </ul>

      {/* **What the last write did.** A board that cannot be written used to
          fail quietly: the notes were on the page, the page said they lived
          in the browser, and they were gone when the page closed. */}
      {board.write === undefined ? null : board.write.kept ? (
        <p className="mt-2 max-w-sm text-xs text-slate-400" data-testid="board-kept">
          <Bilingual en={BOARD_WORDS.kept.en} th={BOARD_WORDS.kept.th} className="text-xs" />
        </p>
      ) : (
        <p className="mt-2 max-w-sm text-xs text-arena-warn" data-testid="board-not-kept">
          <Bilingual
            en={BOARD_WORDS.refused[board.write.reason].en}
            th={BOARD_WORDS.refused[board.write.reason].th}
            className="text-xs"
          />
        </p>
      )}
    </section>
  )
}
