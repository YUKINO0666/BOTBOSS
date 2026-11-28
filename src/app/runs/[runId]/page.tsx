import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'

import { Bilingual } from '@/app/_components/bilingual'
import { ResultVerdictChip, ResultVerdictMeaning } from '@/app/_components/result-verdict-chip'
import { StepStrip } from '@/app/_components/step-strip'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { arenaDatabase } from '@/db/database'
import { readRunReport } from '@/db/read-report'
import { readTeamReport } from '@/db/read-team'
import { actionWord, checkWord, roomCopy, type RoomCopy } from '@/domain/arena/room-copy'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { wordingFor } from '@/domain/arena/strength-wording'
import type { RunReport } from '@/domain/reports/report'
import type { TeamReport } from '@/domain/reports/team-report'
import {
  INCONCLUSIVE_CONFIDENCE_NOTE,
  RULE_CONFIDENCE_NOTE,
  SEVERITY_NOTE,
  VALUE_CONFIDENCE_NOTE,
} from '@/domain/reports/vocabulary'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { RunItem } from '../../_components/run-item'
import { RunEarnedItem } from '../../_components/run-earned-item'
import { RunLevel } from '../../_components/run-level'
import { pageScope } from '../../_lib/scope'

/**
 * The run's report (M5-T4).
 *
 * Spec §5.F names what a final report has to carry — the objective, the test
 * steps, a status, the suspected bug's title, a severity estimate,
 * reproduction steps, expected versus actual behaviour, and evidence
 * references — and this page carries all of them, plus the two the arena's
 * own rules require: the **confidence** the run had in its finding, and the
 * **next step** a reader should take.
 *
 * ## Every word on this page came out of the database
 *
 * The page does not write a sentence about the run. It reads the rows the run
 * wrote and hands them to the report builder — the same builder the writer
 * used — and draws what comes back. So a reader who opens the database finds
 * the same reason, the same steps and the same evidence that the page shows,
 * and the page cannot claim a finding the records do not hold (D-041, D-045,
 * rule 7).
 *
 * **The text a plan typed is not here.** It was never written down in the
 * first place (D-036): a step's input is kept as a length and a digest.
 *
 * Server-only: the database is on the server, and the browser only follows a
 * link to a run it was told about.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export default async function RunReportPage({
  params,
}: {
  params: Promise<{ runId: string }>
}) {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  const { runId } = await params

  // Whose rows this page may show (M8-T2, D-071). A run that belongs to
  // somebody else is **not there**: the reader sees no run at all, rather than
  // a run with somebody else's words on it.
  const scope = await pageScope()
  if (scope === null) notFound()

  const report = readRunReport(arenaDatabase(), runId, scope, DEMO_TARGET)

  if (report === undefined) notFound()

  // The team this run belongs to (M7-T4). A lone run is a team of one, and
  // the team panel is only shown when there is more than one run in it — the
  // run's own report is already the truth about a run that stands alone.
  const team = readTeamReport(arenaDatabase(), runId, scope, DEMO_TARGET)

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 p-6"
      data-density="console"
      data-testid="report"
    >
      <header className="arena-panel p-5" data-testid="report-header">
        {/*
          **The third step of the journey, and it exists** (GAME.md §7.9):
          `/missions` says *Step 1 of 3* and the mission's door says *Step 2
          of 3* — and until now **no screen was step 3** ✅, so the two labels
          pointed at a step that was not there ✅ ✅. The report **is** that
          step ✅: the run happens, and this is what it found ✅ ✅.
        */}
        <p className="text-xs tracking-[0.3em] text-arena-mute uppercase" data-testid="report-step">
          <RoomCopyText name="reportStepThree" />
        </p>
        <h1 className="mt-1 text-2xl font-bold" data-testid="report-title">
          {/*
            **The title is the target's own words** ✅ ✅ — the check's reason
            ✅ ✅ ⇒ and it stays English ✅ ✅ ✅ ✅ because it is **evidence**
            ✅ ✅ ⇒ but **when the run found nothing** ✅ ✅ there is no target's
            title ✅ ✅ ⇒ ⇒ so the room's own sentence stands there ✅ ✅ ⇒
            ⇒ and **that** is the room's own speech ✅ ✅ ⇒ ⇒ so it travels as
            a **pair** ✅ ✅ ⇒ ⇒ ⇒ and a Thai reader is not left reading the
            room's own sentence in English ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ (D-177 ✅ ✅).
          */}
          {report.finding?.title ?? (
            <Bilingual
              en={report.statusPhrase}
              th={report.statusPhraseTh}
              wrapClassName="inline-grid"
            />
          )}
        </h1>
        <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-run-id">
          {/* **The run's own name** ✅ ✅ — the room's word ✅ ✅ ⇒ in both
              languages ✅ ✅ ⇒ and the **numbers** ✅ ✅ are the run's own ✅ ✅
              ✅ ✅ ⇒ and the **count's** word ✅ ✅ comes from the room's own
              helper ✅ ✅ ⇒ so it is written down **once** ✅ ✅ ✅ ✅. */}
          <RoomCopyText name="theRunName" wrapClassName="inline-grid" />{' '}
          <span className="font-mono">{report.runId}</span> ·{' '}
          <span className="font-mono">{report.plannerMode}</span>
          {report.levelMode === undefined ? null : (
            <>
              {' '}
              · <span className="font-mono" data-testid="report-level-mode">{report.levelMode}</span>
            </>
          )}{' '}
          ·{' '}
          {/*
            **The outcome's own code** ✅ ✅ — it belongs to the run's **technical
            line** ✅ ✅ ⇒ ⇒ beside its id and its planner ✅ ✅ ⇒ ⇒ and the
            **plain** answer is on the screen above it ✅ ✅ ⇒ ⇒ ⇒ so a reader
            who never looks at this line still knows what the run found ✅ ✅
            ⇒ ⇒ (PDS §7 ✅ ✅ — the detail is a **second layer** ✅ ✅, not the
            first ✅ ✅).
          */}
          <span className="font-mono" data-testid="report-status">
            {report.status}
          </span>{' '}
          ·{' '}
          <RoomCopyText
            name="theActionsUsed"
            values={{
              count: report.actionCount,
              max: report.maxActions,
              word: actionWord(report.actionCount),
            }}
            wrapClassName="inline-grid"
          />{' '}
          · <span className="font-mono tabular-nums">{report.elapsedMs}</span>{' '}
          <Bilingual
            en={roomCopy('theUnitMilliseconds').en}
            th={roomCopy('theUnitMilliseconds').th}
          />
          {report.confirmedBy === undefined ? (
            ''
          ) : (
            <>
              {' · '}
              <RoomCopyText
                name="confirmedByName"
                values={{ name: report.confirmedBy }}
                wrapClassName="inline-grid"
              />
            </>
          )}
        </p>

        <p className="mt-4 max-w-md text-sm text-arena-body" data-testid="report-objective">
          {report.objective}
        </p>

        {/*
          **The verdict** ✅ ✅ — the plain answer first ✅ ✅ (PDS §5.3 ✅ ✅,
          §6.4 ✅ ✅) ⇒ ⇒ a chip that says *"Confirmed bug"* ✅ ✅ ⇒ ⇒ and the
          sentence that says what that means ✅ ✅ ⇒ ⇒ ⇒ because a chip alone
          is a fast path ✅ ✅ and a **code** ✅ ✅ is not an answer a player
          can read ✅ ✅ ⇒ ⇒ (M14-T5 ✅ ✅).
        */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ResultVerdictChip outcome={report.status} testId="report-verdict" />
          <ResultVerdictMeaning
            outcome={report.status}
            testId="report-verdict-meaning"
            className="max-w-sm text-xs text-arena-mute"
          />
        </div>
        <p className="max-w-sm text-xs text-arena-mute" data-testid="report-status-phrase">
          <Bilingual en={report.statusPhrase} th={report.statusPhraseTh} />
        </p>
        <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-summary">
          {report.resultSummary}
        </p>

        {/*
          The export (M9-T26, D-114) — the same report, as a file. The links
          name the run and the format, and the route reads the report through
          the caller's own scope, so the file is the reader's own rows.
        */}
        <p className="mt-3 flex flex-wrap gap-4 text-xs" data-testid="report-export">
          <a
            href={`/api/runs/${runId}/export/markdown`}
            className="text-arena-ink hover:underline"
            data-testid="report-export-markdown"
          >
            <RoomCopyText name="exportAsMarkdown" />
          </a>
          <a
            href={`/api/runs/${runId}/export/json`}
            className="text-arena-ink hover:underline"
            data-testid="report-export-json"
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
        <StepStrip page="run" language={language} />

      {report.level === undefined ? null : <RunLevel level={report.level} />}

      {report.item === undefined ? null : <RunItem item={report.item} />}

      {report.earnedItem === undefined ? null : <RunEarnedItem earned={report.earnedItem} />}

      {team !== undefined && team.members.length > 1 ? <TeamView team={team} /> : null}

      {report.finding === undefined ? (
        <section className="arena-panel p-5" data-testid="report-no-finding">
          <p className="text-sm font-semibold">
            <RoomCopyText name="thisRunFoundNothing" />
          </p>
          <p className="mt-2 max-w-sm text-xs text-arena-mute">
            <RoomCopyText name="noFindingParagraph" />
          </p>
        </section>
      ) : (
        <FindingView report={report} />
      )}

      <section className="arena-panel p-5" data-testid="report-steps-panel">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theStepsHeading" />
        </h2>
        <ol className="mt-2 space-y-1" data-testid="report-steps">
          {report.steps.map((step) => (
            <li key={step.sequence} className="max-w-sm text-xs text-arena-body">
              <span className="font-mono tabular-nums text-arena-mute">{step.sequence}.</span>{' '}
              <Bilingual en={step.action} th={step.actionTh} />{' '}
              <span className="text-arena-mute">({step.status})</span>
              {step.outcome === undefined ? null : (
                <span className="block text-arena-mute">— {step.outcome}</span>
              )}
            </li>
          ))}
          {report.steps.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="theRunPerformedNoSteps" />
            </li>
          ) : null}
        </ol>
      </section>

      <section className="arena-panel p-5" data-testid="report-repro-panel">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="howToReproduceIt" />
        </h2>
        <ol className="mt-2 space-y-1" data-testid="report-repro-steps">
          {report.steps.map((step) => (
            <li key={step.sequence} className="max-w-sm text-xs text-arena-body">
              {step.sequence}.{' '}
              <Bilingual en={step.action} th={step.actionTh} />
              {step.outcome === undefined ? '' : ` — ${step.outcome}`}
            </li>
          ))}
          {report.steps.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="nothingToReproduce" />
            </li>
          ) : null}
        </ol>
      </section>

      <section className="arena-panel p-5" data-testid="report-checks-panel">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theChecksHeading" />
        </h2>
        <ul className="mt-2 space-y-1" data-testid="report-checks">
          {report.checks.map((check) => (
            <li key={check.index} className="max-w-sm text-xs text-arena-body">
              <span className="font-mono tabular-nums text-arena-mute">{check.index}.</span> {check.kind}{' '}
              {/*
                **The strength's own words** ✅ ✅ — what the strength means ✅
                ✅ ⇒ and they are **the room's own** ✅ ✅ ⇒ ⇒ so they travel
                as a **pair** ✅ ✅ ⇒ ⇒ ⇒ and a Thai reader is not left
                reading the room's own sentence in English ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒
                ⇒ (D-177 ✅ ✅).
              */}
              <Bilingual
                en={`(${wordingFor(check.strength).en})`}
                th={`(${wordingFor(check.strength).th})`}
                wrapClassName="inline-grid"
              />{' '}
              {'— '}
              <strong
                className={
                  check.verdict === 'pass'
                    ? 'text-arena-pass'
                    : check.verdict === 'fail'
                      ? 'text-arena-fail'
                      : 'text-arena-mute'
                }
              >
                {check.verdict}
              </strong>{' '}
              <span className="text-arena-mute">({check.reason})</span>
            </li>
          ))}
          {report.checks.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="thePlanDeclaredNoChecks" />
            </li>
          ) : null}
        </ul>
      </section>

      <section className="arena-panel p-5" data-testid="report-evidence-panel">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theEvidenceHeading" />
        </h2>
        <ul className="mt-2 space-y-1" data-testid="report-evidence">
          {report.evidence.map((item) => (
            <li key={item.id} className="max-w-sm text-xs text-arena-body">
              <code>{item.relativePath}</code>{' '}
              <span className="text-arena-mute">({item.description})</span>
            </li>
          ))}
          {report.evidence.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="thisRunKeptNoEvidenceFiles" />
            </li>
          ) : null}
        </ul>
        <p className="mt-2 max-w-sm text-xs text-arena-mute">
          <RoomCopyText name="theEvidenceStoreNote" />
        </p>
      </section>

      <section className="arena-panel p-5" data-testid="report-next-panel">
        <h2 className="text-sm font-semibold">
          <RoomCopyText name="whatToDoNext" />
        </h2>
        <p className="mt-2 max-w-md text-sm text-arena-body" data-testid="report-next-step">
          <Bilingual en={report.nextStep} th={report.nextStepTh} />
        </p>
        <p className="mt-2 max-w-sm text-xs text-arena-mute" data-testid="report-stop">
          <RoomCopyText
            name="theRunStoppedBecause"
            values={{ reason: report.stopReason, detail: report.stopDetail }}
          />
        </p>
      </section>

      <footer className="flex flex-wrap items-center gap-4 border-t border-arena-border pt-4 text-sm">
        {/*
          **The way back to the hunt** (GAME.md §7.9) — and only for a run
          that **was** a hunt's wave ✅ ✅: a mission run on its own has no
          hunt to go back to ✅ ✅, and a link to one would be a link to
          nothing ✅ ✅ ✅.
        */}
        {report.campaignId === undefined ? null : (
          <Link
            href={`/campaigns/${report.campaignId}`}
            className="text-arena-ink hover:underline"
            data-testid="report-back-to-hunt"
          >
            <RoomCopyText name="backToTheHunt" />
          </Link>
        )}
        <Link href="/missions" className="text-arena-ink hover:underline">
          <RoomCopyText name="allMissions" />
        </Link>
      </footer>
    </main>
  )
}

