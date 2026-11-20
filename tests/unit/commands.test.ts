import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  buildCommands,
  resolveChosenProbe,
  type CommandFacts,
  type CommandId,
  type CommandWorkflow,
  type PlayerCommand,
} from '@/domain/arena/commands'

/**
 * The player's commands (M4-T2).
 *
 * Spec §5 E: *"every option must trigger a real supported workflow or clearly
 * explain why it is unavailable."* That is two guarantees, and this file
 * proves both of them for every command in every state:
 *
 * 1. **No dead button.** An available command always names the workflow it
 *    triggers, and the workflow is one the arena really has. There is no
 *    default and no fallback, so a command whose workflow nobody implements
 *    cannot be typed into the code at all.
 * 2. **No mute button.** An unavailable command always says why — in English
 *    and in Thai — and never the word "unavailable" on its own. A player who
 *    is told why a command is dark learns something about the state of the
 *    hunt.
 *
 * Each test names the mutation that would turn it red (rule 9).
 */

/** The workflows the arena really has. */
const REAL_WORKFLOWS: readonly CommandWorkflow[] = [
  'prepare-plan',
  'buy-probe',
  'ask-suggestions',
  'inspect-previous',
  'verify-suspected',
  'skip-lead',
  'open-report',
]

/** The state in which everything is possible. */
function everythingPossible(overrides: Partial<CommandFacts> = {}): CommandFacts {
  return {
    running: false,
    prepared: true,
    hasRun: true,
    hasCard: true,
    canAskSuggestions: true,
    canInvestigate: true,
    // **Everything is possible** includes a probe being chosen: the hunt's
    // command buys the probe the player chose (M10-T2), so a hunt where
    // nothing is chosen is not a hunt where everything is possible.
    chosenProbeId: 'price-one-line-total',
    huntComplete: false,
    actionsLeft: 30,
    reportReady: true,
    ...overrides,
  }
}

/** The command with that id. */
function command(commands: readonly PlayerCommand[], id: CommandId): PlayerCommand {
  const found = commands.find((entry) => entry.id === id)
  if (found === undefined) throw new Error(`the command "${id}" is missing`)
  return found
}

// --- the shape --------------------------------------------------------------

describe('the shape of the command area', () => {
  it('offers the six commands the spec names, in the spec’s order', () => {
    // Mutation: a command dropped or reordered makes this red.
    const commands = buildCommands('mission', everythingPossible())

    expect(commands.map((entry) => entry.id)).toEqual([
      'investigate',
      'edge-case',
      'inspect-previous',
      'verify-suspected',
      'skip-lead',
      'end-raid',
    ])
  })

  it('gives every command a workflow the arena really has', () => {
    // Mutation: a workflow name that nothing implements makes this red — a
    // button that names a workflow nobody has is a dead button.
    for (const mode of ['mission', 'campaign'] as const) {
      for (const entry of buildCommands(mode, everythingPossible())) {
        expect(REAL_WORKFLOWS).toContain(entry.workflow)
      }
    }
  })

  it('says why a command cannot be used, in both languages', () => {
    // Mutation: dropping the reason makes this red — "unavailable" is not a
    // reason (spec §5 E).
    const commands = buildCommands(
      'mission',
      everythingPossible({
        running: false,
        prepared: false,
        hasRun: false,
        hasCard: false,
        canAskSuggestions: false,
        canInvestigate: false,
        huntComplete: false,
        reportReady: false,
      }),
    )

    for (const entry of commands) {
      expect(entry.available).toBe(false)
      expect(entry.reasonEn).toBeDefined()
      expect(entry.reasonTh).toBeDefined()
      expect(entry.reasonEn?.length ?? 0).toBeGreaterThan(0)
      expect(entry.reasonTh?.length ?? 0).toBeGreaterThan(0)
      // A reason that is only the word "unavailable" teaches nobody anything.
      expect(entry.reasonEn?.toLowerCase()).not.toBe('unavailable')
    }
  })

  it('gives an available command no reason at all', () => {
    // Mutation: a reason left on an available command makes this red — a
    // command that can be used has nothing to excuse.
    for (const mode of ['mission', 'campaign'] as const) {
      for (const entry of buildCommands(mode, everythingPossible())) {
        if (!entry.available) continue
        expect(entry.reasonEn).toBeUndefined()
        expect(entry.reasonTh).toBeUndefined()
      }
    }
  })
})

