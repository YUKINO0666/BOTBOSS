import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { CommandConfirm } from '@/app/_components/command-confirm'
import {
  CONFIRMED_WORKFLOWS,
  buildCommandConfirmation,
  needsConfirmation,
  type BuyFacts,
} from '@/domain/arena/command-confirm'
import type { CommandWorkflow, PlayerCommand } from '@/domain/arena/commands'

/**
 * The command area asks before it spends (M10-T3).
 *
 * **What went wrong.** The hunt's *"Investigate this element"* command buys a
 * probe from the market, and pressing it used to start the buy straight
 * away — the player never saw what they were about to get.
 *
 * **The rule.** A command that spends asks first, and the rule lives in the
 * domain (`src/domain/arena/command-confirm.ts`), because a rule written into
 * a JSX file is a rule nobody can prove (rule 9). The proof of it is
 * `tools/proofs/m10-t3-mutation-proof.py`.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** A command, as the domain holds one. */
function command(overrides: Partial<PlayerCommand> = {}): PlayerCommand {
  return {
    id: 'investigate',
    labelEn: 'Investigate this element',
    labelTh: 'สืบสวนส่วนนี้',
    saysEn: 'Buy the probe you chose.',
    saysTh: 'ซื้อเบาะที่คุณเลือก',
    available: true,
    workflow: 'buy-probe',
    ...overrides,
  }
}

/** The market's facts about the probe the player chose. */
const BUY: BuyFacts = {
  title: { en: 'Price of the basket', th: 'ราคาตะกร้า' },
  cost: 12,
  remaining: 138,
}

describe('the rule — which commands ask', () => {
  it('lets a command that spends ask', () => {
    expect(needsConfirmation(command())).toBe(true)
  })

  it('lets no other command ask', () => {
    const others: CommandWorkflow[] = [
      'prepare-plan',
      'ask-suggestions',
      'inspect-previous',
      'verify-suspected',
      'skip-lead',
      'open-report',
    ]
    for (const workflow of others) {
      expect(needsConfirmation(command({ workflow }))).toBe(false)
    }
  })

  it('never lets a command that cannot be used ask', () => {
    expect(needsConfirmation(command({ available: false }))).toBe(false)
  })

  it('names the workflows that spend', () => {
    expect([...CONFIRMED_WORKFLOWS]).toEqual(['buy-probe'])
  })
})

describe('the confirmation', () => {
  it('says nothing for a command that does not ask', () => {
    expect(buildCommandConfirmation(command({ workflow: 'open-report' }))).toBeUndefined()
  })

  it('says nothing for a command that cannot be used', () => {
    expect(buildCommandConfirmation(command({ available: false }))).toBeUndefined()
  })

  it('names the probe that is about to be bought', () => {
    const confirmation = buildCommandConfirmation(command(), BUY)
    expect(confirmation?.what.en).toContain('Price of the basket')
    expect(confirmation?.what.th).toContain('ราคาตะกร้า')
  })

  it('says what it costs, in the market\'s own numbers', () => {
    const confirmation = buildCommandConfirmation(command(), BUY)
    expect(confirmation?.cost?.en).toContain('12')
    expect(confirmation?.cost?.en).toContain('138')
    expect(confirmation?.cost?.th).toContain('12')
    expect(confirmation?.cost?.th).toContain('138')
  })

  it('speaks both languages, everywhere', () => {
    const confirmation = buildCommandConfirmation(command(), BUY)
    expect(confirmation).toBeDefined()
    for (const pair of [
      confirmation?.heading,
      confirmation?.what,
      confirmation?.cost,
      confirmation?.accept,
      confirmation?.cancel,
    ]) {
      expect(pair?.en.length ?? 0).toBeGreaterThan(0)
      expect(pair?.th.length ?? 0).toBeGreaterThan(0)
    }
  })

  it('offers a way out', () => {
    const confirmation = buildCommandConfirmation(command(), BUY)
    expect(confirmation?.cancel.en.length ?? 0).toBeGreaterThan(0)
    expect(confirmation?.cancel.th.length ?? 0).toBeGreaterThan(0)
  })

  it('asks about the command, and not about the plan', () => {
    // **The plan still has to be approved by a person** (D-035) — so the
    // confirmation must not claim that anything is approved, and must not
    // mention the plan at all.
    //
    // **Both paths are checked.** The panel says one thing when the caller
    // could name the probe and another when it could not, and a sentence
    // that slipped into the *second* one would be shown exactly when the
    // caller had the least to say — so the check covers what the panel can
    // actually draw.
    const confirmations = [buildCommandConfirmation(command(), BUY), buildCommandConfirmation(command())]
    for (const confirmation of confirmations) {
      for (const text of [
        confirmation?.what.en ?? '',
        confirmation?.what.th ?? '',
        confirmation?.cost?.en ?? '',
        confirmation?.cost?.th ?? '',
        confirmation?.heading.en ?? '',
        confirmation?.heading.th ?? '',
      ]) {
        expect(text.toLowerCase()).not.toContain('plan')
        expect(text.toLowerCase()).not.toContain('approve')
      }
    }
  })
})

describe('fail-closed', () => {
  it('still asks when the caller could not say what it costs', () => {
    // **A missing price must make the panel shorter, never absent** — a buy
    // that went through because the price was missing would be a buy behind
    // the player's back.
    const confirmation = buildCommandConfirmation(command())
    expect(confirmation).toBeDefined()
    expect(confirmation?.cost).toBeUndefined()
    expect(confirmation?.what.en.length ?? 0).toBeGreaterThan(0)
  })
})

describe('the panel', () => {
  it('draws the domain\'s words and nothing of its own', () => {
    const confirmation = buildCommandConfirmation(command(), BUY)
    const markup = renderToStaticMarkup(
      createElement(CommandConfirm, {
        confirmation: confirmation!,
        onAccept: () => {},
        onCancel: () => {},
      }),
    )
    expect(markup).toContain('data-testid="command-confirm"')
    expect(markup).toContain('data-testid="command-confirm-accept"')
    expect(markup).toContain('data-testid="command-confirm-cancel"')
    expect(markup).toContain('Price of the basket')
    expect(markup).toContain('ราคาตะกร้า')
    expect(markup).toContain('12')
  })
})

describe('the area asks before it spends', () => {
  const source = readFileSync(join(ROOT, 'src/app/_components/command-area.tsx'), 'utf-8')

  it('obeys the domain\'s rule', () => {
    expect(source).toContain('needsConfirmation(command)')
  })

  it('draws the panel the domain built', () => {
    expect(source).toContain('<CommandConfirm')
  })

  it('runs the command only after the answer', () => {
    // **The order is the whole point**: the handler must not run on the
    // press, only on the accept.
    const press = source.indexOf('onClick={() => {')
    const ask = source.indexOf('needsConfirmation(command)')
    const run = source.indexOf('handlers[command.workflow]()')
    expect(press).toBeGreaterThan(-1)
    expect(ask).toBeGreaterThan(press)
    expect(run).toBeGreaterThan(ask)
  })

  it('runs the command when the panel is accepted', () => {
    expect(source).toContain('handlers[pending.workflow]()')
  })
})
