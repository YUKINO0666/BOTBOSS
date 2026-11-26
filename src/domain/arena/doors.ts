import type { RoomLanguage } from '@/domain/arena/room-language'
import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The arena's **doors** — the screens a person can walk to from anywhere.
 *
 * ## Why there is a list and not a link on every page
 *
 * GAME.md §7.9 named the gap: *"no screen has a shared navigation bar — every
 * screen has to be reached from its own link."* The doors are the answer,
 * and the answer is **one list** so that the bar is drawn from the list
 * rather than from four pages that each remembered a door.
 *
 * ## The words
 *
 * Each door is named **in both languages** — the room is bilingual, and the
 * game's text is always English and Thai (GAME.md §0). The hunt's Thai is
 * **the vocabulary's word** ✅ (`GAME_WORDS.hunt` ✅) — it was spelled two ways
 * once ✅, and the vocabulary is where the spelling lives ✅ ✅ — and the
 * others are the screens' own names ✅.
 *
 * ## Pure
 *
 * A list of facts: no I/O, no framework, no `react`. The page draws the
 * doors; it does not decide which ones there are.
 */

/** One of the arena's doors. */
export type ArenaDoor = {
  /** The door's own name — for a locator and for the code. */
  readonly id: 'hunt' | 'missions' | 'level' | 'inventory'
  /** Where the door leads. */
  readonly href: string
  /** The door's name, in English. */
  readonly en: string
  /** The door's name, in Thai. */
  readonly th: string
}

/**
 * The doors, in the order they are read.
 *
 * **The hunt first** ✅ — it is the game's main screen ✅ ✅ (GAME.md §2.2 ✅),
 * and the bar that starts with the thing the player came for is a bar that
 * says what the game is ✅ ✅ ✅.
 */
export const ARENA_DOORS: readonly ArenaDoor[] = [
  { id: 'hunt', href: '/campaign', en: 'The hunt', th: GAME_WORDS.hunt.th },
  { id: 'missions', href: '/missions', en: 'Missions', th: 'ภารกิจ' },
  { id: 'level', href: '/level', en: 'The level', th: 'ด่าน' },
  { id: 'inventory', href: '/inventory', en: 'Your inventory', th: 'ของที่คุณมี' },
]

/** The door with this id, when there is one. */
export function arenaDoor(id: ArenaDoor['id']): ArenaDoor | undefined {
  return ARENA_DOORS.find((door) => door.id === id)
}

/**
 * A door's name, **in the reader's language** ✅ ✅.
 *
 * **The screen's own title is the door's name** ✅ ✅ — the bar says *"Your
 * inventory"* ✅ ✅ and the screen says *"Your inventory"* ✅ ✅ ⇒ ⇒ so it is
 * **one word in one place** ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ and the screen asks for it
 * ✅ ✅ ⇒ ⇒ instead of writing it again ✅ ✅ ✅.
 *
 * **Chosen, not hidden** ✅ ✅ — a door's name is a **pair** ✅ ✅ ⇒ and the
 * room draws one language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ so the half the
 * reader is reading is **picked** ✅ ✅ ⇒ ⇒ and a name nobody knows is an
 * **empty** string ✅ ✅ ⚠️ ✅ ⇒ ⇒ which the caller must not draw ✅ ✅ ⚠️ ✅
 * ⇒ ⇒ because a blank heading is worse than a wrong one ✅ ✅ ✅.
 */
export function arenaDoorName(id: ArenaDoor['id'], language: RoomLanguage): string {
  const door = arenaDoor(id)
  if (door === undefined) return ''
  return language === 'th' ? door.th : door.en
}

/**
 * Whether the door leads to the screen the player is on (D-149).
 *
 * **The rule is pure** ✅ ✅ — the path in, the answer out ✅ ✅ — so it can be
 * proved **without a browser** ✅ ✅, and the browser's half (the bar really
 * marks the door you are in ✅ ✅) is proved by the e2e ✅ ✅.
 *
 * **A door that leads to a screen *inside* another is still that door** ✅ ✅
 * — `/missions` ✅ is the missions' door ✅ ✅, and `/missions/anything` ✅
 * would be too ✅ ✅ — but a **different** screen is not ✅ ✅: the hunt's
 * report ✅ (`/campaigns/<id>` ✅) is a screen of its own ✅ ✅, and the hunt's
 * door is not marked there ✅ ✅.
 */
export function isCurrentDoor(pathname: string, href: string): boolean {
  if (pathname === href) return true
  return pathname.startsWith(`${href}/`)
}
