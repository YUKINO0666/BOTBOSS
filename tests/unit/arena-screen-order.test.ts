import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  foldFromStored,
  foldToStored,
  squadFoldSummary,
} from '../../src/app/arena/[missionId]/squad-fold'

/**
 * The mission door, in the order the player needs it (GAME.md §8 item I).
 *
 * The PM's answer — *"เรียงหน้าจอตามตอนนี้ผู้เล่นต้องการอะไร"* — is:
 *
 *   **the next move card → what you are doing (the commands) → the web
 *   world → the evidence → the AI squad (folded)**
 *
 * The order used to be the command, the world, the **squad**, the evidence —
 * so the squad stood between the player and the evidence, and the evidence
 * stood above the thing the player came for.
 *
 * ## Why this test reads the source
 *
 * The order is a fact about **the document**, and the document is written in
 * one file that a renderer turns into a DOM. A test that measured the DOM
 * would need a browser; a test that reads the file is exact, and it fails the
 * moment somebody moves a region — which is the whole point: an order that
 * can drift back without anybody noticing is not an order.
 *
 * The same file also carries the two halves of GAME.md's "ห้ามพัง" clause:
 * the **web world must not shrink** (a shop the player cannot use is a shop
 * the player cannot test) and **a command that cannot be used must keep
 * saying why** (D-054 — the reason is part of the honesty of the panel).
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/** The mission door. */
const PAGE = readFileSync(path.join(ROOT, 'src/app/arena/[missionId]/page.tsx'), 'utf8')

/** The frame inside the Web World. */
const FRAME = readFileSync(path.join(ROOT, 'src/app/arena/[missionId]/web-world-live.tsx'), 'utf8')

/** The command area — the panel that says why a command cannot be used. */
const COMMAND_AREA = readFileSync(path.join(ROOT, 'src/app/_components/command-area.tsx'), 'utf8')

/** Where a region's marker sits in the page's source. */
function at(marker: string): number {
  return PAGE.indexOf(marker)
}

describe('the mission door, in the order the player needs it', () => {
  it('puts the next move, the commands, the world, the evidence and then the squad', () => {
    const nextMove = at('data-testid="next-move-slot"')
    const command = at('data-testid="command-area"')
    const world = at('data-testid="web-world"')
    const evidence = at('data-testid="evidence-panel"')
    const squad = at('data-testid="squad"')

    // Every region is still there, under its own name: a test id that was
    // renamed would break the suite that reads it, and one that was removed
    // would take the region with it.
    for (const [name, index] of [
      ['the next move slot', nextMove],
      ['the command area', command],
      ['the web world', world],
      ['the evidence panel', evidence],
      ['the squad', squad],
    ] as const) {
      expect(index, `${name} is missing from the page`).toBeGreaterThan(-1)
    }

    expect(nextMove).toBeLessThan(command)
    expect(command).toBeLessThan(world)
    expect(world).toBeLessThan(evidence)
    expect(evidence).toBeLessThan(squad)
  })

  it('keeps the evidence below the commands — the evidence never moves up', () => {
    expect(at('data-testid="command-area"')).toBeLessThan(at('data-testid="evidence-panel"'))
  })

  it('keeps the web world in the wide column, and the evidence beside it', () => {
    // The first grid is the command (narrow) and the world (wide); the second
    // is the evidence (wide) and the squad (narrow). Both grids carry their
    // own widths so that **neither** the world nor the evidence is squeezed
    // by the reorder.
    const firstGrid = at('lg:grid-cols-[1fr_2fr]')
    const secondGrid = at('lg:grid-cols-[2fr_1fr]')

    expect(firstGrid).toBeGreaterThan(-1)
    expect(secondGrid).toBeGreaterThan(firstGrid)

    // The web world is in the first grid, and the evidence in the second.
    expect(at('data-testid="web-world"')).toBeGreaterThan(firstGrid)
    expect(at('data-testid="web-world"')).toBeLessThan(secondGrid)
    expect(at('data-testid="evidence-panel"')).toBeGreaterThan(secondGrid)
  })

  it('does not shrink the web world', () => {
    // The frame's own size: the shop has to stay usable, or the player
    // cannot look at the thing they are testing.
    expect(FRAME).toContain('h-[28rem]')
    expect(FRAME).toContain('w-full')
  })

  it('keeps a command that cannot be used visible, with the reason it cannot', () => {
    // D-054: the reason is part of the honesty of the panel. A command that
    // cannot be used is disabled — and says why.
    expect(COMMAND_AREA).toContain('disabled={!command.available}')
    expect(COMMAND_AREA).toContain('command.available ? command.saysEn : command.reasonEn')
    expect(COMMAND_AREA).toContain('command.available ? command.saysTh : command.reasonTh')
  })

  it('gives the squad a fold', () => {
    expect(PAGE).toContain('<SquadFold>')
    expect(PAGE).toContain('</SquadFold>')
  })
})

describe("the squad's fold", () => {
  it('reads the browser’s memory', () => {
    expect(foldFromStored('folded')).toBe(true)
    expect(foldFromStored('expanded')).toBe(false)
    expect(foldFromStored(null)).toBe(false)
    // Anything this build does not know is the default, not a guess.
    expect(foldFromStored('something else')).toBe(false)
  })

  it('writes the browser’s memory', () => {
    expect(foldToStored(true)).toBe('folded')
    expect(foldToStored(false)).toBe('expanded')
  })

  it('says what the squad is doing, in both languages, and never invents it', () => {
    const idle = squadFoldSummary({ kind: 'idle' })
    expect(idle.en).toContain('Nothing has run yet')
    expect(idle.th.length).toBeGreaterThan(0)

    const running = squadFoldSummary({ kind: 'running', agent: 'explorer' })
    expect(running.en).toContain('Explorer')
    expect(running.th).toContain('Explorer')

    const chaos = squadFoldSummary({ kind: 'running', agent: 'chaos' })
    expect(chaos.en).toContain('Chaos Tester')
    expect(chaos.en).not.toContain('Explorer')

    // **The reason comes in both languages** ✅ ✅ — the line under the fold
    // quotes it ✅ ✅, so a Thai room reads a Thai reason ✅ ✅ ✅ ✅.
    const refused = squadFoldSummary({
      kind: 'failed',
      reason: { en: 'the arena could not be reached', th: 'ติดต่อสนามไม่ได้' },
    })
    expect(refused.en).toContain('the arena could not be reached')
    expect(refused.th).toContain('ถูกปฏิเสธ')
    expect(refused.th).toContain('ติดต่อสนามไม่ได้')
  })
})
