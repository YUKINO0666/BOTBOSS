'use client'

import Link from 'next/link'
import { useState } from 'react'

import type { PreparedSuggestion } from '@/domain/exploration/suggestion-view'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'
import { useRun } from './run-context'

/**
 * The three regions the run shows itself in.
 *
 * - **The status strip** (in the mission header): where the run is, what it
 *   has spent, and whether it found anything.
 * - **The controls** (in the command area): the two buttons, and the plan the
 *   person has to approve before the second one does anything.
 * - **The evidence** (in the evidence panel): what the run actually saw.
 *
 * All three read one state, so they cannot disagree.
 *
 * ## And the suggestions
 *
 * Once a run has finished, the same area offers the **Explorer** and the
 * **Chaos Tester**: *"what could be tried next?"* The suggestions are shown in
 * full — every step with what it may do and why, every check it expects — and
 * one of them is approved by name. A suggestion that may change the target's
 * state needs a **reason** with the approval, because that is the difference
 * between approving a step and approving a step you meant.
 */

/** How a status is put into words for a person. */
const STATUS_WORDS: Record<string, string> = {
  planned: 'Prepared, not started',
  running: 'Running',
  verifying: 'Verifying',
  reporting: 'Reporting',
  completed: 'Completed',
  failed: 'Failed',
  blocked: 'Blocked',
  inconclusive: 'Inconclusive',
  infra_failure: 'Infrastructure failure',
  cancelled: 'Cancelled',
}

/**
 * The strip in the mission header.
 *
 * It used to say *"Awaiting runner"* and *"Not started"* — true when nothing
 * could start a run, and a lie the moment something could. Now it says where
 * the run is, and says *"Not started"* only while that is true.
 */
export function RunStatusStrip() {
  const { phase } = useRun()

  const status = statusOf(phase)

  return (
    <dl className="grid grid-cols-3 gap-4 text-center text-xs">
      <div>
        <dt className="text-slate-500">Stage</dt>
        <dd className="mt-1 font-semibold text-arena-warn" data-testid="run-stage">
          {status.stage}
        </dd>
      </div>
      <div>
        <dt className="text-slate-500">Action budget</dt>
        <dd className="mt-1 font-semibold" data-testid="action-budget">
          {status.budget}
        </dd>
      </div>
      <div>
        <dt className="text-slate-500">Run status</dt>
        <dd className="mt-1 font-semibold text-slate-300" data-testid="run-status">
          {status.words}
        </dd>
      </div>
    </dl>
  )
}

/** Where the run is, in the three words the strip shows. */
function statusOf(phase: ReturnType<typeof useRun>['phase']): {
  stage: string
  budget: string
  words: string
} {
  switch (phase.kind) {
    case 'idle':
      return { stage: 'Awaiting a plan', budget: '—', words: 'Not started' }
    case 'preparing':
      return { stage: 'Planning', budget: '—', words: 'Preparing the plan' }
    case 'prepared':
      return { stage: 'Awaiting approval', budget: '—', words: 'Plan prepared, not confirmed' }
    case 'running':
      return { stage: 'Running', budget: '—', words: 'Running against the demo store' }
    case 'done':
      return {
        stage: phase.run.status,
        budget: budgetOf(phase.run),
        words: STATUS_WORDS[phase.run.status] ?? phase.run.status,
      }
    case 'failed':
      return { stage: 'Refused', budget: '—', words: 'The run did not happen' }
  }
}

/** What the run spent, out of what it was allowed. */
function budgetOf(run: RunSummary): string {
  if (run.maxActions <= 0) return `${run.actionsUsed} actions`
  return `${run.actionsUsed} / ${run.maxActions} actions`
}

/**
 * The controls: prepare a plan, and approve it.
 *
 * The second button does nothing at all until a plan is on the table, and the
 * plan is shown in full above it — every step with what it may do and why, and
 * every check it expects to make. A button that ran something nobody had seen
 * would be the opposite of D-035's *"the plan is shown to the user before
 * anything is executed"*.
 */
