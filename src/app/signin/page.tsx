import Link from 'next/link'
import { cookies } from 'next/headers'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { deployment } from '@/runner/http/deployment'
import { forgottenPasswordAdvice } from '@/domain/people/forgotten-password'
import { roomCopyFor } from '@/domain/arena/room-copy'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { SignInForm } from '../_components/sign-in-form'

/**
 * The room's front door (D-071, M8-T1).
 *
 * On loopback the arena is one operator's and the machine is the perimeter, so
 * this page is **available but not required** — it says so, and it offers the
 * one thing it can offer: *keep your runs under your own name* rather than
 * under the machine's.
 *
 * In **room** mode the arena is open to the internet, so this page is **the
 * way in**: the proxy sends every arena page here when a request carries no
 * session, and nothing else in the room answers until somebody signs in.
 *
 * ## What this page does not do
 *
 * It does not decide who may come in — the session cookie does that, and it is
 * signed. It does not take a password and check it against anything on this
 * page: the check happens on the server, against the hash, and the password
 * never comes back.
 */

/** The room's mode, for the honest sentence under the heading. */
function roomMode(): 'local' | 'room' | 'unconfigured' {
  try {
    return deployment().mode
  } catch {
    return 'unconfigured'
  }
}

export default async function SignInPage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  const mode = roomMode()
  const forgotten = forgottenPasswordAdvice(mode)

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 p-8"
      data-testid="sign-in"
    >
      <header className="space-y-3">
        <RoomCopyText
          name="theRoomKicker"
          className="text-xs tracking-[0.3em] text-slate-400 uppercase"
        />
        {/* **The door's name is chosen** ✅ ✅ — the room draws one language at
            a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ and a heading is not phrasing content
            ✅ ✅ ⇒ ⇒ so it is written out ✅ ✅. */}
        <h1 className="text-3xl font-bold">{roomCopyFor('signIn', language)}</h1>
        {/* One sentence per room mode, in two languages, side by side. The
            Thai is not a quieter second line under the English — it is the
            same sentence, and it carries the same weight. */}
        {mode === 'room' ? (
          <RoomCopyText name="signInRoomMode" className="text-slate-400" />
        ) : null}
        {mode === 'local' ? (
          <RoomCopyText name="signInLocalMode" className="text-slate-400" />
        ) : null}
        {mode === 'unconfigured' ? (
          <RoomCopyText name="signInUnconfiguredMode" className="text-slate-400" />
        ) : null}
      </header>

      {/*
        **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
        and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
        page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
      */}
      <StepStrip page="signin" language={language} />

      <section className="arena-panel p-6" data-testid="sign-in-panel">
        {mode === 'unconfigured' ? (
          <p className="text-sm text-arena-warn">
            <RoomCopyText name="signInDoorCannotOpen" className="text-sm text-arena-warn" />
          </p>
        ) : (
          <SignInForm language={language} />
        )}
      </section>

      {/* **The forgotten password** (D-071 §6). A room with a password on it
          needs a way back, and this one has none: no reset link, no
          administrator's page, and no copy of the password — it is only ever a
          hash. So the page says so, and says who to ask. A link that goes
          nowhere would be a dead end; the truth is not. */}
      {forgotten !== null && (
        <p className="text-sm text-slate-500" data-testid="sign-in-forgotten">
          <Bilingual en={forgotten.english} th={forgotten.thai} className="text-slate-300" />
        </p>
      )}

      <Link href="/" className="text-sm text-arena-accent hover:underline">
        <RoomCopyText name="backToTheArena" className="text-sm text-arena-accent" />
      </Link>
    </main>
  )
}
