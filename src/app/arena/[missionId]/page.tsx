import Link from 'next/link'
import { notFound } from 'next/navigation'

import { findMission, MISSIONS } from '@/domain/missions/catalog'
import { DEMO_ORIGIN } from '@/domain/targets/allowlist'

/**
 * The arena shell (spec §5 main layout).
 *
 * M1 builds the frame and the Web World only. The squad, the evidence panel and
 * the command area are rendered as explicit "not yet" states rather than as
 * fake activity — an arena that animates a progress bar it cannot honour is
 * worse than one that admits what it cannot do yet.
 */

const SQUAD = [
  { role: 'Planner', roleTh: 'ผู้วางแผน', duty: 'Proposes a sequence of tests from the objective.', dutyTh: 'เสนอลำดับการทดสอบจากเป้าหมายของภารกิจ' },
  { role: 'Explorer', roleTh: 'ผู้สำรวจ', duty: 'Performs permitted browser actions.', dutyTh: 'ทำการกระทำในเบราว์เซอร์ที่ได้รับอนุญาต' },
  { role: 'Chaos Tester', roleTh: 'ผู้ทดสอบพลาดพลาด', duty: 'Tries bounded edge cases and invalid input.', dutyTh: 'ลองขอบเขตและข้อมูลที่ผิดรูปแบบอย่างมีขอบเขต' },
  { role: 'Verifier', roleTh: 'ผู้ตรวจสอบ', duty: 'Checks outcomes against explicit assertions.', dutyTh: 'ตรวจสอบผลลัพธ์เทียบกับเกณฑ์ที่ระบุชัดเจน' },
]

/**
 * Is the demo store actually up?
 *
 * Without this the Web World renders as a blank white box whenever the demo is
 * not running, which reads as a broken application rather than a missing
 * dependency. A short timeout keeps the page responsive when nothing is
 * listening — the connection is refused immediately either way.
 */
async function demoIsReachable(): Promise<boolean> {
  try {
    const response = await fetch(DEMO_ORIGIN, { signal: AbortSignal.timeout(1500) })
    return response.ok
  } catch {
    return false
  }
}

