/**
 * The player's name — asked once, remembered in the browser (GAME.md §8 item H).
 *
 * ## The problem this answers
 *
 * The name the arena records for an approval was typed into a box on the
 * plan-confirm card, and the box started at `"the tester"` **every time**. So
 * a player who approved a dozen things was asked a dozen times, and every run
 * was recorded under the same borrowed name.
 *
 * ## The rule this module exists for
 *
 * GAME.md §8 item H says it, and it is the load-bearing part:
 *
 * > the name kept in the browser is **for display only** — the server must
 * > still record the real approver's name in the database every time
 * > (D-044 / D-035); the browser must never be a place an approval is kept.
 *
 * So the name the browser remembers is a **prefill**: it fills the box once,
 * and the person can change it. The name that reaches the server is the one
 * **in the box**, and `approvePlayerName` says so in one place — the box wins,
 * always, and an empty box never borrows the remembered name.
 *
 * ## What this module decides, and nothing else
 *
 * Three things, all of them pure:
 *
 * 1. **What counts as a name.** Not empty, and not only spaces — the same
 *    rule the extension's hook already applies to the name that travels in
 *    its request (`extension/src/core/hook.ts`: `request.approve.trim() === ''`).
 * 2. **Where the name is kept** — one key in the browser's own storage, and
 *    how it is read back and written down.
 * 3. **What the prompt and the error say**, in the room's two languages.
 *
 * ## Why the storage is an argument
 *
 * The same reason the detective's board's storage is
 * (`src/domain/campaign/board-store.ts`): so these rules can be proved
 * without a browser, and so this module is safe to run on the server — it
 * never reaches for `window` itself.
 *
 * ## And the box's default
 *
 * `DEFAULT_PLAYER_NAME` is what a box holds when nobody has given a name.
 * It is the old default, kept: the arena's server **refuses** an approval
 * that names nobody (`NO_NAME`), and a player who never answers must still be
 * able to play. The fix is that the name is asked **once** and remembered —
 * not that the fallback was taken away from somebody.
 */

/**
 * The key the name is kept under.
 *
 * **Namespaced** the way the board's key is (`bot-boss-arena:board:…`): the
 * arena's own storage in the player's browser, under a name that says whose
 * it is. There is **one** key, not one per hunt — the name is the player's,
 * for the whole game, and a key per hunt would make it a thing to be asked
 * again.
 */
export const PLAYER_NAME_STORAGE_KEY = 'bot-boss-arena:player-name'

/**
 * The name a box holds when nobody has given one.
 *
 * The old default, and it stays: the server refuses an approval that names
 * nobody, so a player who never answers must still be able to play.
 */
export const DEFAULT_PLAYER_NAME = 'the tester'

/**
 * The browser's own storage, as the name needs it.
 *
 * The storage is **handed in** rather than reached for, so the rules below
 * can be proved without a browser — and so the page is the only place that
 * knows about `window`.
 */
export type PlayerNameStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * A phrase, in the room's two languages.
 *
 * The design system's rule is that English and Thai **stand together** and
 * carry the same weight, so a phrase is a pair and never a single string.
 */
export type PlayerNamePhrase = {
  /** The English. */
  readonly english: string
  /** The Thai — the same statement, in the other language of the room. */
  readonly thai: string
}

/**
 * The one-time question.
 *
 * It says **once** on purpose: the arena asks for the name one time and
 * remembers it, so a player who is asked twice has been asked wrongly.
 */
export const PLAYER_NAME_PROMPT: PlayerNamePhrase = {
  english:
    'What should the arena call you? Type your name once — the arena remembers it in this browser ' +
    'and uses it for the rest of the game.',
  thai:
    'สนามควรเรียกคุณว่าอะไร พิมพ์ชื่อของคุณครั้งเดียว — สนามจะจำไว้ในเบราว์เซอร์นี้ ' +
    'และใช้ชื่อนี้ตลอดเกม',
}

/**
 * The answer the arena refuses.
 *
 * It says **why**: a run is recorded under the name that approves it, so a
 * name that is not a name is not an approval. This is the browser's half of
 * the server's own refusal (`NO_NAME`), said in the room's two languages.
 */
export const PLAYER_NAME_ERROR: PlayerNamePhrase = {
  english:
    'That is not a name. A run is recorded under the name that approves it, so the name cannot be ' +
    'empty.',
  thai:
    'นั่นไม่ใช่ชื่อ การรันถูกบันทึกไว้ใต้ชื่อของผู้อนุมัติ ดังนั้นชื่อจึงต้องไม่ว่างเปล่า',
}

/**
 * What the arena says once it remembers the name.
 *
 * **This sentence is the honest one.** It tells the player that the browser
 * holds the name for display, and that the approval is still recorded under
 * the name in the box — so nobody believes that a remembered name is an
 * approval (GAME.md §8 item H, D-035, D-044).
 */
