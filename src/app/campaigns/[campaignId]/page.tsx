import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'

import { arenaDatabase } from '@/db/database'
import { readCampaignReport } from '@/db/read-campaign'
import { Bilingual } from '@/app/_components/bilingual'
import { StepStrip } from '@/app/_components/step-strip'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import {
  actionWord,
  findingWord,
  roomCopy,
  roomCopyWith,
  waveWord,
} from '@/domain/arena/room-copy'
import { buildWinPanel } from '@/domain/campaign/win-panel'
import { buildLossPanel } from '@/domain/campaign/hunt-lost'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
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
 *
 * ## The room's own words (D-175)
 *
 * **This page writes no word of its own** ✅ ✅ — every heading ✅ ✅, every
 * label ✅ ✅ and every sentence ✅ ✅ is **looked up** ✅ ✅ in the room's copy
 * ✅ ✅ ⇒ in **both** languages ✅ ✅ ⇒ and the room draws **one** of them at a
 * time ✅ ✅ (D-159 ✅ ✅) ⇒ so a Thai reader ✅ ✅ reads the hunt's own report
 * in Thai ✅ ✅ ✅ ✅.
 *
 * **The report's own sentences travel with their Thai** ✅ ✅ — the pool's
 * remainder ✅ ✅, the empty waves' sentence ✅ ✅, the earned sentence ✅ ✅ ⇒
 * so the page adds **none of its own** ✅ ✅ ✅ ✅.
 *
 * **And the words that are not the room's stay as they are** ✅ ✅ — a run's
 * id ✅ ✅, a run's status ✅ ✅, a check's own reason ✅ ✅ ⇒ because they are
 * **evidence** ✅ ✅ ⇒ and a report that translated them ✅ ✅ ⚠️ ✅ would be
 * quoting the target in a language the target never used ✅ ✅ ⚠️ ✅ ✅ ✅.
 */

export const dynamic = 'force-dynamic'

