import { describe, expect, it } from 'vitest'

import { nextMoveForHunt } from '@/domain/arena/next-move'
import { buildCampaignView, type CampaignCardView } from '@/domain/campaign/campaign-view'
import { RAID_ORDER, type CampaignState } from '@/domain/campaign/campaign'
import { LEADS, LOOKS } from '@/domain/campaign/leads'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The card that says **what to do next** — and the one thing it must not do
 * (M13-T4 — PDS §5.4).
 *
 * ## The rule
 *
 * A **rule** finding is confirmed from the start: the target contradicts
 * itself, so nothing outside the target has to be right for it to be a defect
 * (D-041). Its shield **falls** on its own.
 *
 * A **value** finding is a suspicion: the target disagrees with something the
 * probe wrote down, so the probe may be the thing that is wrong. It waits for
 * a person to prove it.
 *
 * ## What this file holds
 *
 * **The card asks for a proof only while there is a suspicion to prove.** A
 * card that said *"prove it again"* about a finding the screen calls
 * **confirmed** would be two answers to one question — and the boss's bar
 * would say the shield has **fallen** while the card asks for a proof.
 *
 * **Rule 9.** Every guard here is shown to fail: the mutation comment on
 * each test says which line of the implementation has to change for the test
 * to go red.
 */

const TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** A hunt with a full pool and one raid broken. */
function aState(overrides: Partial<CampaignState> = {}): CampaignState {
  return {
    id: 'campaign-1',
    name: 'the hunt',
    startedAt: 1_700_000_000_000,
    budget: { total: 150, spent: 20, reserved: 0, remaining: 130 },
    boss: { shields: 5, broken: 1 },
    shields: [],
    waves: [],
    currentRaid: 'm1-guard-the-gate',
    untouched: RAID_ORDER,
    findings: 1,
    reports: 1,
    clues: [],
    complete: false,
    ...overrides,
  }
}

/** The view of a hunt — what the card on the hunt's screen reads. */
function aView(
  state: CampaignState = aState(),
  cards: readonly CampaignCardView[] = [],
): ReturnType<typeof buildCampaignView> {
  return buildCampaignView({
    state,
    cards,
    leads: LEADS,
    looks: LOOKS,
    raids: RAID_ORDER,
    target: TARGET,
  })
}

/** A card, in the state a person may do something about it in. */
function aCard(overrides: Partial<CampaignCardView> = {}): CampaignCardView {
  const { canConfirm, canReject, ...rest } = overrides
  return {
    runId: 'run-1',
    raidId: 'm1-price-check',
    leadId: 'price-one-line-total',
    checkIndex: 0,
    kind: 'amounts_match',
    strength: 'rule',
    says: 'the total equals the lines above it',
    reason: 'the total is 470 and the lines add up to 420',
    reasonHeadline: 'the total is 470 and the lines add up to 420',
    canProveAgain: true,
    canConfirm: canConfirm ?? false,
    canReject: canReject ?? false,
    ...rest,
  }
}

describe('the card asks for a proof only while there is a suspicion', () => {
  it('asks for a proof when the finding is a suspicion', () => {
    // Mutation: the card asking for no proof at all makes this red — a
    // suspicion nobody is asked to prove is a suspicion nobody can confirm.
    const view = aView(aState(), [aCard({ reviewStatus: 'needs_review' })])

    expect(nextMoveForHunt({ view, running: false, prepared: false }).state).toBe('prove-card')
  })

  it('does not ask for a proof of a finding that is already confirmed', () => {
    // Mutation: **M2286** — the card's "is it still a suspicion?" question
    // being dropped ⇒ this goes red ✅ ✅.
    //
    // A **rule** finding is confirmed from the start (D-041), and its shield
    // has fallen — so the card must not ask the player to prove it again.
    const view = aView(aState(), [aCard({ reviewStatus: 'verified' })])

    const move = nextMoveForHunt({ view, running: false, prepared: false })
    expect(move.state).not.toBe('prove-card')
  })

  it('does not ask for a proof of a finding a person has rejected', () => {
    // Mutation: **M2287** — the card asking for the proof of a rejected
    // finding ⇒ this goes red ✅ ✅.
    const view = aView(aState(), [aCard({ reviewStatus: 'rejected' })])

    expect(nextMoveForHunt({ view, running: false, prepared: false }).state).not.toBe('prove-card')
  })

  it('does not ask for a proof of a finding nobody may prove again', () => {
    // A run that names no lead cannot be rebuilt, so it cannot be proved.
    // The card says so rather than offering a button that cannot work.
    const view = aView(aState(), [
      aCard({ canProveAgain: false, reviewStatus: 'needs_review' }),
    ])

    expect(nextMoveForHunt({ view, running: false, prepared: false }).state).not.toBe('prove-card')
  })
})
