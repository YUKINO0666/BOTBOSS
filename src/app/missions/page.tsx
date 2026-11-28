import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { difficultyWord, roomCopyFor } from '@/domain/arena/room-copy'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { MISSIONS, isLiveMission } from '@/domain/missions/catalog'
import { filterMissions, parseMissionFilter } from '@/domain/missions/filter'
import { type Difficulty } from '@/domain/missions/mission'
import { cookies } from 'next/headers'

import { MissionFilters } from './MissionFilters'

/**
 * Mission selection (spec §3 P0-2, journey A steps 1–5).
 *
 * Renders the real catalogue. Difficulty is shown as a word, not a colour
 * alone, so the information does not depend on colour vision.
 *
 * Filtering happens on the server, driven by `?q=` and `?difficulty=`. That is
 * a correctness decision, not a preference: `defectIds` names the seeded
 * defects, so any client component holding a Mission would put the answer key
 * in the browser's devtools. Keeping the list server-rendered keeps that field
 * on this side of the wire — see MissionFilters.
 */

const DIFFICULTY_STYLE: Record<Difficulty, string> = {
  easy: 'text-arena-pass border-arena-pass/40',
  medium: 'text-arena-warn border-arena-warn/40',
  hard: 'text-arena-fail border-arena-fail/40',
}