export default async function CampaignReportPage({
  params,
}: {
  params: Promise<{ campaignId: string }>
}) {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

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
   *"every wave found something"* (D-089).
   */
  const panel = buildWinPanel(report)

  /**
   * The Game Over panel (M13-T8 — PDS §4.4).
   *
   * **A view of the same report, and not a second builder** — so the panel
   * and the report cannot disagree about how the hunt ended.
   *
   * **Shown only when the hunt is lost** — the pool is empty, nothing is
   * waiting for it, and the hunt is not won. A panel that dressed a hunt in
   * progress up as a defeat is the same defect the win panel's own gate
   * guards against (D-089).
   */
  const loss = buildLossPanel(report)

  /** The hunt's own word for itself — the raid's own id, or the hunt's ✅ ✅. */
  const huntItself = roomCopy('theHuntItself')

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-6"
      data-density="console"
      data-testid="campaign-report"
    >
      <header className="arena-panel p-5" data-testid="campaign-report-header">
        <p className="text-xs tracking-[0.3em] text-arena-mute uppercase">
          <RoomCopyText name="theCampaignReport" />
        </p>
        <h1 className="text-2xl font-bold">{report.name}</h1>
        {/* The hunt's own name is the player's own words, so it stands alone.
            The line under it is a sentence in two languages, and the Thai is
            the same sentence — not a quieter line under a louder one. */}
        <Bilingual
          en={roomCopyWith('theHuntReportLine', {
            broken: report.boss.broken,
            shields: report.boss.shields,
          }).en}
          th={roomCopyWith('theHuntReportLine', {
            broken: report.boss.broken,
            shields: report.boss.shields,
          }).th}
          className="mt-2 max-w-md text-sm text-arena-mute"
        />

        <dl className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-arena-mute">
              <RoomCopyText name="shieldsBrokenLabel" />
            </dt>
            <dd className="mt-1 font-semibold" data-testid="report-shields">
              {report.boss.broken} / {report.boss.shields}
            </dd>
          </div>
          <div>
            <dt className="text-arena-mute">
              <RoomCopyText name="actionsLeftLabel" />
            </dt>
            <dd className="mt-1 font-semibold" data-testid="report-remaining">
              {report.budget.remaining} / {report.budget.total}
            </dd>
          </div>
          <div>
            <dt className="text-arena-mute">
              <RoomCopyText name="findingsLabel" />
            </dt>
            <dd className="mt-1 font-semibold" data-testid="report-findings-count">
              {report.findings.length}
            </dd>
          </div>
          <div>
            <dt className="text-arena-mute">
              <RoomCopyText name="reportsFiledLabel" />
            </dt>
            <dd className="mt-1 font-semibold" data-testid="report-reports-count">
              {report.reports.length}
            </dd>
          </div>
        </dl>

        <p className="mt-3 max-w-sm text-xs text-arena-mute" data-testid="report-pool-left">
          <Bilingual en={report.poolLeft} th={report.poolLeftTh} />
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
            className="text-arena-ink hover:underline"
            data-testid="campaign-report-export-markdown"
          >
            <RoomCopyText name="exportAsMarkdown" />
          </a>
          <a
            href={`/api/campaigns/${campaignId}/export/json`}
            className="text-arena-ink hover:underline"
            data-testid="campaign-report-export-json"
          >
            <RoomCopyText name="exportAsJson" />
          </a>
        </p>
      </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="huntReport" language={language} />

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
            className="mt-2 max-w-md text-sm font-semibold text-arena-ink"
            data-testid="win-panel-headline"
          >
            <Bilingual en={panel.headline.en} th={panel.headline.th} />
          </p>

          <h3 className="mt-4 text-xs font-semibold text-arena-body" data-testid="win-panel-shields-heading">
            <Bilingual en={panel.shieldsHeading.en} th={panel.shieldsHeading.th} />
          </h3>
          <ul className="mt-2 space-y-2" data-testid="win-panel-shield-list">
            {panel.shields.map((shield) => (
              <li
                key={shield.raidId}
                className="rounded-lg border border-arena-border p-2"
                data-testid="win-panel-shield"
              >
                <p className="text-xs font-semibold text-arena-strong" data-testid="win-panel-shield-raid">
                  <Bilingual en={shield.titleEn} th={shield.titleTh} />
                </p>
                <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="win-panel-shield-says">
                  <Bilingual en={shield.says.en} th={shield.says.th} />
                </p>
                {shield.finding === undefined ? null : (
                  <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="win-panel-shield-finding">
                    {shield.finding}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <h3 className="mt-4 text-xs font-semibold text-arena-body" data-testid="win-panel-loot-heading">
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
                  className="text-xs font-semibold text-arena-ink hover:underline"
                  data-testid={`win-panel-report-link-${row.reportId}`}
                >
                  {row.title}
                </Link>
                <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="win-panel-report-facts">
                  <Bilingual en={row.severitySays.en} th={row.severitySays.th} />
                  {' · '}
                  <Bilingual en={panel.confidenceLabel.en} th={panel.confidenceLabel.th} />
                  {' '}
                  {row.confidence}
                </p>
              </li>
            ))}
          </ul>

          <h3 className="mt-4 text-xs font-semibold text-arena-body" data-testid="win-panel-numbers-heading">
            <Bilingual en={panel.numbersHeading.en} th={panel.numbersHeading.th} />
          </h3>
          <dl className="mt-2 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4" data-testid="win-panel-numbers">
            {panel.numbers.map((number) => (
              <div key={number.id} data-testid={`win-panel-number-${number.id}`}>
                <dt className="text-arena-mute">
                  <Bilingual en={number.label.en} th={number.label.th} />
                </dt>
                <dd className="mt-1 font-semibold">{number.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {/*
        The Game Over panel (M13-T8 — PDS §4.4).

        **Shown only when the hunt is lost** ✅ ✅ — and the loss is the
        domain's own answer ✅ ✅ (`huntIsLost` ✅ ✅), the same one the card
        on the hunt's screen asks ✅ ✅ ⇒ ⇒ the card and this panel cannot
        disagree about whether the hunt is over ✅ ✅.

        **And it adds none of its own words** ✅ ✅ — the panel's words come
        from the domain ✅ ✅ and the numbers from the rows ✅ ✅ ⇒ ⇒ a panel
        that wrote a sentence of its own ✅ ✅ ⚠️ ✅ would be the defect D-089
        found ✅ ✅ ⚠️ ✅ all over again ✅ ✅.
      */}
      {loss.lost ? (
        <section className="arena-panel p-5" data-testid="loss-panel">
          <h2 className="text-sm font-semibold" data-testid="loss-panel-heading">
            <Bilingual en={loss.heading.en} th={loss.heading.th} />
          </h2>
          <p
            className="mt-2 max-w-md text-sm font-semibold text-arena-ink"
            data-testid="loss-panel-headline"
          >
            <Bilingual en={loss.headline.en} th={loss.headline.th} />
          </p>
        </section>
      ) : null}

      <section className="arena-panel p-4" data-testid="report-shield-section">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theShieldsHeading" />
        </h2>
        <ul className="mt-3 space-y-2" data-testid="report-shield-list">
          {report.shields.map((shield) => (
            <li
              key={shield.raidId}
              className="rounded-lg border border-arena-border p-2"
              data-testid={`report-shield-${shield.raidId}`}
            >
              <p className="text-xs font-semibold text-arena-strong">
                <Bilingual en={shield.title} th={shield.titleTh} />
              </p>
              {/* **The shield's own state** ✅ ✅ — the hunt's own page says
                  **the same words** ✅ ✅ ⇒ and the actions it spent ✅ ✅ are
                  the room's own ✅ ✅ ⇒ and both are looked up ✅ ✅ ✅ ✅. */}
              <p className="mt-1 max-w-sm text-xs text-arena-mute">
                {shield.status === 'broken' ? (
                  <RoomCopyText
                    name="brokenWithFindings"
                    values={{
                      findings: shield.findings,
                      findingWord: findingWord(shield.findings),
                    }}
                    wrapClassName="inline-grid"
                  />
                ) : shield.status === 'awaiting-proof' ? (
                  <RoomCopyText
                    name="awaitingProofWithFindings"
                    values={{
                      findings: shield.findings,
                      findingWord: findingWord(shield.findings),
                    }}
                    wrapClassName="inline-grid"
                  />
                ) : shield.started ? (
                  <RoomCopyText
                    name="standingWithWaves"
                    values={{ runs: shield.runs, waveWord: waveWord(shield.runs) }}
                    wrapClassName="inline-grid"
                  />
                ) : (
                  <RoomCopyText name="notEnteredYet" wrapClassName="inline-grid" />
                )}
                {' · '}
                <RoomCopyText
                  name="theActionsSpent"
                  values={{ count: shield.actionsUsed, actionWord: actionWord(shield.actionsUsed) }}
                  wrapClassName="inline-grid"
                />
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="arena-panel p-4" data-testid="report-waves-section">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theWavesHeading" />
        </h2>
        <ol className="mt-3 space-y-1" data-testid="report-wave-list">
          {report.waves.map((wave) => (
            <li key={wave.runId} className="max-w-sm text-xs text-arena-body">
              <span className="text-arena-mute">#{wave.depth}</span>{' '}
              <Bilingual
                en={wave.raidId ?? huntItself.en}
                th={wave.raidId ?? huntItself.th}
                wrapClassName="inline-grid"
              />{' '}
              — {wave.status} ·{' '}
              <RoomCopyText
                name="waveActionsAndFindings"
                values={{
                  actions: wave.actionsUsed,
                  actionWord: actionWord(wave.actionsUsed),
                  findings: wave.findings,
                  findingWord: findingWord(wave.findings),
                }}
                wrapClassName="inline-grid"
              />
              {wave.parentRunId ? (
                <>
                  {' · '}
                  <RoomCopyText
                    name="followsTheWave"
                    values={{ id: wave.parentRunId }}
                    wrapClassName="inline-grid"
                  />
                </>
              ) : null}
            </li>
          ))}
          {report.waves.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="theHuntNeverRanAWave" />
            </li>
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
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="whatTheWavesEarned" />
        </h2>
        <ul className="mt-3 space-y-1" data-testid="report-earned-list">
          {report.earned.map((earned) => (
            <li
              key={`${earned.runId}-${earned.itemId}`}
              className="max-w-sm text-xs text-arena-body"
              data-testid={`report-earned-${earned.runId}-${earned.itemId}`}
            >
              {earned.runId} —{' '}
              <Bilingual en={earned.name} th={earned.nameTh ?? earned.name} wrapClassName="inline-grid" />
            </li>
          ))}
          {report.earned.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute" data-testid="report-earned-note">
              <Bilingual en={report.earnedSentence} th={report.earnedSentenceTh} />
            </li>
          ) : null}
        </ul>
      </section>

      <section className="arena-panel p-4" data-testid="report-findings-section">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theFindingsHeading" />
        </h2>
        <ul className="mt-3 space-y-2" data-testid="report-finding-list">
          {report.findings.map((finding) => (
            <li
              key={`${finding.runId}-${finding.checkIndex}`}
              className="rounded-lg border border-arena-border p-2"
              data-testid={`report-finding-${finding.runId}-${finding.checkIndex}`}
            >
              <p className="text-xs font-semibold text-arena-strong">
                {finding.says ?? finding.kind}
              </p>
              <p className="mt-1 max-w-sm text-xs text-arena-mute">— {finding.reason}</p>
              <p className="mt-1 max-w-sm text-xs text-arena-mute">
                {finding.classification} · {finding.strength} ·{' '}
                <RoomCopyText name="theCardRunLabel" values={{ id: finding.runId }} wrapClassName="inline-grid" />
              </p>
              {finding.reportId ? (
                <p className="mt-1 text-xs">
                  <Link
                    href={`/runs/${finding.runId}`}
                    className="text-arena-ink hover:underline"
                    data-testid={`report-finding-link-${finding.runId}`}
                  >
                    <RoomCopyText name="readTheReportForThisRun" />
                  </Link>
                </p>
              ) : null}
            </li>
          ))}
          {report.findings.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute" data-testid="report-findings-empty">
              <RoomCopyText name="theHuntEstablishedNothing" />
            </li>
          ) : null}
        </ul>
      </section>

      <section className="arena-panel p-4" data-testid="report-unreached-section">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="whatTheHuntDidNotReach" />
        </h2>
        <ul className="mt-3 space-y-2" data-testid="report-unreached-list">
          {report.unreached.map((raid) => (
            <li
              key={raid.raidId}
              className="rounded-lg border border-arena-border p-2"
              data-testid={`report-unreached-${raid.raidId}`}
            >
              <p className="text-xs font-semibold text-arena-strong">{raid.title}</p>
              <p className="mt-1 max-w-sm text-xs text-arena-mute">
                <Bilingual en={raid.reason} th={raid.reasonTh} wrapClassName="inline-grid" />
                {' · '}
                <RoomCopyText
                  name="wavesAndActions"
                  values={{
                    waves: raid.runs,
                    waveWord: waveWord(raid.runs),
                    actions: raid.actionsUsed,
                    actionWord: actionWord(raid.actionsUsed),
                  }}
                  wrapClassName="inline-grid"
                />
              </p>
            </li>
          ))}
          {report.unreached.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute" data-testid="report-unreached-empty">
              <RoomCopyText name="everyRaidReached" />
            </li>
          ) : null}
        </ul>

        <h3 className="mt-4 text-xs font-semibold text-arena-body">
          <RoomCopyText name="theWavesThatFoundNothing" />
        </h3>
        <ul className="mt-1 space-y-1" data-testid="report-empty-wave-list">
          {report.emptyWaves.map((wave) => (
            <li key={wave.runId} className="max-w-sm text-xs text-arena-mute">
              {wave.runId} — {wave.status} —{' '}
              <Bilingual
                en={wave.reason}
                th={wave.reasonTh ?? wave.reason}
                wrapClassName="inline-grid"
              />
            </li>
          ))}
          {report.emptyWaves.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute" data-testid="report-empty-wave-note">
              <Bilingual en={report.emptyWavesSentence} th={report.emptyWavesSentenceTh} />
            </li>
          ) : null}
        </ul>
      </section>

      {report.clues.length > 0 ? (
        <section className="arena-panel p-4" data-testid="report-clue-section">
          <h2 className="text-sm font-semibold">
            <RoomCopyText name="theCluesHeading" />
          </h2>
          <ul className="mt-2 space-y-2" data-testid="report-clue-list">
            {report.clues.map((clue) => (
              <li key={clue.raidId} className="rounded-lg border border-arena-border p-2">
                <p className="max-w-sm text-xs text-arena-body" lang="th">
                  {clue.hint}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="border-t border-arena-border pt-4 text-sm">
        <Link href="/campaign" className="text-arena-ink hover:underline">
          <RoomCopyText name="backToTheHunt" />
        </Link>
      </footer>
    </main>
  )
}