export const PLAYER_NAME_NOTICE: PlayerNamePhrase = {
  english:
    'The arena remembers this name in this browser, for display only. Every approval is still ' +
    'recorded under the name in this box — change it any time.',
  thai:
    'สนามจำชื่อนี้ไว้ในเบราว์เซอร์นี้ เพื่อแสดงผลเท่านั้น แต่การอนุมัติแต่ละครั้งยังถูกบันทึกไว้ใต้ชื่อในกล่องนี้ ' +
    '— เปลี่ยนได้ตลอดเวลา',
}

/**
 * Is this a name?
 *
 * **Not empty, and not only spaces.** The rule is the extension's hook's rule
 * (`extension/src/core/hook.ts`): `request.approve.trim() === ''` is a name
 * that names nobody, and a name that names nobody is not one. A name of
 * spaces is the same name wearing different clothes.
 *
 * A value that is not a string is not a name either.
 */
export function isPlayerName(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * Read the name the browser remembers.
 *
 * **Nobody is `null`.** A storage that refuses to answer, an answer that is
 * not there, and an answer that is not a name all give `null` — the arena
 * asks the question then, rather than showing a box holding spaces.
 *
 * A stored value is **trimmed** on the way out: the name that was remembered
 * is the name that was typed, and the spaces around it are not part of it.
 */
export function readPlayerName(storage: PlayerNameStorage | null): string | null {
  if (storage === null) return null

  let raw: string | null
  try {
    raw = storage.getItem(PLAYER_NAME_STORAGE_KEY)
  } catch {
    // A storage that will not answer is a browser that cannot keep a name.
    return null
  }

  if (raw === null) return null
  const trimmed = raw.trim()
  return trimmed === '' ? null : trimmed
}

/**
 * Remember the name.
 *
 * **A name that is not a name is not written.** The rule is the same one the
 * read applies: a box holding spaces does not become a remembered name, so
 * the arena asks again next time rather than remembering nothing.
 *
 * A storage that refuses to write is **not** an exception: the answer says
 * whether it was written, and the page carries on without a remembered name.
 * The name still reaches the server — which is where it has to be anyway.
 *
 * Returns whether the name was written down.
 */
export function writePlayerName(storage: PlayerNameStorage | null, name: string): boolean {
  if (storage === null) return false
  if (!isPlayerName(name)) return false

  try {
    storage.setItem(PLAYER_NAME_STORAGE_KEY, name.trim())
    return true
  } catch {
    return false
  }
}

/**
 * What a box holds before the person touches it.
 *
 * The remembered name when there is one, and the default when there is not.
 * The remembered name is a **prefill** — it fills the box, and the person can
 * change it.
 */
export function prefilledName(remembered: string | null): string {
  if (remembered === null) return DEFAULT_PLAYER_NAME
  const trimmed = remembered.trim()
  return trimmed === '' ? DEFAULT_PLAYER_NAME : trimmed
}

/**
 * An approval, and what the browser knows.
 */
export type PlayerNameApproval = {
  /** What the person has in the box. */
  readonly field: string
  /** What the browser remembers, if anything. */
  readonly remembered: string | null
}

/**
 * What an approval carries.
 */
export type PlayerNameApprovalAnswer = {
  /** The name the server is told. */
  readonly sent: string
  /** Whether the box may be sent at all. */
  readonly usable: boolean
  /**
   * Whether this is the name the browser already knew.
   *
   * **For display only.** It changes nothing about what is sent.
   */
  readonly alreadyRemembered: boolean
}

/**
 * What an approval carries, judged in one place.
 *
 * ## The box wins. Always.
 *
 * The remembered name is a **prefill**: it fills the box, and the person can
 * change it. It never stands in for the box:
 *
 * - a box holding a different name sends **that** name, not the remembered
 *   one — so a browser that remembers `"the tester"` cannot approve a run as
 *   somebody else;
 * - an **empty** box sends an **empty** name, not the remembered one — the
 *   server refuses it (`NO_NAME`), and a server that recorded the remembered
 *   name here would be recording an approval the person never gave.
 *
 * Both halves are the rule GAME.md §8 item H states, and both are provable:
 * a test hands this function a remembered name and a different name in the
 * box, and then an empty box, and watches the box win both times.
 */
export function approvePlayerName(approval: PlayerNameApproval): PlayerNameApprovalAnswer {
  const sent = approval.field.trim()
  const remembered = approval.remembered === null ? '' : approval.remembered.trim()

  return {
    sent,
    // **The box decides.** The remembered name never stands in for it.
    usable: sent !== '',
    alreadyRemembered: sent !== '' && sent === remembered,
  }
}
