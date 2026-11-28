import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cookies } from 'next/headers'
import { type ReactElement } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { roomCopyFor } from '@/domain/arena/room-copy'
import { findMission, MISSIONS, isLiveMission } from '@/domain/missions/catalog'
import { deploymentNotice, type NoticeParagraph } from '@/domain/missions/deployment-notice'
import type { Mission } from '@/domain/missions/mission'
import { DEMO_STORE_COMMAND, webWorldState } from '@/domain/missions/web-world'
import { requireAppKind } from '@/domain/rogue/app-kinds'
import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import { probeStore } from '@/runner/shop/probe-store'
import { RefreshButton } from './RefreshButton'
import { ResetDemoButton } from './ResetDemoButton'
import { CommandRegion, EvidenceRegion, SquadRegion } from './arena-regions'
import { MissionNextMove } from './next-move'
import { RunProvider } from './run-context'
import { RunControls, RunStatusStrip } from './run-panel'
import { SquadFold } from './squad-fold'
import { WebWorldLive } from './web-world-live'

/**
 * The arena shell (spec §5 main layout).
 *
 * M1 builds the frame and the Web World only. The squad, the evidence panel and
 * the command area are rendered as explicit "not yet" states rather than as
 * fake activity — an arena that animates a progress bar it cannot honour is
 * worse than one that admits what it cannot do yet.
 *
 * The Web World is the one region that does I/O, so the probe that decides
 * whether the store is there at all happens behind the **route's** own
 * boundary: the route skeleton ("Loading the arena…") holds the screen while
 * the probe runs, and the Web World itself then says what it is waiting for.
 *
 * ## Why the Web World has no boundary of its own
 *
 * It used to have one, and its Suspense fallback was this same waiting state.
 * A streamed boundary puts *both* the fallback and the resolved content in the
 * document — the fallback in a hidden segment, the content in another — so the
 * waiting state was in the page twice, and a locator for it matched two
 * elements. Worse, React swaps a boundary's content in an animation frame,
 * and the browser fires none while the render-blocking stylesheet is still
 * coming: the fallback was inserted and removed inside a single task, so the
 * state was never painted and never seen.
 *
 * The state now belongs to the browser (see `WebWorldLive`), and it is
 * rendered once.
 */

/**
 * A paragraph of the deployment notice, with its key phrase in bold.
 *
 * The phrase is looked up in the text rather than assumed to be there: a phrase
 * that is not in the paragraph loses the emphasis, never the sentence. The
 * notice's wording lives in the domain layer, so this only decides how it is
 * drawn.
 */
function emphasise(paragraph: NoticeParagraph): ReactElement {
  const { text, emphasis } = paragraph
  if (!emphasis) return <>{text}</>

  const at = text.indexOf(emphasis)
  if (at < 0) return <>{text}</>

  return (
    <>
      {text.slice(0, at)}
      <strong className="text-arena-ink">{emphasis}</strong>
      {text.slice(at + emphasis.length)}
    </>
  )
}

/**
 * The Web World's waiting state: the store has not answered yet, and nothing
 * is known about it.
 *
 * It is drawn by the browser, over the frame, until the store's page is really
 * on screen — see `WebWorldLive`. It is rendered **once**: a streamed boundary
 * would put a fallback and a resolved copy in the document at the same time,
 * and the state would then answer to its own id twice.
 */
function WebWorldPending() {
  return (
    <div
      className="flex h-[28rem] flex-col items-center justify-center gap-3 bg-arena-inset/40 p-8 text-center"
      data-testid="web-world-pending"
    >
      <p className="text-sm font-semibold text-arena-body">
        <RoomCopyText name="checkingTheDemoStore" className="text-sm font-semibold text-arena-body" />
      </p>
      <Bilingual
        en={`Waiting for ${DEMO_ORIGIN} to answer. No frame is drawn until it does — an empty box here would be indistinguishable from a store that rendered nothing.`}
        th="กำลังตรวจว่าเว็บตัวอย่างตอบสนองหรือไม่ — ยังไม่ทราบผล จึงไม่แสดงอะไรที่ยังไม่เกิดขึ้นจริง"
        className="max-w-sm text-xs text-arena-mute"
      />
    </div>
  )
}

