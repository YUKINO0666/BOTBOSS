import Link from 'next/link'
import { cookies } from 'next/headers'

import { Bilingual } from '@/app/_components/bilingual'
import { StepStrip } from '@/app/_components/step-strip'
import { deployment } from '@/runner/http/deployment'
import { forgottenPasswordAdvice } from '@/domain/people/forgotten-password'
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
        <p className="text-xs tracking-[0.3em] text-slate-400 uppercase">The room</p>
        <h1 className="text-3xl font-bold">Sign in</h1>
        {/* One sentence per room mode, in two languages, side by side. The
            Thai is not a quieter second line under the English — it is the
            same sentence, and it carries the same weight. */}
        {mode === 'room' ? (
          <Bilingual
            en="This arena is open, so every run, every hunt and every finding belongs to the person who made it. Sign in, or create an account if this is your first visit."
            th="ห้องนี้เปิดสาธารณะ — ทุกรอบทดสอบและทุกข้อค้นพบเป็นของคนที่ทำ ลงชื่อเข้าใช้ หรือสร้างบัญชีถ้าเพิ่งมาครั้งแรก"
            className="text-slate-400"
          />
        ) : null}
        {mode === 'local' ? (
          <Bilingual
            en="You are on this machine, so the arena already knows you as its local operator. Sign in anyway to keep your runs under your own name."
            th="คุณอยู่ที่เครื่องนี้ — สนามจึงรู้จักคุณอยู่แล้ว ลงชื่อเข้าใช้ได้หากต้องการเก็บงานไว้ในชื่อของคุณเอง"
            className="text-slate-400"
          />
        ) : null}
        {mode === 'unconfigured' ? (
          <Bilingual
            en={
              <>
                The room is open but it has no session key, so nobody can be signed in. An operator
                has to set <code className="text-arena-accent">BOT_BOSS_SESSION_SECRET</code> and
                start the arena again.
              </>
            }
            th="ห้องเปิดแต่ไม่มีกุญแจ — ต้องตั้งค่า BOT_BOSS_SESSION_SECRET แล้วเริ่มสนามใหม่"
            className="text-slate-400"
          />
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
            The door cannot open without its key. Nothing has been changed.
          </p>
        ) : (
          <SignInForm />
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
        ← Back to the arena
      </Link>
    </main>
  )
}