// --- the two screens --------------------------------------------------------

describe('the two screens', () => {
  it('investigates by asking for a plan on the mission door', () => {
    // Mutation: the mission's workflow being swapped for the campaign's
    // makes this red — a mission has no market.
    const commands = buildCommands('mission', everythingPossible())

    expect(command(commands, 'investigate').workflow).toBe('prepare-plan')
  })

  it('investigates by buying a probe on the hunt', () => {
    // Mutation: the campaign's workflow being swapped for the mission's
    // makes this red — the hunt buys its probes.
    const commands = buildCommands('campaign', everythingPossible())

    expect(command(commands, 'investigate').workflow).toBe('buy-probe')
  })

  it('says where the Explorer lives on the hunt, rather than pretending it is here', () => {
    // Mutation: the hunt offering the suggestions workflow makes this red —
    // there is no such workflow on the hunt.
    const commands = buildCommands('campaign', everythingPossible({ canAskSuggestions: true }))

    const edge = command(commands, 'edge-case')
    expect(edge.available).toBe(false)
    expect(edge.reasonEn).toContain('mission door')
  })

  it('lets the mission door ask the Explorer once a run has finished', () => {
    // Mutation: the mission's gate being dropped makes this red.
    const commands = buildCommands('mission', everythingPossible({ canAskSuggestions: true }))

    expect(command(commands, 'edge-case').available).toBe(true)
  })
})

// --- the commands, one by one ------------------------------------------------

describe('investigate', () => {
  it('is unavailable while a run is happening', () => {
    // Mutation: the running gate being dropped makes this red — two runs at
    // once would fight over the same shop.
    const commands = buildCommands('campaign', everythingPossible({ running: true }))

    expect(command(commands, 'investigate').available).toBe(false)
    expect(command(commands, 'investigate').reasonEn).toContain('run is happening')
  })

  it('is unavailable when every shield is broken', () => {
    // Mutation: the hunt-complete gate being dropped makes this red.
    const commands = buildCommands(
      'campaign',
      everythingPossible({ canInvestigate: false, huntComplete: true }),
    )

    expect(command(commands, 'investigate').reasonEn).toContain('Every shield is broken')
  })

  it('is unavailable when the pool is empty', () => {
    // Mutation: the empty-pool gate being dropped makes this red.
    const commands = buildCommands(
      'campaign',
      everythingPossible({ canInvestigate: false, actionsLeft: 0 }),
    )

    expect(command(commands, 'investigate').reasonEn).toContain('pool is empty')
  })

  it('is unavailable when the market has nothing for this raid', () => {
    // Mutation: the empty-market gate being dropped makes this red.
    const commands = buildCommands(
      'campaign',
      everythingPossible({ canInvestigate: false, actionsLeft: 12 }),
    )

    expect(command(commands, 'investigate').reasonEn).toContain('nothing on sale')
  })
})

describe('inspect the previous action', () => {
  it('is unavailable before any run has finished', () => {
    // Mutation: the has-run gate being dropped makes this red — there is no
    // previous action before the first run.
    const commands = buildCommands('mission', everythingPossible({ hasRun: false }))

    expect(command(commands, 'inspect-previous').available).toBe(false)
    expect(command(commands, 'inspect-previous').reasonEn).toContain('No run has finished')
  })

  it('is available once a run has finished', () => {
    const commands = buildCommands('mission', everythingPossible({ hasRun: true }))

    expect(command(commands, 'inspect-previous').available).toBe(true)
  })
})

