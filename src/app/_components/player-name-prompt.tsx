'use client'

import { Bilingual } from '@/app/_components/bilingual'

import {
  PLAYER_NAME_ERROR,
  PLAYER_NAME_NOTICE,
  PLAYER_NAME_PROMPT,
} from '@/domain/arena/player-name'

/**
 * The one-time question: what should the arena call the player?
 * (GAME.md §8 item H)
 *
 * ## What it shows, and when
 *
 * Three states, and each one says its own thing:
 *
 * - **nothing is remembered** — the **prompt**: the arena asks for the name
 *   once, and says that it will remember it.
 * - **the player tried to approve with a name that is not one** — the
 *   **error**, saying why: a run is recorded under the name that approves it.
 * - **a name is remembered** — the **notice**, which is the honest one: the
 *   browser holds the name for display, and every approval is still recorded
 *   under the name in the box.
 *
 * ## Why the wording lives in the domain
 *
 * The same reason the room's 404 does (`src/domain/arena/not-found.ts`) and
 * the door's forgotten-password answer does
 * (`src/domain/people/forgotten-password.ts`): a sentence buried in a JSX
 * file **cannot be proved**. A unit test can fail when this wording changes
 * or disappears — and a sentence that cannot fail is not a check (rule 9).
 *
 * ## And it is never an approval
 *
 * This component asks and it explains. It does not approve anything: the
 * name that reaches the server is the one in the **box**, and the server
 * records it (D-035, D-044). The browser's copy is for display.
 */
export function PlayerNamePrompt({
  remembered,
  invalid,
}: {
  /** What the browser remembers, or `null` when it remembers nothing. */
  remembered: string | null
  /** Whether the player tried to approve with a name that is not one. */
  invalid: boolean
}) {
  if (invalid) {
    return (
      <p
        className="max-w-sm text-xs text-arena-warn"
        data-testid="player-name-error"
        role="alert"
      >
        <Bilingual en={PLAYER_NAME_ERROR.english} th={PLAYER_NAME_ERROR.thai} />
      </p>
    )
  }

  if (remembered !== null) {
    return (
      <p className="max-w-sm text-xs text-arena-mute" data-testid="player-name-notice">
        <Bilingual en={PLAYER_NAME_NOTICE.english} th={PLAYER_NAME_NOTICE.thai} />
      </p>
    )
  }

  return (
    <p className="max-w-sm text-xs text-arena-body" data-testid="player-name-prompt">
      <Bilingual en={PLAYER_NAME_PROMPT.english} th={PLAYER_NAME_PROMPT.thai} />
    </p>
  )
}
