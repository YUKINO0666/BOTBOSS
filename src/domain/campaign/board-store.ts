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
 */
export function writeBoard(
  storage: BoardStorage | null,
  personId: string,
  campaignId: string,
  board: Board,
): void {
  if (storage === null || personId === '') return

  try {
    storage.setItem(boardStorageKey(personId, campaignId), JSON.stringify(board))
  } catch {
    // A board that cannot be written is a board that will not survive a
    // reload. The notes are still on the page; the storage is what failed.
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