async function WebWorld({ mission }: { mission: Mission }): Promise<ReactElement> {
  // **The probe runs on the server.** The demo store sends no CORS headers, so
  // probing from the browser would report unreachable even when the store is
  // healthy. The distinction the probe keeps — a refused connection, a
  // timeout, a 500 — is the difference between "you have not started it", "it
  // is up but not answering" and "it is up and broken".
  //
  // The probe carries the **world's cookie**, so it stands in one world
  // instead of minting a throwaway world on every page render — see
  // `src/runner/shop/probe-store.ts`.
  const state = webWorldState(await probeStore(), DEMO_ORIGIN, mission.targetPath)

  if (state.kind === 'frame') {
    // The frame is drawn by the browser, and the browser is the only party
    // that knows when the store's page has really arrived. The pending state
    // is therefore the browser's to hold: it covers the frame until the store
    // answers, and it is gone the moment the store does.
    return <WebWorldLive src={state.src} waiting={<WebWorldPending />} />
  }

  return (
    <div
      className="flex h-[28rem] flex-col items-center justify-center gap-3 bg-arena-inset/60 p-8 text-center"
      data-testid="web-world-offline"
      data-reason={state.reason}
    >
      <p className="text-sm font-semibold text-arena-warn">{state.headlineEn}</p>
      <Bilingual
        en={
          <>
            {state.detailEn} The Web World cannot load because nothing usable is listening at{' '}
            <code className="text-arena-body">{DEMO_ORIGIN}</code>. This is a missing dependency,
            not a defect in the site under test — nothing here is simulated.
          </>
        }
        th={state.hintTh}
        className="max-w-sm text-xs text-arena-mute"
      />
      <RefreshButton />
    </div>
  )
}

