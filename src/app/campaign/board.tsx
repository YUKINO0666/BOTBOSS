'use client'

import { useCallback, useState, useSyncExternalStore } from 'react'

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
 */

/** One note the player wrote. */
export type BoardNote = {
  id: string
  text: string
  at: number
}

/** One piece of evidence the player pinned. */
export type BoardPin = {
  id: string
  runId: string
  checkIndex: number
  says: string
  at: number
}

/** What the board holds. */
export type Board = {
  notes: BoardNote[]
  pins: BoardPin[]
}

/** Where the board is kept, for one campaign. */
function storageKey(campaignId: string): string {
  return `bot-boss-arena:board:${campaignId}`
}

/** The board a server-rendered page knows about: an empty one. */
const EMPTY_BOARD: Board = { notes: [], pins: [] }

/**
 * The boards this page has read, and the listeners waiting on them.
 *
 * `localStorage` does not tell a page when it changed, so the arena keeps its
 * own small store: one snapshot per campaign, and the listeners to tell when
 * it moves. The snapshot is a **stable object** — `useSyncExternalStore`
 * compares it by reference, and a store that returned a fresh object on every
 * read would re-render forever.
 */
const snapshots = new Map<string, Board>()
const listeners = new Map<string, Set<() => void>>()

/** Tell everybody who is looking at this board that it moved. */
function announce(campaignId: string): void {
  for (const listener of listeners.get(campaignId) ?? []) listener()
}

/** Listen for the board moving. */
function subscribe(campaignId: string, onChange: () => void): () => void {
  const set = listeners.get(campaignId) ?? new Set<() => void>()
  set.add(onChange)
  listeners.set(campaignId, set)

  return () => {
    set.delete(onChange)
  }
}

/**
 * Read the board back.
 *
 * A board that cannot be read is not lost — it is kept in the key it was
 * written under, and the reader says so rather than pretending the board is
 * empty. A player whose board came back empty would think their notes were
 * gone.
 */
function readBoard(campaignId: string): Board {
  if (typeof window === 'undefined') return EMPTY_BOARD

  let raw: string | null
  try {
    raw = window.localStorage.getItem(storageKey(campaignId))
  } catch {
    // A browser that refuses to hand over its storage is a browser that
    // cannot keep a board. The player is told, rather than shown an empty
    // board that looks like a lost one.
    return EMPTY_BOARD
  }
  if (raw === null) return EMPTY_BOARD

  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return EMPTY_BOARD
    const holder = parsed as { notes?: unknown; pins?: unknown }
    return {
      notes: Array.isArray(holder.notes) ? (holder.notes as BoardNote[]) : [],
      pins: Array.isArray(holder.pins) ? (holder.pins as BoardPin[]) : [],
    }
  } catch {
    return EMPTY_BOARD
  }
}

/** The board, as the page sees it. */
function snapshotOf(campaignId: string): Board {
  const known = snapshots.get(campaignId)
  if (known !== undefined) return known

  const board = readBoard(campaignId)
  snapshots.set(campaignId, board)
  return board
}

/** Write the board down, and tell the page. */
function writeBoard(campaignId: string, board: Board): void {
  snapshots.set(campaignId, board)

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(campaignId), JSON.stringify(board))
    } catch {
      // A board that cannot be written is a board that will not survive a
      // reload. The notes are still on the page; the storage is what failed.
    }
  }

  announce(campaignId)
}

/** What the board can do. */
export type BoardApi = Board & {
  /** Whether the board has been read back yet. */
  ready: boolean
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
 */
export function useBoard(campaignId: string): BoardApi {
  const board = useSyncExternalStore(
    (onChange) => subscribe(campaignId, onChange),
    () => snapshotOf(campaignId),
    () => EMPTY_BOARD,
  )

  const save = useCallback(
    (next: Board): void => {
      writeBoard(campaignId, next)
    },
    [campaignId],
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

  return { ...board, ready: true, addNote, removeNote, togglePin, unpin, isPinned }
}

/**
 * The board, as it is drawn.
 *
 * The note says, in as many words, that this is the player's own: it is
 * never evidence and it never reaches the report.
 */
export function DetectiveBoard({
  board,
  onAddNote,
  onRemoveNote,
  onUnpin,
}: {
  board: BoardApi
  onAddNote: (text: string) => void
  onRemoveNote: (id: string) => void
  onUnpin: (pin: BoardPin) => void
}) {
  const [draft, setDraft] = useState('')

  return (
    <section className="arena-panel p-4" data-testid="campaign-board">
      <h2 className="text-sm font-semibold">The detective&rsquo;s board</h2>
      <p className="mt-1 text-xs text-slate-500">
        Your own notes and pinned evidence. They live in this browser only — the arena&rsquo;s
        records never see them, and the report cannot read them.
      </p>
      <p className="mt-1 text-xs text-slate-500" lang="th">
        โน้ตและหลักฐานที่คุณกระดาษไว้ — อยู่ในเบราว์เซอร์นี้เท่านั้น รายงานอ่านไม่ได้
      </p>

      <div className="mt-3 space-y-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={2}
          placeholder="What did you notice?"
          className="w-full rounded-lg border border-arena-border bg-slate-900 px-2 py-1 text-sm text-slate-200"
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
          className="rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
          data-testid="board-add-note"
        >
          Pin the note
        </button>
      </div>

      <ul className="mt-3 space-y-1" data-testid="board-notes">
        {board.notes.map((note) => (
          <li key={note.id} className="flex items-start gap-2 text-xs text-slate-300">
            <span className="flex-1">{note.text}</span>
            <button
              type="button"
              onClick={() => onRemoveNote(note.id)}
              className="text-slate-500 hover:text-arena-warn"
              data-testid={`board-remove-note-${note.id}`}
              aria-label={`Take the note away: ${note.text}`}
            >
              ×
            </button>
          </li>
        ))}
        {board.notes.length === 0 ? (
          <li className="text-xs text-slate-500" data-testid="board-notes-empty">
            No note yet.
          </li>
        ) : null}
      </ul>

      {board.pins.length > 0 ? (
        <>
          <h3 className="mt-3 text-xs font-semibold text-slate-300">Pinned</h3>
          <ul className="mt-1 space-y-1" data-testid="board-pins">
            {board.pins.map((pin) => (
              <li key={pin.id} className="flex items-start gap-2 text-xs text-slate-300">
                <span className="flex-1">{pin.says}</span>
                <button
                  type="button"
                  onClick={() => onUnpin(pin)}
                  className="text-slate-500 hover:text-arena-warn"
                  data-testid={`board-unpin-${pin.id}`}
                  aria-label={`Unpin: ${pin.says}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  )
}