describe('verify the suspected bug', () => {
  it('is unavailable when no check has failed', () => {
    // Mutation: the has-card gate being dropped makes this red — there is no
    // suspicion to prove.
    const commands = buildCommands('mission', everythingPossible({ hasCard: false }))

    expect(command(commands, 'verify-suspected').available).toBe(false)
    expect(command(commands, 'verify-suspected').reasonEn).toContain('No check has failed')
  })

  it('is unavailable when the cards came from probes the market no longer sells', () => {
    // Mutation: the `cardsUnprovable` branch being dropped makes this red —
    // the player would be told "no check has failed" while holding a card.
    const commands = buildCommands(
      'campaign',
      everythingPossible({ hasCard: false, cardsUnprovable: true }),
    )

    const verify = command(commands, 'verify-suspected')
    expect(verify.available).toBe(false)
    expect(verify.reasonEn).toContain('does not sell any more')
  })

  it('says the plain reason on the mission door, which has no market', () => {
    // Mutation: the campaign-only branch leaking into the mission makes this
    // red — the mission has no market to speak of.
    const commands = buildCommands(
      'mission',
      everythingPossible({ hasCard: false, cardsUnprovable: true }),
    )

    expect(command(commands, 'verify-suspected').reasonEn).toContain('No check has failed')
  })

  it('is available once a card may be proved again', () => {
    const commands = buildCommands('campaign', everythingPossible({ hasCard: true }))

    expect(command(commands, 'verify-suspected').available).toBe(true)
  })
})

describe('skip the lead', () => {
  it('is unavailable when there is no plan on the table', () => {
    // Mutation: the prepared gate being dropped makes this red — there is
    // nothing to throw away.
    const commands = buildCommands('campaign', everythingPossible({ prepared: false }))

    expect(command(commands, 'skip-lead').available).toBe(false)
    expect(command(commands, 'skip-lead').reasonEn).toContain('no plan on the table')
  })

  it('is available when a plan is waiting', () => {
    const commands = buildCommands('campaign', everythingPossible({ prepared: true }))

    expect(command(commands, 'skip-lead').available).toBe(true)
  })
})

describe('end the raid', () => {
  it('is unavailable before anything has run', () => {
    // Mutation: the report-ready gate being dropped makes this red — the
    // report is built from the records of what happened.
    const commands = buildCommands('campaign', everythingPossible({ reportReady: false }))

    expect(command(commands, 'end-raid').available).toBe(false)
    expect(command(commands, 'end-raid').reasonEn).toContain('no report')
  })

  it('is available once there is a report', () => {
    const commands = buildCommands('campaign', everythingPossible({ reportReady: true }))

    expect(command(commands, 'end-raid').available).toBe(true)
  })
})

// --- the probe the player chose (M10-T2) -------------------------------------

/**
 * The hunt's *"Investigate this element"* command (M10-T2).
 *
 * **The defect**: the command always bought `market[0]` — the first probe on
 * sale — whatever the player was looking at (`docs/GAME.md` §7.8, item 2). A
 * player pressed a command that read like *"look into this"* and got a
 * different probe, without being told.
 *
 * **The fix**: the player chooses a probe in the market, and the command
 * buys **that** one. With nothing chosen the command is dark and says why,
 * in English and in Thai — a command that quietly buys something else is
 * worse than a command that does nothing.
 */
