import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { LandingPicture, type LandingPictureKind } from '@/app/_components/landing-pictures'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { roomCopy, roomCopyFor, type RoomCopy, type RoomCopyName } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { deployment } from '@/runner/http/deployment'

/**
 * The landing's **content** ✅ ✅ — the page's own body ✅ ✅.
 *
 * ## Why the content is **apart** from the page ✅ ✅
 *
 * **The room's own words live in attributes** ⚠️ ✅ — a picture's name ✅ ✅
 * and the pictures region's name ✅ ✅ ⇒ and the room hides the language the
 * reader is not reading **with CSS** ✅ ✅ ⇒ and CSS cannot hide an
 * attribute ✅ ✅ ⚠️ ✅ ⇒ so those words have to be **chosen** ✅ ✅ ⇒ and
 * choosing them needs the **reader's language** ✅ ✅ ⇒ and the language is
 * read on the **server** ✅ ✅ (the cookie ✅ ✅) ⇒ so the page reads it ✅ ✅
 * and **hands it down** ✅ ✅ ⇒ and this component **draws the page** ✅ ✅.
 *
 * **The page is the one that reads the cookie** ✅ ✅ ⇒ so the content is
 * **pure of the request** ✅ ✅ ⇒ and a test can render it in **either**
 * language ✅ ✅ ⇒ and say which ✅ ✅ ⚠️ ✅.
 *
 * **Pure** ✅ ✅ — the language in, the page out ✅ ✅.
 */
/** One picture, and what it shows ✅ ✅. */
const PICTURES: readonly {
  /** Which picture it is ✅ ✅ — the drawing, and the test's handle ✅ ✅. */
  readonly kind: LandingPictureKind
  /**
   * The picture's own name ✅ ✅ — for the screen reader ✅ ✅.
   *
   * **It is the room's sentence** ✅ ✅ ⇒ so it is asked of the room's copy
   * ✅ ✅ ⇒ and the drawing's own file holds **no** sentence ✅ ✅ ⇒ so a
   * picture's name lives in **one** place ✅ ✅ ✅ ✅.
   */
  readonly alt: RoomCopyName
  /** The heading ✅ ✅ — the room's own sentence ✅ ✅. */
  readonly name: RoomCopyName
  /**
   * The line under the heading ✅ ✅ — the room's own sentence ✅ ✅.
   *
   * **The page owns what its pictures show** ✅ ✅ ⇒ the sentence is asked of
   * the room's copy ✅ ✅ or written here ✅ ✅ — and the game's own nouns
   * are asked of the **vocabulary** ✅ ✅ (D-150 ✅ ✅) ⇒ the landing and the
   * hunt cannot drift apart ✅ ✅ ✅ ✅.
   */
  readonly says: RoomCopy
  /**
   * The heading, when it is **not** the room's own sentence ✅ ✅.
   *
   * **The hunt's picture is headed with the hunt's own word** ✅ ✅ — asked
   * of the vocabulary ✅ ✅ (D-150 ✅ ✅) ⇒ the landing and the hunt cannot
   * drift apart ✅ ✅ ✅ ✅.
   */
  readonly heading?: RoomCopy
}[] = [
  {
    kind: 'target',
    alt: 'theTargetPicture',
    name: 'theTarget',
    says: roomCopy('theTargetSays'),
  },
  {
    kind: 'game',
    alt: 'theGamePicture',
    name: 'theGame',
    heading: { en: `The ${GAME_WORDS.hunt.en}`, th: GAME_WORDS.hunt.th },
    /**
     * The line under the hunt's picture ✅ ✅.
     *
     * **The page owns what its pictures show** ✅ ✅ ⇒ this sentence lives
     * here ✅ ✅ and asks the vocabulary for the game's own nouns ✅ ✅
     * (D-150 ✅ ✅) ⇒ the landing and the hunt cannot drift apart ✅ ✅ ✅ ✅.
     */
    says: {
      en: `Five raids, one ${GAME_WORDS.pool.en} of 150 actions, and a market of ${GAME_WORDS.probe.en}s you choose.`,
      th: `ห้า${GAME_WORDS.raid.th} ${GAME_WORDS.pool.th} 150 การกระทำ และตลาด${GAME_WORDS.probe.th}ที่คุณเลือกเอง`,
    },
  },
  {
    kind: 'evidence',
    alt: 'theEvidencePicture',
    name: 'theEvidence',
    says: roomCopy('theEvidenceSays'),
  },
] as const

