'use client'

import { useRouter } from 'next/navigation'
import { useCallback } from 'react'

import { CommandArea, type CommandHandlers } from '@/app/_components/command-area'
import { EvidencePanel } from '@/app/_components/evidence-panel'
import { SquadPanel } from '@/app/_components/squad-panel'
import type { CommandFacts } from '@/domain/arena/commands'
import type { EvidencePhase } from '@/domain/arena/evidence-view'
import { agentNameOf, type AgentRole } from '@/domain/arena/agent-role'
import type { AgentFacts, SquadInput } from '@/domain/arena/squad-state'
import { SQUAD_AGENT_ORDER } from '@/domain/arena/squad-state'
import { useRun, lastOf, type RunPhase } from './run-context'
import { RunSummaryView } from './run-panel'

/**
 * The three regions that show the run as it happens.
 *
 * They read one state — the run context — so they cannot disagree: a squad
 * that says *"the plan is running"* above a command area that says *"nothing
 * has run yet"* would be one of them lying, and the reader could not tell
 * which.
 *
 * ## What each region is for
 *
 * - **The squad** (spec §5 C): four role cards with live state (M4-T1).
 * - **The commands** (spec §5 E): six commands, each wired to a real
 *   workflow or saying why it is unavailable (M4-T2).
 * - **The evidence** (spec §5 D): the current action, the screenshot, the
 *   history, the errors, the expectations against the actuals (M4-T3).
 */

/** The squad, as the run stands right now. */
export function SquadRegion() {
  const { phase, suggestions } = useRun()

  const counts = suggestionCounts(suggestions)
  const team = teamFacts(phase)

  // The team's **latest** run carries the top-level facts: the reader is
  // looking at the run that just finished, and the cards below carry each
  // agent's own.
  const latest = team[team.length - 1]

  const input: SquadInput = {
    phase: phaseOf(phase),
    ...(planOf(phase) === undefined ? {} : { planSteps: planOf(phase) }),
    ...(latest === undefined ? {} : { actionsUsed: latest.actionsUsed ?? 0 }),
    ...(latest === undefined
      ? {}
      : { checks: (latest.checks ?? []).map((check) => ({ verdict: check.verdict })) }),
    ...(latest?.classification === undefined ? {} : { classification: latest.classification }),
    ...(phase.kind === 'failed' ? { failureReason: phase.reason } : {}),
    ...(counts === undefined ? {} : { suggestions: counts }),
    ...(team.length === 0 ? {} : { agents: team }),
  }

  return <SquadPanel input={input} />
}

/**
 * The team's agents, and what each one did.
 *
 * Each agent's facts are **its own** — the Explorer's card says what the
 * Explorer did and the Chaos Tester's card says what the Chaos Tester did,
 * because they are two runs with two browsers and two sets of evidence
 * (D-061). An agent that ran twice keeps **both** runs' numbers, and says how
 * many runs it made; a card that showed only the last one would let the
 * reader think one run had done it all.
 */
function teamFacts(phase: RunPhase): AgentFacts[] {
  if (phase.kind !== 'done' && phase.kind !== 'running') return []

  const byRole = new Map<AgentRole, AgentFacts>()

  for (const member of phase.team) {
    const previous = byRole.get(member.agent)
    byRole.set(member.agent, {
      role: member.agent,
      phase: 'done',
      runs: (previous?.runs ?? 0) + 1,
      actionsUsed: (previous?.actionsUsed ?? 0) + member.run.actionsUsed,
      checks: [
        ...(previous?.checks ?? []),
        ...member.run.checks.map((check) => ({ verdict: check.verdict })),
      ],
      ...(member.run.classification === undefined
        ? {}
        : { classification: member.run.classification }),
    })
  }

  // The agent working right now. Its run is not finished, so it is not on the
  // card as done.
  if (phase.kind === 'running') {
    const working = byRole.get(phase.agent)
    byRole.set(phase.agent, { ...(working ?? { role: phase.agent }), phase: 'running' })
  }

  return SQUAD_AGENT_ORDER.flatMap((role) => {
    const fact = byRole.get(role)
    return fact === undefined ? [] : [fact]
  })
}

/**
 * The command area.
 *
 * Every handler does something real. Two of them — buying a probe and proving
 * a suspicion — belong to the **hunt**, so on this screen they take the
 * player there; a mission is the arena door, and the market is on the other
 * side of it.
 */
