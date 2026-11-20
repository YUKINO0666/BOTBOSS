'use client'

import { CommandArea, type CommandHandlers } from '@/app/_components/command-area'
import { EvidencePanel } from '@/app/_components/evidence-panel'
import { SquadPanel } from '@/app/_components/squad-panel'
import { buildCommandConfirmation, type BuyFacts } from '@/domain/arena/command-confirm'
import type { CommandFacts } from '@/domain/arena/commands'
import type { EvidencePhase, InspectedAction, LiveProgress } from '@/domain/arena/evidence-view'
import type { SquadInput } from '@/domain/arena/squad-state'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'

/**
 * The hunt's three regions: the squad, the commands and the evidence.
 *
 * The mission door has the same three, and they are **the same components** —
 * so a card cannot say one thing on the mission door and another on the hunt,
 * and the wording of a command is written once.
 *
 * What differs is the **facts** each region is given, and the campaign's facts
 * are the hunt's own: the market instead of the planner, the pool instead of
 * a run's budget, and the cards instead of the mission's findings.
 *
 * ## Nothing here invents anything
 *
 * The squad's words are computed by `buildSquadState`; the commands are decided
 * by `buildCommands`; the evidence panel is built by `buildEvidenceView`. All
 * three are pure, so what the hunt shows is testable without a browser — and a
 * panel that said *"working"* when nothing was happening would be a lie.
 */

/** The squad, as the hunt stands right now. */
export function CampaignSquad({ input }: { input: SquadInput }) {
  return <SquadPanel input={input} />
}

/**
 * The command area.
 *
 * ## The hunt's area asks before it spends (M10-T3)
 *
 * The hunt's *"Investigate this element"* buys a probe from the market, so
 * this area hands the command area the market's own facts about the probe
 * the player chose — its name and its price — and the **domain** decides
 * whether the command asks at all (`buildCommandConfirmation`).
 *
 * **The price is optional, and the panel is not.** A hunt that could not
 * say what the probe costs gets a panel with no price in it, and the buy
 * still waits for the answer: a buy that went through because the price was
 * missing would be a buy behind the player's back.
 */
export function CampaignCommands({
  facts,
  handlers,
  buy,
}: {
  facts: CommandFacts
  handlers: CommandHandlers
  /** The chosen probe's own facts, when the screen could say them. */
  buy?: BuyFacts
}) {
  return (
    <CommandArea
      mode="campaign"
      facts={facts}
      handlers={handlers}
      confirmFor={(command) => buildCommandConfirmation(command, buy)}
    />
  )
}

/**
 * The evidence panel.
 *
 * While a wave is going the panel polls the arena for what the run is
 * publishing; when the wave is over the panel is built from the run's own
 * summary — the same actions, counted the same way, so the two cannot show
 * different histories.
 */
export function CampaignEvidence({
  phase,
  plan,
  live,
  run,
  inspected,
}: {
  phase: EvidencePhase
  plan?: PreparedPlan
  live?: LiveProgress
  run?: RunSummary
  inspected?: InspectedAction
}) {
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
        phase={phase}
        {...(plan === undefined ? {} : { plan })}
        {...(live === undefined ? {} : { live })}
        {...(run === undefined ? {} : { run })}
      />
    </div>
  )
}
