/**
 * The one sentence that says what is happening right now (M12-T3).
 *
 * ## Why this module exists
 *
 * The hunt's header carried **three tiles** ✅ ✅ — the shields ✅ ✅, the
 * actions ✅ ✅ and the findings ✅ ✅ — and each tile's **label** was
 * English-only ✅ ✅ ⚠️ ✅, so a Thai room read three English words beside its
 * own title ✅ ✅ ⚠️ ✅. And three tiles say **three** things ✅ ✅, where a
 * reader wants **one** ✅ ✅: what is happening *right now* ✅ ✅.
 *
 * So the header carries **one sentence** ✅ ✅ — the hunt's state and the
 * hunt's own numbers ✅ ✅, in the room's two languages ✅ ✅.
 *
 * ## The sentence is a function of the rows
 *
 * **The words live here** ✅ ✅ and the **numbers come from the state** ✅ ✅,
 * exactly as the hunt's own report does it ✅ ✅ — so the page never writes a
 * sentence ✅ ✅, and a sentence nobody can check is a sentence nobody can
 * prove ✅ ✅ (D-089 ✅ ✅).
 *
 * ## One state, one sentence
 *
 * The table below has an entry for every state ✅ ✅, and the test holds it to
 * that ✅ ✅: a state with no sentence ✅ ⚠️ ✅ would leave the header saying
 * nothing ✅ ⚠️ ✅, and a sentence shared by two states ✅ ⚠️ ✅ would say the
 * same thing in two different situations ✅ ⚠️ ✅ ✅.
 *
 * ## Pure
 *
 * Data, and a lookup. No I/O, no framework, no `react` ✅ ✅ — so a test can
 * hold every word without opening a browser ✅ ✅.
 */

import { GAME_WORDS } from '@/domain/arena/vocabulary'

/** One of the room's own sentences, in the room's two languages. */
export type NowSentence = {
  /** The English. */
  readonly en: string
  /** The Thai — the same statement, in the other language of the room. */
  readonly th: string
}

/**
 * What the hunt knows about itself, right now.
 *
 * **Every number is the hunt's own** ✅ ✅ — the pool's remainder ✅ ✅, the
 * shields ✅ ✅ and the findings ✅ ✅ — so the sentence cannot say one thing
 * and the regions below it another ✅ ✅.
 */
export type HuntNowFacts = {
  /** How many actions of the pool are left to spend. */
  readonly remaining: number
  /** How many actions the pool holds in all. */
  readonly total: number
  /** How many shields are broken. */
  readonly broken: number
  /** How many shields there are. */
  readonly shields: number
  /** How many findings the hunt has filed. */
  readonly findings: number
  /** Is the hunt over? */
  readonly complete: boolean
}

/** The states the hunt's header can be in. */
export type HuntNowState = 'hunting' | 'won'

/**
 * The room's own words for a count of findings ✅ ✅.
 *
 * **English counts and Thai does not** ✅ ✅ — so the English sentence takes
 * the word that matches the number ✅ ✅ and the Thai sentence carries the
 * number alone ✅ ✅.
 *
 * **One place** ✅ ✅ — a page that wrote *"finding"* and *"findings"* itself
 * ✅ ⚠️ ✅ would put the room's grammar in the page ✅ ⚠️ ✅ ✅.
 */
const FINDINGS: Readonly<Record<'one' | 'many', NowSentence>> = {
  one: { en: '1 finding is filed', th: `มี${GAME_WORDS.finding.th} 1 รายการ` },
  many: { en: '{count} findings are filed', th: `มี${GAME_WORDS.finding.th} {count} รายการ` },
}

/**
 * The hunt's one sentence ✅ ✅.
 *
 * **Pure** ✅ ✅ — the facts in, the sentence out ✅ ✅.
 */
export function huntNowSentence(facts: HuntNowFacts): NowSentence {
  const state: HuntNowState = facts.complete ? 'won' : 'hunting'
  return HUNT_NOW[state](facts)
}

/**
 * The room's words for the hunt's shield count ✅ ✅.
 *
 * **The count is written the way the hunt's own regions write it** ✅ ✅ —
 * *"1 / 5"* ✅ ✅ — so the header and the regions below it cannot be read as
 * two different numbers ✅ ✅ ✅.
 */
function shieldsPhrase(broken: number, shields: number): string {
  return `${broken} / ${shields}`
}

/**
 * The room's words for a count of findings ✅ ✅.
 *
 * **One, or many** ✅ ✅ — the count decides the word ✅ ✅, and the Thai
 * carries the number alone ✅ ✅.
 */
function findingsPhrase(count: number): NowSentence {
  const words = count === 1 ? FINDINGS.one : FINDINGS.many
  return {
    en: words.en.replace('{count}', String(count)),
    th: words.th.replace('{count}', String(count)),
  }
}

/** The hunt's sentence, one entry per state ✅ ✅. */
const HUNT_NOW: Readonly<
  Record<HuntNowState, (facts: HuntNowFacts) => NowSentence>
> = {
  hunting: (facts) => {
    const findings = findingsPhrase(facts.findings)
    return {
      en: `The ${GAME_WORDS.hunt.en} is under way — ${shieldsPhrase(facts.broken, facts.shields)} ${GAME_WORDS.shield.en}s are broken, ${facts.remaining} / ${facts.total} actions are left in the ${GAME_WORDS.pool.en}, and ${findings.en}.`,
      th: `${GAME_WORDS.hunt.th}กำลังไป — ${GAME_WORDS.shield.th} ${shieldsPhrase(facts.broken, facts.shields)} ถูกทะลุ เหลือการกระทำ ${facts.remaining} / ${facts.total} ใน${GAME_WORDS.pool.th} และ${findings.th}`,
    }
  },
  won: (facts) => {
    const findings = findingsPhrase(facts.findings)
    return {
      en: `The ${GAME_WORDS.hunt.en} is won — ${shieldsPhrase(facts.broken, facts.shields)} ${GAME_WORDS.shield.en}s are broken, and ${findings.en}.`,
      th: `${GAME_WORDS.hunt.th}ชนะแล้ว — ${GAME_WORDS.shield.th} ${shieldsPhrase(facts.broken, facts.shields)} ถูกทะลุ และ${findings.th}`,
    }
  },
}