export function CommandRegion() {
  const router = useRouter()
  const { phase, prepare, reset, askForSuggestions, inspectPrevious } = useRun()

  // The **latest** run of the team: the one the reader is looking at.
  const latest = phase.kind === 'done' ? lastOf(phase.team)?.run : undefined

  const facts: CommandFacts = {
    running: phase.kind === 'running' || phase.kind === 'preparing',
    prepared: phase.kind === 'prepared',
    hasRun: phase.kind === 'done',
    // A mission raises no cards: a card is a failed check that a player may
    // prove again, and that is the hunt's business.
    hasCard: false,
    canAskSuggestions: phase.kind === 'done',
    canInvestigate: true,
    huntComplete: false,
    actionsLeft: latest === undefined ? 30 : Math.max(0, latest.maxActions - latest.actionsUsed),
    reportReady: phase.kind === 'done',
  }

  const onPrepare = useCallback(() => {
    void prepare()
  }, [prepare])

  const onBuyProbe = useCallback(() => {
    router.push('/campaign')
  }, [router])

  const onAskSuggestions = useCallback(() => {
    void askForSuggestions()
  }, [askForSuggestions])

  const onInspectPrevious = useCallback(() => {
    inspectPrevious()
  }, [inspectPrevious])

  const onVerifySuspected = useCallback(() => {
    router.push('/campaign')
  }, [router])

  const onSkipLead = useCallback(() => {
    reset()
  }, [reset])

  const onOpenReport = useCallback(() => {
    if (phase.kind !== 'done') return
    const latest = lastOf(phase.team)
    if (latest === undefined) return
    router.push(`/runs/${latest.run.runId}`)
  }, [phase, router])

  const handlers: CommandHandlers = {
    'prepare-plan': onPrepare,
    'buy-probe': onBuyProbe,
    'ask-suggestions': onAskSuggestions,
    'inspect-previous': onInspectPrevious,
    'verify-suspected': onVerifySuspected,
    'skip-lead': onSkipLead,
    'open-report': onOpenReport,
  }

  return <CommandArea mode="mission" facts={facts} handlers={handlers} />
}

/**
 * The evidence panel.
 *
 * While the run is going the panel shows what the run is publishing; when the
 * run is over the panel is built from the run's own summary — the same
 * actions, counted the same way, so the two cannot show different histories.
 *
 * The publication comes from the run's own context, which is the **one** place
 * the arena watches the run: the status strip's fuel gauge and this panel
 * read the same numbers, so the bar under the budget and the history under
 * the picture cannot be two different runs.
 */
export function EvidenceRegion() {
  const { phase, inspected, live } = useRun()
  const running = phase.kind === 'running'

  const plan =
    phase.kind === 'prepared' || phase.kind === 'running' || phase.kind === 'done'
      ? phase.prepared
      : undefined
  // The panel shows the **latest** run — the one that just finished. Each
  // run of the team also has its own summary below, so the first one is
  // never lost (M7).
  const run = phase.kind === 'done' ? lastOf(phase.team)?.run : undefined

  const evidencePhase: EvidencePhase =
    phase.kind === 'running'
      ? 'running'
      : phase.kind === 'done'
        ? 'done'
        : phase.kind === 'prepared'
          ? 'prepared'
          : phase.kind === 'preparing'
            ? 'preparing'
            : 'idle'

  return (
    <div>
      {inspected === undefined ? null : (
        <div
          className="mb-3 rounded-lg border border-arena-accent/50 bg-arena-accent/5 p-3"
          data-testid="inspected-action"
        >
          <p className="text-xs font-semibold text-arena-accent">The last action</p>
          <p className="mt-1 max-w-sm text-xs text-slate-300">
            <span className="text-slate-400">#{inspected.index}</span>{' '}
            <code>{inspected.action}</code>
            {inspected.target ? <span className="text-slate-400"> {inspected.target}</span> : null}{' '}
            <span className="text-slate-400">({inspected.status})</span>
          </p>
          {inspected.reason ? (
            <p className="mt-1 max-w-sm text-xs text-slate-400">— {inspected.reason}</p>
          ) : null}
        </div>
      )}

      <EvidencePanel
        phase={evidencePhase}
        {...(plan === undefined ? {} : { plan })}
        {...(live === undefined ? {} : { live })}
        {...(run === undefined ? {} : { run })}
      />

      {phase.kind === 'done' ? (
        <div className="mt-3 space-y-3" data-testid="run-evidence">
          {/* Every run of the team, in the order they happened — the second
              agent's run never replaces the first one's (M7).

              The heading names the **agent** that made the run, because a
              team is two agents and a card that did not say which one would
              leave the reader guessing. The follow-up keeps the words it has
              always had — *"the follow-up run"* — so a reader who learned
              them before the team arrived still recognises them. */}
          {phase.team.map((member, index) => (
            <RunSummaryView
              key={member.run.runId}
              run={member.run}
              heading={
                index === 0
                  ? `The ${agentNameOf(member.agent)}’s run`
                  : `The follow-up run — the ${agentNameOf(member.agent)}`
              }
              linkTestId={index === 0 ? 'run-report-link' : 'follow-up-report-link'}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** Where the run is, in the squad's vocabulary. */
function phaseOf(phase: RunPhase): SquadInput['phase'] {
  switch (phase.kind) {
    case 'idle':
      return 'idle'
    case 'preparing':
      return 'preparing'
    case 'prepared':
      return 'prepared'
    case 'running':
      return 'running'
    case 'done':
      return 'done'
    case 'failed':
      return 'failed'
  }
}

/** How many steps the plan has, when there is a plan. */
function planOf(phase: RunPhase): number | undefined {
  if (phase.kind === 'idle' || phase.kind === 'preparing') return undefined
  if (phase.kind === 'failed') return phase.prepared?.steps.length
  return phase.prepared.steps.length
}

/** How many suggestions each of the two offered. */
function suggestionCounts(
  suggestions: ReturnType<typeof useRun>['suggestions'],
): { explorer: number; chaos: number } | undefined {
  if (suggestions.kind !== 'asked') return undefined

  let explorer = 0
  let chaos = 0
  for (const suggestion of suggestions.suggestions) {
    if (suggestion.origin === 'explorer') explorer += 1
    else chaos += 1
  }
  return { explorer, chaos }
}
