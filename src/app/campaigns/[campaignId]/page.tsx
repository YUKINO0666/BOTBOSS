import Link from 'next/link'
import { notFound } from 'next/navigation'

import { arenaDatabase } from '@/db/database'
import { readCampaignReport } from '@/db/read-campaign'
import { Bilingual } from '@/app/_components/bilingual'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { buildWinPanel } from '@/domain/campaign/win-panel'
import { pageScope } from '../../_lib/scope'

/**
 * The campaign report.
 *
 * M4-T11: *"a page that is a function of the stored rows — the shields, the
 * waves, the findings, the actions left, and what the campaign did not
 * reach."*
 *
 * The page renders what `readCampaignReport` returns, and that is a function
 * of the rows. So the same rows produce the same report here and in the
 * builder — and the page cannot show a shield that is not broken, or a finding
 * that was never established.
 *
 * **The player's notes are not here.** The detective's board lives in the
 * browser (D-052's second rule), so this page — which is built from rows —
 * cannot carry a note. There is no path from a note to this page.
 *
 * ## One hunt per person (M8-T2, D-071)
 *
 * The report is read through the caller's scope, so a campaign that belongs to
 * somebody else is **not there**: the reader gets the page's 404 rather than
 * another person's shields.
 */

export const dynamic = 'force-dynamic'

