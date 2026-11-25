/**
 * The detective's board — where it is kept, and whose it is (M8, D-071).
 *
 * ## Why this is in the domain and not in the page
 *
 * The board is **the player's own notes** (D-052's second rule): it is not
 * evidence, it never reaches the report, and it lives in the browser. The
 * only thing in it worth getting right is **whose** notes it is — and that is
 * a question with an answer, so it belongs where the answer can be proved:
 * here, in pure code, with the storage handed in from outside.
 *
 * ## Why the key names the person
 *
 * The board was kept under the **hunt's** id alone, and the hunt is the
 * player's own (M8-T2), so the board was the player's own too — but only **by
 * accident**: the privacy came from another rule, and a rule that leans on
 * another rule is a rule that can be broken without anybody noticing. In the
 * room the hunt is still one person's, so **nothing has leaked**; but the key
 * now names **both** the person and the hunt, so the guarantee does not
 * depend on the hunt staying private.
 *
 * ## The board that was kept before
 *
 * The old key was the hunt's id alone. The hunt belonged to one person, so
 * the board under that key was that person's notes and nobody else's — which
 * is why it is safe to **adopt**: the person who is shown a hunt is the
 * person who owns it, so the board under the old key is theirs.
 *
 * ## Nobody has no board
 *
 * A board belongs to a **person**. A caller that belongs to **nobody** has no
 * person for the board to belong to, so it gets no board: nothing is handed
 * over and nothing is written down.
 *
 * The empty id is the spelling of "nobody" this project already uses — the
 * third one, beside a row's `NULL` and a value's `undefined`
 * (`src/domain/people/scope.ts`). It matters because two people who are both
 * **signed out**, on the same machine, would otherwise share one board: the
 * one under the empty id, and the second would read the first's notes.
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

/**
 * The browser's own storage, as the board needs it.
 *
 * The storage is **handed in** rather than reached for, so the rules below can
 * be proved without a browser — and so the page is the only place that knows
 * about `window`.
 */
export type BoardStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** The board nobody has written yet. */
export const EMPTY_BOARD: Board = { notes: [], pins: [] }

/**
 * Why the board was not kept.
 *
 * - `no_storage` — the browser will not give the page its storage at all
 *   (a privacy mode, or a page that is not the browser);
 * - `no_person` — there is nobody the board could belong to;
 * - `refused` — the browser had storage and **said no**.
 */
export type BoardWriteReason = 'no_storage' | 'no_person' | 'refused'

/**
 * What happened when the board was written down.
 *
 * **A refusal is an answer, not a silence.** The board is the player's own
 * notes, and a note that is not kept is a note that is gone when the page is
 * closed — so the write says what it did, and the page says it to the player.
 * A board that cannot be written used to fail quietly, and the player was
 * left typing into a page that was throwing their words away.
 */
export type BoardWrite =
  | { kept: true }
  | { kept: false; reason: BoardWriteReason }

/**
 * The words the board says about itself.
 *
 * They live here, and not in the page, for the reason the rest of the game's
 * words do: a word that is written in two places is a word that can disagree
 * with itself. The page draws them; it does not make them up.
 */
export const BOARD_WORDS = {
  /** Shown when the board was kept. */
  kept: {
    en: 'Kept in this browser.',
    th: 'เก็บไว้ในเบราว์เซอร์นี้',
  },
  /** Shown when the board was **not** kept, by reason. */
  refused: {
    no_storage: {
      en: 'This browser will not keep a board — what you write here is gone when you leave this page.',
      th: 'เบราว์เซอร์นี้จะไม่เก็บกระดานไว้ — สิ่งที่คุณเขียนที่นี่จะหายเมื่อคุณออกจากหน้านี้',
    },
    no_person: {
      en: 'There is nobody to keep this board for.',
      th: 'ไม่มีคนสำหรับกระดานนี้',
    },
    refused: {
      en: 'The browser refused to keep the board — what you write here is gone when you leave this page.',
      th: 'เบราว์เซอร์ปฏิเสธที่จะเก็บกระดานไว้ — สิ่งที่คุณเขียนที่นี่จะหายเมื่อคุณออกจากหน้านี้',
    },
  },
  /** Shown when nothing is pinned yet. */
  emptyPins: { en: 'Nothing pinned yet.', th: 'ยังไม่มีอะไรถูกปักหมุด' },
} as const

