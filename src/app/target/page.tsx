import Link from 'next/link'
import { cookies } from 'next/headers'

import { StepStrip } from '@/app/_components/step-strip'
import { RoomCopyText } from '@/app/_components/room-copy-text'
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
        <p className="text-xs tracking-[0.3em] text-arena-warn uppercase">
          <RoomCopyText name="theTargetStepOne" />
        </p>
        <h1 className="text-3xl font-bold">
          <RoomCopyText name="testMyWebsite" />
        </h1>
        <p className="text-arena-mute">
          <RoomCopyText name="theTargetIsNotYetAvailable" />
        </p>
      </header>

      {/*
        **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
        and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
        page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
      */}
      <StepStrip page="target" language={language} />

      <section className="arena-panel p-6" data-testid="blocked-state">
        <p className="font-semibold">
          <RoomCopyText name="targetTestingIsDisabled" />
        </p>
        <ul className="mt-3 list-inside list-disc space-y-1 max-w-md text-sm text-arena-mute">
          <li>
            <RoomCopyText name="targetsMustBeAuthorized" />
          </li>
          <li>
            <RoomCopyText name="navigationIsBlocked" />
          </li>
          <li>
            <RoomCopyText name="theTargetMustPermitAccess" />
          </li>
        </ul>
      </section>

      <Link href="/" className="text-sm text-arena-ink hover:underline">
        <RoomCopyText name="backToTheArena" />
      </Link>
    </main>
  )
}