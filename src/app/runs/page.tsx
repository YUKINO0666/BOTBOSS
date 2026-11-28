import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'

import { Bilingual } from '@/app/_components/bilingual'
import { ResultVerdictChip } from '@/app/_components/result-verdict-chip'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { arenaDatabase } from '@/db/database'
import { readRunsList, type RunListItem } from '@/db/read-runs'
import { wordingFor } from '@/domain/arena/strength-wording'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { roomCopyFor } from '@/domain/arena/room-copy'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { pageScope } from '../_lib/scope'

/**
 * The **list of runs** — the page the limitation said was missing
 * (`docs/LIMITATIONS.md` §3.5: *"there is no page that lists every run and no
 * way to search the reports"*).
 *
 * ## It is a function of the stored rows
 *
 * The page holds no run of its own. It asks the database for the rows and
 * renders what comes back — and what comes back is **the report**, built by
 * the same builder `/runs/[runId]` uses. So the list and the report cannot
 * disagree: a reader who opens the database finds the same status, the same
 * phrase and the same classification on both screens (M5-T3, M5-T4).
 *
 * Every word on this page is either a **value** the rows hold (an id, a time,
 * a number) or a **looked-up phrase** (the report's status phrase, the
 * catalogue's mission names, the strength's wording). The page writes no
 * sentence about a run.
 *
 * ## Whose rows
 *
 * **The scope is the question** (M8-T2, D-071): the rows are read through the
 * caller's own scope, so a person in the room sees **their** runs and nobody
 * else's. The person is never the request's to choose — it is what the
 * request's own cookie proves, asked once by `pageScope` and the same way
 * everywhere.
 *
 * ## The search says what it cannot answer
 *
 * A search that matches nothing shows **nothing** — it does not fall back to
 * the whole list, and the count beside the list says how many runs the search
 * left out. A page that answered a question it could not answer by showing
 * everything would be a page that lies.
 *
 * Server-only: the database is on the server, and the browser only follows a
 * link to a run it was told about.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  // Whose rows this page may show (M8-T2, D-071). A person who has not
  // signed in has no rows, and there is no fallback for them.
  const scope = await pageScope()
  if (scope === null) notFound()

  const params = await searchParams
  const list = readRunsList(arenaDatabase(), scope, firstValue(params.q), DEMO_TARGET)

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 p-8"
      data-testid="runs"
    >
      <header className="space-y-3">
        <RoomCopyText
          name="runsKicker"
          className="text-xs tracking-[0.3em] text-arena-mute uppercase"
        />
        <h1 className="text-3xl font-bold">
          <RoomCopyText name="theRunsHeading" />
        </h1>
        <RoomCopyText name="runsEveryRun" className="max-w-md text-sm text-arena-mute" />
      </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="runs" language={language} />

      <section className="arena-panel p-5" data-testid="runs-search-panel">
        <RoomCopyText name="runsSearchBy" className="text-xs font-semibold text-arena-body" />
        <form
          method="get"
          action="/runs"
          className="mt-2 flex flex-wrap items-center gap-3"
          data-testid="runs-search-form"
        >
          <label htmlFor="runs-q" className="sr-only">
            <RoomCopyText name="runsSearchLabel" />
          </label>
          <input
            id="runs-q"
            name="q"
            type="search"
            defaultValue={list.query}
            placeholder={roomCopyFor('runsSearchPlaceholder', language)}
            data-testid="runs-search"
            className="w-full min-w-56 flex-1 rounded-lg border border-arena-border bg-arena-inset px-3 py-2 text-sm text-arena-strong placeholder:text-arena-mute focus:border-arena-border-strong"
          />
          <button
            type="submit"
            data-testid="runs-search-submit"
            className="arena-secondary px-3 py-2 text-xs uppercase"
          >
            <RoomCopyText name="runsSearchButton" />
          </button>
        </form>

        {/* Two numbers and two labels — no sentence about the runs. */}
        <dl className="mt-4 grid grid-cols-2 gap-4 text-xs sm:max-w-sm">
          <div>
            <dt className="text-arena-mute">
              <RoomCopyText name="runsShowing" />
            </dt>
            <dd
              className="mt-1 font-mono font-semibold tabular-nums"
              data-testid="runs-shown"
              aria-live="polite"
            >
              {list.runs.length}
            </dd>
          </div>
          <div>
            <dt className="text-arena-mute">
              <RoomCopyText name="runsYouHave" />
            </dt>
            <dd className="mt-1 font-mono font-semibold tabular-nums" data-testid="runs-total">
              {list.total}
            </dd>
          </div>
        </dl>
      </section>

      {list.runs.length === 0 ? (
        <section className="arena-panel p-10 text-center" data-testid="runs-empty" role="status">
          {list.searched ? (
            <>
              <RoomCopyText
                name="runsNoMatch"
                className="text-sm font-semibold"
              />
              <RoomCopyText
                name="runsNothingMatches"
                values={{ query: list.query }}
                className="mt-2 max-w-sm text-xs text-arena-mute"
              />
              <Link
                href="/runs"
                className="arena-button mt-6 inline-block px-4 py-2"
                data-testid="runs-clear-search"
              >
                <RoomCopyText name="runsClearSearch" />
              </Link>
            </>
          ) : (
            <>
              <RoomCopyText name="runsNothingYet" className="text-sm font-semibold" />
              <RoomCopyText
                name="runsWrittenWhenFinished"
                className="mt-2 max-w-sm text-xs text-arena-mute"
              />
              <Link
                href="/missions"
                className="arena-button mt-6 inline-block px-4 py-2"
                data-testid="runs-to-missions"
              >
                <RoomCopyText name="runsGoToTheMissions" />
              </Link>
            </>
          )}
        </section>
      ) : (
        <ul className="arena-panel divide-y divide-arena-border p-5" data-testid="runs-list">
          {list.runs.map((run) => (
            <RunRow key={run.runId} run={run} />
          ))}
        </ul>
      )}

      <footer className="border-t border-arena-border pt-4 text-sm">
        <Link href="/missions" className="text-arena-ink hover:underline">
          <RoomCopyText name="runsAllMissions" />
        </Link>
      </footer>
    </main>
  )
}

