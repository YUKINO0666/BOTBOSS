import Link from 'next/link'

import { MISSIONS, isLiveMission } from '@/domain/missions/catalog'
import { filterMissions, parseMissionFilter } from '@/domain/missions/filter'
import { DIFFICULTIES, type Difficulty } from '@/domain/missions/mission'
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
  const visible = filterMissions(MISSIONS, filter)
  const filtered = filter.query.trim() !== '' || filter.difficulty !== 'all'

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 p-8" data-testid="missions">
      <header className="space-y-3">
        <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">Step 1 of 3</p>
        <h1 className="text-3xl font-bold">Mission Selection</h1>
        <p className="max-w-2xl text-slate-400">
          Choose an investigation. Each mission runs against the controlled demo store and names the
          evidence you need to collect.
        </p>
        <p className="max-w-2xl text-sm text-slate-500" lang="th">
          เลือกภารกิจที่ต้องการสืบสวน แต่ละภารกิจจะทำงานกับเว็บตัวอย่างที่เราควบคุม และระบุว่าคุณต้องเก็บหลักฐานอะไรบ้าง
        </p>
        <Link
          href="/campaign"
          className="text-sm text-arena-accent hover:underline"
          data-testid="missions-the-hunt"
        >
          Or play the hunt — five raids, one pool of 150 actions →
        </Link>
      </header>

      <MissionFilters query={filter.query} difficulty={filter.difficulty} />

      <p className="text-sm text-slate-500" data-testid="mission-count" aria-live="polite">
        {filtered
          ? `${visible.length} of ${MISSIONS.length} missions match`
          : `${MISSIONS.length} missions available`}
      </p>

      {visible.length === 0 ? (
        <section
          className="arena-panel p-10 text-center"
          data-testid="mission-empty"
          role="status"
        >
          <p className="text-sm font-semibold">No mission matches that filter</p>
          <p className="mt-2 text-xs text-slate-400">
            Nothing in the catalogue matches
            {filter.query.trim() !== '' ? (
              <>
                {' '}
                “<span className="text-arena-accent">{filter.query.trim()}</span>”
              </>
            ) : null}
            {filter.difficulty !== 'all' ? ` at ${filter.difficulty} difficulty` : null}. All{' '}
            {MISSIONS.length} missions are still available.
          </p>
          <p className="mt-2 text-xs text-slate-500" lang="th">
            ไม่พบภารกิจที่ตรงกับเงื่อนไข — ลองล้างตัวกรอง หรือเลือกความยากอื่น
          </p>
          <Link
            href="/missions"
            className="arena-button mt-6 inline-block px-4 py-2"
            data-testid="mission-clear-filters"
          >
            Clear filters
          </Link>
        </section>
      ) : (
        <section className="grid gap-4" data-testid="mission-list">
          {visible.map((mission) => (
            <Link
              key={mission.id}
              href={`/arena/${mission.id}`}
              className="arena-button"
              data-testid={`mission-card-${mission.id}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">{mission.titleEn}</h2>
                  <p className="text-sm text-slate-500" lang="th">
                    {mission.titleTh}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold uppercase ${DIFFICULTY_STYLE[mission.difficulty]}`}
                  data-testid={`mission-difficulty-${mission.id}`}
                >
                  {mission.difficulty}
                </span>
              </div>

              <p className="mt-3 text-sm text-slate-300">{mission.objectiveEn}</p>
              <p className="mt-2 text-sm text-slate-400" lang="th">
                {mission.objectiveTh}
              </p>

              <p className="mt-3 text-xs text-slate-500">
                {mission.successCriteria.length} success criteria · target{' '}
                <code className="text-arena-accent">{mission.targetPath}</code>
              </p>

              {/* Which environments are ready is deployment state, not a hint.
                  It says nothing about what the mission hides — only about
                  whether a person opening it could possibly find anything. */}
              <p className="mt-3" data-testid={`mission-deployment-${mission.id}`}>
                {isLiveMission(mission.id) ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-arena-pass/40 px-2.5 py-1 text-xs font-semibold text-arena-pass">
                    Environment ready
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-arena-border px-2.5 py-1 text-xs text-slate-400"
                    title="The demo store runs with this mission's defects switched off, so it cannot produce a finding yet."
                  >
                    Not deployed — cannot produce a finding yet
                  </span>
                )}
              </p>
            </Link>
          ))}
        </section>
      )}

      <footer className="border-t border-arena-border pt-6 text-sm text-slate-500">
        <p>
          {MISSIONS.length} missions across {DIFFICULTIES.join(', ')} difficulty.{' '}
          {MISSIONS.filter((m) => isLiveMission(m.id)).length} of them have a deployed environment.
          The browser runner and the AI squad arrive in Milestone&nbsp;2 — for now you reproduce
          each defect yourself.
        </p>
        <p className="mt-2 text-slate-600" lang="th">
          ภารกิจที่ยังไม่ได้ติดตั้งสภาพแวดล้อมจะไม่พบบั๊กเสมอ ซึ่งไม่ใช่ผลการทดสอบ — ระบบจะระบุกำกับไว้ให้ชัดเจน
        </p>
      </footer>

      <Link href="/" className="text-sm text-arena-accent hover:underline">
        ← Back to the arena
      </Link>
    </main>
  )
}