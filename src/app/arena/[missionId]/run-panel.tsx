'use client'

import Link from 'next/link'
import { useState } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { FuelGauge } from '@/app/_components/fuel-gauge'
import { PlayerNamePrompt } from '@/app/_components/player-name-prompt'
import { ResultVerdictChip } from '@/app/_components/result-verdict-chip'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { usePlayerName } from '@/app/_components/player-name-store'
import type { PreparedSuggestion } from '@/domain/exploration/suggestion-view'
import type { LiveProgress } from '@/domain/arena/evidence-view'
import { approvePlayerName, DEFAULT_PLAYER_NAME } from '@/domain/arena/player-name'
import type { RoomCopyName } from '@/domain/arena/room-copy'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'
import { describeRetention } from '@/domain/runs/retention'
import { lastOf, useRun } from './run-context'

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

/**
 * A word of the strip — **either** a sentence of the room's own copy ✅ ✅
 * **or** the machine's own name ✅ ✅.
 *
 * **The two are kept apart** ✅ ✅ ⇒ ⇒ the room's words come from the copy ✅
 * ✅ ⇒ ⇒ and the **machine's** codes ✅ ✅ — a status like `completed` ✅ ✅ —
 * stay as they are ✅ ✅ ⇒ ⇒ ⇒ (D-171 ✅ ✅, D-177 ✅ ✅) ⇒ ⇒ ⇒ ⇒ and a code
 * this build does not know ✅ ✅ is shown **as it is** ✅ ✅ ⇒ ⇒ ⇒ ⇒ rather
 * than guessed at ✅ ✅ ⚠️ ✅.
 */
type StripWord =
  | {
      readonly kind: 'copy'
      readonly name: RoomCopyName
      readonly values?: Readonly<Record<string, string | number>>
    }
  | { readonly kind: 'raw'; readonly text: string }

/**
 * The room's own word for a **status code** ✅ ✅.
 *
 * **A map, not a sentence** ✅ ✅ ⇒ ⇒ and a code the map does not hold ✅ ✅
 * ⇒ ⇒ is drawn as the code itself ✅ ✅ ⇒ ⇒ ⇒ — the machine's own name ✅ ✅
 * ⇒ ⇒ ⇒ and never a guess ✅ ✅ ⚠️ ✅.
 */
const STATUS_WORDS: Readonly<Record<string, RoomCopyName>> = {
  planned: 'runStatusPlanned',
  running: 'runRunning',
  verifying: 'runStatusVerifying',
  reporting: 'runStatusReporting',
  completed: 'runStatusCompleted',
  failed: 'runStatusFailed',
  blocked: 'runStatusBlocked',
  inconclusive: 'runStatusInconclusive',
  infra_failure: 'runStatusInfraFailure',
  cancelled: 'runStatusCancelled',
}

/** The strip's own words ✅ ✅ — the room's copy, or the machine's code ✅ ✅. */
function RoomWord({ word }: { word: StripWord }) {
  if (word.kind === 'raw') return <>{word.text}</>
  return <RoomCopyText name={word.name} values={word.values} />
}

/**
 * The strip in the mission header.
 *
 * It used to say *"Awaiting runner"* and *"Not started"* — true when nothing
 * could start a run, and a lie the moment something could. Now it says where
 * the run is, and says *"Not started"* only while that is true.
 */
export function RunStatusStrip() {
  const { phase, live } = useRun()

  const status = statusOf(phase, live)
  const fuel = fuelOf(phase, live)

  return (
    <dl className="grid grid-cols-1 gap-4 text-center text-xs sm:grid-cols-3">
      <div>
        <dt className="text-arena-mute">
          <RoomCopyText name="runStageLabel" className="text-arena-mute" />
        </dt>
        <dd className="mt-1 font-semibold text-arena-warn" data-testid="run-stage">
          <RoomWord word={status.stage} />
        </dd>
      </div>
      <div>
        <dt className="text-arena-mute">
          <RoomCopyText name="runActionBudgetLabel" className="text-arena-mute" />
        </dt>
        {/* The number and the bar say the same thing: the budget that is left.
            A bar that shrinks and a number that counts up would be two
            readings of one thing, and only one of them would be true. */}
        <dd className="mt-1 font-mono tabular-nums font-semibold" data-testid="action-budget">
          <RoomWord word={status.budget} />
          {fuel === undefined ? null : (
            <div className="mt-2">
              <FuelGauge remaining={fuel.remaining} total={fuel.total} testId="run-fuel-bar" />
            </div>
          )}
        </dd>
      </div>
      <div>
        <dt className="text-arena-mute">
          <RoomCopyText name="runStatusLabel" className="text-arena-mute" />
        </dt>
        <dd
          className="mt-1 font-semibold text-arena-body"
          data-testid="run-status"
          data-region="run-status"
        >
          <RoomWord word={status.words} />
        </dd>
      </div>
    </dl>
  )
}