export default async function CampaignReportPage({
  params,
}: {
  params: Promise<{ campaignId: string }>
}) {
  const { campaignId } = await params
  const scope = await pageScope()
  const report = scope === null ? undefined : readCampaignReport(arenaDatabase(), campaignId, scope)

  if (report === undefined) notFound()

  /**
   * The win panel (M10-T6 — GAME.md §8 ข้อ F).
   *
   * **A view of the report, and not a second builder** — so the panel and the
   * report cannot disagree about what the hunt found.
   *
   * **Every word the panel shows is the panel's own** — the page renders it
   * and adds none of its own. A sentence written into the page instead of
   * computed from the rows is how a hunt that never ran a wave came to read
   * *"every wave found something"* (D-089).
   */
  const panel = buildWinPanel(report)

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-6"
      data-density="console"
      data-testid="campaign-report"
    >
      <header className="arena-panel p-5" data-testid="campaign-report-header">
        <p className="text-xs tracking-[0.3em] text-slate-400 uppercase">The campaign report</p>
        <h1 className="text-2xl font-bold">{report.name}</h1>
        {/* The hunt's own name is the player's own words, so it stands alone.
            The line under it is a sentence in two languages, and the Thai is
            the same sentence — not a quieter line under a louder one. */}
        <Bilingual
          en={`The hunt report — ${report.boss.broken} of ${report.boss.shields} shields broken`}
          th={`รายงาน${GAME_WORDS.hunt.th} — ${report.boss.broken} จาก ${report.boss.shields} ${GAME_WORDS.shield.th}ถูกทะลุ`}
          className="mt-2 max-w-md text-sm text-slate-400"
        />

        <dl className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-slate-400">Shields broken</dt>
            <dd className="mt-1 font-semibold" data-testid="report-shields">
              {report.boss.broken} / {report.boss.shields}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Actions left</dt>
            <dd className="mt-1 font-semibold" data-testid="report-remaining">
              {report.budget.remaining} / {report.budget.total}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Findings</dt>
            <dd className="mt-1 font-semibold" data-testid="report-findings-count">
              {report.findings.length}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Reports filed</dt>
            <dd className="mt-1 font-semibold" data-testid="report-reports-count">
              {report.reports.length}
            </dd>
          </div>
        </dl>

        <p className="mt-3 max-w-sm text-xs text-slate-400" data-testid="report-pool-left">
          {report.poolLeft}
        </p>

        {/*
          The export (M9-T28 — D-114's second half) — the same report, as a
          file. The links name the hunt and the format, and the route reads the
          report through the caller's own scope, so the file is the reader's own
          rows.
        */}
        <p className="mt-3 flex flex-wrap gap-4 text-xs" data-testid="campaign-report-export">
          <a
            href={`/api/campaigns/${campaignId}/export/markdown`}
            className="text-arena-accent hover:underline"
            data-testid="campaign-report-export-markdown"
          >
            Export as Markdown
          </a>
          <a
            href={`/api/campaigns/${campaignId}/export/json`}
            className="text-arena-accent hover:underline"
            data-testid="campaign-report-export-json"
          >
            Export as JSON
          </a>
        </p>
      </header>

      {/*
        The win panel (M10-T6 — GAME.md §8 ข้อ F).

        **Shown only when the hunt is won.** A hunt that has not broken every
        shield is not a win, and a victory screen the rows do not support is
        the same defect D-089 found — a sentence with no source.

        **And it does not replace the report.** Everything the report says
        stands below it; the panel is the moment on top of it.
      */}
      {panel.won ? (
        <section className="arena-panel p-5" data-testid="win-panel">
          <h2 className="text-sm font-semibold" data-testid="win-panel-heading">
            <Bilingual en={panel.heading.en} th={panel.heading.th} />
          </h2>
          <p
            className="mt-2 max-w-md text-sm font-semibold text-arena-accent"
            data-testid="win-panel-headline"
          >
            <Bilingual en={panel.headline.en} th={panel.headline.th} />
          </p>

          <h3 className="mt-4 text-xs font-semibold text-slate-300" data-testid="win-panel-shields-heading">
            <Bilingual en={panel.shieldsHeading.en} th={panel.shieldsHeading.th} />
          </h3>
          <ul className="mt-2 space-y-2" data-testid="win-panel-shield-list">
            {panel.shields.map((shield) => (
              <li
                key={shield.raidId}
                className="rounded-lg border border-arena-border p-2"
                data-testid="win-panel-shield"
              >
                <p className="text-xs font-semibold text-slate-200" data-testid="win-panel-shield-raid">
                  <Bilingual en={shield.titleEn} th={shield.titleTh} />
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="win-panel-shield-says">
                  <Bilingual en={shield.says.en} th={shield.says.th} />
                </p>
                {shield.finding === undefined ? null : (
                  <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="win-panel-shield-finding">
                    {shield.finding}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <h3 className="mt-4 text-xs font-semibold text-slate-300" data-testid="win-panel-loot-heading">
            <Bilingual en={panel.lootHeading.en} th={panel.lootHeading.th} />
          </h3>
          <ul className="mt-2 space-y-2" data-testid="win-panel-report-list">
            {panel.loot.map((row) => (
              <li
                key={row.reportId}
                className="rounded-lg border border-arena-border p-2"
                data-testid="win-panel-report"
              >
                <Link
                  href={`/runs/${row.runId}`}
                  className="text-xs font-semibold text-arena-accent hover:underline"
                  data-testid={`win-panel-report-link-${row.reportId}`}
                >
                  {row.title}
                </Link>
                <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="win-panel-report-facts">
                  <Bilingual en={row.severitySays.en} th={row.severitySays.th} />
                  {' · '}
                  <Bilingual en={panel.confidenceLabel.en} th={panel.confidenceLabel.th} />
                  {' '}
                  {row.confidence}
                </p>
              </li>
            ))}
          </ul>

          <h3 className="mt-4 text-xs font-semibold text-slate-300" data-testid="win-panel-numbers-heading">
            <Bilingual en={panel.numbersHeading.en} th={panel.numbersHeading.th} />
          </h3>
          <dl className="mt-2 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4" data-testid="win-panel-numbers">
            {panel.numbers.map((number) => (
              <div key={number.id} data-testid={`win-panel-number-${number.id}`}>
                <dt className="text-slate-400">
                  <Bilingual en={number.label.en} th={number.label.th} />
                </dt>
                <dd className="mt-1 font-semibold">{number.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section className="arena-panel p-4" data-testid="report-shield-section">
        <h2 className="text-sm font-semibold">The shields</h2>
        <ul className="mt-3 space-y-2" data-testid="report-shield-list">
          {report.shields.map((shield) => (
            <li
              key={shield.raidId}
              className="rounded-lg border border-arena-border p-2"
              data-testid={`report-shield-${shield.raidId}`}
            >
              <p className="text-xs font-semibold text-slate-200">{shield.title}</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                {shield.broken ? 'broken' : 'standing'} · {shield.findings} finding
                {shield.findings === 1 ? '' : 's'} · {shield.runs} wave
                {shield.runs === 1 ? '' : 's'} · {shield.actionsUsed} actions
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="arena-panel p-4" data-testid="report-waves-section">
        <h2 className="text-sm font-semibold">The waves</h2>
        <ol className="mt-3 space-y-1" data-testid="report-wave-list">
          {report.waves.map((wave) => (
            <li key={wave.runId} className="max-w-sm text-xs text-slate-300">
              <span className="text-slate-400">#{wave.depth}</span> {wave.raidId ?? 'the hunt'} —{' '}
              {wave.status} · {wave.actionsUsed} actions · {wave.findings} finding
              {wave.findings === 1 ? '' : 's'}
              {wave.parentRunId ? (
                <span className="text-slate-400"> · follows {wave.parentRunId}</span>
              ) : null}
            </li>
          ))}
          {report.waves.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400">The hunt never ran a wave.</li>
          ) : null}
        </ol>
      </section>

      {/*
        What the waves earned (M9-T30) ✅ — **the rows decide** ✅ ✅ ✅. The
        list is **empty** whenever no wave of this hunt earned anything ✅ ✅
        ✅, and the report's **own sentence** ✅ says so ✅ ✅ ✅ — the page
        adds **none of its own** ✅ ✅ ✅.
      */}
      <section className="arena-panel p-4" data-testid="report-earned-section">
        <h2 className="text-sm font-semibold">What the waves earned</h2>
        <ul className="mt-3 space-y-1" data-testid="report-earned-list">
          {report.earned.map((earned) => (
            <li
              key={`${earned.runId}-${earned.itemId}`}
              className="max-w-sm text-xs text-slate-300"
              data-testid={`report-earned-${earned.runId}-${earned.itemId}`}
            >
              {earned.runId} — {earned.name}
            </li>
          ))}
          {report.earned.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400" data-testid="report-earned-note">
              {report.earnedSentence}
            </li>
          ) : null}
        </ul>
      </section>

      <section className="arena-panel p-4" data-testid="report-findings-section">
        <h2 className="text-sm font-semibold">The findings</h2>
        <ul className="mt-3 space-y-2" data-testid="report-finding-list">
          {report.findings.map((finding) => (
            <li
              key={`${finding.runId}-${finding.checkIndex}`}
              className="rounded-lg border border-arena-border p-2"
              data-testid={`report-finding-${finding.runId}-${finding.checkIndex}`}
            >
              <p className="text-xs font-semibold text-slate-200">
                {finding.says ?? finding.kind}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">— {finding.reason}</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                {finding.classification} · {finding.strength} · run {finding.runId}
              </p>
              {finding.reportId ? (
                <p className="mt-1 text-xs">
                  <Link
                    href={`/runs/${finding.runId}`}
                    className="text-arena-accent hover:underline"
                    data-testid={`report-finding-link-${finding.runId}`}
                  >
                    Read the run&rsquo;s report
                  </Link>
                </p>
              ) : null}
            </li>
          ))}
          {report.findings.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400" data-testid="report-findings-empty">
              The hunt established nothing about the shop.
            </li>
          ) : null}
        </ul>
      </section>

      <section className="arena-panel p-4" data-testid="report-unreached-section">
        <h2 className="text-sm font-semibold">What the campaign did not reach</h2>
        <ul className="mt-3 space-y-2" data-testid="report-unreached-list">
          {report.unreached.map((raid) => (
            <li
              key={raid.raidId}
              className="rounded-lg border border-arena-border p-2"
              data-testid={`report-unreached-${raid.raidId}`}
            >
              <p className="text-xs font-semibold text-slate-200">{raid.title}</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                {raid.reason} · {raid.runs} wave{raid.runs === 1 ? '' : 's'} · {raid.actionsUsed}{' '}
                actions
              </p>
            </li>
          ))}
          {report.unreached.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400" data-testid="report-unreached-empty">
              Every raid was reached and every shield is broken.
            </li>
          ) : null}
        </ul>

        <h3 className="mt-4 text-xs font-semibold text-slate-300">The waves that found nothing</h3>
        <ul className="mt-1 space-y-1" data-testid="report-empty-wave-list">
          {report.emptyWaves.map((wave) => (
            <li key={wave.runId} className="max-w-sm text-xs text-slate-400">
              {wave.runId} — {wave.status} — {wave.reason}
            </li>
          ))}
          {report.emptyWaves.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400" data-testid="report-empty-wave-note">
              {report.emptyWavesSentence}
            </li>
          ) : null}
        </ul>
      </section>

      {report.clues.length > 0 ? (
        <section className="arena-panel p-4" data-testid="report-clue-section">
          <h2 className="text-sm font-semibold">The clues</h2>
          <ul className="mt-2 space-y-2" data-testid="report-clue-list">
            {report.clues.map((clue) => (
              <li key={clue.raidId} className="rounded-lg border border-arena-border p-2">
                <p className="max-w-sm text-xs text-slate-300" lang="th">
                  {clue.hint}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="border-t border-arena-border pt-4 text-sm">
        <Link href="/campaign" className="text-arena-accent hover:underline">
          ← Back to the hunt
        </Link>
      </footer>
    </main>
  )
}
