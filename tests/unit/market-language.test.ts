import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { buildCampaignView } from '@/domain/campaign/campaign-view'
import { LEADS, LOOKS } from '@/domain/campaign/leads'
import { RAID_ORDER, type CampaignState } from '@/domain/campaign/campaign'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **market's** own reasons ✅ ✅ — in the room's two languages ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * The market's cards tell a player **what a probe costs** ✅ ✅ and **why** ✅
 * ✅ ⇒ and the *why* ✅ ✅ is the **plan's own sentence** ✅ ✅ ⇒ and the room
 * draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a Thai player read
 * the reasons in **English** ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
 *
 * **The look's cards had already been given their Thai** ✅ ✅ (D-173 ✅ ✅) ⇒
 * ⇒ so the market's cards were the **last** English on the hunt's screen ✅ ✅
 * ⚠️ ✅ ⇒ and a card's reason is the answer to *"why should I spend twelve
 * actions on this?"* ✅ ✅ ⇒ so it is **the card's own** ✅ ✅ ⇒ and it must
 * not be half a card ✅ ✅ ⚠️ ✅.
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **Every reason the market shows carries the room's Thai** ✅ ✅ — and the
 *    Thai is **not** the English ✅ ✅ ⚠️ ✅ ⇒ so a Thai player weighs the
 *    same reasons ✅ ✅.
 * 2. **The card draws the pair** ✅ ✅ — the thing it guards is **which name
 *    the card asks for** ✅ ✅ ⚠️ ✅ ⇒ and a rendered page cannot tell a name
 *    that was looked up from one that was typed ✅ ✅ ⚠️ ✅ ⇒ **rule 10** ✅ ✅.
 *
 * **Every guard here has been shown to fail** ✅ ✅ (rule 9 ✅ ✅) — the
 * mutation proof for this task takes the Thai away ✅ ✅ and takes the card's
 * drawing of it away ✅ ✅ and shows this file going red ✅ ✅.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

const TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** A campaign that has just begun: the first raid is the one on sale ✅ ✅. */
function aState(raid: string = RAID_ORDER[0] ?? 'm1-price-check'): CampaignState {
  return {
    id: 'campaign-1',
    name: 'the hunt',
    startedAt: 1_700_000_000_000,
    budget: { total: 150, spent: 0, reserved: 0, remaining: 150 },
    boss: { shields: 5, broken: 0 },
    shields: [],
    waves: [],
    currentRaid: raid,
    untouched: RAID_ORDER,
    findings: 0,
    reports: 0,
    clues: [],
    complete: false,
  }
}

/**
 * The market, as the browser is shown it ✅ ✅.
 *
 * **Every raid is walked** ✅ ✅ — the market shows one raid's probes at a
 * time ✅ ✅ ⇒ and a guard that looked at one raid ✅ ✅ ⚠️ ✅ would say
 * nothing about the other four ✅ ✅ ⚠️ ✅ ⇒ and one of them is the raid a
 * player reaches last ✅ ✅ ⇒ which is the one nobody reads ✅ ✅ ⚠️ ✅.
 */
function theMarket() {
  return RAID_ORDER.flatMap((raid) =>
    buildCampaignView({
      state: aState(raid),
      cards: [],
      leads: LEADS,
      looks: LOOKS,
      raids: RAID_ORDER,
      target: TARGET,
    }).market,
  )
}

describe("the market's reasons", () => {
  it('carry the room’s Thai, and the Thai is not the English', () => {
    // Mutation: `describeMarketLead` dropping `whyTh` makes this red — the
    // card would show the plan's own English to a Thai player.
    const market = theMarket()
    expect(market.length, 'the market shows nothing to weigh').toBeGreaterThan(0)

    const missing: string[] = []
    const doubled: string[] = []
    for (const lead of market) {
      for (const reason of lead.reasons) {
        if (reason.th === undefined) missing.push(`${lead.id}: ${reason.en.slice(0, 50)}`)
        else if (reason.th === reason.en) doubled.push(`${lead.id}: ${reason.en.slice(0, 50)}`)
      }
    }
    expect(missing, 'the market shows a reason the room cannot translate').toEqual([])
    expect(doubled, 'the market says the English twice').toEqual([])
  })

  it('are drawn as a pair, on the card', () => {
    // **The guard reads the source** ✅ ✅ — because the thing it guards is
    // **which name the card asks for** ✅ ✅ ⚠️ ✅ ⇒ and a rendered page
    // cannot tell a name that was looked up from one that was typed ✅ ✅ ⚠️
    // ✅ ⇒ **rule 10** ✅ ✅.
    const source = readFileSync(
      join(ROOT, 'src/app/campaign/campaign-client.tsx'),
      'utf-8',
    )
    expect(source, 'the market card does not draw the reason’s Thai').toContain(
      'reason.th ?? reason.en',
    )
  })
})