/** The three steps, in the order a player takes them ✅ ✅. */
const STEPS = [
  { id: 'choose', name: 'stepChoose', says: 'stepChooseSays' },
  { id: 'read', name: 'stepRead', says: 'stepReadSays' },
  { id: 'approve', name: 'stepApprove', says: 'stepApproveSays' },
] as const

export function LandingContent({ language }: { language: RoomLanguage }) {
  const brand = deployment().brand

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-[1240px] flex-col gap-12 p-6 md:gap-24 md:p-10"
      data-testid="landing"
    >
      <header className="space-y-4">
        <h1 className="arena-pair text-5xl font-bold tracking-tight md:text-6xl">
          {/* **The room's name in both languages** ✅ ✅ — and the room draws
              **one** of them ✅ ✅ (2026-11-22 ✅ ✅). */}
          <span lang="en">{brand.nameEn}</span>
          <span lang="th">{brand.nameTh}</span>
        </h1>
        {/* **One line** ✅ ✅ — the page's whole claim, in both languages ✅ ✅
            ⇒ and **both** are in the room's bilingual mechanism ✅ ✅ ⇒ a
            reader in either language reads it ✅ ✅ ✅ ✅. */}
        <Bilingual
          en={roomCopy('theRoomInOneLine').en}
          th={roomCopy('theRoomInOneLine').th}
          className="max-w-2xl text-arena-body"
        />
      </header>

      {/*
        **Three pictures** ✅ ✅ — the three things a player meets ✅ ✅ ⚠️ ✅.
        The picture is the **evidence** of the claim beside it ✅ ✅ ⇒ and the
        claim is **one line** ✅ ✅ ⇒ so the page reads in **three glances**
        ✅ ✅ ⚠️ ✅ instead of **five paragraphs** ✅ ✅ ⚠️ ✅ ✅ ✅.
      */}
      <section
        className="grid gap-4 sm:grid-cols-3"
        data-testid="landing-pictures"
        aria-label={roomCopyFor('thePicturesHeading', language)}
      >
        {PICTURES.map((picture) => (
          <article
            key={picture.kind}
            className="arena-panel overflow-hidden p-3"
            data-testid={`landing-picture-${picture.kind}`}
          >
            {/* **The picture** ✅ ✅ — **drawn** ✅ ✅, never photographed ✅ ✅
                ⇒ so it cannot go stale ✅ ✅ ✅ ✅ ⇒ and it says **the
                action** ✅ ✅ ⇒ with a real name for the screen reader ✅ ✅
                (the room's own sentence ✅ ✅ — a picture with no words is a
                decoration ✅ ✅, and the design system has **no** decoration
                ✅ ✅ ✅ ✅). */}
            <LandingPicture
              kind={picture.kind}
              alt={roomCopyFor(picture.alt, language)}
              className="h-auto w-full rounded border border-arena-border"
            />
            <h2 className="mt-3 text-base font-semibold text-arena-ink">
              {picture.heading === undefined ? (
                <RoomCopyText name={picture.name} className="text-base font-semibold" />
              ) : (
                <Bilingual en={picture.heading.en} th={picture.heading.th} className="text-base font-semibold" />
              )}
            </h2>
            <Bilingual
              en={picture.says.en}
              th={picture.says.th}
              className="mt-1 text-sm text-arena-mute"
            />
          </article>
        ))}
      </section>

      {/*
        **The three steps** ✅ ✅ — what a player does, in order ✅ ✅.
        **A row, not a panel** ✅ ✅ — the steps are a **sentence with three
        parts** ✅ ✅, not three things to choose between ✅ ✅ ⇒ and each step
        says **what it is** ✅ ✅, not **how the game works** ✅ ✅ ⚠️ ✅ ✅.
      */}
      <section data-testid="landing-steps">
        <ol className="flex flex-wrap items-stretch gap-3">
          {STEPS.map((step, index) => (
            <li
              key={step.id}
              className="arena-panel flex min-w-[12rem] flex-1 items-center gap-3 p-3"
              data-testid={`landing-step-${step.id}`}
            >
              {/* **The number** is the only numeral on the page, and it says
                  **where in the order** — a player who reads nothing else
                  still knows what happens first.

                  **And it wears no cyan.** The room's One Meaning Rule
                  (DESIGN.md): cyan means "act here" or "this was
                  measured". The number is neither, so it wears the room's
                  quiet tokens. */}
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-arena-border text-sm font-semibold text-arena-body"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-arena-ink">
                  <RoomCopyText name={step.name} className="text-sm font-semibold" />
                </span>
                <Bilingual
                  en={roomCopy(step.says).en}
                  th={roomCopy(step.says).th}
                  className="text-xs text-arena-mute"
                  wrapClassName="block"
                />
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/*
        **Two doors, and nothing else** ✅ ✅ — the page's last act ✅ ✅ is a
        **choice of two** ✅ ✅, not a list of everything the room holds ✅ ✅
        ⚠️ ✅ ⇒ a reader who reads nothing but this line still knows where to
        go ✅ ✅ ✅ ✅.
      */}
      <section className="flex flex-wrap gap-3" data-testid="landing-doors">
        <Link
          href="/missions"
          className="arena-cta px-5 py-2.5 text-base font-semibold"
          data-testid="cta-play-demo-link"
        >
          <RoomCopyText name="startWithAMission" className="text-base font-semibold" />
        </Link>
        <Link
          href="/campaign"
          className="arena-secondary px-5 py-2.5 text-base font-semibold"
          data-testid="cta-the-hunt-link"
        >
          <RoomCopyText name="startWithTheHunt" className="text-base font-semibold" />
        </Link>
      </section>

      {/*
        **The old doors** ✅ ✅ — the mission door and the hunt's door ✅ ✅
        are the two above ✅ ✅ ⚠️ ✅; these are the **rest** ✅ ✅ ⚠️ ✅ — the
        target door ✅ ✅ (closed ✅ ✅ ⚠️ ✅, and it says so ✅ ✅) and the
        question door ✅ ✅ — and they are **small** ✅ ✅ ⚠️ ✅ because they are
        **not the first thing** ✅ ✅ ⚠️ ✅ ⇒ a reader who wants the game is
        **one glance** ✅ ✅ from it ✅ ✅ ✅ ✅.
      */}
      <footer className="border-t border-arena-border pt-4">
        <h2 className="sr-only">
          <RoomCopyText name="theOtherDoors" />
        </h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li>
            <Link href="/target" className="text-arena-mute hover:text-arena-ink">
              <Bilingual en="Test My Website" th="ทดสอบเว็บไซต์ของคุณ" />
            </Link>
          </li>
          <li>
            <Link href="/objective" className="text-arena-mute hover:text-arena-ink">
              <Bilingual
                en="Ask your own question"
                th="ถามคำถามของคุณเอง"
              />
            </Link>
          </li>
          <li>
            <Link href="/inventory" className="text-arena-mute hover:text-arena-ink">
              <Bilingual en="Your inventory" th="ของที่คุณมี" />
            </Link>
          </li>
        </ul>
      </footer>
    </main>
  )
}

