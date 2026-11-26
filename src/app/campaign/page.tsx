import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { StepStrip } from '@/app/_components/step-strip'
import { roomCopy } from '@/domain/arena/room-copy'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { arenaDatabase, type Db } from '@/db/database'
import { readCampaignView } from '@/db/read-campaign'
import { findActiveCampaign } from '@/db/repositories/campaigns'
import { huntNowSentence } from '@/domain/arena/now-sentence'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { CampaignView } from '@/domain/campaign/campaign-view'
import type { PersonScope } from '@/domain/people/scope'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { pageScope } from '../_lib/scope'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'

import { cookies } from 'next/headers'

import { CampaignClient } from './campaign-client'

/**
 * The hunt.
 *
 * This page is a **function of the stored rows** — the same rule the report
 * follows (M5). It asks the database what the campaign is, and renders that.
 * It never keeps a number of its own, so a page that says "118 actions left"
 * and a database that says "118 actions left" are the same statement.
 *
 * The **client** part is only the part that has to be a client: buying a
 * probe, approving it, proving a card again, and the detective's board. Every
 * one of those ends in a `router.refresh()`, which re-renders this page from
 * the rows again — so the page is never showing a state the database does not
 * hold.
 *
 * ## One hunt per person (M8-T2, D-071)
 *
 * The hunt that is shown is the one **this person's** rows describe. In the
 * room two people may each be hunting, and neither sees the other's — the
 * page asks the database through the caller's scope, and the database answers
 * with that person's rows only.
 */

export const dynamic = 'force-dynamic'

export default async function CampaignPage() {
  const db = arenaDatabase()
  const scope = await pageScope()
  const view = scope === null ? undefined : currentCampaignView(db, scope)
  // Whose board the page shows. It is the caller's own id — the one the
  // cookie proves — and the board's key names it (M8, D-071). Nobody gets
  // somebody else's board, and nobody gets a board at all without an id.
  const personId = scope?.personId ?? ''

  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // board's **placeholder** ✅ ✅ ⚠️ ✅ (an attribute ✅ ✅ ⚠️ ✅ ⇒ which CSS
  // cannot hide ✅ ✅ ⚠️ ✅) is drawn in the language the reader is reading
  // ✅ ✅ ⇒ and there is **no flash** ✅ ✅.
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  if (view === undefined) {
    return (
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6"
        data-density="console"
        data-testid="campaign"
      >
        <header className="arena-panel p-5" data-testid="campaign-header">
          {/* **The title's own weight** ✅ ✅ — the `h1` carries it ✅ ✅ and
              the sentence inside does not ✅ ✅ ⇒ bold belongs to a screen's
              title **alone** ✅ ✅ (DESIGN.md ✅ ✅). */}
          <h1 className="text-2xl font-bold">
            <RoomCopyText name="noHuntIsGoing" className="text-2xl" />
          </h1>
          <Bilingual
            en={roomCopy('theHuntInOneLine').en}
            th={roomCopy('theHuntInOneLine').th}
            className="mt-3 max-w-md text-sm text-slate-300"
          />
        </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="hunt" language={language} />

        <CampaignClient view={undefined} personId={personId} language={language} />

        <footer className="border-t border-arena-border pt-4 text-sm">
          <Link href="/missions" className="text-arena-accent hover:underline">
            <RoomCopyText name="allMissions" />
          </Link>
        </footer>
      </main>
    )
  }

  /**
   * **The one sentence** ✅ ✅ (M12-T3 ✅ ✅) — the hunt's state and the
   * hunt's own numbers ✅ ✅, computed by the domain ✅ ✅.
   */
  const now = huntNowSentence({
    remaining: view.budget.remaining,
    total: view.budget.total,
    broken: view.boss.broken,
    shields: view.boss.shields,
    findings: view.findings,
    complete: view.complete,
  })

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6"
      data-density="console"
      data-testid="campaign"
    >
      <header className="arena-panel p-5" data-testid="campaign-header">
        <div className="space-y-2">
          {/* The title is a **pair** ✅ — both languages are in the document
              ✅ ✅ — and the room draws **one** of them ✅ ✅ (2026-11-22
              ✅ ✅). The pair is written out rather than handed to
              `Bilingual` ✅ because the English side is a **heading** ✅ ✅ —
              a heading is not phrasing content ✅ ✅. */}
          <h1 className="arena-pair text-2xl font-bold">
            <span lang="en">{view.name}</span>
            <span lang="th">{GAME_WORDS.hunt.th}</span>
          </h1>

          {/* **The one sentence that says what is happening right now** ✅ ✅
              (M12-T3 ✅ ✅) — the hunt's state and the hunt's own numbers ✅
              ✅. It was **three tiles** ✅ ✅ before ✅ ✅ — and each tile's
              label was English-only ✅ ✅ ⚠️ ✅, so a Thai room read three
              English words beside its own title ✅ ✅ ⚠️ ✅.

              **The page writes no sentence** ✅ ✅ — the words live in the
              domain ✅ ✅ (`src/domain/arena/now-sentence.ts` ✅ ✅) and the
              numbers come from the rows ✅ ✅, so the header cannot say one
              thing and the regions below it another ✅ ✅ ✅. */}
          <p className="max-w-xl text-sm text-slate-300" data-testid="campaign-now">
            <Bilingual en={now.en} th={now.th} />
          </p>
        </div>
      </header>

      {/*
        **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
        and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
        page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).

        **And the page has two states** ✅ ✅ ⚠️ ✅ — a hunt that is going ✅ ✅
        and a hunt that is not ✅ ✅ ⇒ ⇒ ⇒ and **both** carry the steps ✅ ✅
        ⇒ ⇒ ⇒ ⇒ ⇒ because a reader who lands on either one ✅ ✅ ⚠️ ✅ must
        find the same guide ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      */}
      <StepStrip page="hunt" language={language} />

      <CampaignClient view={view} personId={personId} language={language} />

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-arena-border pt-4 text-sm">
        <Link href="/missions" className="text-arena-accent hover:underline">
          <RoomCopyText name="allMissions" />
        </Link>
        <Link href={`/campaigns/${view.id}`} className="text-arena-accent hover:underline">
          <RoomCopyText name="readTheCampaignReport" />
        </Link>
      </footer>
    </main>
  )
}

/**
 * The hunt this person is running, as the page reads it.
 *
 * **The campaign that is found is the person's.** It is looked for through the
 * scope, so a second person in the room finds their own hunt — or none — and
 * never somebody else's, whatever they navigate to.
 */
function currentCampaignView(db: Db, scope: PersonScope): CampaignView | undefined {
  const campaign = findActiveCampaign(db, scope)
  if (campaign === undefined) return undefined
  return readCampaignView(db, campaign.id, scope, DEMO_TARGET)
}
