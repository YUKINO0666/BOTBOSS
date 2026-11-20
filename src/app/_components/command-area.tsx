'use client'

import { useState } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { CommandConfirm } from '@/app/_components/command-confirm'
import {
  buildCommands,
  type CommandFacts,
  type CommandMode,
  type CommandWorkflow,
  type PlayerCommand,
} from '@/domain/arena/commands'
import {
  needsConfirmation,
  type CommandConfirmation,
} from '@/domain/arena/command-confirm'

/**
 * The player's command area (spec §5 E, M4-T2).
 *
 * The spec is blunt about this region: *"every option must trigger a real
 * supported workflow or clearly explain why it is unavailable."* So:
 *
 * - A command that can be used is a **button**, and pressing it calls the
 *   workflow it names.
 * - A command that cannot be used is **disabled**, and the reason it cannot is
 *   **written out** — in English and in Thai. *"Unavailable"* is not a reason;
 *   *"no run has finished yet, so there is no previous action to look at"* is.
 *
 * ## A command that spends asks first (M10-T3)
 *
 * One of the six **spends the pool** — the hunt's *"Investigate this
 * element"* buys a probe from the market. Pressing it used to start the buy
 * straight away, so the player never saw what they were about to get.
 *
 * So a command that spends asks first, and the panel that asks is the
 * **domain's** (`buildCommandConfirmation`) — the rule about *which* commands
 * ask lives in `src/domain/arena/command-confirm.ts`, because a rule written
 * into a JSX file is a rule nobody can prove (rule 9).
 *
 * **This is a confirmation of the command, not of the plan.** The plan still
 * goes through the gate it has always gone through — a person sees it and
 * approves it before anything runs (D-035). The screen that mounts this area
 * supplies the facts the panel shows through `confirmFor`; without it the
 * area behaves exactly as it did before, and the coordinator mounts it where
 * a buy can happen.
 *
 * ## The workflow is a type, not a name
 *
 * `handlers` is a record keyed by `CommandWorkflow`, so a command that names a
 * workflow the page does not have is a **compile error**, not a button that
 * does nothing. That is the whole point: there is no default and no fallback.
 */

/** What each workflow does, on this screen. */
export type CommandHandlers = {
  /** Ask the planner for a plan. */
  'prepare-plan': () => void
  /** Buy a probe from the market. */
  'buy-probe': () => void
  /** Ask the Explorer and the Chaos Tester what to try next. */
  'ask-suggestions': () => void
  /** Show the last action the browser took. */
  'inspect-previous': () => void
  /** Prove a suspected bug again. */
  'verify-suspected': () => void
  /** Throw the plan on the table away. */
  'skip-lead': () => void
  /** Open the report. */
  'open-report': () => void
}

/** The command area. */
export function CommandArea({
  mode,
  facts,
  handlers,
  confirmFor,
}: {
  mode: CommandMode
  facts: CommandFacts
  handlers: CommandHandlers
  /**
   * What a command would ask, when it asks (M10-T3).
   *
   * **Absent means the area asks nothing** — the mission door's screen has no
   * buy in it, so it keeps the behaviour it has always had. The hunt's screen
   * supplies it, and the domain decides whether the command needs one at all.
   */
  confirmFor?: (command: PlayerCommand) => CommandConfirmation | undefined
}) {
  const commands = buildCommands(mode, facts)
  /** The command waiting for an answer, when one is. */
  const [pending, setPending] = useState<PlayerCommand | undefined>(undefined)

  /** The confirmation the domain says this command needs. */
  const confirmation = pending === undefined ? undefined : confirmFor?.(pending)

  return (
    <>
      <ul className="mt-3 space-y-2" data-testid="command-list">
        {commands.map((command) => (
          <li key={command.id}>
            <button
              type="button"
              disabled={!command.available}
              onClick={() => {
                if (!command.available) return
                // **A command that spends asks first** (M10-T3). The rule is
                // the domain's — this file only obeys it.
                if (confirmFor !== undefined && needsConfirmation(command)) {
                  setPending(command)
                  return
                }
                handlers[command.workflow]()
              }}
              className={
                command.available
                  ? 'arena-action w-full rounded-lg border border-arena-accent px-3 py-2 text-left text-sm text-arena-accent'
                  : 'w-full cursor-not-allowed rounded-lg border border-arena-border px-3 py-2 text-left max-w-md text-sm text-slate-400'
              }
              data-testid={`command-${command.id}`}
              data-available={command.available ? 'yes' : 'no'}
              data-workflow={command.workflow}
            >
              {/* The command's name in **both** languages (GAME.md §8 item D).
                The Thai used to be written down in `commands.ts` and never
                drawn, so a Thai player saw six English names and six Thai
                explanations — and the name is the part that has to be
                understood before the explanation is of any use. */}
              <Bilingual en={command.labelEn} th={command.labelTh} />
              <Bilingual
                en={command.available ? command.saysEn : command.reasonEn}
                th={command.available ? command.saysTh : command.reasonTh}
                className="max-w-sm text-xs text-slate-400"
                wrapClassName="mt-1"
              />
            </button>
          </li>
        ))}
      </ul>
      {pending === undefined || confirmation === undefined ? null : (
        <CommandConfirm
          confirmation={confirmation}
          onAccept={() => {
            handlers[pending.workflow]()
            setPending(undefined)
          }}
          onCancel={() => {
            setPending(undefined)
          }}
        />
      )}
    </>
  )
}

/** Every workflow, for the compiler to check against the commands. */
export const COMMAND_WORKFLOWS: readonly CommandWorkflow[] = [
  'prepare-plan',
  'buy-probe',
  'ask-suggestions',
  'inspect-previous',
  'verify-suspected',
  'skip-lead',
  'open-report',
]
