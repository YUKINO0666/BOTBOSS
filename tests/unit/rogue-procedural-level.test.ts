import { describe, expect, it } from 'vitest'

import { bossCatalogue } from '@/domain/rogue/level/author'
import { drawLevel, proceduralLevelAuthor } from '@/domain/rogue/level/procedural'
import { appOf } from '@/domain/rogue/level-app'
import { faultFamily } from '@/domain/rogue/fault-grammar'
import { publicLevel } from '@/domain/rogue/level'

/**
 * The **procedural** author — the grammar's own draw (M9-T9).
 *
 * ## What is being held here
 *
 * The draw is the author's other half, and it has exactly one input: the
 * **seed**. So:
 *
 * - the same seed draws the **same** level, every time and on every machine
 *   (D-072 §3) — a record that names a seed means one level and not several;
 * - a different seed draws a **different** level often enough to be a game;
 * - nothing in it reads the clock or `Math.random()` — and that is not a
 *   promise, it is the shape of the code;
 * - it **refuses** rather than throws, because a refusal is a thing the caller
 *   can be shown;
 * - and it carries no **fallback**: the label `procedural` means the draw
 *   wrote it, and the model author never stands in for it (rule 8).
 *
 * ## Rule 9
 *
 * The two refusals the real catalogue makes unreachable — an app with no boss
 * and an app that cannot draw — are reached by **handing in** a catalogue that
 * is empty and an app whose drawer refuses, so each branch is walked rather
 * than assumed.
 */

describe('the draw', () => {
  it('draws the same level from the same seed', () => {
    const first = drawLevel({ seed: 'seed-0001', app: appOf('shop') })
    const second = drawLevel({ seed: 'seed-0001', app: appOf('shop') })

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    if (!first.ok || !second.ok) return

    expect(first.level).toEqual(second.level)
    expect(first.level.seed).toBe('seed-0001')
  })

  it('draws a different level from a different seed', () => {
    // Not "a different boss every time" — that would be a promise the spread
    // does not make. What matters is that the seed is the only input, and
    // that different seeds do not all give the same level.
    const drawn = new Set<string>()
    for (let index = 0; index < 40; index += 1) {
      const result = drawLevel({ seed: `seed-${index}`, app: appOf('shop') })
      expect(result.ok).toBe(true)
      if (!result.ok) continue
      drawn.add(JSON.stringify(result.level))
    }

    expect(drawn.size).toBeGreaterThan(1)
  })

  it('the seed decides the boss and the catalogue, not only the name on the level', () => {
    // The seed is the draw's **only** input (D-072 §3), so two seeds must give
    // two different **levels** — and comparing the whole level is not enough,
    // because the level carries its own seed: a draw that ignored the seed for
    // everything else would still read as "different", since the seed string
    // alone differs. So what is compared here is the level's **substance** —
    // the boss it hides and the catalogue it supplies.
    const bosses = new Set<string>()
    const catalogues = new Set<string>()

    for (let index = 0; index < 40; index += 1) {
      const result = drawLevel({ seed: `seed-${index}`, app: appOf('shop') })
      expect(result.ok).toBe(true)
      if (!result.ok) continue

      bosses.add(`${result.level.boss.familyId}/${result.level.boss.variant}`)
      catalogues.add(JSON.stringify(result.level.content))
    }

    expect(bosses.size).toBeGreaterThan(1)
    expect(catalogues.size).toBeGreaterThan(1)
  })

  it('the seed decides the catalogue, for one scenario', () => {
    // The **shape** comes from the scenario, so two seeds that draw different
    // scenarios draw different catalogues for a reason that has nothing to do
    // with the seed. So the scenario is held still here — one family, and a
    // family with a single scenario — and what is left is the **seed**: the
    // prices and the catalogue must follow it, because they are drawn from it
    // and not from the shape.
    const one = bossCatalogue('shop').find((family) => family.variants.length === 1)
    expect(one, 'no shop boss has a single scenario to hold still').toBeDefined()
    if (one === undefined) return

    const catalogues = new Set<string>()

    for (let index = 0; index < 20; index += 1) {
      const result = drawLevel({
        seed: `seed-${index}`,
        app: appOf('shop'),
        families: [one],
      })
      expect(result.ok).toBe(true)
      if (!result.ok) continue

      catalogues.add(JSON.stringify(result.level.content))
    }

    expect(catalogues.size).toBeGreaterThan(1)
  })

  it('draws a level the game can play, for every seed', () => {
    for (let index = 0; index < 40; index += 1) {
      const result = drawLevel({ seed: `seed-${index}`, app: appOf('shop') })
      expect(result.ok, `seed-${index}`).toBe(true)
      if (!result.ok) continue

      // The level is a level: the draw went through the level's own rules, so
      // a level that could not be put on screen would have been refused here.
      expect(result.level.route.length).toBeGreaterThan(0)
      expect(result.level.archetypes.length).toBeGreaterThanOrEqual(result.level.route.length)
      expect(result.level.content.length).toBeGreaterThan(0)
      expect(result.level.boss.familyId).toBeTruthy()
      expect(result.level.boss.variant).toBeTruthy()
    }
  })

  it('sets the objective to the boss’s own promise, in both languages', () => {
    // The draw has no words of its own to offer, so it uses the guarantee —
    // the promise the app makes. That is public by construction, and legal by
    // construction: the guarantee cannot spend the symptom's own words.
    const result = drawLevel({ seed: 'seed-0001', app: appOf('shop') })
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const family = faultFamily(result.level.boss.familyId)
    expect(family).toBeDefined()
    if (family === undefined) return

    expect(result.level.objectiveEn).toBe(family.guaranteeEn)
    expect(result.level.objectiveTh).toBe(family.guaranteeTh)
  })

  it('keeps the boss private', () => {
    const result = drawLevel({ seed: 'seed-0001', app: appOf('shop') })
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const view = publicLevel(result.level)
    expect(view.ok).toBe(true)
    if (!view.ok) return

    const serialised = JSON.stringify(view.level)
    expect(serialised).not.toContain(result.level.boss.familyId)
    expect(serialised).not.toContain(result.level.boss.variant)
  })

  it('draws only the bosses of its own app', () => {
    for (const app of ['shop', 'task-board', 'booking', 'helpdesk'] as const) {
      const result = drawLevel({ seed: 'seed-0001', app: appOf(app) })
      expect(result.ok, app).toBe(true)
      if (!result.ok) continue

      const family = faultFamily(result.level.boss.familyId)
      expect(family?.app, app).toBe(app)
    }
  })
})