export function RunControls() {
  const { phase, prepare, confirm, reset } = useRun()
  const [name, setName] = useState('the tester')

  if (phase.kind === 'failed') {
    return (
      <div className="mt-3 space-y-3" data-testid="run-controls">
        <p className="text-xs text-arena-warn" data-testid="run-error">
          {phase.reason}
        </p>
        <button
          type="button"
          onClick={() => void prepare()}
          className="rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
          data-testid="run-prepare"
        >
          Try again
        </button>
      </div>
    )
  }

  if (phase.kind === 'prepared') {
    return (
      <div className="mt-3 space-y-3" data-testid="run-controls">
        <PlanView prepared={phase.prepared} />

        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 text-xs text-slate-400">
            Confirmed by
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-arena-border bg-slate-900 px-2 py-1 text-sm text-slate-200"
              data-testid="run-confirm-name"
              aria-label="Who confirms the plan"
            />
          </label>
          <button
            type="button"
            onClick={() => void confirm(phase.prepared, name)}
            className="rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
            data-testid="run-confirm"
          >
            Confirm this plan and run it
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-arena-border px-3 py-2 text-sm text-slate-400"
            data-testid="run-discard"
          >
            Discard the plan
          </button>
        </div>

        <p className="text-xs text-slate-500" lang="th">
          แผนนี้ยังไม่ถูกรัน — ต้องกดยืนยันก่อน แล้วเบราว์เซอร์จริงจะเปิดขึ้นเพื่อทดสอบร้านตัวอย่าง
        </p>
      </div>
    )
  }

  if (phase.kind === 'running') {
    return (
      <div className="mt-3 space-y-2" data-testid="run-controls">
        <p className="text-sm font-semibold text-arena-accent" data-testid="run-running">
          Running against the demo store…
        </p>
        <p className="text-xs text-slate-500">
          A real browser is open against {phase.prepared.origin}. Nothing happens on the page you
          are reading until the run finishes.
        </p>
      </div>
    )
  }

  if (phase.kind === 'done') {
    return (
      <div className="mt-3 space-y-3" data-testid="run-controls">
        <p className="text-sm font-semibold" data-testid="run-done">
          The run finished: {phase.run.status}
        </p>
        <p className="text-xs text-slate-400">{phase.run.summary}</p>
        <Suggestions name={name} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void prepare()}
            className="rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
            data-testid="run-prepare"
          >
            Prepare another run
          </button>
        </div>
        <p className="text-xs text-slate-500" lang="th">
          รันเสร็จแล้ว — ผลและหลักฐานอยู่ในแผงหลักฐานด้านบน
        </p>
      </div>
    )
  }

  return (
    <div className="mt-3 space-y-2" data-testid="run-controls">
      <button
        type="button"
        disabled={phase.kind === 'preparing'}
        onClick={() => void prepare()}
        className="rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent disabled:opacity-50"
        data-testid="run-prepare"
      >
        {phase.kind === 'preparing' ? 'Preparing the plan…' : 'Prepare the run'}
      </button>
      <p className="text-xs text-slate-500">
        The planner writes the plan down and shows it to you. Nothing runs until you confirm it.
      </p>
      <p className="text-xs text-slate-600" lang="th">
        ผู้วางแผนจะเขียนแผนออกมาให้ดูก่อน — ยังไม่มีอะไรถูกรันจนกว่าคุณจะกดยืนยัน
      </p>
    </div>
  )
}

/**
 * The plan, as the person approving it sees it.
 *
 * The text a plan types is not here, and the note says so — the text a plan
 * types into a login form is a password, and this travels to the browser
 * (D-036).
 */
