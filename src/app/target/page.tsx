import Link from 'next/link'
import { cookies } from 'next/headers'

import { StepStrip } from '@/app/_components/step-strip'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'

/**
 * Target authorization and objective capture (spec §3 P0-1, Journey B).
 *
 * Journey B is sequenced last and ships default-off (DECISIONS.md D-005):
 * arbitrary-URL testing is the highest-risk feature and must not imply
 * availability before the target allowlist exists.
 */
export default async function TargetPage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 p-8"
      data-testid="target"
    >
      <header className="space-y-3">
        <p className="text-xs tracking-[0.3em] text-arena-warn uppercase">Step 1 of 3</p>
        <h1 className="text-3xl font-bold">Test My Website</h1>
        <p className="text-slate-400">
          Not yet available. Browsing arbitrary URLs is the last feature we build, and it stays
          disabled until the target allowlist and SSRF protections are in place.
        </p>
      </header>

      {/*
        **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
        and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
        page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
      */}
      <StepStrip page="target" language={language} />

      <section className="arena-panel p-6" data-testid="blocked-state">
        <p className="font-semibold">Target testing is disabled</p>
        <ul className="mt-3 list-inside list-disc space-y-1 max-w-md text-sm text-slate-400">
          <li>Targets must be explicitly authorized and added to an allowlist.</li>
          <li>Navigation is blocked to private, loopback and cloud-metadata addresses.</li>
          <li>The target must permit automated access to its own testing.</li>
        </ul>
      </section>

      <Link href="/" className="text-sm text-arena-accent hover:underline">
        ← Back to the arena
      </Link>
    </main>
  )
}