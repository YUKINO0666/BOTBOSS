'use client'

import { useCallback, useSyncExternalStore } from 'react'

import {
  PLAYER_NAME_STORAGE_KEY,
  readPlayerName,
  writePlayerName,
  type PlayerNameStorage,
} from '@/domain/arena/player-name'

/**
 * The player's name, kept in the browser (GAME.md §8 item H).
 *
 * ## The name is asked once
 *
 * The name used to be typed into a box on every plan-confirm card, and the box
 * started at `"the tester"` every time. Now the browser **remembers** it, and
 * the box starts with what the browser knows.
 *
 * ## The idiom this follows
 *
 * The detective's board (`src/app/campaign/board.tsx`, D-088) already keeps
 * something of the player's own in the browser, and it does it the same way:
 *
 * - the **key** and the **rules** live in the domain
 *   (`src/domain/campaign/board-store.ts`), so they can be proved without a
 *   browser;
 * - **this file** is the part that has to know about `window`;
 * - the value is read through `useSyncExternalStore`, so the server-rendered
 *   page and the browser never disagree about what is held: the server knows
 *   nothing about the name and renders an empty one, and the browser fills it
 *   in once the page has mounted.
 *
 * ## And this is for display only
 *
 * **The name in the browser is a prefill, never an approval.** The name that
 * reaches the server is the one in the **box**, which the person can change,
 * and the server records that name in the database every time (D-035, D-044).
 * The judgement that says so is `approvePlayerName` in the domain — and this
 * file does not decide anything about an approval; it only reads and writes
 * what the browser remembers.
 */

/**
 * The browser's own storage, when it will hand it over.
 *
 * `null` when there is no browser (the server-rendered page), and `null` when
 * the browser refuses — a privacy mode that will not give the page its
 * storage is a browser that cannot keep a name, and the arena asks again
 * rather than pretending it remembered one.
 */
export function browserPlayerNameStorage(): PlayerNameStorage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * The name as this page sees it, and the listeners waiting on it.
 *
 * `localStorage` does not tell a page when it changed, so the arena keeps its
 * own small store: one snapshot, and the listeners to tell when it moves. The
 * snapshot is read **once** and kept, so `useSyncExternalStore` compares it by
 * reference and the page does not re-render for nothing.
 */
let snapshot: string | null = null
let read = false
const listeners = new Set<() => void>()

/** Tell everybody who is looking that the name moved. */
function announce(): void {
  for (const listener of listeners) listener()
}

/** Listen for the name moving. */
function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

/** The name, as the browser holds it. */
function getSnapshot(): string | null {
  if (!read) {
    read = true
    snapshot = readPlayerName(browserPlayerNameStorage())
  }
  return snapshot
}

/** The name the server-rendered page knows about: none. */
function getServerSnapshot(): string | null {
  return null
}

/**
 * What the browser knows about the player, and how to change it.
 */
export type PlayerNameApi = {
  /**
   * The name the browser remembers, or `null` when there is none.
   *
   * `null` means **nobody has answered yet** — which is when the arena asks.
   */
  readonly name: string | null
  /**
   * Remember a name, and tell the pages that are looking.
   *
   * Returns whether it was written down. A storage that refuses is not an
   * error the player sees: the name still reaches the server, which is where
   * it has to be anyway.
   */
  readonly remember: (name: string) => boolean
}

/**
 * The name the browser remembers.
 *
 * The rules are the domain's (`src/domain/arena/player-name.ts`); this hook
 * is the part that has to know about `window`.
 */
export function usePlayerName(): PlayerNameApi {
  const name = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const remember = useCallback((value: string): boolean => {
    const written = writePlayerName(browserPlayerNameStorage(), value)
    if (!written) return false

    // The snapshot is the **stored** name, read back: what was written is
    // what is known, and the two cannot drift.
    snapshot = readPlayerName(browserPlayerNameStorage())
    read = true
    announce()
    return true
  }, [])

  return { name, remember }
}

/**
 * The key the name is kept under — re-exported so a page that wants to look
 * at the browser's own storage is looking at the **one** key, not at a
 * spelling of it.
 */
export { PLAYER_NAME_STORAGE_KEY }