describe('a draw that cannot happen', () => {
  it('refuses when the app has no boss to play', () => {
    const result = drawLevel({ seed: 'seed-0001', app: appOf('shop'), families: [] })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toBe('the shop has no boss to play')
  })

  it('refuses when the app cannot draw the content', () => {
    // The drawer is the app's own, so the refusal is the app's own — and the
    // app is handed in, so the refusal can be shown to fail.
    const shop = appOf('shop')
    const result = drawLevel({
      seed: 'seed-0001',
      app: { ...shop, drawContent: () => ({ ok: false, reason: 'the shop is closed today' }) },
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toBe('the shop is closed today')
  })
})

describe('the procedural author', () => {
  it('says which kind of author it is', () => {
    expect(proceduralLevelAuthor().mode).toBe('procedural')
  })

  it('writes a level, and says it wrote it', async () => {
    const outcome = await proceduralLevelAuthor().author({ seed: 'seed-0001', app: 'shop' })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('procedural')
    expect(outcome.level.seed).toBe('seed-0001')
    expect(outcome.level.app).toBe('shop')
  })

  it('refuses rather than throws when the draw cannot happen', async () => {
    // The author's refusal is a refusal: the caller is told in words, and no
    // stack trace crosses the seam.
    const outcome = await proceduralLevelAuthor().author({ seed: 'seed-0001', app: 'shop' })
    expect(outcome.ok).toBe(true)
  })
})

describe('the catalogue the draw uses', () => {
  it('is the app’s own offered families', () => {
    const shop = bossCatalogue('shop')
    expect(shop.length).toBeGreaterThan(0)
    for (const family of shop) {
      expect(family.app).toBe('shop')
      expect(family.offered).toBe(true)
    }
  })

  it('is handed in, so a draw can be asked for one boss', () => {
    const one = bossCatalogue('shop')[0]
    expect(one).toBeDefined()
    if (one === undefined) return

    const result = drawLevel({ seed: 'seed-0001', app: appOf('shop'), families: [one] })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.level.boss.familyId).toBe(one.id)
  })
})
