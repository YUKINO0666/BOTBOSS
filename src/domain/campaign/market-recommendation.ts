import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { checkStrength, type PlanCheck } from '@/domain/verification/checks'

/**
 * The market's recommendation: **one** probe out of the ones on sale, and
 * **one** line of reason (M10-T8 — GAME.md §8 ข้อ J, *"the market recommends
 * one probe"*).
 *
 * **The word the player buys is the vocabulary's word** ✅ ✅ — the market's
 * own reasons name it ✅ ✅, so the word is written down in **one** place ✅ ✅
 * (D-150 ✅ ✅).
 *
 * ## The problem this answers
 *
 * The market sells six probes with a real price, a real risk and a real
 * reason, and the player had **no information to choose with** except the
 * price. So the market recommends one of them — **on the card of one probe**,
 * never as a button that is the only one that works: every probe on sale
 * keeps its own button, and a player who disagrees with the advice still has
 * six things to choose from.
 *
 * ## Where the advice comes from
 *
 * From **data that really exists**, and from nothing else. Two facts the game
 * already has:
 *
 * - **how many checks a probe carries** — a probe that checks three things
 *   reads more of the shop than one that checks one, so it is the one most
 *   likely to find something;
 * - **the strength of those checks** — a **rule** compares the target's *own*
 *   numbers with each other, so a failure of it is the target contradicting
 *   itself; a **value** compares what was read with what the plan wrote down,
 *   so its failure may be the plan's own mistake. The strength is a property
 *   of the check's **kind**, looked up in code (D-041/D-045) — so neither a
 *   plan nor a recommendation can promote a guess into a confirmed bug.
 *
 * And the **price**, which the pool makes scarce: among probes that check as
 * much as each other, the one that verifies the most per action is the
 * better buy.
 *
 * ## Where the advice may not come from
 *
 * **Not from the answer key.** The defect a probe is aimed at is the thing
 * the player is supposed to find, and it never reaches the browser (D-023
 * rule 3). So **the shape this module reads has no field for it**: there is
 * nothing to read, and a recommendation built from a probe's aim would tell
 * the player where the bug is without looking. The words this module writes
 * say **how much a probe checks** and **how strong a failure of it would be**
 * — never **what it looks for**.
 *
 * ## The comparison, and how a tie is broken
 *
 * The market compares two probes in a fixed order, and the **first** thing
 * they differ on is the fact the recommendation is made on:
 *
 * 1. **how many checks** — more is better;
 * 2. **the strength** — a probe carrying a **rule** beats one carrying only
 *    values;
 * 3. **how much each action buys** — the most checks per action, compared
 *    without floating point, because the pool's numbers are small and a
 *    recommendation that drifted with a rounding error could not be
 *    reproduced;
 * 4. **the market's own order** — and this is the **documented tie-break**:
 *    when two probes are the same in every fact above, the one the market
 *    **lists first** is the one recommended, because the order is the last
 *    fact the market really has. The order is the order of the list the
 *    caller handed over, so the same market always gives the same answer.
 *
 * ## An absent recommendation is honest
 *
 * There is nothing to recommend when the market has **nothing to compare**:
 * an empty market, a market of one probe, or a market whose probes do not
 * say how many checks they carry or how strong they are. A probe the market
 * cannot weigh is never the one it recommends, and a market that cannot tell
 * its probes apart says **nothing** rather than inventing an opinion. An
 * honest nothing beats a made-up one — a player who follows a fabricated
 * recommendation learns to trust a thing that is not true.
 *
 * Pure: it reads plain numbers and returns plain data. It opens no database,
 * no file and no browser.
 */

/**
 * What the market knows about one probe on sale.
 *
 * **The first four fields are the market lead's own fields** — the shape
 * `src/domain/campaign/campaign-view.ts` already builds (`CampaignMarketLead`),
 * so a market can be handed over as it is.
 *
 * **The last two are the two facts the recommendation needs**, and they are
 * **optional on purpose**: a market that does not say how many checks a
 * probe carries, or how strong those checks are, has nothing to weigh that
 * probe on — and such a probe is never the one the market recommends.
 */