function PlanView({ prepared }: { prepared: PreparedPlan }) {
  return (
    <div className="rounded-lg border border-arena-border p-3" data-testid="run-plan">
      <p className="text-xs font-semibold text-slate-200">
        The plan for {prepared.missionId} · {prepared.plannerMode} · {prepared.origin}
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {prepared.readOnly
          ? 'This plan only looks; it changes nothing.'
          : `This plan may change the target: ${prepared.risk.write} step${prepared.risk.write === 1 ? '' : 's'} write, ${prepared.risk.read} read.`}
      </p>

      <ol className="mt-2 space-y-1" data-testid="run-plan-steps">
        {prepared.steps.map((step) => (
          <li key={step.index} className="text-xs text-slate-300">
            <span className="text-slate-500">{step.index}.</span> <code>{step.action}</code>
            {step.target ? (
              <>
                {' '}
                <span className="text-slate-400">{step.target}</span>
              </>
            ) : null}
            <span className="ml-1 text-slate-500">({step.risk})</span>
            {step.why ? <span className="block text-slate-400">— {step.why}</span> : null}
            {step.note ? <span className="block text-slate-500">{step.note}</span> : null}
          </li>
        ))}
      </ol>

      <p className="mt-2 text-xs font-semibold text-slate-300">What it expects to find</p>
      <ul className="mt-1 space-y-1" data-testid="run-plan-checks">
        {prepared.checks.map((check) => (
          <li key={check.index} className="text-xs text-slate-300">
            <span className="text-slate-500">{check.index}.</span> {check.says}{' '}
            <span className="text-slate-500">({check.strength})</span>
            {check.step !== undefined ? (
              <span className="text-slate-500"> — step {check.step}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The Explorer and the Chaos Tester: what could be tried next.
 *
 * The three states, in the order they happen in: nobody has asked, the
 * question is being asked, and the answers are on the table.
 */
function Suggestions({ name }: { name: string }) {
  const { suggestions, askForSuggestions, confirmSuggestion } = useRun()

  if (suggestions.kind === 'none') {
    return (
      <div className="rounded-lg border border-arena-border p-3" data-testid="run-suggestions">
        <p className="text-xs font-semibold text-slate-200">What could be tried next?</p>
        <p className="mt-1 text-xs text-slate-500">
          The Explorer and the Chaos Tester may suggest more tests, based on what this run
          found. Every suggestion is shown to you in full, and nothing runs until you approve it.
        </p>
        <button
          type="button"
          onClick={() => void askForSuggestions()}
          className="mt-2 rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
          data-testid="suggest-ask"
        >
          Ask the Explorer and the Chaos Tester
        </button>
        <p className="mt-2 text-xs text-slate-600" lang="th">
          ผู้สำรวจและผู้ทดสอบความวุ่นวายจะเสนอการทดสอบเพิ่มเติม — ต้องดูและกดยืนยันก่อนเสมอ
        </p>
      </div>
    )
  }

  if (suggestions.kind === 'asking') {
    return (
      <div className="rounded-lg border border-arena-border p-3" data-testid="run-suggestions">
        <p className="text-sm font-semibold text-arena-accent" data-testid="suggest-asking">
          Asking what could be tried next…
        </p>
      </div>
    )
  }

  if (suggestions.kind === 'failed') {
    return (
      <div className="rounded-lg border border-arena-border p-3" data-testid="run-suggestions">
        <p className="text-xs text-arena-warn" data-testid="suggest-error">
          {suggestions.reason}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2" data-testid="run-suggestions">
      <p className="text-xs font-semibold text-slate-200">
        What could be tried next · {suggestions.mode} · {suggestions.remainingActions} action
        {suggestions.remainingActions === 1 ? '' : 's'} left
      </p>

      {suggestions.suggestions.map((suggestion) => (
        <SuggestionCard
          key={suggestion.id}
          suggestion={suggestion}
          name={name}
          onConfirm={confirmSuggestion}
        />
      ))}

      {suggestions.suggestions.length === 0 ? (
        <p className="text-xs text-slate-500" data-testid="suggest-empty">
          Nothing was suggested for this run.
        </p>
      ) : null}

      {suggestions.refused.length > 0 ? (
        <div className="rounded-lg border border-arena-border p-3" data-testid="suggest-refused">
          <p className="text-xs font-semibold text-slate-300">Refused, and why</p>
          <ul className="mt-1 space-y-1">
            {suggestions.refused.map((refused, index) => (
              <li key={index} className="text-xs text-slate-400">
                <span className="text-slate-300">{refused.title}</span> — {refused.reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

/**
 * One suggestion, as the person approving it sees it.
 *
 * The text a suggestion types is not here — the same rule the plan follows
 * (D-036): a suggestion may sign in, and the text it types into a login form
 * is a password, and this travels to the browser.
 */
function SuggestionCard({
  suggestion,
  name,
  onConfirm,
}: {
  suggestion: PreparedSuggestion
  name: string
  onConfirm: (suggestion: PreparedSuggestion, by: string, reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const explicit = suggestion.confirmation === 'explicit'

  return (
    <div className="rounded-lg border border-arena-border p-3" data-testid="suggestion-card">
      <p className="text-xs font-semibold text-slate-200">{suggestion.title}</p>
      <p className="mt-1 text-xs text-slate-500">
        {suggestion.origin} · {suggestion.actions} action
        {suggestion.actions === 1 ? '' : 's'} · {suggestion.mode} ·{' '}
        {suggestion.readOnly ? 'this one only looks' : 'this one may change the target'}
      </p>
      <p className="mt-1 text-xs text-slate-400">— {suggestion.why}</p>

      {suggestion.needs.length > 0 ? (
        <p className="mt-1 text-xs text-arena-warn" data-testid="suggestion-needs">
          This needs an explicit approval: {suggestion.needs.join('; ')}
        </p>
      ) : null}

      <ol className="mt-2 space-y-1" data-testid="suggestion-steps">
        {suggestion.steps.map((step) => (
          <li key={step.index} className="text-xs text-slate-300">
            <span className="text-slate-500">{step.index}.</span> <code>{step.action}</code>
            {step.target ? <span className="text-slate-400"> {step.target}</span> : null}
            <span className="ml-1 text-slate-500">({step.risk})</span>
            {step.why ? <span className="block text-slate-400">— {step.why}</span> : null}
            {step.note ? <span className="block text-slate-500">{step.note}</span> : null}
          </li>
        ))}
      </ol>

      <p className="mt-2 text-xs font-semibold text-slate-300">What it expects to find</p>
      <ul className="mt-1 space-y-1" data-testid="suggestion-checks">
        {suggestion.checks.map((check) => (
          <li key={check.index} className="text-xs text-slate-300">
            <span className="text-slate-500">{check.index}.</span> {check.says}{' '}
            <span className="text-slate-500">({check.strength})</span>
            {check.step !== undefined ? (
              <span className="text-slate-500"> — step {check.step}</span>
            ) : null}
          </li>
        ))}
      </ul>

      {explicit ? (
        <label className="mt-2 block text-xs text-slate-400">
          Why do you want this?
          <input
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-arena-border bg-slate-900 px-2 py-1 text-sm text-slate-200"
            data-testid="suggestion-reason"
            aria-label="Why you want this suggestion"
          />
        </label>
      ) : null}

      <button
        type="button"
        onClick={() => void onConfirm(suggestion, name, reason)}
        className="mt-2 rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
        data-testid="suggestion-confirm"
      >
        Approve this suggestion and run it
      </button>
    </div>
  )
}

/**
 * The evidence: what the run actually saw.
 *
 * Before a run it says so, in the words it has always used. After one, it
 * shows the checks and their verdicts, the steps and what each of them
 * brought back, and where the evidence was written. Nothing here is
 * reconstructed: every line came out of the run (rule 7).
 */
export function RunEvidence() {
  const { phase } = useRun()

  if (phase.kind !== 'done') {
    return (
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
    )
  }

  return (
    <div className="mt-3 space-y-3" data-testid="run-evidence">
      <RunSummaryView run={phase.run} heading="The run" linkTestId="run-report-link" />
      {phase.followUp ? (
        <RunSummaryView
          run={phase.followUp}
          heading="The follow-up run"
          linkTestId="follow-up-report-link"
        />
      ) : null}
    </div>
  )
}

/**
 * One run's evidence.
 *
 * The same lines for the run and for the follow-up run, so the two cannot be
 * shown differently: a follow-up run is a run, and its evidence is its own.
 */
function RunSummaryView({
  run,
  heading,
  linkTestId,
}: {
  run: RunSummary
  heading: string
  linkTestId: string
}) {
  return (
    <div className="space-y-3" data-testid="run-summary-view">
      <p className="text-xs font-semibold text-slate-400">{heading}</p>
      <p className="text-xs">
        <Link
          href={`/runs/${run.runId}`}
          className="text-arena-accent hover:underline"
          data-testid={linkTestId}
        >
          Read the report for this run
        </Link>
      </p>
      {run.persisted !== undefined && !run.persisted.saved ? (
        <p className="text-xs text-arena-warn" data-testid="run-not-persisted">
          The run&rsquo;s records could not be written:{' '}
          {run.persisted.reason ?? 'the reason was not recorded'}
        </p>
      ) : null}
      <p className="text-sm font-semibold" data-testid="run-summary">
        {run.summary}
      </p>

      {run.classification ? (
        <p className="text-sm" data-testid="run-classification">
          Classification: <strong>{run.classification}</strong>
        </p>
      ) : (
        <p className="text-xs text-slate-500" data-testid="run-classification">
          No classification — this run found no failure, and the vocabulary of a failure does not
          apply to it.
        </p>
      )}

      <div>
        <p className="text-xs font-semibold text-slate-300">Checks</p>
        <ul className="mt-1 space-y-1" data-testid="run-checks">
          {run.checks.map((check) => (
            <li key={check.index} className="text-xs text-slate-300">
              <span className="text-slate-500">{check.index}.</span> {check.says} —{' '}
              <strong
                className={
                  check.verdict === 'pass'
                    ? 'text-arena-accent'
                    : check.verdict === 'fail'
                      ? 'text-arena-warn'
                      : 'text-slate-400'
                }
              >
                {check.verdict}
              </strong>{' '}
              <span className="text-slate-400">({check.reason})</span>
            </li>
          ))}
          {run.checks.length === 0 ? (
            <li className="text-xs text-slate-500">The plan declared no checks.</li>
          ) : null}
        </ul>
      </div>

      <div>
        <p className="text-xs font-semibold text-slate-300">Steps</p>
        <ol className="mt-1 space-y-1" data-testid="run-steps">
          {run.steps.map((step) => (
            <li key={step.index} className="text-xs text-slate-300">
              <span className="text-slate-500">{step.index}.</span> <code>{step.action}</code>
              {step.target ? <span className="text-slate-400"> {step.target}</span> : null}{' '}
              <span className="text-slate-500">({step.status})</span>
              {step.reason ? <span className="block text-slate-400">— {step.reason}</span> : null}
              {step.text ? (
                <span className="block text-slate-400">
                  — “{step.text}”{step.truncated ? ' (cut short)' : ''}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="text-xs text-slate-500" data-testid="run-evidence-paths">
        <p>
          {run.evidence.logged} action{run.evidence.logged === 1 ? '' : 's'} written to the action
          log.
        </p>
        <p>
          Plan record: {run.evidence.plan.saved ? (run.evidence.plan.path ?? 'written') : (run.evidence.plan.reason ?? 'not written')}
        </p>
        <p>
          Verdict:{' '}
          {run.evidence.verification.saved
            ? (run.evidence.verification.path ?? 'written')
            : (run.evidence.verification.reason ?? 'not written')}
        </p>
      </div>

      <LeakScanView scan={run.leakScan} />
    </div>
  )
}

/**
 * What the secret-leak scan found (M3-T7).
 *
 * The scan reads the run's evidence back and looks for the arena's own
 * credentials. It is shown here because a scan whose result nobody sees is a
 * scan nobody can trust: "the evidence was checked and holds no credential"
 * is a fact about the run, and it belongs next to the run's other facts.
 *
 * **A finding never shows the secret.** It names *which* secret and *where* —
 * the label and the place — and the count. A report about a leak that quoted
 * the leak would hand the credential to whoever read the report.
 */
function LeakScanView({ scan }: { scan: RunSummary['leakScan'] }) {
  if (scan === undefined) return null

  if (!scan.ok) {
    return (
      <div className="text-xs text-arena-warn" data-testid="run-leak-scan">
        <p>The evidence could not be scanned: {scan.reason ?? 'the reason was not recorded'}</p>
      </div>
    )
  }

  if (scan.findings.length > 0) {
    return (
      <div className="text-xs text-arena-warn" data-testid="run-leak-scan">
        <p>
          The scan found {scan.findings.length} credential{scan.findings.length === 1 ? '' : 's'} in
          the evidence.
        </p>
        <ul className="mt-1 space-y-1">
          {scan.findings.map((finding) => (
            <li key={`${finding.place}-${finding.secret}`}>
              {finding.secret} in {finding.place} — {finding.occurrences} time
              {finding.occurrences === 1 ? '' : 's'}.
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="text-xs text-slate-500" data-testid="run-leak-scan">
      <p>
        {scan.watched === 0
          ? 'The arena holds no credential, so the scan had nothing to look for.'
          : `The evidence was scanned for ${scan.watched} credential${
              scan.watched === 1 ? '' : 's'
            } and holds none.`}
      </p>
    </div>
  )
}