describe('the probe the player chose', () => {
  it('is unavailable on the hunt until a probe is chosen', () => {
    // Mutation: the chosen-probe gate being dropped makes this red — the
    // command would buy a probe the player never picked.
    const commands = buildCommands('campaign', everythingPossible({ chosenProbeId: undefined }))

    const investigate = command(commands, 'investigate')
    expect(investigate.available).toBe(false)
    expect(investigate.reasonEn).toContain('Choose a probe in the market first')
    expect(investigate.reasonTh).toContain('เลือกเบาะในตลาดก่อน')
  })

  it('is available on the hunt once a probe is chosen', () => {
    // Mutation: the gate refusing even a chosen probe makes this red.
    const commands = buildCommands(
      'campaign',
      everythingPossible({ chosenProbeId: 'price-two-line-total' }),
    )

    expect(command(commands, 'investigate').available).toBe(true)
  })

  it('does not ask the mission door for a chosen probe', () => {
    // Mutation: the chosen-probe gate leaking into the mission makes this
    // red — the mission has no market, and nothing to choose.
    const commands = buildCommands('mission', everythingPossible({ chosenProbeId: undefined }))

    expect(command(commands, 'investigate').available).toBe(true)
  })

  it('buys the probe the player chose, and never the first one on sale', () => {
    // Mutation: the resolution answering with the first probe on sale makes
    // this red — that **was** the defect.
    const market = [{ id: 'price-one-line-total' }, { id: 'price-two-line-total' }]

    expect(resolveChosenProbe(market, 'price-two-line-total')?.id).toBe('price-two-line-total')
    expect(resolveChosenProbe(market, 'price-one-line-total')?.id).toBe('price-one-line-total')
  })

  it('buys nothing when no probe is chosen', () => {
    // Mutation: the resolution answering with the first probe on sale when
    // nothing is chosen makes this red — the command would buy a probe the
    // player never picked.
    const market = [{ id: 'price-one-line-total' }]

    expect(resolveChosenProbe(market, undefined)).toBeUndefined()
    expect(resolveChosenProbe(market, '')).toBeUndefined()
  })

  it('buys nothing when the chosen probe is no longer on sale', () => {
    // Mutation: the market check being dropped makes this red — a hunt that
    // moved on to the next raid cannot buy the raid before's probe.
    const market = [{ id: 'price-one-line-total' }]

    expect(resolveChosenProbe(market, 'price-two-line-total')).toBeUndefined()
  })

  it('never lets the hunt fall back to the first probe on sale', () => {
    // Mutation: `view.market[0]` coming back into the client makes this
    // red — no test of the domain could see that, because the fallback
    // lives in the page.
    const source = readFileSync(
      fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url)),
      'utf-8',
    )

    expect(source).not.toContain('view.market[0]')
    expect(source).toContain('resolveChosenProbe(view.market, chosenLeadId)')
    // **And the market offers the choice** — a radio beside the buy button,
    // not a second buy button.
    expect(source).toContain('data-testid={`lead-choose-${lead.id}`}')
    // **And the direct buy is untouched** (D-035): the card still has its
    // own button, and it is still the way a probe is bought on its own.
    expect(source).toContain('data-testid={`lead-buy-${lead.id}`}')
  })
})

// --- the whole area ---------------------------------------------------------

describe('the whole area', () => {
  it('never offers a command while a run is happening that touches the target', () => {
    // Mutation: the running gate being dropped from any one of the three
    // makes this red — a run and a second run would fight over the same shop.
    const commands = buildCommands('campaign', everythingPossible({ running: true }))

    expect(command(commands, 'investigate').available).toBe(false)
    expect(command(commands, 'edge-case').available).toBe(false)
    expect(command(commands, 'verify-suspected').available).toBe(false)
    expect(command(commands, 'end-raid').available).toBe(false)
  })

  it('never offers the Explorer while a run is happening on the mission door', () => {
    // Mutation: the running gate being dropped from the edge-case command
    // makes this red — and this is the **only** place it can be seen, because
    // the hunt's own branch (the Explorer lives on the mission door) comes
    // first there, so the campaign's "never offers a command while a run is
    // happening" test cannot reach this guard.
    const commands = buildCommands('mission', everythingPossible({ running: true }))

    expect(command(commands, 'edge-case').available).toBe(false)
    expect(command(commands, 'edge-case').reasonEn).toContain('run is happening')
  })

  it('has no command that is available without a reason to justify the ones that are not', () => {
    // Mutation: an available command appearing with no reason on its dark
    // neighbours makes this red — the area would say two different things.
    const commands = buildCommands('campaign', everythingPossible())

    for (const entry of commands) {
      if (entry.available) continue
      expect(entry.reasonEn).toBeTruthy()
      expect(entry.reasonTh).toBeTruthy()
    }
  })
})