export type MarketProbeFacts = {
  /** The probe's own name — the lead's id. */
  readonly id: string
  /** What the probe is called, in English. */
  readonly titleEn: string
  /** What the probe is called, in Thai. */
  readonly titleTh: string
  /** How many actions the probe costs. */
  readonly cost: number
  /**
   * How many checks the probe carries.
   *
   * Absent when the market does not say — and a probe the market cannot
   * count is a probe the market cannot recommend.
   */
  readonly checks?: number
  /**
   * The strongest check the probe carries.
   *
   * `rule` — at least one of its checks is a **rule**: a relation between
   * the target's own numbers, so a failure of it is the target contradicting
   * itself (D-041).
   *
   * `value` — every one of its checks compares what was read with something
   * the plan wrote down, so a failure may be the plan's own mistake.
   *
   * Absent when the market does not say.
   */
  readonly strength?: 'rule' | 'value'
}

/**
 * The fact the recommendation was made on.
 *
 * A **key**, never a sentence: the words are looked up in
 * `RECOMMENDATION_WORDS`, so the same fact always says the same thing and
 * the page writes none of its own.
 */
export type RecommendationFact =
  /** The probe checks more of the shop than the others on sale. */
  | 'most_checks'
  /** The probe compares the shop with its own numbers. */
  | 'strongest_evidence'
  /** The probe verifies the most for the actions it costs. */
  | 'best_value'
  /** The others are the same; this is the one the market lists first. */
  | 'first_listed'

/**
 * The words on the recommendation, in both languages.
 *
 * **Looked up, never assembled.** A sentence built out of the numbers would
 * change with the market, and a sentence that changes is a sentence no test
 * can hold. These are the market's own words, one pair per fact, and the
 * fact decides which pair is shown.
 *
 * **And they say what the probe checks, never where the bug is.** None of
 * them names a defect, a symptom or a place — the player is the one who
 * finds those (D-023 rule 3).
 */
export const RECOMMENDATION_WORDS: Record<
  RecommendationFact,
  { readonly en: string; readonly th: string }
> = {
  most_checks: {
    en: `It reads more of the shop than the other ${GAME_WORDS.probe.en}s on sale.`,
    th: `${GAME_WORDS.probe.th}นี้อ่านร้านได้มากกว่า${GAME_WORDS.probe.th}อื่นที่ขายอยู่`,
  },
  strongest_evidence: {
    en: 'It compares the shop with its own numbers, so a failure means the shop contradicts itself.',
    th: `${GAME_WORDS.probe.th}นี้เทียบร้านกับตัวเลขของร้านเอง ถ้าล้มก็แปลว่าร้านขัดกับตัวเอง`,
  },
  best_value: {
    en: 'It checks the most for the actions it costs.',
    th: `${GAME_WORDS.probe.th}นี้ตรวจได้มากที่สุดเมื่อเทียบกับจำนวนการกระทำที่ต้องจ่าย`,
  },
  first_listed: {
    en: `The other ${GAME_WORDS.probe.en}s are the same; this is the one the market lists first.`,
    th: `${GAME_WORDS.probe.th}อื่นเหมือนกันหมด ${GAME_WORDS.probe.th}นี้คือ${GAME_WORDS.probe.th}ที่ตลาดเรียงไว้ก่อน`,
  },
}

/**
 * The badge the recommendation wears.
 *
 * **Looked up, never assembled** ✅ ✅ — the page writes **no** words of its
 * own ✅ ✅ (a page's own copy would be a sentence no test could fail ✅ ✅).
 * And it says **what it is** — an **advice** ✅ ✅ — so a player never reads
 * it as a rule ✅ ✅: every probe on sale keeps its own button ✅ ✅.
 */
export const RECOMMENDATION_BADGE: { readonly en: string; readonly th: string } = {
  en: 'The market recommends this one',
  th: `ตลาดแนะนำ${GAME_WORDS.probe.th}นี้`,
}

/**
 * What the market recommends, and why.
 *
 * The reason carries **both languages**, because the room reads both and a
 * reason that only had one of them would be half a sentence.
 */
export type MarketRecommendation = {
  /** The probe that is recommended — the lead's own id. */
  readonly leadId: string
  /** The one line of reason, in English and in Thai. */
  readonly reason: { readonly en: string; readonly th: string }
}

/**
 * A probe the market can weigh.
 *
 * **Every field here is a fact the market really has**, and the narrowing
 * that produced it is the guard: a probe with no count, no strength or no
 * price cannot be compared with anything, so it never becomes one of these.
 */
type Weighable = {
  readonly id: string
  readonly cost: number
  readonly checks: number
  readonly strength: 'rule' | 'value'
  /** Where the probe sits in the market's own list — the last tie-break. */
  readonly index: number
}

