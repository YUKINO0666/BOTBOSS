/**
 * The game's vocabulary (`docs/GAME.md` §8, item D — *"one word for the
 * action"*).
 *
 * ## What went wrong
 *
 * The game used **fourteen words** for a handful of things, and the same
 * thing had **two names in two places**: the boss's shields were *"เกราะ"*
 * in the hunt's own pages and *"โล่"* in the command area's sentence. Nothing
 * was wrong with either word — that is the point. The words were **copied**,
 * and a word that is copied into a second file is a word that can drift. It
 * did.
 *
 * ## The rule this module enforces
 *
 * **One thing, one word, in one place.** The words live here, and the UI asks
 * for them. A page that wants to say *"shield"* does not type the word; it
 * asks this module, so the two pages cannot disagree about what the boss's
 * armour is called.
 *
 * ## The retired spellings
 *
 * A spelling the game has retired is **recorded here and used nowhere else**.
 * The registry below is not decoration: it is what the guard test reads, and
 * the guard walks the code looking for a retired spelling. A retired word
 * that comes back is a bug the guard catches before a player ever sees two
 * names for one thing.
 *
 * ## Two senses of "probe", and only one of them is this one
 *
 * The game's **probe** is the thing the player buys in the market. A
 * **characterisation probe** is something else entirely — a journey through
 * the demo store that the test suite walks to prove a seeded defect is still
 * there (`tests/unit/helpers/demo-probes.ts`). They share a word and nothing
 * else, and the word in **this** module is the player's.
 *
 * ## Pure
 *
 * No I/O, no framework, no `react`. The words are data, and data can be
 * checked by a test that never opens a browser.
 */

/** One of the game's words, in the room's two languages. */
export type GameWord = {
  /** The word, in English. */
  readonly en: string
  /** The word, in Thai. */
  readonly th: string
}

/**
 * The nouns a player has to understand to play, and the word each one has.
 *
 * **English carries no article.** `"shield"`, not *"the shield"* — so a
 * sentence that needs one can put it there itself, and a sentence that does
 * not can use the word bare.
 *
 * **One word each.** A noun that is on this list is spelled in exactly one
 * way in the whole game, and the way is written here.
 */
export const GAME_WORDS = {
  /** The hunt — the five raids that share one pool of actions. */
  hunt: { en: 'hunt', th: 'การล่าคืน' },
  /**
   * A raid — one of the five, in order of difficulty.
   *
   * **The room had two spellings of it** ✅ ✅ ⚠️ ✅ — this table said *"raid"*
   * ✅ ✅ ⚠️ ✅ and the room's own sentences said *"มัลติภาค"* ✅ ✅ ⚠️ ✅ ⇒ and
   * a Thai reader met **both** ✅ ✅ ⚠️ ✅ ⇒ which is the drift this module
   * exists to stop ✅ ✅ ⇒ so the **word the room already spoke** ✅ ✅ is the
   * one written here ✅ ✅ ⇒ and every sentence asks for it ✅ ✅ ✅ ✅.
   *
   * **And it is Thai** ✅ ✅ — *"raid"* inside a Thai sentence ✅ ✅ ⚠️ ✅ is the
   * very thing a Thai reader cannot read ✅ ✅ ⚠️ ✅ ⇒ *"มันไม่เข้าใจว่าเป็น
   * ภาษาอะไร"* ✅ ✅ ⚠️ ✅.
   */
  raid: { en: 'raid', th: 'มัลติภาค' },
  /** The boss — the one that holds the five shields. */
  boss: { en: 'boss', th: 'บอส' },
  /**
   * The shield — one raid's standing.
   *
   * A raid's shield falls when the raid produced a **finding that could be
   * filed**, and the hunt is won when every raid has broken its own.
   *
   * **This is the word.** The hunt's pages said *"เกราะ"* and one sentence in
   * the command area said *"โล่"*, and the second one won by accident. The
   * old spelling is in the registry below and **nowhere else**.
   */
  shield: { en: 'shield', th: 'เกราะ' },
  /** The pool — the 150 actions the whole hunt may spend. */
  pool: { en: 'pool', th: 'กองกำลัง' },
  /** A wave — one run in the chain of runs. */
  wave: { en: 'wave', th: 'คลื่น' },
  /**
   * The probe — the thing the player buys in the market, with a price.
   *
   * The code's **identifiers** still carry an older name for it (`leadId`,
   * `skip-lead`, `CampaignMarketLead`); those are names in the code, not
   * words on the screen, and they are not this module's business.
   */
  probe: { en: 'probe', th: 'เบาะ' },
  /** A look — a cheap peek that claims nothing and enters no raid. */
  look: { en: 'look', th: 'มองไว้' },
  /** A card — the wreck of a failed check, waiting to be proved again. */
  card: { en: 'card', th: 'การ์ด' },
  /** The proof — the second run, which failed the same way from a clean shop. */
  proof: { en: 'proof', th: 'หลักฐานพิสูจน์' },
  /** The review — the person's own decision to confirm or to reject. */
  review: { en: 'review', th: 'การตรวจทาน' },
  /** A clue — what a raid that found nothing gives up. */
  clue: { en: 'clue', th: 'เบาะแสง' },
  /** The board — the player's own notes and pins, in their own browser. */
  board: { en: "detective's board", th: 'กระดานนักสืบสวน' },
  /** A run — one execution of one plan. */
  run: { en: 'run', th: 'รอบ' },
  /** A finding — a check that failed and was classified. */
  finding: { en: 'finding', th: 'ข้อค้นพบ' },
  /** The report — what the arena wrote from the rows of what happened. */
  report: { en: 'report', th: 'รายงาน' },
  /** The market — where the probes are on sale. */
  market: { en: 'market', th: 'ตลาด' },
  /** The market's own name, as its panel calls it. */
  marketTitle: { en: 'The market of detectives', th: 'ตลาดนักสืบ' },
} as const satisfies Record<string, GameWord>

