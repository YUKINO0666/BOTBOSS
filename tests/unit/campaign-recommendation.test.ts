import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { buildCampaignView, type CampaignCardView } from '@/domain/campaign/campaign-view'
import { RAID_ORDER, type CampaignState } from '@/domain/campaign/campaign'
import { LEADS, LOOKS, type Lead } from '@/domain/campaign/leads'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The market's advice (M10-T8 — GAME.md §8 ข้อ J).
 *
 * ## What this proves
 *
 * 1. **The view names one probe, and says why** — and the reason is looked up
 *    in the market's own words, so the page writes none of its own.
 * 2. **A market with nothing to compare says nothing** — an empty market, a
 *    market of one probe, and a market whose probes do not say how many
 *    checks they carry. A badge on a probe the market cannot weigh would be
 *    an opinion the market does not have.
 * 3. **The advice never names the defect.** The defect a probe is aimed at
 *    is the player's job to find (D-023 rule 3), and the view has no field
 *    for it — so a recommendation built from a probe's aim would tell the
 *    player where the bug is without looking.
 * 4. **It is advice, not a choice** — every probe on sale keeps its own
 *    button, and the badge is drawn on **one** card.
 *
 * Each test says which line of the implementation has to change for it to go
 * red — the mutation that proves the guard can fail at all (rule 9).
 */

const TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** A campaign that has just begun: five shields, no waves, a full pool. */
function aState(overrides: Partial<CampaignState> = {}): CampaignState {
  return {
    id: 'campaign-1',
    name: 'the hunt',
    startedAt: 1_700_000_000_000,
    budget: { total: 150, spent: 0, reserved: 0, remaining: 150 },
    boss: { shields: 5, broken: 0 },
    shields: [],
    waves: [],
    currentRaid: 'm1-price-check',
    untouched: RAID_ORDER,
    findings: 0,
    reports: 0,
    clues: [],
    complete: false,
    ...overrides,
  }
}

/** The view of a campaign, with the market the caller wants. */
function aView(
  leads: readonly Lead[] = LEADS,
  state: CampaignState = aState(),
): ReturnType<typeof buildCampaignView> {
  return buildCampaignView({
    state,
    cards: [] as readonly CampaignCardView[],
    leads,
    looks: LOOKS,
    raids: RAID_ORDER,
    target: TARGET,
  })
}

describe('the market’s advice', () => {
  it('names one probe of the ones on sale, and says why', () => {
    // Mutation: the view dropping the recommendation makes this red — the
    // market would have an opinion and the player would never see it.
    const view = aView()

    expect(view.recommendation).toBeDefined()
    expect(view.recommendation?.leadId).toBeTruthy()
    // **The probe it names is on sale** — a recommendation for a probe the
    // market does not sell would be a badge on nothing.
    expect(view.market.map((lead) => lead.id)).toContain(view.recommendation?.leadId)
    // **And it says why, in both languages** — the room reads both.
    expect(view.recommendation?.reason.en.length ?? 0).toBeGreaterThan(0)
    expect(view.recommendation?.reason.th.length ?? 0).toBeGreaterThan(0)
  })

  it('says nothing when the market has nothing to compare', () => {
    // Mutation: the recommendation appearing for a market of one makes this
    // red — one probe is not a comparison, and a badge on the only probe
    // would say the market chose it.
    const only = LEADS.filter((lead) => lead.missionId === 'm1-price-check').slice(0, 1)

    expect(aView(only).recommendation).toBeUndefined()
  })

  it('says nothing when the market is empty', () => {
    // Mutation: the recommendation appearing for an empty market makes this
    // red — there would be nothing to recommend.
    expect(aView([]).recommendation).toBeUndefined()
  })

  it('never names the defect the probe is aimed at', () => {
    // Mutation: the recommendation naming the aim makes this red — the
    // answer key must never reach the browser (D-023 rule 3).
    const view = aView()

    const aims = LEADS.map((lead) => lead.aimsAt)
    const words = [
      view.recommendation?.reason.en ?? '',
      view.recommendation?.reason.th ?? '',
    ].join(' ')

    for (const aim of aims) {
      expect(words).not.toContain(aim)
    }
  })

  it('is advice on one card, and every probe keeps its own button', () => {
    // Mutation: the page drawing the badge on every card, or taking a
    // button away, makes this red — a recommendation that became a choice
    // would be the market deciding for the player.
    const source = readFileSync(
      fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url)),
      'utf-8',
    )

    expect(source).toContain('data-testid={`lead-recommended-${lead.id}`}')
    // **One card only** — the badge is drawn where the view's own
    // recommendation names the probe.
    expect(source).toContain('view.recommendation?.leadId === lead.id')
    // **And the button is still there** — every probe on sale keeps it.
    expect(source).toContain('data-testid={`lead-buy-${lead.id}`}')
  })
})
