import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import {
  HUNT_REGIONS,
  MISSION_REGIONS,
  cardRegion,
  regionSelector,
} from '@/domain/arena/next-move'

/**
 * The next-move card must **point at something that is really there**
 * (PDS §6.2: *"the card must link to an element that really exists, and
 * pressing it must do something visible"*).
 *
 * ## What was broken
 *
 * The card looked its target up with `getElementById` — and **every** element
 * on these screens carries `data-testid` ⇒ ⇒ **all nine regions resolved to
 * `NULL`** ⇒ and the button scrolled nowhere ⇒ a card that said *"do this"*
 * and did nothing.
 *
 * ## What this file holds
 *
 * **The two lists, held together** ✅ ✅ — the same rule the app catalogue
 * uses (two lists, one test — D-108) ✅ ✅:
 *
 * - the **domain** owns the region names (`HUNT_REGIONS`, `MISSION_REGIONS`,
 *   `cardRegion`) ✅ ✅;
 * - the **screens** declare them with `data-region` ✅ ✅;
 * - **this test** says the screen declares every name the domain can point
 *   at ✅ ✅.
 *
 * **And the card finds its target the way the screen declares it** ✅ ✅ — by
 * `data-region` ✅ — which is what the e2e proves for real ✅ ✅
 * (`e2e/campaign.spec.ts` — *"the card takes the player to its target"*) ✅.
 *
 * ## What this file cannot prove
 *
 * **That the region is where the player thinks it is** ✅ — that is the e2e's
 * job ✅ ✅. This file proves the **name** is shared ✅; the e2e proves the
 * **behaviour** ✅.
 */

/** The hunt's screen. */
const HUNT = readFileSync(
  fileURLToPath(new URL('../../src/app/campaign/campaign-client.tsx', import.meta.url)),
  'utf-8',
)

/** The mission door's screen. */
const DOOR = readFileSync(
  fileURLToPath(new URL('../../src/app/arena/[missionId]/run-panel.tsx', import.meta.url)),
  'utf-8',
)

/** The card that points at them. */
const CARD = readFileSync(
  fileURLToPath(new URL('../../src/app/_components/next-move-card.tsx', import.meta.url)),
  'utf-8',
)

/** The domain that owns the names. */
const DOMAIN = readFileSync(
  fileURLToPath(new URL('../../src/domain/arena/next-move.ts', import.meta.url)),
  'utf-8',
)

/**
 * The source **without its comments** — the code, not the prose about it.
 *
 * **A guard that reads the whole file reads the comments too** ✅ — and this
 * file's own subject is a sentence in a comment ✅ ✅ (the card says which way
 * it used to look) ✅ ⇒ a guard that matched the word would be **red for the
 * wrong reason** ✅ ⇒ and a guard that is red for the wrong reason teaches
 * nobody anything ✅ ✅.
 *
 * So the comments are **blanked first** ✅ ✅ — the same move the extension's
 * impact extractors make before they read a file ✅ ✅.
 */
function codeOnly(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

describe('the next-move card points at regions that exist', () => {
  it('declares every hunt region on the hunt’s own screen', () => {
    for (const name of Object.values(HUNT_REGIONS)) {
      expect(codeOnly(HUNT), `the hunt's screen does not declare ${name}`).toContain(
        `data-region="${name}"`,
      )
    }
  })

  it('declares every mission region on the mission door’s own screen', () => {
    for (const name of Object.values(MISSION_REGIONS)) {
      expect(codeOnly(DOOR), `the mission door does not declare ${name}`).toContain(
        `data-region="${name}"`,
      )
    }
  })

  it('finds its target the way the screen declares it, and by no other way', () => {
    const card = codeOnly(CARD)
    // **The selector is the domain's** ✅ ✅ — the card spells no string of its
    // own ✅ ⇒ the hunt's language guard ✅ ✅ finds no sentence in the card
    // ✅ ✅ (a CSS selector is not a sentence ✅ ✅).
    expect(card).toContain('regionSelector(action.region)')
    expect(regionSelector('campaign-market')).toBe('[data-region="campaign-market"]')
    // **The old way is gone** — and it is the way that found nothing.
    expect(card).not.toContain('document.getElementById(')
  })

  it('spells no region name of its own', () => {
    // **Every name comes from the table above** ✅ — a name typed into the
    // builders would be a name the screens do not know ✅ ⇒ the card would
    // point at nothing ✅ ⇒ and nothing would say so ✅.
    expect(codeOnly(DOMAIN)).not.toMatch(/region: '/)
  })

  it('never lets the pointer look like the thing it points at', () => {
    const card = codeOnly(CARD)
    // **The card's own button carries the region it points at** ✅ ✅ — under
    // **its own name** ✅ ✅. The card's query is `[data-region="…"]` ✅ ✅ ⇒
    // and the button **comes first in the page** ✅ ✅ ⇒ ⇒ a button that
    // carried `data-region` too ✅ ✅ ⚠️ ✅ would be what the query found ✅ ✅
    // ⚠️ ✅ ⇒ ⇒ the card would scroll to **itself** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the
    // bug this task fixed would come back wearing a new name ✅ ✅.
    expect(card).toContain('data-target-region={action.region}')
    expect(card).not.toMatch(/data-region=\{action\.region\}/)
  })

  it('asks the domain where a card lives, so the two cannot drift', () => {
    expect(codeOnly(HUNT)).toContain('data-region={cardRegion(card)}')
    expect(cardRegion({ runId: 'run-1', checkIndex: 2 })).toBe('card-run-1-2')
  })
})
