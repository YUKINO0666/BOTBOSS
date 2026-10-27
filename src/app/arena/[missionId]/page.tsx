import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense, type ReactElement } from 'react'

import { findMission, MISSIONS, isLiveMission } from '@/domain/missions/catalog'
import { deploymentNotice, type NoticeParagraph } from '@/domain/missions/deployment-notice'
import type { Mission } from '@/domain/missions/mission'
import { DEMO_ORIGIN } from '@/domain/targets/allowlist'
import {
  PROBE_TIMEOUT_MS,
  classifyProbeFailure,
  webWorldState,
  type DemoProbe,
} from '@/domain/missions/web-world'
import { RefreshButton } from './RefreshButton'
import { ResetDemoButton } from './ResetDemoButton'
import { CommandRegion, EvidenceRegion, SquadRegion } from './arena-regions'
import { RunProvider } from './run-context'
import { RunControls, RunStatusStrip } from './run-panel'

/**
 * The arena shell (spec §5 main layout).
 *
 * M1 builds the frame and the Web World only. The squad, the evidence panel and
 * the command area are rendered as explicit "not yet" states rather than as
 * fake activity — an arena that animates a progress bar it cannot honour is
 * worse than one that admits what it cannot do yet.
 *
 * The Web World is the one region that does I/O, so it is a separate async
 * component behind a Suspense boundary: the header, squad, evidence and command
 * regions render immediately, and only the frame waits on the probe.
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
      <strong className="text-slate-100">{emphasis}</strong>
      {text.slice(at + emphasis.length)}
    </>
  )
}

/**
 * Is the demo store actually up, and if not, why not?
 *
 * The distinction matters: a refused connection means "you have not started
 * it", a timeout means "it is up but not answering", and a 500 means "it is up
 * and broken". All three are reported as-is rather than collapsed into one
 * vague error.
 *
 * Runs on the server. The demo store sends no CORS headers, so probing from
 * the browser would report unreachable even when the store is healthy.
 */
async function probeDemo(): Promise<DemoProbe> {
  try {
    const response = await fetch(DEMO_ORIGIN, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
    return response.ok
      ? { up: true, status: response.status }
      : { up: false, reason: 'bad-status', status: response.status }
  } catch (error) {
    return { up: false, reason: classifyProbeFailure(error) }
  }
}

/** Suspense fallback: the frame is being checked, and nothing is known yet. */
function WebWorldPending() {
  return (
    <div
      className="flex h-[28rem] flex-col items-center justify-center gap-3 bg-slate-900/40 p-8 text-center"
      data-testid="web-world-pending"
    >
      <p className="text-sm font-semibold text-slate-300">Checking the demo store…</p>
      <p className="max-w-sm text-xs text-slate-500">
        Waiting for {DEMO_ORIGIN} to answer. No frame is drawn until it does — an empty box here
        would be indistinguishable from a store that rendered nothing.
      </p>
      <p className="text-xs text-slate-600" lang="th">
        กำลังตรวจว่าเว็บตัวอย่างตอบสนองหรือไม่ — ยังไม่ทราบผล จึงไม่แสดงอะไรที่ยังไม่เกิดขึ้นจริง
      </p>
    </div>
  )
}

async function WebWorld({ mission }: { mission: Mission }): Promise<ReactElement> {
  const state = webWorldState(await probeDemo(), DEMO_ORIGIN, mission.targetPath)

  if (state.kind === 'frame') {
    return <iframe title="Demo store under test" src={state.src} className="h-[28rem] w-full bg-white" data-testid="web-world-frame" />
  }

  return (
    <div
      className="flex h-[28rem] flex-col items-center justify-center gap-3 bg-slate-900/60 p-8 text-center"
      data-testid="web-world-offline"
      data-reason={state.reason}
    >
      <p className="text-sm font-semibold text-arena-warn">{state.headlineEn}</p>
      <p className="max-w-sm text-xs text-slate-400">
        {state.detailEn} The Web World cannot load because nothing usable is listening at{' '}
        <code className="text-arena-accent">{DEMO_ORIGIN}</code>. This is a missing dependency, not
        a defect in the site under test — nothing here is simulated.
      </p>
      <p className="text-xs text-slate-500" lang="th">
        {state.hintTh}
      </p>
      <RefreshButton />
    </div>
  )
}

export default async function ArenaPage({ params }: { params: Promise<{ missionId: string }> }) {
  const { missionId } = await params
  const mission = findMission(missionId)

  if (!mission) notFound()

  const deployed = isLiveMission(mission.id)
  const notice = deploymentNotice(deployed)

  return (
    <RunProvider missionId={mission.id}>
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

            <RunStatusStrip />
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
                    ? 'mt-2 text-sm text-slate-500'
                    : 'mt-2 text-sm text-slate-300'
                }
                lang={paragraph.lang}
              >
                {emphasise(paragraph)}
              </p>
            ))}
          </section>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          {/* B. Web World ---------------------------------------------------- */}
          <section className="arena-panel overflow-hidden" data-testid="web-world">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-arena-border px-4 py-2">
              <h2 className="text-sm font-semibold">Web World</h2>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-slate-500">
                  demo store · <code>{mission.targetPath}</code>
                </span>
                <ResetDemoButton />
              </div>
            </div>
            <Suspense fallback={<WebWorldPending />}>
              <WebWorld mission={mission} />
            </Suspense>
            <p className="border-t border-arena-border px-4 py-2 text-xs text-slate-500">
              Start it with <code>npm run demo</code>. The frame is a preview only; the runner drives
              its own browser context. &ldquo;Reset demo store&rdquo; clears the basket, accounts and
              orders so a mission starts from the state it promises.
            </p>
          </section>

          <div className="flex flex-col gap-6">
            {/* C. AI Squad ---------------------------------------------------- */}
            <section className="arena-panel p-4" data-testid="squad">
              <h2 className="text-sm font-semibold">AI Squad</h2>
              <SquadRegion />
            </section>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* D. Evidence panel ---------------------------------------------- */}
          <section className="arena-panel p-4" data-testid="evidence-panel">
            <h2 className="text-sm font-semibold">Evidence</h2>
            <EvidenceRegion missionId={mission.id} />
          </section>

          {/* E. Player command area ----------------------------------------- */}
          <section className="arena-panel p-4" data-testid="command-area">
            <h2 className="text-sm font-semibold">Your command</h2>
            <p className="mt-2 text-xs text-slate-500" lang="th">
              คำสั่งของคุณ — ทุกตัวเลือกใช้งานได้จริง หรือบอกว่าทำไมถึงใช้ไม่ได้
            </p>

            <RunControls />

            <CommandRegion />
          </section>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-arena-border pt-4 text-sm">
          <Link href="/missions" className="text-arena-accent hover:underline">
            ← All missions ({MISSIONS.length})
          </Link>
          <p className="text-xs text-slate-600">
            {deployed
              ? 'Manual reproduction is the Milestone 1 gate. Use the frame above — anything you see here is the real store, defects included.'
              : 'This environment is not ready. Use the missions list to find one that is.'}
          </p>
        </footer>
      </main>
    </RunProvider>
  )
}