export default async function MissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; difficulty?: string | string[] }>
}) {
  const filter = parseMissionFilter(await searchParams)

  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so a
  // **placeholder** ✅ ✅ ⚠️ ✅ (an attribute ✅ ✅ ⚠️ ✅ ⇒ which CSS cannot
  // hide ✅ ✅ ⚠️ ✅) is drawn in the language the reader is reading ✅ ✅ ⇒ and
  // there is **no flash** ✅ ✅ (the first paint is already right ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  const visible = filterMissions(MISSIONS, filter)
  const filtered = filter.query.trim() !== '' || filter.difficulty !== 'all'

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-[1240px] flex-col gap-12 p-6 md:p-8"
      data-testid="missions"
    >
      <header className="space-y-4">
        <RoomCopyText
          name="missionStepOne"
          className="text-xs tracking-[0.3em] text-arena-mute uppercase"
        />
        <h1 className="text-4xl font-bold">
          <RoomCopyText name="missionSelection" />
        </h1>
        <RoomCopyText
          name="missionIntro"
          className="max-w-md text-sm text-arena-mute"
        />
        <Link
          href="/campaign"
          className="text-sm text-arena-ink hover:underline"
          data-testid="missions-the-hunt"
        >
          <RoomCopyText name="missionHuntDoor" className="text-sm text-arena-ink" />
        </Link>
        {/* The level's door (M9-T10): the third door, beside the mission's
            and the hunt's. A playthrough rolls a new level, and the level's
            plan is shown before anything runs. */}
        <p>
          <Link
            href="/level"
            className="text-sm text-arena-ink hover:underline"
            data-testid="missions-the-level"
          >
            <RoomCopyText name="missionLevelDoor" className="text-sm text-arena-ink" />
          </Link>
        </p>
        {/* The objective door (M11-T1): the fourth door. The person writes
            their own question, and the planner writes the plan for it. */}
        <p>
          <Link
            href="/objective"
            className="text-sm text-arena-ink hover:underline"
            data-testid="missions-the-objective"
          >
            <RoomCopyText name="missionObjectiveDoor" className="text-sm text-arena-ink" />
          </Link>
        </p>
      </header>

      {/*
        **The steps** ✅ ✅ — what a reader does here, in order ✅ ✅ ⇒ ⇒ ⇒ and
        each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the page
        says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
      */}
      <StepStrip page="missions" language={language} />

      <MissionFilters
        query={filter.query}
        difficulty={filter.difficulty}
        language={language}
      />

      <p className="max-w-md text-sm text-arena-mute" data-testid="mission-count" aria-live="polite">
        {filtered ? (
          <RoomCopyText
            name="missionCountMatch"
            values={{ count: visible.length, total: MISSIONS.length }}
            className="text-sm text-arena-mute"
          />
        ) : (
          <RoomCopyText
            name="missionCountAvailable"
            values={{ count: MISSIONS.length }}
            className="text-sm text-arena-mute"
          />
        )}
      </p>

      {visible.length === 0 ? (
        <section
          className="arena-panel p-10 text-center"
          data-testid="mission-empty"
          role="status"
        >
          <p className="text-sm font-semibold">
            <RoomCopyText name="missionNoMatch" className="text-sm font-semibold" />
          </p>
          <p className="mt-2 max-w-sm text-xs text-arena-mute">
            <RoomCopyText name="missionEmptyNothing" className="text-xs text-arena-mute" />
            {filter.query.trim() !== '' ? (
              <>
                {' '}
                <span className="text-arena-strong">{filter.query.trim()}</span>
              </>
            ) : null}
            {filter.difficulty !== 'all' ? (
              <RoomCopyText
                name="missionEmptyAtDifficulty"
                values={{ difficulty: difficultyWord(filter.difficulty).en }}
                className="text-xs text-arena-mute"
              />
            ) : null}
            {'. '}
            <RoomCopyText
              name="missionEmptyAll"
              values={{ count: MISSIONS.length }}
              className="text-xs text-arena-mute"
            />
          </p>
          <Link
            href="/missions"
            className="arena-button mt-6 inline-block px-4 py-2"
            data-testid="mission-clear-filters"
          >
            <RoomCopyText name="missionClearFilters" />
          </Link>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2" data-testid="mission-list">
          {visible.map((mission) => {
            // **The difficulty's name** — the room's word for the catalogue's
            // value, asked for in both languages.
            const difficulty = difficultyWord(mission.difficulty)
            return (
            /* The card is a panel, not a link. The link is the mission's
               title, and the title's ::after covers the panel — so one click
               anywhere on the card opens the mission, while the link itself
               carries only the title as its name. A link whose name was the
               whole card (four hundred characters of objective, criteria and
               deployment notes) told a screen reader nothing about where it
               went. */
            <div
              key={mission.id}
              className="arena-button relative"
              data-testid={`mission-card-${mission.id}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  {/* The title is a **pair** ✅ — both languages are in the
                      document ✅ ✅ — and the room draws **one** of them ✅ ✅
                      (2026-11-22 ✅ ✅). The pair is written out rather than
                      handed to `Bilingual` ✅ because the English side is a
                      **link** ✅ ✅ — a heading is not phrasing content ✅ ✅,
                      and a link may not hold a heading ✅ ✅. The pair sits
                      **inside** the link ✅ ✅, so the link is never left
                      without a name ✅ ✅ whichever language is drawn ✅ ✅. */}
                  <h2 className="text-lg font-semibold">
                    <Link
                      href={`/arena/${mission.id}`}
                      className="after:absolute after:inset-0 after:content-[''] hover:text-arena-ink"
                      data-testid={`mission-link-${mission.id}`}
                    >
                      <span className="arena-pair">
                        <span lang="en">{mission.titleEn}</span>
                        <span lang="th">{mission.titleTh}</span>
                      </span>
                    </Link>
                  </h2>
                </div>
                <span
                  className={`shrink-0 rounded-xs border px-2 py-0.5 text-xs font-semibold uppercase ${DIFFICULTY_STYLE[mission.difficulty]}`}
                  data-testid={`mission-difficulty-${mission.id}`}
                >
                  <Bilingual
                    en={difficulty.en}
                    th={difficulty.th}
                    className="text-xs font-semibold uppercase"
                  />
                </span>
              </div>

              <Bilingual
                en={mission.objectiveEn}
                th={mission.objectiveTh}
                className="max-w-md text-sm text-arena-body"
                wrapClassName="mt-3"
              />

              <p className="mt-3 max-w-sm text-xs text-arena-mute">
                <RoomCopyText
                  name="missionSuccessCriteria"
                  values={{ count: mission.successCriteria.length }}
                  className="text-xs text-arena-mute"
                />{' '}
                <code className="text-arena-body">{mission.targetPath}</code>
              </p>

              {/* Which environments are ready is deployment state, not a hint.
                  It says nothing about what the mission hides — only about
                  whether a person opening it could possibly find anything. */}
              <p className="mt-3" data-testid={`mission-deployment-${mission.id}`}>
                {isLiveMission(mission.id) ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-arena-pass/40 px-2.5 py-1 text-xs font-semibold text-arena-pass">
                    <RoomCopyText name="missionEnvironmentReady" className="text-xs font-semibold" />
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-arena-border px-2.5 py-1 text-xs text-arena-mute"
                    title={roomCopyFor('missionNotDeployedTitle', language)}
                  >
                    <RoomCopyText name="missionNotDeployed" className="text-xs" />
                  </span>
                )}
              </p>
            </div>
            )
          })}
        </section>
      )}

      <footer className="border-t border-arena-border pt-6 max-w-md text-sm text-arena-mute">
        <p>
          <RoomCopyText
            name="missionFooterCount"
            values={{
              count: MISSIONS.length,
              live: MISSIONS.filter((m) => isLiveMission(m.id)).length,
            }}
            className="text-sm text-arena-mute"
          />{' '}
          <RoomCopyText name="missionFooterHow" className="text-sm text-arena-mute" />
        </p>
        <RoomCopyText
          name="missionFooterNote"
          className="mt-2 text-arena-mute"
        />
      </footer>

      <Link href="/" className="text-sm text-arena-ink hover:underline">
        <RoomCopyText name="backToTheArena" className="text-sm text-arena-ink" />
      </Link>
    </main>
  )
}