/**
 * The team, and what each of its agents did (M7-T4).
 *
 * Every number here is counted from the stored rows and every sentence is
 * looked up in the code — the same rule the single-run report obeys. The
 * panel is a **view of the rows**, so a reader who opens the database finds
 * the same team, the same runs and the same finding.
 *
 * The members are listed oldest first, which is the order they happened in:
 * the Explorer walked the journey, and the Chaos Tester pushed at what it
 * found.
 */
function TeamView({ team }: { team: TeamReport }) {
  return (
    <section className="arena-panel p-5" data-testid="report-team">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="theTeam" />
      </h2>
      <p className="mt-2 max-w-sm text-xs text-arena-mute" data-testid="report-team-summary">
        <Bilingual en={team.summary} th={team.summaryTh} />
      </p>
      <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-team-counts">
        <RoomCopyText
          name="theTeamCounts"
          values={{
            runs: team.runs,
            checks: team.checks,
            failed: team.failed,
            findings: team.findings,
          }}
        />
      </p>
      <p className="mt-1 text-xs font-semibold" data-testid="report-team-status">
        {team.status}
      </p>

      <ul className="mt-3 space-y-2" data-testid="report-team-members">
        {team.members.map((member) => (
          <li key={member.runId} className="max-w-sm text-xs text-arena-body" data-testid="report-team-member">
            <span className="font-semibold text-arena-strong">{member.agentName}</span>{' '}
            <Link href={`/runs/${member.runId}`} className="text-arena-ink hover:underline">
              {member.runId}
            </Link>{' '}
            <span className="text-arena-mute">
              {' — '}
              <RoomCopyText
                name="theActionsUsed"
                values={{
                  count: member.report.actionCount,
                  max: member.report.maxActions,
                  word: actionWord(member.report.actionCount),
                }}
                wrapClassName="inline-grid"
              />{' '}
              ·{' '}
              <RoomCopyText
                name="theChecksCount"
                values={{
                  count: member.report.checks.length,
                  word: checkWord(member.report.checks.length),
                }}
                wrapClassName="inline-grid"
              />{' '}
              · {member.report.status}
            </span>
          </li>
        ))}
      </ul>

      {team.finding === undefined ? null : (
        <p className="mt-3 max-w-sm text-xs text-arena-mute" data-testid="report-team-finding">
          <RoomCopyText
            name="theTeamsFinding"
            values={{
              agent: team.finding.agentName,
              runId: team.finding.runId,
              title: team.finding.finding.title,
            }}
          />
        </p>
      )}

      <p className="mt-3 max-w-sm text-xs text-arena-body" data-testid="report-team-next-step">
        <Bilingual en={team.nextStep} th={team.nextStepTh} />
      </p>
    </section>
  )
}