export default async function ArenaPage({ params }: { params: Promise<{ missionId: string }> }) {
  const { missionId } = await params
  const mission = findMission(missionId)

  if (!mission) notFound()

  const demoUp = await demoIsReachable()

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6" data-testid="arena">
      {/* A. Mission header ------------------------------------------------- */}
      <header className="arena-panel p-5" data-testid="arena-header">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">Step 2 of 3</p>
            <h1 className="text-2xl font-bold">{mission.titleEn}</h1>
            <p className="text-sm text-slate-500" lang="th">
              {mission.titleTh}
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-4 text-center text-xs">
            <div>
              <dt className="text-slate-500">Stage</dt>
              <dd className="mt-1 font-semibold text-arena-warn" data-testid="run-stage">
                Awaiting runner
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Action budget</dt>
              <dd className="mt-1 font-semibold" data-testid="action-budget">
                —
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Run status</dt>
              <dd className="mt-1 font-semibold text-slate-300" data-testid="run-status">
                Not started
              </dd>
            </div>
          </dl>
        </div>

        <p className="mt-4 text-sm text-slate-300">{mission.objectiveEn}</p>
        <p className="mt-2 text-sm text-slate-400" lang="th">
          {mission.objectiveTh}
        </p>

        <div className="mt-4">
          <h2 className="text-sm font-semibold text-slate-200">Success criteria</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-400" data-testid="success-criteria">
            {mission.successCriteria.map((criterion) => (
              <li key={criterion}>{criterion}</li>
            ))}
          </ul>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        {/* B. Web World ---------------------------------------------------- */}
        <section className="arena-panel overflow-hidden" data-testid="web-world">
          <div className="flex items-center justify-between border-b border-arena-border px-4 py-2">
            <h2 className="text-sm font-semibold">Web World</h2>
            <span className="text-xs text-slate-500">
              demo store · <code>{mission.targetPath}</code>
            </span>
          </div>
          {demoUp ? (
            <iframe
              title="Demo store under test"
              src={`${DEMO_ORIGIN}${mission.targetPath}`}
              className="h-[28rem] w-full bg-white"
              data-testid="web-world-frame"
            />
          ) : (
            <div
              className="flex h-[28rem] flex-col items-center justify-center gap-3 bg-slate-900/60 p-8 text-center"
              data-testid="web-world-offline"
            >
              <p className="text-sm font-semibold text-arena-warn">Demo store is not running</p>
              <p className="max-w-sm text-xs text-slate-400">
                The Web World cannot load because nothing is listening at{' '}
                <code className="text-arena-accent">{DEMO_ORIGIN}</code>. This is a missing
                dependency, not a defect in the site under test — nothing here is simulated.
              </p>
              <p className="text-xs text-slate-500" lang="th">
                เว็บตัวอย่างยังไม่ได้รัน จึงไม่มีอะไรให้แสดง — เราไม่แสดงเนื้อหาปลอม ๆ แทน
              </p>
            </div>
          )}
          <p className="border-t border-arena-border px-4 py-2 text-xs text-slate-500">
            {demoUp ? (
              <>
                Start it with <code>npm run demo</code>. The frame is a preview only; the runner
                drives its own browser context.
              </>
            ) : (
              <>
                Start the demo store with <code>npm run demo</code>, then reload this page.
              </>
            )}
          </p>
        </section>

        <div className="flex flex-col gap-6">
          {/* C. AI Squad ---------------------------------------------------- */}
          <section className="arena-panel p-4" data-testid="squad">
            <h2 className="text-sm font-semibold">AI Squad</h2>
            <div className="mt-3 grid gap-2">
              {SQUAD.map((agent) => (
                <div key={agent.role} className="rounded-lg border border-arena-border p-3" data-testid={`agent-${agent.role.toLowerCase().replaceAll(' ', '-')}`}>
                  <p className="text-sm font-semibold">
                    {agent.role} <span className="text-slate-500">· {agent.roleTh}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{agent.duty}</p>
                  <p className="mt-1 text-xs text-slate-500" lang="th">
                    {agent.dutyTh}
                  </p>
                  <p className="mt-2 text-xs text-arena-warn">Idle — runner arrives in Milestone 2</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* D. Evidence panel ---------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="evidence-panel">
          <h2 className="text-sm font-semibold">Evidence</h2>
          <div className="mt-3 rounded-lg border border-dashed border-arena-border p-6 text-center">
            <p className="text-sm font-semibold">No evidence collected yet</p>
            <p className="mt-2 text-xs text-slate-400">
              Screenshots, action history and console errors are recorded by the browser runner in
              Milestone&nbsp;2. Nothing is displayed here that was not actually captured.
            </p>
            <p className="mt-2 text-xs text-slate-500" lang="th">
              หลักฐานทั้งหมดจะถูกเก็บจากการรันจริงเท่านั้น ไม่มีการแสดงผลลัพธ์ที่ไม่ได้เกิดขึ้นจริง
            </p>
          </div>
        </section>

        {/* E. Player command area ----------------------------------------- */}
        <section className="arena-panel p-4" data-testid="command-area">
          <h2 className="text-sm font-semibold">Your command</h2>
          <p className="mt-2 text-xs text-slate-500" lang="th">
            คำสั่งของคุณ — ตัวเลือกจะใช้งานได้จริงเมื่อมีระบบอัตโนมัติทำงาน
          </p>
          <ul className="mt-3 space-y-2">
            {['Investigate this element', 'Try an edge case', 'Verify the suspected bug', 'End the raid'].map(
              (command) => (
                <li key={command}>
                  <button
                    type="button"
                    disabled
                    className="w-full cursor-not-allowed rounded-lg border border-arena-border px-3 py-2 text-left text-sm text-slate-500"
                    data-testid={`command-${command.toLowerCase().replaceAll(' ', '-')}`}
                  >
                    {command}
                    <span className="mt-1 block text-xs text-slate-600">
                      Unavailable until the runner exists — disabled rather than faked
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-arena-border pt-4 text-sm">
        <Link href="/missions" className="text-arena-accent hover:underline">
          ← All missions ({MISSIONS.length})
        </Link>
        <p className="text-xs text-slate-600">
          Manual reproduction is the Milestone&nbsp;1 gate. Use the frame above.
        </p>
      </footer>
    </main>
  )
}