/**
 * The probe the market recommends — or **nothing**, when it has nothing to
 * compare.
 *
 * ## The rule
 *
 * The market compares the probes it can weigh, in the order the module's own
 * docstring names, and the **first** thing two of them differ on is the fact
 * the reason is looked up by. The same market always gives the same answer,
 * and the answer says why.
 *
 * ## What comes back
 *
 * - a recommendation, when the market has **at least two** probes it can
 *   weigh and one of them is better than every other;
 * - `undefined`, when it has **nothing to compare** — an empty market, a
 *   market of one, or a market whose probes do not say how many checks they
 *   carry or how strong those checks are.
 *
 * It never throws: a market that cannot be weighed is a market with no
 * recommendation, not a crash.
 */
export function recommendMarketProbe(
  probes: readonly MarketProbeFacts[],
): MarketRecommendation | undefined {
  const weighable = probes
    .map((probe, index) => weighableOf(probe, index))
    .filter((entry): entry is Weighable => entry !== undefined)

  // **Nothing to compare.** One probe on sale is not a comparison, and a
  // market whose probes cannot be weighed is a market with no opinion.
  if (weighable.length < 2) return undefined

  const ranked = [...weighable].sort((a, b) => compare(a, b))
  const winner = ranked[0]!
  const runnerUp = ranked[1]!

  return {
    leadId: winner.id,
    reason: RECOMMENDATION_WORDS[decidingFact(winner, runnerUp)],
  }
}

/**
 * Can the market weigh this probe?
 *
 * **A probe the market cannot compare is never recommended.** It has to say
 * how many checks it carries and how strong those checks are, and it has to
 * have a price: the price is what the last comparison is made on.
 */
function weighableOf(probe: MarketProbeFacts, index: number): Weighable | undefined {
  if (probe.checks === undefined || !Number.isFinite(probe.checks) || probe.checks <= 0) {
    return undefined
  }
  if (probe.strength !== 'rule' && probe.strength !== 'value') return undefined
  if (!Number.isFinite(probe.cost) || probe.cost <= 0) return undefined
  return { id: probe.id, cost: probe.cost, checks: probe.checks, strength: probe.strength, index }
}

/**
 * Which of two probes is the better buy — **the smaller number wins**.
 *
 * The order is the module's own: how many checks, then how strong, then how
 * much each action buys, and then the market's own order. The last one is
 * the **documented tie-break**: two probes that are the same in every fact
 * above are the same probe as far as the market is concerned, and the one
 * the market lists first is the one it recommends.
 */
function compare(a: Weighable, b: Weighable): number {
  if (a.checks !== b.checks) return b.checks - a.checks
  // **The stronger probe comes first**, so the stronger one is the *smaller*
  // number here: a rule outranks a value.
  const strength = rank(b.strength) - rank(a.strength)
  if (strength !== 0) return strength
  const value = b.checks * a.cost - a.checks * b.cost
  if (value !== 0) return value
  return a.index - b.index
}

/**
 * How strong a failure of a probe of this strength would be.
 *
 * A **rule** outranks a **value**: a rule's failure is the target
 * contradicting itself, and a value's failure may be the plan's own mistake.
 */
function rank(strength: 'rule' | 'value'): number {
  return strength === 'rule' ? 1 : 0
}

/**
 * The fact the recommendation was made on — the **first** thing the winner
 * and the runner-up differ on.
 *
 * It is the same order `compare` uses, so the reason and the choice can
 * never disagree: the reason always names the comparison that decided it.
 */
function decidingFact(winner: Weighable, runnerUp: Weighable): RecommendationFact {
  if (winner.checks !== runnerUp.checks) return 'most_checks'
  if (winner.strength !== runnerUp.strength) return 'strongest_evidence'
  if (winner.checks * runnerUp.cost !== runnerUp.checks * winner.cost) return 'best_value'
  return 'first_listed'
}

/**
 * The two facts the recommendation needs, read from a probe's **plan**.
 *
 * The count is the plan's own number of checks, and the strength is the
 * strength of the check's **kind** — which is a property of the kind, looked
 * up in code, so a plan cannot promote its own guess into a rule (D-041).
 *
 * **A plan with no checks has no strength**: there is nothing to judge, and
 * a probe that verifies nothing is never the one the market recommends.
 */
export function probeFactsFromPlan(plan: {
  readonly checks: readonly PlanCheck[]
}): { readonly checks: number; readonly strength?: 'rule' | 'value' } {
  if (plan.checks.length === 0) return { checks: 0 }
  const strength = plan.checks.some((check) => checkStrength(check) === 'rule') ? 'rule' : 'value'
  return { checks: plan.checks.length, strength }
}