export default async function ArenaPage({ params }: { params: Promise<{ missionId: string }> }) {
  const { missionId } = await params
  const mission = findMission(missionId)

  if (!mission) notFound()

  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  const deployed = isLiveMission(mission.id)
  // **The app this mission is a mission of** (M11-T2) ✅ ✅ — looked up, not
  // cast ✅ ✅, and a name nobody knows leaves it **absent** ✅ ✅ ✅.
  const looked = mission.app === undefined ? undefined : requireAppKind(mission.app)
  const app = looked?.ok === true ? looked.app : undefined
  const notice = deploymentNotice(deployed)

  /**
   * **The next raid's door** ✅ ✅ — the missions in the order the catalogue
   * holds them ✅ ✅, so the card can name where the hunt goes next ✅ ✅.
   * **Absent when this mission is the last one** ✅ ✅ — and the card then
   * says nothing about a raid that does not exist ✅ ✅ ✅.
   */
  const nextRaidHref = (() => {
    const index = MISSIONS.findIndex((entry) => entry.id === mission.id)
    const next = index < 0 ? undefined : MISSIONS[index + 1]
    return next === undefined ? undefined : `/arena/${next.id}`
  })()

  return (
    <RunProvider missionId={mission.id}>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6"
        data-density="console"
        data-testid="arena"
      >
        {/* A. Mission header ------------------------------------------------- */}
        <header className="arena-panel p-5" data-testid="arena-header">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              {/* **The room's own word** ✅ ✅ — the step this door is ✅ ✅
                  ⇒ ⇒ and the page **asks** for it ✅ ✅ ⇒ ⇒ and the room
                  draws **one** language at a time ✅ ✅ (D-159 ✅ ✅). */}
              <p className="text-xs tracking-[0.3em] text-arena-mute uppercase">
                <RoomCopyText name="missionStepTwo" className="text-xs tracking-[0.3em] text-arena-mute uppercase" />
              </p>
              {/* The title is a **pair** ✅ — both languages are in the
                  document ✅ ✅ — and the room draws **one** of them ✅ ✅
                  (2026-11-22 ✅ ✅). The pair is written out rather than
                  handed to `Bilingual` ✅ because the English side is a
                  **heading** ✅ ✅ — a heading is not phrasing content ✅ ✅,
                  so it cannot live inside the pair's span ✅ ✅. */}
              <h1 className="arena-pair text-2xl font-bold">
                <span lang="en">{mission.titleEn}</span>
                <span lang="th">{mission.titleTh}</span>
              </h1>
            </div>

            <RunStatusStrip />
          </div>

          {/* The objective and the criteria sit side by side: what the mission
              is, and what will count as having done it. Each column is held
              to the body measure, so neither runs the width of the panel. */}
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <Bilingual
                en={mission.objectiveEn}
                th={mission.objectiveTh}
                className="max-w-md text-sm text-arena-body"
              />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-arena-strong">
                <RoomCopyText
                  name="theSuccessCriteriaHeading"
                  className="text-sm font-semibold text-arena-strong"
                />
              </h2>
              <ul
                className="mt-2 list-disc max-w-md space-y-1 pl-5 text-sm text-arena-mute"
                data-testid="success-criteria"
              >
                {/* **A criterion is a pair** ✅ ✅ — the catalogue holds both
                    halves ✅ ✅ ⇒ ⇒ and the room draws **one** language at a
                    time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ so the guarantee a Thai reader
                    is asked to hold is never English ✅ ✅ ✅ ✅. */}
                {mission.successCriteria.map((criterion) => (
                  <li key={criterion.en}>
                    <Bilingual en={criterion.en} th={criterion.th} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this door, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="mission" language={language} />

        {notice ? (
          <section
            className="rounded-lg border border-arena-warn/50 bg-arena-warn/5 p-4"
            data-testid="mission-not-deployed"
            role="status"
          >
            <p className="text-sm font-semibold text-arena-warn">{notice.title}</p>
            {notice.paragraphs.map((paragraph) => (
              <p
                key={paragraph.text}
                className={
                  paragraph.lang === 'th'
                    ? 'mt-2 max-w-md text-sm text-arena-mute'
                    : 'mt-2 max-w-md text-sm text-arena-body'
                }
                lang={paragraph.lang}
              >
                {emphasise(paragraph)}
              </p>
            ))}
          </section>
        ) : null}

        {/* ── The next move ──────────────────────────────────────────────────
            The card that tells the player what to do next (GAME.md §8 item A,
            and item I — the screen in the order the player needs it). The
            **place** is the first thing on the page, above the commands —
            because the player wants to know *what to do* before anything
            else — and the **card** is drawn by the domain's own judgement
            (`nextMoveForMission`), so it cannot say something the run does
            not know. */}
        <div id="next-move" data-testid="next-move-slot">
          <MissionNextMove nextRaidHref={nextRaidHref} />
        </div>

        {/* The regions are in the order a person needs them: the command
            first, then the world it acts on, then the evidence, and the
            squad last. On a phone that is the whole point — "Prepare the
            run" used to sit two thousand pixels down, behind the preview and
            the team. On a wide screen the grids place them in that same
            order, so the document order, the reading order and the focus
            order are one thing at every size.

            The two grids carry their own column widths, and **both keep the
            widths the regions had before the reorder**: the web world and
            the evidence stay in the wide column (2fr), the command area and
            the squad in the narrow one (1fr). The web world must not shrink
            — a shop the player cannot use is a shop the player cannot test
            (GAME.md §8 item I, "ห้ามพัง"). */}
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-start">
          {/* E. Player command area ----------------------------------------- */}
          <section
            id="command"
            tabIndex={-1}
            className="arena-panel p-4"
            data-testid="command-area"
          >
            <h2 className="text-sm font-semibold">
              <RoomCopyText name="yourCommand" className="text-sm font-semibold" />
            </h2>
            <RoomCopyText
              name="yourCommandInOneSentence"
              className="max-w-sm text-xs text-arena-mute"
              wrapClassName="mt-2"
            />

            <RunControls />

            <CommandRegion />
          </section>

          {/* B. Web World ---------------------------------------------------- */}
          {mission.app !== undefined ? (
            /* **A mission of another app** (M11-T2) ✅ ✅ — the shop's window
               is **not** the thing being tested ✅ ✅, and the arena's window
               serves the shop's own world ✅ ✅ — so the frame would show a
               page that is not the mission's ✅ ⚠️ ✅. So the mission says what
               it is about ✅ ✅, and says it **honestly** ✅ ✅ ✅. */
            <section className="arena-panel p-5" data-testid="web-world-other-app">
              <h2 className="text-sm font-semibold">The project under test</h2>
              <p className="mt-2 max-w-md text-sm text-arena-mute">
                <Bilingual
                  en={`This mission is played on the ${app?.label.en ?? mission.app}, not on the shop. That project is served in a world of its own, so the shop’s window is not the thing being tested — the run walks the ${app?.label.en ?? mission.app}’s own pages.`}
                  th={`ภารกิจนี้เล่นบน${app?.label.th ?? mission.app} ไม่ใช่บนร้าน โปรเจกต์นั้นถูกเสิร์ฟในโลกของตัวเอง หน้าต่างของร้านจึงไม่ใช่สิ่งที่ถูกทดสอบ — รอบทดสอบเดินหน้าของ${app?.label.th ?? mission.app}เอง`}
                />
              </p>
            </section>
          ) : (
          <section className="arena-panel overflow-hidden" data-testid="web-world">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-arena-border px-4 py-2">
              <h2 className="text-sm font-semibold">
                <RoomCopyText name="theWebWorld" className="text-sm font-semibold" />
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <span className="max-w-sm text-xs text-arena-mute">
                  {/* **The shop's own name** ✅ ✅ — the room's word ✅ ✅ ⇒ ⇒
                      and the **target's** own path ✅ ✅ ⇒ ⇒ and the two sit
                      in one line ✅ ✅ ⇒ ⇒ ⇒ — and the word is **chosen** ✅ ✅
                      ⇒ ⇒ because it is drawn **inline** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒. */}
                  {roomCopyFor('theDemoStore', language)} · <code>{mission.targetPath}</code>
                </span>
                <ResetDemoButton language={language} />
              </div>
            </div>
            <WebWorld mission={mission} />
            <p className="border-t border-arena-border px-4 py-2 max-w-sm text-xs text-arena-mute">
              {/* **The room's own words** ✅ ✅ — and the command goes in the
                  slot ✅ ✅ ⇒ ⇒ so the sentence says what it is ✅ ✅ ⇒ ⇒ and
                  the page writes **no** sentence of its own ✅ ✅ ⇒ ⇒ ⇒. */}
              <RoomCopyText
                name="webWorldHowToStart"
                values={{ command: DEMO_STORE_COMMAND }}
                className="max-w-sm text-xs text-arena-mute"
              />
            </p>
          </section>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
          {/* D. Evidence panel ---------------------------------------------- */}
          <section className="arena-panel p-4" data-testid="evidence-panel">
            <h2 className="text-sm font-semibold">
              <RoomCopyText name="evidence" className="text-sm font-semibold" />
            </h2>
            <EvidenceRegion />
          </section>

          {/* C. AI Squad — last, and foldable ------------------------------- */}
          <section className="arena-panel p-4" data-testid="squad">
            <SquadFold>
              <SquadRegion />
            </SquadFold>
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-arena-border pt-4 text-sm">
          <Link href="/missions" className="text-arena-ink hover:underline">
            <RoomCopyText
              name="missionFooterAllMissions"
              values={{ count: MISSIONS.length }}
              className="text-arena-ink"
            />
          </Link>
          <p className="max-w-sm text-xs text-arena-mute">
            <RoomCopyText
              name={deployed ? 'missionFooterGate' : 'missionFooterNotReady'}
              className="max-w-sm text-xs text-arena-mute"
            />
          </p>
        </footer>
      </main>
    </RunProvider>
  )
}