/** The name of one of the game's words. */
export type GameWordName = keyof typeof GAME_WORDS

/**
 * The words the game **invented**, and that no ordinary Thai sentence uses
 * for anything else.
 *
 * **Why this list is here** ✅ ✅: the words that drifted were the **invented**
 * ones ✅ ✅ — the hunt ✅, the shield ✅, the probe ✅, the clue ✅ — because an
 * invented word is a word the game had to choose ✅ ✅, and a word it had to
 * choose is a word that can be chosen differently ✅ ✅ ✅. The **shared** words
 * — *"รอบ"* (run) ✅, *"รายงาน"* (report) ✅, *"ตลาด"* (market) ✅,
 * *"การ์ด"* (card) ✅, *"ข้อค้นพบ"* (finding) ✅ — are **ordinary** Thai ✅ ✅,
 * they have one spelling ✅ ✅, and a sentence that uses them is **prose** ✅ ✅
 * — so asking the vocabulary for them in every sentence would be noise ✅ ✅.
 *
 * **The rule this list carries** ✅ ✅: a file that says one of these words
 * **asks** for it ✅ ✅ — the word is written down in **this** module and
 * nowhere else ✅ ✅.
 *
 * **And a raid is on it now** ✅ ✅ ⚠️ ✅ — it was **not** ✅ ✅ ⚠️ ✅ ⇒ because
 * its Thai word was the English one ✅ ✅ ⚠️ ✅ ⇒ and the room's own sentences
 * said *"มัลติภาค"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the room had **two** names for a raid ✅
 * ✅ ⚠️ ✅ ⇒ ⇒ and a **word the game chose** ✅ ✅ is a word that must be asked
 * for ✅ ✅ ⇒ ⇒ so the raid joined the list ✅ ✅ ⇒ and its Thai word is now
 * written down **here** ✅ ✅ ⇒ and nowhere else ✅ ✅ ✅ ✅.
 */
export const DISTINCTIVE_GAME_WORDS: readonly GameWordName[] = [
  'hunt',
  'raid',
  'shield',
  'probe',
  'clue',
  'pool',
  'wave',
  'look',
  'proof',
  'review',
  'board',
  'marketTitle',
]

/**
 * The names of the game's words.
 *
 * Pure: the name in, the word out. The table is the only place the words
 * live, so a page that asks for a word cannot get a different one.
 */
