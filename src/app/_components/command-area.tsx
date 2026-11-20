'use client'

import { Bilingual } from '@/app/_components/bilingual'
import { buildCommands, type CommandFacts, type CommandMode, type CommandWorkflow } from '@/domain/arena/commands'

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
}: {
  mode: CommandMode
  facts: CommandFacts
  handlers: CommandHandlers
}) {
  const commands = buildCommands(mode, facts)

  return (
    <ul className="mt-3 space-y-2" data-testid="command-list">
      {commands.map((command) => (
        <li key={command.id}>
          <button
            type="button"
            disabled={!command.available}
            onClick={() => {
              if (!command.available) return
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
            {command.labelEn}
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
