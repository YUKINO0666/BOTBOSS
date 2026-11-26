import Link from 'next/link'
import { notFound } from 'next/navigation'

import { Bilingual } from '@/app/_components/bilingual'
import { StepStrip } from '@/app/_components/step-strip'
import { cookies } from 'next/headers'

import { ObjectiveDoor } from '@/app/objective/objective-door'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { pageScope } from '../_lib/scope'

/**
 * The **objective door** (M11-T1) — the screen where a person writes the
 * question they want checked.
 *
 * ## Why this page exists
 *
 * The spec's P1 list names **user-configured test objectives** ✅ ✅ — and
 * until now the arena's questions were the **project's** ✅ ✅: five
 * missions, each with its own objective and its own seeded defect ✅ ✅. This
 * page is the fourth door beside the mission door ✅ ✅, the hunt ✅ ✅ and the
 * level's door ✅ ✅: here the person writes **their own** question ✅ ✅, and
 * the arena plans it ✅ ✅.
 *
 * ## The question is **theirs**
 *
 * **One field, in any language** ✅ ✅ (the PM's answer, 2026-11-22 ✅ ✅) —
 * and it is **not** translated ✅ ✅ and **not** completed ✅ ✅. The arena's
 * own labels are bilingual ✅ ✅ (the house's rule ✅ ✅); a person's question
 * is content ✅ ✅, and copying it into another language would be writing
 * something they did not say ✅ ✅.
 *
 * ## And the target does not move
 *
 * This door changes **the question** ✅ ✅, not **the target** ✅ ✅. The run
 * happens against the target the arena declares ✅ ✅ — the demo store ✅ ✅ —
 * through the same guard ✅ ✅ and behind the same gate ✅ ✅ (D-035 ✅ ✅).
 * The arbitrary-URL flow ("Test My Website") is a **different** milestone and
 * is **not** here ✅ ✅ (the plan's §7 keeps it sequenced last ✅ ✅).
 *
 * ## Whose screen
 *
 * The page asks **who is calling** ✅ ✅ (D-071 ✅ ✅) — a person who has not
 * signed in has **no** door ✅ ✅, and a page that answered for nobody would
 * be a page that answers for the wrong person ✅ ✅.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export default async function ObjectivePage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // field's **placeholder** ✅ ✅ ⚠️ ✅ (an attribute ✅ ✅ ⚠️ ✅ ⇒ which CSS
  // cannot hide ✅ ✅ ⚠️ ✅) is drawn in the language the reader is reading
  // ✅ ✅ ⇒ and there is **no flash** ✅ ✅.
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  // **Nobody has a door** ✅ ✅ — the scope is `null` ✅ ✅ (M8-T5 ✅ ✅) and
  // the page says so ✅ ✅ rather than showing a form that would be refused.
  const scope = await pageScope()
  if (scope === null) notFound()

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 p-8"
      data-testid="objective-page"
      data-density="console"
    >
      <header className="space-y-3">
        <p className="text-xs tracking-[0.3em] text-slate-400 uppercase">Your own question</p>
        <h1 className="text-3xl font-bold">
          <Bilingual en="Ask your own question" th="ถามคำถามของคุณเอง" />
        </h1>
        <p className="max-w-md text-sm text-slate-400">
          <Bilingual
            en="Write what you want checked, in your own words. The planner writes the plan for it, you approve the plan, and then a real browser runs it against the demo store."
            th="เขียนสิ่งที่คุณอยากให้ตรวจ ด้วยคำของคุณเอง ผู้วางแผนจะเขียนแผนให้ คุณอนุมัติแผน แล้วเบราว์เซอร์จริงจะรันมันกับร้านตัวอย่าง"
          />
        </p>
      </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="objective" language={language} />

      <ObjectiveDoor language={language} />

      <footer className="max-w-md border-t border-arena-border pt-6 text-sm text-slate-400">
        <p>
          <Bilingual
            en="A finding against your own question is a suspicion, not a verdict: the target disagreed with something you wrote down. A finding about the target contradicting itself is stronger, and the report says which one it is."
            th="ข้อสังเกตที่เจอจากคำถามของคุณเองคือข้อสงสัย ไม่ใช่คำตัดสิน เพราะเป้าหมายไม่ตรงกับสิ่งที่คุณเขียนไว้ ส่วนข้อสังเกตที่เป้าหมายขัดแย้งกับตัวเองนั้นหนักกว่า และรายงานจะบอกว่าเป็นของแบบไหน"
          />
        </p>
      </footer>

      <Link href="/missions" className="text-sm text-arena-accent hover:underline">
        ← Back to the missions
      </Link>
    </main>
  )
}