/**
 * One run in the list.
 *
 * Every word here is a value the rows hold or a phrase somebody looked up:
 * the run's own id, the moment it started, the report's own status phrase,
 * the report's own classification, and — when the run found something — the
 * strength's own wording, which says what that classification means.
 */
function RunRow({ run }: { run: RunListItem }) {
  const strength = wordingFor(run.strength ?? '')

  return (
    <li className="py-3 first:pt-0 last:pb-0" data-testid={`run-row-${run.runId}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link
          href={`/runs/${run.runId}`}
          className="font-mono text-sm text-arena-ink hover:underline"
          data-testid={`run-link-${run.runId}`}
        >
          {run.runId}
        </Link>
        <time
          dateTime={isoOf(run.startedAt)}
          className="font-mono text-xs tabular-nums text-arena-mute"
          data-testid={`run-time-${run.runId}`}
        >
          {whenOf(run.startedAt)}
        </time>
      </div>

      {/* The report's own phrase — looked up, never assembled. */}
      <p className="mt-1 text-xs text-arena-body" data-testid={`run-status-${run.runId}`}>
        <Bilingual en={run.statusPhrase} th={run.statusPhraseTh} />
      </p>

      {/*
        **The verdict** ✅ ✅ — the plain answer, from the run's **own** status
        ✅ ✅ ⇒ ⇒ so a reader knows what happened without reading a code ✅ ✅
        ⇒ ⇒ (PDS §5.3 ✅ ✅ — and the run's own phrase is under it ✅ ✅).
      */}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <ResultVerdictChip outcome={run.status} testId={`run-verdict-${run.runId}`} />
      </div>

      {run.classification === undefined ? null : (
        <div className="mt-1" data-testid={`run-classification-${run.runId}`}>
          {/*
            **The code** ✅ ✅ — it stays on the page ✅ ✅ ⇒ ⇒ because the
            guard that reads it ✅ ✅ must still find it ✅ ✅ ⇒ ⇒ (rule 10 ✅
            ✅) ⇒ ⇒ and it is **quiet** ✅ ✅ ⇒ ⇒ because the plain answer is
            the thing a reader reads ✅ ✅ ⇒ ⇒ (PDS §7 ✅ ✅).
          */}
          <p className="font-mono text-xs text-arena-mute">{run.classification}</p>
          {/* What the classification means, in both languages (D-041, D-045). */}
          <Bilingual en={strength.en} th={strength.th} className="mt-1 text-xs text-arena-mute" />
        </div>
      )}

      {run.findingTitle === undefined ? null : (
        <p className="mt-1 max-w-md text-xs text-arena-body" data-testid={`run-finding-${run.runId}`}>
          {run.findingTitle}
        </p>
      )}

      {run.missionId === undefined ? null : (
        <p className="mt-1 font-mono text-xs text-arena-mute" data-testid={`run-mission-${run.runId}`}>
          {run.missionId}
        </p>
      )}
    </li>
  )
}

/** The first value of a query parameter, when there is more than one. */
function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

/** The moment, in the machine's own words. */
function isoOf(at: number): string {
  const date = new Date(at)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

/**
 * The same moment, written for a reader.
 *
 * **UTC, and the server's clock** — a page that showed the browser's clock
 * would show a different time to two people reading the same row, and the
 * row would look like it moved.
 */
function whenOf(at: number): string {
  const iso = isoOf(at)
  if (iso === '') return ''
  return `${iso.replace('T', ' ').replace(/\.\d+Z$/, ' UTC')}`
}
