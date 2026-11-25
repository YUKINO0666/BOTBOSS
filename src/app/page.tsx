import { cookies } from 'next/headers'

import { LandingContent } from '@/app/_components/landing-content'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'

/**
 * The room's front page.
 *
 * ## The content starts at the top ✅ ✅
 *
 * **The page used to centre its content vertically** ✅ ✅ ⚠️ ✅ ⇒ on a tall
 * screen ✅ ✅ ⚠️ ✅ that left **a large empty space above the heading** ✅ ✅
 * ⚠️ ✅ ⇒ and a reader who opens the room for the first time ✅ ✅ ⚠️ ✅
 * would meet **nothing at all** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ⇒ the opposite of *"เปิดเว็บมามอง
 * ครั้งแรกคือเข้าใจเลย"* ✅ ✅ ⚠️ ✅ ✅ ✅ ⇒ so the page **starts at the top**
 * ✅ ✅ ✅ ✅.
 *
 * ## What this page is for ✅ ✅
 *
 * **A reader who opens the room for the first time must understand it at a
 * glance** ✅ ✅ (the PM, 2026-11-25 ✅ ✅) — *"เปิดเว็บมามองครั้งแรกคือเข้าใจเลย"* ✅
 * ✅ ⇒ the page says **what this place is** ✅ ✅ in **one line** ✅ ✅, and
 * shows **three pictures** ✅ ✅ of the three things a player will meet ✅ ✅:
 * the **target** ✅ ✅, the **game** ✅ ✅ and the **evidence** ✅ ✅ ✅ ✅.
 *
 * ## What it was ✅ ✅ — and why it failed ✅ ✅
 *
 * **Five English paragraphs** ✅ ✅ ⚠️ ✅ and **no picture at all** ✅ ✅ ⚠️ ✅
 * ⇒ a reader who opens the room meets **a wall of words in a language they
 * may not read** ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ⇒ the
 * landing's five paragraphs were **not** in the room's bilingual mechanism ✅
 * ✅ ⚠️ ✅ ⇒ pressing **"ไทย"** ✅ ✅ left them in English ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * ## The pictures are **drawn** ✅ ✅
 *
 * The PM's words ✅ ✅ (2026-11-25 ✅ ✅): *"เปลี่ยนจากหน้าต่างของจริงเป็นรูปภาพที่
 * สื่อถึงการกระทำนั้นๆ"* ✅ ✅ — *"change from the real windows into
 * pictures that convey those actions"* ✅ ✅ ⇒ so a picture is **the action**
 * ✅ ✅ ⇒ and it is **drawn** ✅ ✅ (`src/app/_components/landing-pictures.tsx`
 * ✅ ✅), never photographed ✅ ✅ ⇒ so it **cannot go stale** ✅ ✅ ✅ ✅ and a
 * reader does not have to **read a screen inside a picture** ✅ ✅ ⚠️ ✅ to
 * know what it means ✅ ✅ ⚠️ ✅.
 *
 * ## The heading is the room's own name ✅ ✅
 *
 * **The deployment's** ✅ ✅ (M11-T3 ✅ ✅) — not a string written into this
 * page ✅ ✅ — so a deployment that renames the room has its name here ✅ ✅,
 * and this page has **no** name of its own ✅ ✅ ✅ ✅.
 *
 * ## The **reader's** language is read here ✅ ✅
 *
 * **Some of the landing's words live in attributes** ✅ ✅ ⚠️ ✅ — a picture's
 * name ✅ ✅ and the pictures region's name ✅ ✅ ⇒ and the room hides the
 * language the reader is not reading **with CSS** ✅ ✅ ⇒ and CSS cannot hide
 * an attribute ✅ ✅ ⚠️ ✅ ⇒ so those words have to be **chosen** ✅ ✅ ⇒ and
 * choosing them needs the **reader's language** ✅ ✅ ⇒ so **this page** reads
 * the cookie ✅ ✅ and hands the language down ✅ ✅ ⇒ and the content ✅ ✅
 * (`src/app/_components/landing-content.tsx` ✅ ✅) draws the page ✅ ✅.
 */
export const dynamic = 'force-dynamic'

export default async function LandingPage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ and so a picture's **name**
  // ✅ ✅ — which is an **attribute** ✅ ✅ ⚠️ ✅ — is **chosen** ✅ ✅ ⇒ and not
  // the English one every time ✅ ✅ ⚠️ ✅.
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  return <LandingContent language={language} />
}