/**
 * The run's action budget, in numbers — the thing the gauge draws.
 *
 * While the run is going the numbers come from the run's own publication, and
 * when it is over they come from the run's summary. Before either there is
 * nothing to draw: the strip says "—" and the gauge says nothing, because a
 * full bar over a run that has not started would be a number nobody measured.
 */
function fuelOf(
  phase: ReturnType<typeof useRun>['phase'],
  live: LiveProgress | undefined,
): { remaining: number; total: number } | undefined {
  if (phase.kind === 'running') {
    if (live === undefined || live.maxActions === undefined) return undefined
    const total = live.maxActions
    if (total <= 0) return undefined
    return { total, remaining: Math.max(0, total - live.actions.length) }
  }

  if (phase.kind === 'done') {
    const latest = lastOf(phase.team)
    if (latest === undefined) return undefined
    const total = latest.run.maxActions
    if (total <= 0) return undefined
    return { total, remaining: Math.max(0, total - latest.run.actionsUsed) }
  }

  return undefined
}

/** Where the run is, in the three words the strip shows. */
function statusOf(
  phase: ReturnType<typeof useRun>['phase'],
  live: LiveProgress | undefined,
): {
  stage: StripWord
  budget: StripWord
  words: StripWord
} {
  switch (phase.kind) {
    case 'idle':
      return {
        stage: { kind: 'copy', name: 'runStageAwaitingPlan' },
        budget: { kind: 'raw', text: '—' },
        words: { kind: 'copy', name: 'runNotStarted' },
      }
    case 'preparing':
      return {
        stage: { kind: 'copy', name: 'runStagePlanning' },
        budget: { kind: 'raw', text: '—' },
        words: { kind: 'copy', name: 'runPreparingThePlan' },
      }
    case 'prepared':
      return {
        stage: { kind: 'copy', name: 'runStageAwaitingApproval' },
        budget: { kind: 'raw', text: '—' },
        words: { kind: 'copy', name: 'runPlanPreparedNotConfirmed' },
      }
    case 'running': {
      const fuel = fuelOf(phase, live)
      return {
        stage: { kind: 'copy', name: 'runRunning' },
        budget:
          fuel === undefined
            ? { kind: 'raw', text: '—' }
            : { kind: 'copy', name: 'runBudgetLeft', values: budgetValues(fuel) },
        words: { kind: 'copy', name: 'runRunningAgainstTheDemoStore' },
      }
    }
    case 'done': {
      // The **latest** run of the team: the one that just finished.
      const latest = lastOf(phase.team)
      if (latest === undefined) {
        return {
          stage: { kind: 'raw', text: '—' },
          budget: { kind: 'raw', text: '—' },
          words: { kind: 'raw', text: '—' },
        }
      }
      const code = latest.run.status
      return {
        // **The machine's own code** ✅ ✅ — the room does not translate it ✅ ✅.
        stage: { kind: 'raw', text: code },
        budget: budgetOf(latest.run),
        words: statusWordOf(code),
      }
    }
    case 'failed':
      return {
        stage: { kind: 'copy', name: 'runStageRefused' },
        budget: { kind: 'raw', text: '—' },
        words: { kind: 'copy', name: 'runDidNotHappen' },
      }
  }
}

/**
 * The room's word for a **status code** ✅ ✅ — or the code itself ✅ ✅.
 *
 * **A code the room does not know is shown as it is** ✅ ✅ ⇒ ⇒ and never
 * guessed at ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the code is the **machine's** own name ✅ ✅
 * ⇒ ⇒ ⇒ (D-171 ✅ ✅).
 */
function statusWordOf(code: string): StripWord {
  const name = STATUS_WORDS[code]
  return name === undefined ? { kind: 'raw', text: code } : { kind: 'copy', name }
}

/**
 * What is left of the run's budget, out of what it was allowed.
 *
 * The number is the **remaining** budget, because that is what the gauge
 * under it draws.
 */
