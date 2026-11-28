'use client'

import { useRouter } from 'next/navigation'

import {
  otherRoomLanguage,
  roomLanguageSwitchLabel,
  ROOM_LANGUAGE_COOKIE,
  ROOM_LANGUAGE_NAMES,
  ROOM_LANGUAGES,
  ROOM_LANGUAGE_MAX_AGE_SECONDS,
  type RoomLanguage,
} from '@/domain/arena/room-language'

/**
 * The room's **language switch** — one button, in the bar every screen
 * carries.
 *
 * ## What it does
 *
 * The room is written in **two languages** ✅ — English and Thai ✅ — and it
 * **draws one of them at a time** ✅ ✅ (PM, 2026-11-22 ✅ ✅). The button
 * says the language it switches **to** ✅ ✅, so a reader who cannot read the
 * room's language sees **the other one offered by name** ✅ ✅.
 *
 * ## Where the choice lives
 *
 * In a **cookie** ✅ ✅ — a **preference** ✅, not a credential ✅, and it is
 * a **value from a closed set** ✅ (`parseRoomLanguage` ✅ ✅ — an unknown
 * value is English ✅ ✅, never a value that is drawn ✅ ✅).
 *
 * The choice is **the reader's** ✅ ✅, not the deployment's ✅ ✅ — a
 * deployment may change the **default** ✅ ✅, and the reader may always
 * change it back ✅ ✅.
 *
 * ## Why it refreshes instead of re-rendering by hand
 *
 * The room's language is read on the **server** ✅ ✅ (the layout ✅ ✅), so
 * the **first paint** is already in the reader's language ✅ ✅ — there is no
 * flash ✅ ✅ and no JavaScript-only copy of the strings ✅ ✅. The button
 * therefore writes the cookie ✅ ✅ and asks the server to draw the room
 * again ✅ ✅ (`router.refresh()` ✅ ✅).
 */
export function RoomLanguageToggle({ language }: { language: RoomLanguage }) {
  const router = useRouter()
  /** The language the button switches **to** ✅ ✅. */
  const next = otherRoomLanguage(language)

  return (
    <button
      type="button"
      onClick={() => {
        // **The choice is the reader's** ✅ ✅ — written as a plain preference
        // ✅ ✅, and the value is one of the room's two languages ✅ ✅.
        document.cookie = `${ROOM_LANGUAGE_COOKIE}=${next}; path=/; max-age=${ROOM_LANGUAGE_MAX_AGE_SECONDS}; samesite=lax`
        router.refresh()
      }}
      className="inline-flex min-h-6 shrink-0 items-center gap-1 rounded-lg border border-arena-border px-1.5 text-xs font-semibold focus-visible:underline"
      aria-label={roomLanguageSwitchLabel(next)}
      data-testid="room-language-toggle"
      data-language={next}
    >
      {/*
        **Both languages, and the one being read marked** ✅ ✅ — the button
        used to name only the language it switches **to** ✅ ✅, so a reader
        saw *"ไทย"* ✅ ✅ and could not tell whether that meant *"you are
        reading Thai"* ✅ ✅ or *"click to read Thai"* ✅ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"*
        ✅ ✅ ⚠️ ✅ ⇒ **both** are shown now ✅ ✅ and the current one is
        **filled** ✅ ✅ ✅ ✅ (PM, 2026-11-25 ✅ ✅).
      */}
      {ROOM_LANGUAGES.map((each) => (
        <span
          key={each}
          lang={each}
          aria-current={each === language ? 'true' : undefined}
          data-current={each === language ? 'true' : 'false'}
          className={
            each === language
              ? 'rounded bg-arena-inset px-1 text-arena-ink'
              : 'px-1 text-arena-mute'
          }
        >
          {ROOM_LANGUAGE_NAMES[each][language]}
        </span>
      ))}
    </button>
  )
}
