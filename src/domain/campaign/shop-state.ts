/**
 * When the shop is wiped, and when it is not.
 *
 * One demo store serves every raid of a campaign, and its state — the basket,
 * the accounts, the orders, the promotion code that sticks to the next
 * customer — survives from one run to the next. So a campaign has to say
 * **when the shop starts clean**, or a raid's numbers are the last raid's
 * numbers and nothing in the report says so.
 *
 * The policy is three rules, and they are not the same rule:
 *
 * 1. **The first wave of a raid wipes the shop.** The raid's route starts
 *    from a shop nobody has touched. A basket left behind by the price raid
 *    must not be the basket the inventory raid counts.
 * 2. **A re-verification wipes the shop.** A proof has to stand on its own:
 *    the same steps, from the same clean shop, so that "it happened again" is
 *    a fact about the shop and not about what the first run left behind.
 * 3. **Between the waves of one raid, the shop is left alone.** A wave that
 *    follows another is continuing the same journey, and the shop's own state
 *    is part of what the wave is looking at — the inventory raid's second wave
 *    searches for a product the first wave just bought out.
 *
 * Pure: it reads a wave's place in the hunt and says what to do with the
 * shop. The server does the wiping; this module says whether to wipe.
 */

/** What the shop should be like before a wave runs. */
export type ShopStateDecision = {
  /** Should the shop be wiped before the wave runs? */
  reset: boolean
  /** Why — in words the arena can show a player. */
  reason: string
}

/** What the server knows about the wave it is about to run. */
export type WaveContext = {
  /** The raid the wave belongs to. */
  raidId: string
  /** Has any wave of this raid already run? */
  raidHasRunBefore: boolean
  /** Is this wave a re-verification of an earlier finding? */
  isReverify: boolean
  /**
   * Is this wave a **quick look**?
   *
   * A look is a peek, not an attempt (D-125): it claims nothing, it enters no
   * raid, and it costs two actions. It is asked about here because a peek
   * must **not** wipe the shop — a two-action look that emptied the basket
   * the player had been building would cost more than it says.
   */
  isLook: boolean
}

/**
 * What to do with the shop before this wave runs.
 *
 * The order matters: a re-verification is wiped **even inside a raid**, so
 * the proof stands on its own.
 */
export function shopStateBefore(wave: WaveContext): ShopStateDecision {
  if (wave.isReverify) {
    return {
      reset: true,
      reason: 'a re-verification runs from a clean shop, so that what it finds is the shop and not what the last run left behind',
    }
  }

  // **A quick look never wipes the shop** (D-125). It is a peek: it shows
  // the shop as it is now, and it does not cost the player the basket they
  // have been building. A look that wiped the shop would be a raid's
  // first wave wearing a look's name.
  if (wave.isLook) {
    return {
      reset: false,
      reason: 'a quick look shows the shop as it is now — it does not wipe what you have built',
    }
  }

  if (!wave.raidHasRunBefore) {
    return {
      reset: true,
      reason: 'a raid starts from a clean shop, so its numbers are its own',
    }
  }

  return {
    reset: false,
    reason: 'this wave continues the raid, so the shop is left as the last wave left it',
  }
}