function budgetOf(run: RunSummary): StripWord {
  if (run.maxActions <= 0) {
    return { kind: 'copy', name: 'runActionsUsed', values: { count: run.actionsUsed } }
  }
  return {
    kind: 'copy',
    name: 'runBudgetLeft',
    values: {
      remaining: Math.max(0, run.maxActions - run.actionsUsed),
      total: run.maxActions,
    },
  }
}

/** The budget's two numbers ✅ ✅ — the gauge's own numbers ✅ ✅. */
function budgetValues(fuel: { remaining: number; total: number }): {
  remaining: number
  total: number
} {
  return { remaining: fuel.remaining, total: fuel.total }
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
  /**
   * The name the browser remembers (GAME.md §8 item H).
   *
   * **It is a prefill, never an approval.** The box below is the person's
   * own: what they type wins over what the browser remembers, and the server
   * is told what is in the box — the browser's copy is for display
   * (D-035, D-044).
   */
  const { name: remembered, remember } = usePlayerName()
  const [typed, setTyped] = useState<string | undefined>(undefined)
  const [invalid, setInvalid] = useState(false)

  // **The box holds what the person typed**, or what the browser remembers
  // while they have typed nothing, or the default while there is neither.
  // An empty box is a value of its own — a person who clears it meant to.
  const name = typed ?? remembered ?? DEFAULT_PLAYER_NAME

  if (phase.kind === 'failed') {
    return (
      <div className="mt-3 space-y-3" data-testid="run-controls">
        <p
          className="text-xs text-arena-warn"
          data-testid="run-error"
          data-region="run-error"
        >
          <Bilingual en={phase.reason.en} th={phase.reason.th} />
        </p>
        <button
          type="button"
          onClick={() => void prepare()}
          className="arena-cta px-3 py-2 text-sm"
          data-testid="run-prepare"
          data-region="run-prepare"
        >
          <RoomCopyText name="runTryAgain" />
        </button>
      </div>
    )
  }

  if (phase.kind === 'prepared') {
    return (
      <div className="mt-3 space-y-3" data-testid="run-controls">
        <PlanView prepared={phase.prepared} />

        <PlayerNamePrompt remembered={remembered} invalid={invalid} />

        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 max-w-sm text-xs text-arena-mute">
            <RoomCopyText name="runConfirmedBy" />
            <input
              type="text"
              value={name}
              onChange={(event) => setTyped(event.target.value)}
              className="mt-1 w-full rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-arena-strong"
              data-testid="run-confirm-name"
              aria-label="Who confirms the plan"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              // **The box decides** (GAME.md §8 item H). The remembered name
              // is a prefill and never stands in for what the person has
              // here — and an empty box is refused rather than filled from
              // the browser.
              const approved = approvePlayerName({ field: name, remembered })
              if (!approved.usable) {
                setInvalid(true)
                return
              }
              setInvalid(false)
              remember(approved.sent)
              void confirm(phase.prepared, approved.sent)
            }}
            className="arena-cta px-3 py-2 text-sm"
            data-testid="run-confirm"
          >
            <RoomCopyText name="runConfirmPlan" />
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-arena-border px-3 py-2 max-w-md text-sm text-arena-mute"
            data-testid="run-discard"
          >
            <RoomCopyText name="runDiscardPlan" />
          </button>
        </div>

        <RoomCopyText name="runPlanHasNotRunYet" className="max-w-sm text-xs text-arena-mute" />
      </div>
    )
  }

  if (phase.kind === 'running') {
    // Which agent is working — the team runs one after the other, and the
    // card says who is in the shop right now (D-061).
    return (
      <div className="mt-3 space-y-2" data-testid="run-controls">
        <p className="text-sm font-semibold text-arena-ink" data-testid="run-running">
          <RoomCopyText
            name={phase.agent === 'explorer' ? 'runExplorerIsRunning' : 'runChaosIsRunning'}
          />
        </p>
        <p className="max-w-sm text-xs text-arena-mute">
          <RoomCopyText name="runRealBrowserOpen" values={{ origin: phase.prepared.origin }} />
        </p>
      </div>
    )
  }

  if (phase.kind === 'done') {
    const latest = lastOf(phase.team)
    return (
      <div className="mt-3 space-y-3" data-testid="run-controls">
        <p
          className="text-sm font-semibold"
          data-testid="run-done"
          data-region="run-done"
        >
          <RoomCopyText name="runFinished" values={{ status: latest?.run.status ?? '—' }} />
        </p>
        <p className="max-w-sm text-xs text-arena-mute">{latest?.run.summary ?? ''}</p>
        <Suggestions name={name} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void prepare()}
            className="arena-cta px-3 py-2 text-sm"
            data-testid="run-prepare"
            data-region="run-prepare"
          >
            <RoomCopyText name="runPrepareAnother" />
          </button>
        </div>
        <RoomCopyText name="runIsFinished" className="max-w-sm text-xs text-arena-mute" />
      </div>
    )
  }

  return (
    <div className="mt-3 space-y-2" data-testid="run-controls">
      <button
        type="button"
        disabled={phase.kind === 'preparing'}
        onClick={() => void prepare()}
        className="arena-cta px-3 py-2 text-sm disabled:opacity-50"
        data-testid="run-prepare"
        data-region="run-prepare"
      >
        <RoomCopyText
          name={phase.kind === 'preparing' ? 'preparingThePlanButton' : 'prepareTheRun'}
          className="text-sm font-semibold text-arena-on-primary"
        />
      </button>
      <RoomCopyText
        name="thePlannerWritesThePlan"
        className="max-w-sm text-xs text-arena-mute"
      />
    </div>
  )
}