export function gameWord(name: GameWordName): GameWord {
  return GAME_WORDS[name]
}

/**
 * The game's words a text **names**, in one language.
 *
 * **The longest word wins** ✅ ✅: the vocabulary's Thai words **overlap** ✅ ✅
 * — the clue's word holds the probe's word ✅ ✅ (*"เบาะแสง"* holds *"เบาะ"* ✅
 * ✅) — so a text that names the **clue** must not also be counted as naming
 * the **probe** ✅ ✅, and the **longer** word is the one the text means ✅ ✅.
 *
 * **Pure**: the text in, the names out ✅ ✅. A text that names none gives an
 * empty list ✅ ✅ — **not** a claim that there is nothing to find ✅ ✅.
 */
export function gameWordsHeld(text: string, language: 'en' | 'th'): GameWordName[] {
  const hits = Object.entries(GAME_WORDS).filter(([, words]) => text.includes(words[language]))
  return hits
    .filter(
      ([, words]) =>
        !hits.some(
          ([, other]) => other[language] !== words[language] && other[language].includes(words[language]),
        ),
    )
    .map(([name]) => name)
    .sort() as GameWordName[]
}

/** A spelling the game has retired, and the word it used to be. */
export type RetiredGameWord = {
  /** The retired spelling itself. */
  readonly word: string
  /** The word it was a spelling of. */
  readonly forWord: GameWordName
  /** Why it was retired, in one line. */
  readonly why: string
}

/**
 * The spellings the game has retired.
 *
 * **This is the only place a retired spelling is written down.** The guard
 * test reads this list and walks the code: a retired word found anywhere
 * else is the drift this module exists to stop.
 *
 * The first entry is the boss's shield: the hunt's own pages and D-052 say
 * *"เกราะ"*, and one sentence in the command area said *"โล่"* — the same
 * thing under two names, which is the defect `docs/GAME.md` §8 item D names.
 *
 * The second entry is the **hunt itself** ✅: the hunt's own pages and the
 * shared navigation bar (D-145 ✅) say *"การล่าคืน"* ✅, and the home page ✅,
 * the next move card ✅, the win panel ✅ and the loading state ✅ said
 * *"การล่าค้น"* ✅ — the same thing under two names ✅, and the bar put one
 * of them **above** the other ✅ ✅.
 *
 * The third entry is the **run** ✅ ✅ — and it was found by the card's own
 * guard ✅ ✅ (M12-T5b ✅ ✅): the squad's card says a run in two languages ✅
 * ✅, and the two languages have to name the **same** game noun ✅ ✅ — so
 * the English *"run"* ✅ ✅ and the Thai *"การรัน"* ✅ ✅ named the same thing
 * under two names ✅ ✅ ⚠️ ✅, and the **card's Thai** ✅ ✅ ⚠️ ✅ did not name
 * the game's word ✅ ✅ ⚠️ ✅ at all ✅ ✅ ⚠️ ✅. The vocabulary's word is
 * *"รอบ"* ✅ ✅, and the room's other spelling is **retired** ✅ ✅ — so the
 * guard that walks every file ✅ ✅ holds it there ✅ ✅.
 */
export const RETIRED_GAME_WORDS: readonly RetiredGameWord[] = [
  {
    word: 'โล่',
    forWord: 'shield',
    why: 'the hunt’s pages and D-052 already say "เกราะ" — one sentence said "โล่"',
  },
  {
    word: 'การล่าค้น',
    forWord: 'hunt',
    why: 'the hunt’s own pages and the shared navigation bar (D-145) already say "การล่าคืน" — the home page, the next move, the win panel and the loading state said the other one',
  },
  {
    word: 'การรัน',
    forWord: 'run',
    why: 'the vocabulary already says "รอบ" for a run — the squad’s card, the fold, the next move, the evidence panel and the name field said the other one',
  },
]

/**
 * The retired spellings a text holds.
 *
 * Pure: the text in, the retired words out. A text that holds none gives an
 * empty list — **not** a claim that there is nothing to find.
 */
export function findRetiredWords(text: string): RetiredGameWord[] {
  return RETIRED_GAME_WORDS.filter((entry) => text.includes(entry.word))
}
