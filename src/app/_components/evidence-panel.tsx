'use client'

import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import {
  buildEvidenceView,
  type EvidencePhase,
  type EvidenceView,
  type LiveProgress,
} from '@/domain/arena/evidence-view'
import type { PreparedCheck, PreparedStep, RunSummary } from '@/domain/plans/plan-view'

/**
 * The evidence panel (spec §5 D).
 *
 * The panel shows seven things, and the spec names them: the **current browser
 * action**, the **screenshot**, the **action history**, the **console or
 * execution errors**, the **expected outcome** against the **actual
 * outcome**, and the **evidence supporting the conclusion**.
 *
 * Every one of them comes from `buildEvidenceView`, which is pure — so the
 * panel cannot show a history that does not match the run, and the wording is
 * testable without a browser.
 *
 * ## Nothing here is invented
 *
 * The current action while the run is going is the plan's **next** step, and
 * the plan says what the steps are; the history is what the runner reported;
 * the screenshot is the path the runner recorded. A picture that is not in the
 * store is not shown (rule 7).
 */

/** What the panel is built from. */
export type EvidencePanelProps = {
  /** Where the run is. */
  phase: EvidencePhase
  /** The plan — the steps in order, and the checks it expects. */
  plan?: { steps: PreparedStep[]; checks: PreparedCheck[] }
  /** What is happening right now, while the run is happening. */
  live?: LiveProgress
  /** The run, once it is over. */
  run?: RunSummary
  /** The run's id — the picture is fetched by run and path. */
  runId?: string
}

/** The panel. */
export function EvidencePanel({ phase, plan, live, run, runId }: EvidencePanelProps) {
  const view = buildEvidenceView({
    phase,
    ...(plan === undefined ? {} : { plan }),
    ...(live === undefined ? {} : { live }),
    ...(run === undefined ? {} : { run }),
  })

  const pictureRun = live?.runId ?? runId ?? run?.runId

  // Nothing has happened yet: the panel says so in one line rather than
  // showing seven empty sections.
  if (live === undefined && run === undefined) {
    return (
      <div className="mt-3 rounded-lg border border-dashed border-arena-border p-6 text-center">
        <p className="text-sm font-semibold">
          <RoomCopyText name="noEvidenceCollectedYet" className="text-sm font-semibold" />
        </p>
        <Bilingual
          en="The screenshot, the action history and the console errors are recorded by the browser runner while the run happens. Nothing is displayed here that was not actually captured."
          th="หลักฐานทั้งหมดจะถูกเก็บจากรอบจริงเท่านั้น ไม่มีการแสดงผลลัพธ์ที่ไม่ได้เกิดขึ้นจริง"
          className="mt-2 max-w-sm text-xs text-slate-400"
        />
      </div>
    )
  }

  return (
    <div className="mt-3 space-y-4" data-testid="evidence-view">
      <CurrentAction view={view} />
      <Screenshot view={view} runId={pictureRun} />
      <History view={view} />
      <Errors view={view} />
      <ExpectedAgainstActual view={view} />
      <Artefacts view={view} />
    </div>
  )
}

/** The action the browser is on. */
function CurrentAction({ view }: { view: EvidenceView }) {
  return (
    <div data-testid="evidence-current">
      <p className="text-xs font-semibold text-slate-300">
          <RoomCopyText name="currentBrowserAction" className="text-xs font-semibold" />
        </p>
      {view.current === undefined ? (
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          <RoomCopyText name="nothingIsRunning" className="text-xs" />
        </p>
      ) : (
        <p className="mt-1 max-w-sm text-xs text-slate-200">
          <span className="font-mono tabular-nums text-slate-400">#{view.current.index}</span>{' '}
          <code data-testid="evidence-current-action">{view.current.type}</code>
          {view.current.target ? (
            <span className="text-slate-400"> {view.current.target}</span>
          ) : null}{' '}
          <span
            className={
              view.current.status === 'failed'
                ? 'text-arena-fail'
                : view.current.status === 'running'
                  ? 'text-arena-accent'
                  : 'text-slate-400'
            }
            data-testid="evidence-current-status"
          >
            ({view.current.status})
          </span>
          {view.current.reason ? (
            <span className="block text-slate-400">— {view.current.reason}</span>
          ) : null}
        </p>
      )}
    </div>
  )
}

/**
 * The picture.
 *
 * The bytes come from the store, through the route that refuses any path that
 * is not a picture of the run it names. A picture the store does not hold is
 * not shown.
 */
function Screenshot({ view, runId }: { view: EvidenceView; runId?: string }) {
  return (
    <div data-testid="evidence-screenshot">
      <p className="text-xs font-semibold text-slate-300">
        <RoomCopyText name="theScreenshot" className="text-xs font-semibold" />
      </p>
      {view.screenshot === undefined || runId === undefined ? (
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          <RoomCopyText name="noPictureYet" className="text-xs" />
        </p>
      ) : (
        // `next/image` cannot fetch this one: the picture is served by a route
        // that checks the request came from this page, and the optimiser's
        // fetch carries none of the headers that route accepts.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/evidence/screenshot?run=${encodeURIComponent(runId)}&path=${encodeURIComponent(view.screenshot)}`}
          alt="What the browser saw"
          className="mt-1 max-h-64 w-full rounded-lg border border-arena-border bg-arena-inset"
          data-testid="evidence-screenshot-image"
        />
      )}
    </div>
  )
}