/**
 * The plan, as the person approving it sees it.
 *
 * The text a plan types is not here, and the note says so — the text a plan
 * types into a login form is a password, and this travels to the browser
 * (D-036).
 *
 * **Exported so a test can render it** — the same reason the report's item
 * panel is exported (`src/app/_components/run-item.tsx`). A line on a screen
 * that no test can see is a line no test can fail, and the item the run
 * carries is the one thing a person must be shown before they approve it
 * (M9-T14, D-073 §3, D-100).
 */
export function PlanView({ prepared }: { prepared: PreparedPlan }) {
  return (
    <div
      className="rounded-lg border border-arena-border p-3"
      data-testid="run-plan"
      data-region="run-plan"
    >
      <p className="text-xs font-semibold text-arena-strong">
        <RoomCopyText
          name="runPlanFor"
          values={{
            mission: prepared.missionId,
            mode: prepared.plannerMode,
            origin: prepared.origin,
          }}
        />
      </p>
      <p className="mt-1 max-w-sm text-xs text-arena-mute">
        {prepared.readOnly ? (
          <RoomCopyText name="runPlanOnlyLooks" />
        ) : (
          <RoomCopyText
            name="runPlanMayChange"
            values={{ write: prepared.risk.write, read: prepared.risk.read }}
          />
        )}
      </p>

      {/* **The item the run carries** (M9-T14, D-073 §3). It is shown here
          because the person approves the run **with** it — and it is inside
          the plan's digest, so what is shown is what the approval covers.
          The boundary is shown with it: an item says what it does *not* do,
          and a reader who sees only the gift would not know the line. */}
      {prepared.item ? (
        <div className="mt-2 max-w-sm" data-testid="run-plan-item">
          <p className="text-xs font-semibold text-arena-body">
            <RoomCopyText name="runThisRunCarries" values={{ item: prepared.item.name }} />
          </p>
          <p className="text-xs text-arena-mute">
            <RoomCopyText name="runItGives" values={{ gives: prepared.item.gives }} />
          </p>
          <p className="text-xs text-arena-mute">{prepared.item.boundary}</p>
        </div>
      ) : null}

      <ol className="mt-2 space-y-1" data-testid="run-plan-steps">
        {prepared.steps.map((step) => (
          <li key={step.index} className="max-w-sm text-xs text-arena-body">
            <span className="text-arena-mute">{step.index}.</span>{' '}
            {/* **The action kind in the reader's language** ✅ ✅ — the
                room's own word ✅ ✅ ⇒ and the **target's** own words ✅ ✅
                (the selector ✅ ✅) stay as they are ✅ ✅ ✅ ✅. */}
            <code>
              <Bilingual en={step.action} th={step.actionTh ?? step.action} />
            </code>
            {step.target ? (
              <>
                {' '}
                <span className="text-arena-mute">{step.target}</span>
              </>
            ) : null}
            <span className="ml-1 text-arena-mute">({step.risk})</span>
            {step.why ? (
              <span className="block text-arena-mute">
                — <Bilingual en={step.why} th={step.whyTh ?? step.why} />
              </span>
            ) : null}
            {step.note ? <span className="block text-arena-mute">{step.note}</span> : null}
          </li>
        ))}
      </ol>

      <p className="mt-2 text-xs font-semibold text-arena-body">
        <RoomCopyText name="runWhatItExpects" />
      </p>
      {prepared.checks.length === 0 ? (
        // **A plan that expects nothing says so** ✅ ✅ — an empty list under a
        // heading that promises findings reads as a plan that lost them ✅ ⚠️
        // ✅, and this one never had any ✅ ✅ (a peek claims nothing ✅ ✅ —
        // D-125 ✅ ✅).
        <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="run-plan-checks-none">
          <RoomCopyText name="runClaimsNothing" />
        </p>
      ) : (
        <ul className="mt-1 space-y-1" data-testid="run-plan-checks">
          {prepared.checks.map((check) => (
            <li key={check.index} className="max-w-sm text-xs text-arena-body">
              <span className="text-arena-mute">{check.index}.</span> {check.says}{' '}
              <span className="text-arena-mute">({check.strength})</span>
              {check.step !== undefined ? (
                <span className="text-arena-mute">
                  {' — '}
                  <RoomCopyText name="runCheckStep" values={{ n: check.step }} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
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
        <p className="text-xs font-semibold text-arena-strong">
          <RoomCopyText name="suggestWhatNext" />
        </p>
        <RoomCopyText
          name="suggestTheTeamMaySuggest"
          className="mt-1 max-w-sm text-xs text-arena-mute"
        />
        <button
          type="button"
          onClick={() => void askForSuggestions()}
          className="arena-secondary mt-2 px-3 py-2 text-sm"
          data-testid="suggest-ask"
        >
          <RoomCopyText name="suggestAskTheTeam" />
        </button>
      </div>
    )
  }

  if (suggestions.kind === 'asking') {
    return (
      <div className="rounded-lg border border-arena-border p-3" data-testid="run-suggestions">
        <p className="text-sm font-semibold text-arena-ink" data-testid="suggest-asking">
          <RoomCopyText name="suggestAsking" />
        </p>
      </div>
    )
  }

  if (suggestions.kind === 'failed') {
    return (
      <div className="rounded-lg border border-arena-border p-3" data-testid="run-suggestions">
        <p className="text-xs text-arena-warn" data-testid="suggest-error">
          <Bilingual en={suggestions.reason.en} th={suggestions.reason.th} />
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2" data-testid="run-suggestions">
      <p className="text-xs font-semibold text-arena-strong">
        <RoomCopyText
          name="suggestWhatNextCount"
          values={{ mode: suggestions.mode, remaining: suggestions.remainingActions }}
        />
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
        <p className="max-w-sm text-xs text-arena-mute" data-testid="suggest-empty">
          <RoomCopyText name="suggestNothingSuggested" />
        </p>
      ) : null}

      {suggestions.refused.length > 0 ? (
        <div className="rounded-lg border border-arena-border p-3" data-testid="suggest-refused">
          <p className="text-xs font-semibold text-arena-body">
            <RoomCopyText name="suggestRefusedWhy" />
          </p>
          <ul className="mt-1 space-y-1">
            {suggestions.refused.map((refused, index) => (
              <li key={index} className="max-w-sm text-xs text-arena-mute">
                <span className="text-arena-body">{refused.title}</span> — {refused.reason}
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
      <p className="text-xs font-semibold text-arena-strong">{suggestion.title}</p>
      <p className="mt-1 max-w-sm text-xs text-arena-mute">
        {suggestion.origin} ·{' '}
        <RoomCopyText name="runActionsUsed" values={{ count: suggestion.actions }} /> ·{' '}
        {suggestion.mode} ·{' '}
        <RoomCopyText name={suggestion.readOnly ? 'suggestionOnlyLooks' : 'suggestionMayChange'} />
      </p>
      <p className="mt-1 max-w-sm text-xs text-arena-mute">— {suggestion.why}</p>

      {suggestion.needs.length > 0 ? (
        <p className="mt-1 text-xs text-arena-warn" data-testid="suggestion-needs">
          <RoomCopyText
            name="suggestNeedsApproval"
            values={{ needs: suggestion.needs.join('; ') }}
          />
        </p>
      ) : null}

      <ol className="mt-2 space-y-1" data-testid="suggestion-steps">
        {suggestion.steps.map((step) => (
          <li key={step.index} className="max-w-sm text-xs text-arena-body">
            <span className="text-arena-mute">{step.index}.</span>{' '}
            {/* **The action kind in the reader's language** ✅ ✅ — the
                room's own word ✅ ✅ ⇒ and the **target's** own words ✅ ✅
                (the selector ✅ ✅) stay as they are ✅ ✅ ✅ ✅. */}
            <code>
              <Bilingual en={step.action} th={step.actionTh ?? step.action} />
            </code>
            {step.target ? <span className="text-arena-mute"> {step.target}</span> : null}
            <span className="ml-1 text-arena-mute">({step.risk})</span>
            {step.why ? (
              <span className="block text-arena-mute">
                — <Bilingual en={step.why} th={step.whyTh ?? step.why} />
              </span>
            ) : null}
            {step.note ? <span className="block text-arena-mute">{step.note}</span> : null}
          </li>
        ))}
      </ol>

      <p className="mt-2 text-xs font-semibold text-arena-body">
        <RoomCopyText name="runWhatItExpects" />
      </p>
      <ul className="mt-1 space-y-1" data-testid="suggestion-checks">
        {suggestion.checks.map((check) => (
          <li key={check.index} className="max-w-sm text-xs text-arena-body">
            <span className="text-arena-mute">{check.index}.</span> {check.says}{' '}
            <span className="text-arena-mute">({check.strength})</span>
            {check.step !== undefined ? (
              <span className="text-arena-mute">
                {' — '}
                <RoomCopyText name="runCheckStep" values={{ n: check.step }} />
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {explicit ? (
        <label className="mt-2 block max-w-sm text-xs text-arena-mute">
          <RoomCopyText name="suggestWhyDoYouWantThis" />
          <input
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="mt-1 w-full rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-arena-strong"
            data-testid="suggestion-reason"
            aria-label="Why you want this suggestion"
          />
        </label>
      ) : null}

      <button
        type="button"
        onClick={() => void onConfirm(suggestion, name, reason)}
        className="arena-secondary mt-2 px-3 py-2 text-sm"
        data-testid="suggestion-confirm"
      >
        <RoomCopyText name="suggestApproveAndRun" />
      </button>
    </div>
  )
}

/**
 * One run's evidence.
 *
 * The same lines for the run and for the follow-up run, so the two cannot be
 * shown differently: a follow-up run is a run, and its evidence is its own.
 */
export function RunSummaryView({
  run,
  heading,
  linkTestId,
}: {
  run: RunSummary
  heading: string
  linkTestId: string
}) {
  // **The bound on what the arena keeps** (D-143) — asked of the domain once
  // ✅ ✅, so the screen and the words cannot disagree ✅ ✅.
  const retention = run.retention === undefined ? undefined : describeRetention(run.retention)

  return (
    <div className="space-y-3" data-testid="run-summary-view">
      <p className="text-xs font-semibold text-arena-mute">{heading}</p>
      <p className="text-xs">
        <Link
          href={`/runs/${run.runId}`}
          className="text-arena-ink hover:underline"
          data-testid={linkTestId}
        >
          <RoomCopyText name="runReadTheReport" />
        </Link>
      </p>
      {run.persisted !== undefined && !run.persisted.saved ? (
        <p className="text-xs text-arena-warn" data-testid="run-not-persisted">
          {run.persisted.reason === undefined ? (
            <RoomCopyText name="runNotPersistedNoReason" />
          ) : (
            <RoomCopyText name="runNotPersisted" values={{ reason: run.persisted.reason }} />
          )}
        </p>
      ) : null}
      {/* **The bound on what the arena keeps** (D-143) — drawn only when it
          has something to say, and the words are the domain's ✅ ✅: the
          screen writes none of its own ✅ ✅. */}
      {retention !== undefined ? (
        <p className="text-xs text-arena-mute" data-testid="run-retention">
          <Bilingual en={retention.en} th={retention.th} />
        </p>
      ) : null}
      {/* The run's own sentence about itself — prose, so it is regular (the
          Weight Rule): the labels around it are the ones that are semibold. */}
      <p className="text-sm" data-testid="run-summary">
        {run.summary}
      </p>

      {/*
        **The verdict** ✅ ✅ — the plain answer, in words ✅ ✅ ⇒ ⇒ looked up
        from the run's **own** outcome ✅ ✅ ⇒ ⇒ so this screen and the
        report cannot say two different things about the same run ✅ ✅ ⇒ ⇒
        (M14-T5 ✅ ✅ — PDS §5.3 ✅ ✅).
      */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <ResultVerdictChip outcome={run.classification ?? run.outcome} testId="run-verdict" />
      </div>

      {run.classification ? (
        <p className="mt-1 text-xs text-arena-mute" data-testid="run-classification">
          <RoomCopyText name="runClassification" />{' '}
          <span className="font-mono">{run.classification}</span>
        </p>
      ) : (
        <p className="max-w-sm text-xs text-arena-mute" data-testid="run-classification">
          <RoomCopyText name="runNoClassification" />
        </p>
      )}

      <div>
        <p className="text-xs font-semibold text-arena-body">
          <RoomCopyText name="runChecksHeading" />
        </p>
        <ul className="mt-1 space-y-1" data-testid="run-checks">
          {run.checks.map((check) => (
            <li key={check.index} className="max-w-sm text-xs text-arena-body">
              <span className="text-arena-mute">{check.index}.</span> {check.says} —{' '}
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
          {run.checks.length === 0 ? (
            <li className="max-w-sm text-xs text-arena-mute">
              <RoomCopyText name="runNoChecksDeclared" />
            </li>
          ) : null}
        </ul>
      </div>

      <div>
        <p className="text-xs font-semibold text-arena-body">
          <RoomCopyText name="runStepsHeading" />
        </p>
        <ol className="mt-1 space-y-1" data-testid="run-steps">
          {run.steps.map((step) => (
            <li key={step.index} className="max-w-sm text-xs text-arena-body">
              <span className="text-arena-mute">{step.index}.</span>{' '}
            {/* **The action kind in the reader's language** ✅ ✅ — the
                room's own word ✅ ✅ ⇒ and the **target's** own words ✅ ✅
                (the selector ✅ ✅) stay as they are ✅ ✅ ✅ ✅. */}
            <code>
              <Bilingual en={step.action} th={step.actionTh ?? step.action} />
            </code>
              {step.target ? <span className="text-arena-mute"> {step.target}</span> : null}{' '}
              <span className="text-arena-mute">({step.status})</span>
              {step.reason ? <span className="block text-arena-mute">— {step.reason}</span> : null}
              {step.text ? (
                <span className="block text-arena-mute">
                  — “{step.text}”{step.truncated ? ' (cut short)' : ''}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>

      <div className="max-w-sm text-xs text-arena-mute" data-testid="run-evidence-paths">
        <p>
          <RoomCopyText name="runActionsWritten" values={{ count: run.evidence.logged }} />
        </p>
        <p>
          <RoomCopyText name="runPlanRecord" />{' '}
          {run.evidence.plan.saved ? (
            (run.evidence.plan.path ?? <RoomCopyText name="runRecordWritten" />)
          ) : (
            (run.evidence.plan.reason ?? <RoomCopyText name="runRecordNotWritten" />)
          )}
        </p>
        <p>
          <RoomCopyText name="runVerdict" />{' '}
          {run.evidence.verification.saved ? (
            (run.evidence.verification.path ?? <RoomCopyText name="runRecordWritten" />)
          ) : (
            (run.evidence.verification.reason ?? <RoomCopyText name="runRecordNotWritten" />)
          )}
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
        <p>
          {scan.reason === undefined ? (
            <RoomCopyText name="scanCouldNotScanNoReason" />
          ) : (
            <RoomCopyText name="scanCouldNotScan" values={{ reason: scan.reason }} />
          )}
        </p>
      </div>
    )
  }

  if (scan.findings.length > 0) {
    return (
      <div className="text-xs text-arena-warn" data-testid="run-leak-scan">
        <p>
          <RoomCopyText name="scanFoundCredentials" values={{ count: scan.findings.length }} />
        </p>
        <ul className="mt-1 space-y-1">
          {scan.findings.map((finding) => (
            <li key={`${finding.place}-${finding.secret}`}>
              <RoomCopyText
                name="scanFinding"
                values={{
                  secret: finding.secret,
                  place: finding.place,
                  count: finding.occurrences,
                }}
              />
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="max-w-sm text-xs text-arena-mute" data-testid="run-leak-scan">
      <p>
        {scan.watched === 0 ? (
          <RoomCopyText name="scanNoCredential" />
        ) : (
          <RoomCopyText name="scanHoldsNone" values={{ count: scan.watched }} />
        )}
      </p>
    </div>
  )
}