/**
 * The key a person's board for one hunt is kept under.
 *
 * **Both parts are encoded.** Two pairs must not be able to name the same
 * key: a person id and a hunt id are both opaque to the board, so a `:` in
 * either one would let `(a:b, c)` and `(a, b:c)` share a board. Encoding
 * removes the separator from the parts, so the key cannot be ambiguous.
 */
export function boardStorageKey(personId: string, campaignId: string): string {
  return `bot-boss-arena:board:${encodeURIComponent(personId)}:${encodeURIComponent(campaignId)}`
}

/**
 * The key the board was kept under before the board was per person.
 *
 * It is written **exactly as it was written then** — no encoding — because the
 * point of it is to find the board that is already there.
 */
export function legacyBoardStorageKey(campaignId: string): string {
  return `bot-boss-arena:board:${campaignId}`
}

/**
 * Read the board for this person and this hunt.
 *
 * **Nobody gets nothing.** A caller with no person — the empty id — is given
 * an empty board, and the board that was kept under the old key is not handed
 * to it either: the old board belonged to the person who owned the hunt, and
 * a caller that owns nothing owns no board.
 *
 * **The board under the old key is adopted.** The old key named the hunt
 * alone, and the hunt belonged to one person, so the board under it was that
 * person's own notes. The person shown a hunt is the person who owns it, so
 * the notes are handed to their owner and to nobody else.
 *
 * A storage that refuses to answer, or an answer that is not a board, gives an
 * **empty** board rather than an exception: a player whose board came back
 * empty would think their notes were gone, and the page says so when the
 * storage is the thing that failed.
 */
export function readBoard(
  storage: BoardStorage | null,
  personId: string,
  campaignId: string,
): Board {
  if (storage === null || personId === '') return EMPTY_BOARD

  const current = readRaw(storage, boardStorageKey(personId, campaignId))
  if (current !== null) return parseBoard(current)

  const legacy = readRaw(storage, legacyBoardStorageKey(campaignId))
  if (legacy !== null) return parseBoard(legacy)

  return EMPTY_BOARD
}

/**
 * Write the board down, under the person's own key.
 *
 * **Nobody writes nothing.** A caller with no person — the empty id — writes
 * no board at all: there is no person for it to belong to, and a board under
 * the empty id would be shared by everybody who is signed out on the machine.
 *
 * The old key is **not** written to: a board that was per person must not go
 * back to a key two people share. The old key is left where it is — it holds
 * the notes the board had before, and deleting anything is not this
 * function's business.
 *
 * **And the write says what it did.** A board that could not be written used
 * to fail quietly: the notes were on the page, the page said they lived in
 * the browser, and they were gone when the page closed. Now the answer comes
 * back — kept, or not kept and why — and the page tells the player.
 */
export function writeBoard(
  storage: BoardStorage | null,
  personId: string,
  campaignId: string,
  board: Board,
): BoardWrite {
  if (storage === null) return { kept: false, reason: 'no_storage' }
  if (personId === '') return { kept: false, reason: 'no_person' }

  try {
    storage.setItem(boardStorageKey(personId, campaignId), JSON.stringify(board))
    return { kept: true }
  } catch {
    // A board that cannot be written is a board that will not survive a
    // reload. The notes are still on the page; the storage is what failed —
    // and now the page says so.
    return { kept: false, reason: 'refused' }
  }
}

/** Read one key, without letting a refused storage throw. */
function readRaw(storage: BoardStorage, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

/** Read a board out of what was stored, or nothing at all. */
function parseBoard(raw: string): Board {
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
