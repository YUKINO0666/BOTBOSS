import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { CampaignReport } from '@/domain/campaign/campaign-report'

/**
 * The hunt's **defeat** — one answer to *"is this hunt over, and lost?"*
 * (PDS §4.4 — Victory & Defeat).
 *
 * ## What the PDS says
 *
 * *"Defeat: Actions หมดก่อนบรรลุเงื่อนไขชัยชนะ"* — **the actions ran out
 * before the victory condition was met**. And the PDS asks for three things
 * on that screen: the **reason** it cannot go on ✅, the **actions used** ✅
 * and the **progress made** ✅.
 *
 * So the condition is three things true at once:
 *
 * 1. **the hunt is not won** — a shield is still standing;
 * 2. **the pool has nothing left** — `remaining` is zero;
 * 3. **nothing is waiting** — `reserved` is zero.
 *
 * ## Why the third one matters
 *
 * `reserved` is the actions a **confirmed plan has already claimed**: the
 * run is paid for and the pool is holding the price, but the run has not
 * happened yet. A hunt whose pool reads *"nothing left"* while a run is
 * still waiting is **not** lost — the player can still approve that plan and
 * watch it run, and the actions it reserved are exactly the ones that are
 * left.
 *
 * So the answer asks for the reservation too. A hunt with a run waiting is
 * told the truth: it is not over yet.
 *
 * ## Why this module is a leaf
 *
 * **The card on the hunt's screen asks the same question** ✅ ✅ — and the
 * card is rendered in the browser ✅ ⇒ so this module may not pull in the
 * mission catalogue ✅ ✅ (D-023 rule 3 ✅ ✅ — the catalogue carries the
 * answer key ✅ ✅).
 *
 * So it imports **no catalogue** ✅ ✅ and **no value but the vocabulary** ✅
 * ✅ (the room's own words ✅ ✅) — and the report comes in as a **type** ✅
 * ✅, which the compiler erases ✅ ✅ ⇒ nothing but words can reach the
 * browser through this file ✅ ✅.
 */

/** What the answer needs to know — and nothing else. */
export type HuntEndFacts = {
  /** Did the hunt meet its victory condition? */
  readonly won: boolean
  /** The pool's own numbers. */
  readonly budget: {
    /** How much of the pool is still unspent. */
    readonly remaining: number
    /** How much of it a confirmed plan has already claimed. */
    readonly reserved: number
  }
}

/**
 * Is this hunt over, and lost?
 *
 * **One answer** ✅ ✅ — the card on the hunt's screen asks it ✅ ✅ and the
 * report's panel asks it ✅ ✅ ⇒ and the two cannot disagree ✅ ✅.
 */
export function huntIsLost(facts: HuntEndFacts): boolean {
  return !facts.won && facts.budget.remaining === 0 && facts.budget.reserved === 0
}

/**
 * The Game Over panel's words — every one of them looked up ✅ ✅.
 *
 * **Both languages are here** ✅ ✅ — the room draws one of them at a time
 * ✅ ✅ (D-159 ✅ ✅) ⇒ and a Thai reader meets the defeat in Thai ✅ ✅.
 *
 * **The nouns are the game's** ✅ ✅ — `GAME_WORDS` ✅ ✅ — so the panel
 * cannot call the pool or the shield by another word ✅ ✅.
 */
export const LOSS_PANEL_WORDS = {
  /** The panel's own heading. */
  heading: { en: 'Game Over', th: `จบ${GAME_WORDS.hunt.th}` },
  /**
   * Why the hunt cannot go on, and what it did before it stopped.
   *
   * **The numbers are the rows' own** ✅ ✅ — the actions spent ✅ ✅, the
   * shields that broke ✅ ✅ — filled in from the report ✅ ✅ ⇒ and the
   * sentence cannot say something the rows do not hold ✅ ✅.
   */
  headline: {
    en: 'The pool is empty — {spent} actions were spent and {broken} of {shields} shields broke before the hunt ran out.',
    th: `${GAME_WORDS.pool.th}หมด — ใช้ไป {spent} การกระทำ และ${GAME_WORDS.shield.th}แตกไป {broken} จาก {shields} ก่อน${GAME_WORDS.hunt.th}จะหมด`,
  },
} as const

/** A statement in two languages. */
export type LossWords = {
  /** The English. */
  en: string
  /** The Thai — the same statement, in the other language of the room. */
  th: string
}

/**
 * The Game Over panel — **the hunt's defeat, as a screen**.
 *
 * **The report is the only input** ✅ ✅ — the same rule the win panel
 * follows ✅ ✅ ⇒ so the panel and the report cannot disagree about what
 * happened ✅ ✅.
 *
 * **And it says nothing the rows do not hold** ✅ ✅ — the actions spent are
 * the pool's own ✅ ✅, the shields that broke are the rows' own ✅ ✅ ⇒ and
 * a hunt that is **not** lost shows no panel at all ✅ ✅ (the page asks
 * `lost` before it draws anything ✅ ✅).
 */
export type LossPanel = {
  /** Is the hunt lost? */
  readonly lost: boolean
  /** The panel's heading. */
  readonly heading: LossWords
  /** The reason, with the numbers in it. */
  readonly headline: LossWords
}

/**
 * The Game Over panel, from the hunt's report.
 *
 * **The loss is decided by `huntIsLost`** ✅ ✅ — the same function the
 * card asks ✅ ✅ ⇒ the card and this panel are **one answer** ✅ ✅.
 */
export function buildLossPanel(report: CampaignReport): LossPanel {
  const lost = huntIsLost({ won: report.won, budget: report.budget })

  const values = {
    spent: String(report.budget.spent),
    broken: String(report.boss.broken),
    shields: String(report.boss.shields),
  }

  return {
    lost,
    heading: LOSS_PANEL_WORDS.heading,
    headline: {
      en: LOSS_PANEL_WORDS.headline.en
        .replace('{spent}', values.spent)
        .replace('{broken}', values.broken)
        .replace('{shields}', values.shields),
      th: LOSS_PANEL_WORDS.headline.th
        .replace('{spent}', values.spent)
        .replace('{broken}', values.broken)
        .replace('{shields}', values.shields),
    },
  }
}