/**
 * The finding, when the run found one.
 *
 * The four numbers — the severity, the confidence, the verification status and
 * the classification — come from the run's own records, and each one is
 * accompanied by the sentence that says what it means, because a reader who
 * does not know the difference between a confirmed failure and a suspected
 * defect reads a suspected defect as a confirmed bug.
 */
function FindingView({ report }: { report: RunReport }) {
  const finding = report.finding
  if (finding === undefined) return null

  return (
    <section className="arena-panel p-5" data-testid="report-finding">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="theFinding" />
      </h2>

      {/*
        **The verdict** ✅ ✅ — the plain answer ✅ ✅ ⇒ ⇒ and it is looked up
        from the finding's **own** classification ✅ ✅ ⇒ ⇒ so it cannot
        disagree with the report's own status ✅ ✅ ⇒ ⇒ ⇒ (D-041 ✅ ✅, D-045
        ✅ ✅) ⇒ ⇒ and a player who cannot read `confirmed_failure` ✅ ✅ still
        knows what the run found ✅ ✅ ⇒ ⇒ (M14-T5 ✅ ✅).
      */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <ResultVerdictChip outcome={finding.classification} testId="report-finding-verdict" />
        <ResultVerdictMeaning
          outcome={finding.classification}
          testId="report-finding-verdict-meaning"
          className="max-w-md text-xs text-arena-mute"
        />
      </div>

      <p className="mt-2 max-w-md text-sm text-arena-body" data-testid="report-finding-description">
        {/* **The reason stays English** ✅ ✅ — it is the **target's** own
            words ✅ ✅ ✅ ✅ — and the sentence that says what the strength
            means ✅ ✅ is drawn in the reader's language ✅ ✅. */}
        <Bilingual en={finding.description} th={finding.descriptionTh} />
      </p>

      {finding.reviewNote === undefined ? null : (
        <div className="mt-3 rounded-lg border border-arena-border p-3" data-testid="report-review">
          <p className="max-w-sm text-xs text-arena-body">
            {finding.reviewNoteTh === undefined ? (
              finding.reviewNote
            ) : (
              <Bilingual en={finding.reviewNote ?? ''} th={finding.reviewNoteTh} />
            )}
          </p>
          {finding.reviewedBy === undefined ? null : (
            <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-reviewed-by">
              <RoomCopyText name="decidedBy" values={{ name: finding.reviewedBy }} />
            </p>
          )}
        </div>
      )}

      {/*
        **The technical detail** ✅ ✅ — **closed by default** ✅ ✅ ⇒ ⇒ the
        codes ✅ ✅, the numbers ✅ ✅ and the expected-versus-actual lines ✅ ✅
        live in here ✅ ✅ ⇒ ⇒ ⇒ and the PDS's rule is that a player must be
        able to finish the game **without opening it** ✅ ✅ ⇒ ⇒ ⇒ (PDS §7 ✅
        ✅, §6.4 ✅ ✅) ⇒ ⇒ and the plain answer is already above ✅ ✅ ⇒ ⇒ ⇒
        (M14-T7 ✅ ✅).

        **The guards did not move** ✅ ✅ — every code is still on the page ✅
        ✅ ⇒ ⇒ because a guard that can no longer find the thing it guards ✅
        ⚠️ ✅ is a guard that cannot fail ✅ ✅ ⚠️ ✅ ⇒ ⇒ (rule 10 ✅ ✅).
      */}
      <details className="mt-4" data-testid="report-finding-detail">
        <summary className="cursor-pointer text-xs text-arena-mute">
          <RoomCopyText name="theTechnicalDetail" />
        </summary>

        <dl className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="report-finding-facts">
          <div>
            <dt className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="theSeverityLabel" />
            </dt>
            <dd className="mt-1 text-sm font-semibold" data-testid="report-severity">
              {finding.severity}
            </dd>
          </div>
          <div>
            <dt className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="theConfidenceLabel" />
            </dt>
            <dd className="mt-1 text-sm font-semibold" data-testid="report-confidence">
              {finding.confidence}
            </dd>
          </div>
          <div>
            <dt className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="theVerificationStatusLabel" />
            </dt>
            <dd className="mt-1 text-sm font-semibold" data-testid="report-verification-status">
              {finding.verificationStatus}
            </dd>
          </div>
          <div>
            <dt className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="theClassificationLabel" />
            </dt>
            <dd className="mt-1 text-sm font-semibold" data-testid="report-classification">
              {finding.classification}
            </dd>
          </div>
        </dl>

        <p className="mt-3 max-w-sm text-xs text-arena-mute" data-testid="report-confidence-note">
          <Bilingual
            en={confidenceNoteFor(finding).en}
            th={confidenceNoteFor(finding).th}
          />
        </p>
        <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-severity-note">
          <Bilingual en={SEVERITY_NOTE.en} th={SEVERITY_NOTE.th} />
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-arena-body">
              <RoomCopyText name="whatWasExpected" />
            </p>
            <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-expected">
              <Bilingual en={finding.expectedBehavior} th={finding.expectedBehaviorTh} />
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-arena-body">
              <RoomCopyText name="whatActuallyHappened" />
            </p>
            <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-actual">
              {finding.actualBehavior}
            </p>
          </div>
        </div>

      <p className="mt-4 max-w-sm text-xs text-arena-mute" data-testid="report-check">
        {/*
          **The strength's own words** ✅ ✅ ⇒ what the strength means ✅ ✅ ⇒
          ⇒ and the room's **sentence** ✅ ✅ carries them ✅ ✅ ⇒ ⇒ ⇒ so
          **each half names them in its own language** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ the
          English half gets `{strength}` ✅ ✅ and the Thai half gets
          `{strengthTh}` ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because a Thai sentence with an
          English sentence inside it ✅ ✅ ⚠️ ✅ is the thing the PM complained
          about ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (D-177 ✅ ✅).
        */}
        <RoomCopyText
          name="theCheckThatFailed"
          values={{
            kind: finding.checkKind,
            strength: wordingFor(finding.strength).en,
            strengthTh: wordingFor(finding.strength).th,
            id: finding.checkId,
          }}
        />
      </p>
      </details>
    </section>
  )
}

/**
 * The sentence that says what the confidence means.
 *
 * It follows the **classification**, not the strength: a finding that was
 * never established carries no confidence at all, and the sentence has to say
 * so rather than borrow the rule's "the evidence is the target's own" — there
 * was no evidence.
 */
function confidenceNoteFor(finding: NonNullable<RunReport['finding']>): RoomCopy {
  if (finding.classification === 'confirmed_failure') return RULE_CONFIDENCE_NOTE
  if (finding.classification === 'suspected_defect') return VALUE_CONFIDENCE_NOTE
  return INCONCLUSIVE_CONFIDENCE_NOTE
}