/** Every action, in order. */
function History({ view }: { view: EvidenceView }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-300">
        <RoomCopyText name="theActionHistory" className="text-xs font-semibold" />
      </p>
      {view.history.length === 0 ? (
        <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="evidence-history-empty">
          <RoomCopyText name="noActionYet" className="text-xs" />
        </p>
      ) : (
        <ol className="mt-1 space-y-0.5" data-testid="evidence-history">
          {view.history.map((action) => (
            <li key={action.index} className="max-w-sm text-xs text-slate-300">
              <span className="font-mono tabular-nums text-slate-400">{action.index}.</span> <code>{action.type}</code>
              {action.target ? <span className="text-slate-400"> {action.target}</span> : null}{' '}
              <span className={action.status === 'failed' ? 'text-arena-fail' : 'text-slate-400'}>
                ({action.status})
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** What went wrong, and what the page printed. */
function Errors({ view }: { view: EvidenceView }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-300">
        <RoomCopyText name="errorsAndConsole" className="text-xs font-semibold" />
      </p>
      {view.errors.length === 0 && view.console.length === 0 ? (
        <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="evidence-errors-empty">
          <RoomCopyText name="nothingFailed" className="text-xs" />
        </p>
      ) : null}

      {view.errors.length > 0 ? (
        <ul className="mt-1 space-y-0.5" data-testid="evidence-errors">
          {view.errors.map((error) => (
            <li key={error.index} className="text-xs text-arena-fail">
              <RoomCopyText
                name="theFailedStepLabel"
                values={{ index: error.index }}
                wrapClassName="inline-grid"
              />{' '}
              {error.reason}
            </li>
          ))}
        </ul>
      ) : null}

      {view.console.length > 0 ? (
        <ul className="mt-1 space-y-0.5" data-testid="evidence-console">
          {view.console.map((line, index) => (
            <li key={index} className="max-w-sm text-xs text-slate-400">
              <span className="text-slate-400">[{line.type}]</span> {line.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** What the plan expected, against what happened. */
function ExpectedAgainstActual({ view }: { view: EvidenceView }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-300">
        <RoomCopyText name="expectedAgainstActual" className="text-xs font-semibold" />
      </p>
      {view.expected.length === 0 && view.actual.length === 0 ? (
        <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="evidence-expectations-empty">
          <RoomCopyText name="noChecksToCompare" className="text-xs" />
        </p>
      ) : null}

      {view.expected.map((expected) => {
        const actual = view.actual.find((entry) => entry.index === expected.index)
        return (
          <div key={expected.index} className="mt-1" data-testid="evidence-expectation">
            <p className="max-w-sm text-xs text-slate-300">
              <span className="text-slate-400">
                <RoomCopyText name="theExpected" className="text-slate-400" wrapClassName="inline-grid" />
              </span>{' '}
              {expected.says}{' '}
              <span className="text-slate-400">({expected.strength})</span>
            </p>
            <p className="max-w-sm text-xs text-slate-400">
              <span className="text-slate-400">
                <RoomCopyText name="theActual" className="text-slate-400" wrapClassName="inline-grid" />
              </span>{' '}
              {actual === undefined ? (
                <span className="text-slate-400">
                  <RoomCopyText name="notJudgedYet" className="text-slate-400" wrapClassName="inline-grid" />
                </span>
              ) : (
                <>
                  <strong
                    className={
                      actual.verdict === 'fail'
                        ? 'text-arena-fail'
                        : actual.verdict === 'pass'
                          ? 'text-arena-accent'
                          : 'text-slate-400'
                    }
                  >
                    {actual.verdict}
                  </strong>{' '}
                  <span className="text-slate-400">({actual.reason})</span>
                </>
              )}
            </p>
          </div>
        )
      })}
    </div>
  )
}

/** The artefacts the store holds — where they are, not what is in them. */
function Artefacts({ view }: { view: EvidenceView }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-300">
        <RoomCopyText name="evidenceSupportingTheConclusion" className="text-xs font-semibold" />
      </p>
      {view.artefacts.length === 0 ? (
        <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid="evidence-artefacts-empty">
          <RoomCopyText name="noArtefactYet" className="text-xs" />
        </p>
      ) : (
        <ul className="mt-1 space-y-0.5" data-testid="evidence-artefacts">
          {view.artefacts.map((artefact) => (
            <li key={artefact.path} className="max-w-sm text-xs text-slate-400">
              <span className="text-slate-400">{artefact.kind}</span> — {artefact.path}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
