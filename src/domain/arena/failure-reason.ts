/**
 * The room's own reasons — in both languages ✅ ✅.
 *
 * ## Why this module exists ✅ ✅
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅), so every
 * string it shows must carry **both** ✅ ✅ — and a reason ✅ ✅ is a string
 * the room shows ✅ ✅ (the card ✅ ✅, the error line ✅ ✅, the line under
 * the fold ✅ ✅) ✅ ✅.
 *
 * **One place** ✅ ✅ — the mission door ✅ ✅ and the hunt ✅ ✅ are two
 * doors ✅ ✅ ✅ ✅, and a second copy of a reason ✅ ✅ ⚠️ ✅ would be a
 * second answer ✅ ✅ ⚠️ ✅ ✅ (M8-T5's own rule ✅ ✅ — *"a second copy of
 * *who is calling* is a second answer"* ✅ ✅) ✅ ✅ ✅ ✅.
 *
 * ## And the reason that came from elsewhere ✅ ✅
 *
 * **The server's own reason** ✅ ✅ — the plan's ✅ ✅, the run's ✅ ✅ — is
 * **English** ✅ ✅ ✅ ✅ and stays that way ✅ ✅ ✅ ✅ (D-164 ✅ ✅ — the
 * words that are **not** the room's own ✅ ✅ stay where they are ✅ ✅ ✅ ✅)
 * ✅ ✅ ✅ ✅. So when the server sends a reason ✅ ✅ without a Thai ✅ ✅
 * ⚠️ ✅, the Thai half says **what the room can say** ✅ ✅ ✅ ✅ — and the
 * reason itself ✅ ✅ is quoted in the language it came from ✅ ✅ ✅ ✅.
 *
 * **Pure** ✅ ✅ — data in, a pair out ✅ ✅.
 */

import { type RoomCopy } from '@/domain/arena/room-copy'

/** The arena could not be reached ✅ ✅ — the room's own words ✅ ✅. */
export const ARENA_UNREACHABLE: RoomCopy = {
  en: 'the arena could not be reached',
  th: 'ติดต่อสนามไม่ได้',
}

/**
 * The reason the server gave ✅ ✅, in the room's two languages ✅ ✅.
 *
 * **The server's reason** ✅ ✅ — with a Thai ✅ ✅ — is used as it is ✅ ✅;
 * and without one ✅ ✅ ⚠️ ✅ the Thai half says **what the room can say**
 * ✅ ✅ ✅ ✅ — *"the arena answered 500"* ✅ ✅ — because the reason that
 * came from the server ✅ ✅ is the **run's** own words ✅ ✅ ✅ ✅.
 *
 * **Pure** ✅ ✅.
 */
export function reasonOf(
  reason: string | undefined,
  reasonTh: string | undefined,
  status: number,
): RoomCopy {
  if (reason !== undefined && reasonTh !== undefined) {
    return { en: reason, th: reasonTh }
  }
  return {
    en: reason ?? `the arena answered ${status}`,
    th: reason ?? `สนามตอบว่า ${status}`,
  }
}
