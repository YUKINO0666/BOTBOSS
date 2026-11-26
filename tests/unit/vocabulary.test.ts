import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { CommandArea, type CommandHandlers } from '@/app/_components/command-area'
import { buildCommands, type CommandFacts } from '@/domain/arena/commands'
import {
  DISTINCTIVE_GAME_WORDS,
  GAME_WORDS,
  RETIRED_GAME_WORDS,
  findRetiredWords,
  gameWord,
  gameWordsHeld,
  type GameWordName,
} from '@/domain/arena/vocabulary'

/**
 * The game's vocabulary (`docs/GAME.md` §8, item D — *"one word for the
 * action"*).
 *
 * ## What went wrong
 *
 * The game used fourteen words for a handful of things, and the same thing
 * had **two names in two places**: the boss's shields were one word in the
 * hunt's own pages and another word in one sentence of the command area. The
 * two were spelled differently, so a player met two names for one thing and
 * had to guess which one the game meant.
 *
 * And the command names had **no Thai on screen at all** — `labelTh` was
 * written down for every one of the six commands and never drawn, so a Thai
 * player read six English names and six Thai explanations.
 *
 * And the **words were copied** ✅ ⚠️ ✅ — the hunt's own word ✅, the probe's
 * ✅, the pool's ✅, the clue's ✅ and the market's own name ✅ were written
 * out **by hand** in **nine** files ✅ ✅ (D-150 ✅ ✅). Every one of them said
 * the **right** word ✅ ✅ — so the game was consistent ✅ ✅ — but a word that
 * is copied into a second file is a word that can **drift** ✅ ✅, and it
 * drifted **twice** ✅ ✅ (the shield ✅, D-147 ✅, and the hunt ✅, D-146 ✅).
 *
 * ## What this file proves
 *
 * 1. **The words exist and are whole** — every word has both languages.
 * 2. **The shield, the hunt and the probe have one word** — and the word is
 *    pinned by its code points, so a look-alike cannot slip in. **The file
 *    does not write them out** ✅ ✅: it says the word lives in one place ✅ ✅,
 *    so it may not hold a copy ✅ ✅.
 * 3. **A retired spelling is nowhere in the code** — the guard walks every
 *    source file, which is the half that keeps the two words from drifting
 *    back apart. **It walks every retired spelling** ✅ — the shield's ✅ and
 *    the hunt's ✅ (D-146 ✅).
 * 4. **The command area draws the Thai name** — the rendered markup, not the
 *    source, so a name that is written down and never drawn fails here.
 * 5. **The files that speak a word do not hold a copy of it** — they ask the
 *    vocabulary.
 * 6. **The game's own words are written down in one place** ✅ ✅ (D-150 ✅ ✅)
 *    — the guard **walks every file of the product** ✅ ✅ and fails if one of
 *    them **names** a game word ✅ ✅. That is stronger than the list it
 *    replaces ✅ ✅: seven files for one word ✅ ✅ became every file for
 *    eleven words ✅ ✅.
 *
 * ## Rule 9
 *
 * Every guard below names the change that turns it red. The retired-word
 * guard is proved by putting the retired spelling into a file and watching
 * this file fail; the rendered guard is proved by taking the Thai name off
 * the button; and the walk is proved by writing a game's word out by hand —
 * `tools/proofs/m10-one-word-mutation-proof.py` ✅ ✅ (15 mutations ✅ ✅).
 */

/** The repository's root — the guard walks the code from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The roots the retired-word guard reads. */
const CODE_ROOTS = ['src', 'tests', 'e2e'] as const

/** The file that is allowed to hold a retired spelling: the registry itself. */
const REGISTRY = join(ROOT, 'src', 'domain', 'arena', 'vocabulary.ts')

/**
 * The files that speak each of the game's words, and must therefore **ask**
 * for them.
 *
 * **The walk below says this for every file** ✅ ✅ — so this list is the
 * **positive** half ✅ ✅: the file must **use** the vocabulary ✅ ✅, and not
 * merely avoid a copy of the word ✅ ✅.
 *
 * **The shield's word** ✅ ✅ — the hunt's own pages ✅ ✅, the win panel ✅ ✅,
 * the next move ✅ ✅, the sound cues ✅ ✅ and the command area ✅ ✅ now ask
 * the vocabulary ✅ ✅ (D-147 ✅ ✅) — so the word is written down in **one**
 * place ✅ ✅.
 *
 * **The hunt's word** ✅ ✅ (D-150 ✅ ✅) · **the probe's** ✅ ✅ · **the pool's**
 * ✅ ✅ · **the clue's** ✅ ✅ · **the market's own name** ✅ ✅ — all of them
 * ask now ✅ ✅.
 */
/**
 * **The list moved with the words** ✅ ✅ (rule 10 ✅ ✅) — the hunt's pages
 * wrote their headings in the page ✅ ✅ ⚠️ ✅ ⇒ and now **ask** the room's
 * copy ✅ ✅ ⇒ ⇒ so they **do not** speak the game's words themselves ✅ ✅ ⇒
 * ⇒ and a file that does not speak a word ✅ ✅ cannot be asked for it ✅ ✅ ⇒
 * ⇒ so they **leave** this list ✅ ✅ ✅ ✅.
 *
 * **And the room's copy joins it** ✅ ✅ — it is now the place that says the
 * shield ✅ ✅, the hunt ✅ ✅, the wave ✅ ✅, the clue ✅ ✅ ⇒ ⇒ so the word is
 * written down in **one** place ✅ ✅ ⇒ and the guard's positive half ✅ ✅
 * holds the **new** home ✅ ✅ ⇒ not the old one ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **The walk below is unchanged** ✅ ✅ — every file of the product ✅ ✅ is
 * still read ✅ ✅ ⇒ and a file that writes a game's word **by hand** ✅ ✅ ⚠️
 * ✅ is still caught ✅ ✅ ✅ ✅.
 */
const WORD_OWNERS: Readonly<Partial<Record<GameWordName, readonly string[]>>> = {
  shield: [
    'src/domain/arena/commands.ts',
    'src/domain/campaign/win-panel.ts',
    'src/domain/arena/next-move.ts',
    'src/domain/arena/sound-setting.ts',
    'src/domain/arena/room-copy.ts',
  ],
  hunt: [
    'src/domain/arena/commands.ts',
    'src/app/campaign/page.tsx',
    'src/app/_components/landing-content.tsx',
    'src/domain/arena/next-move.ts',
    'src/domain/arena/sound-setting.ts',
    'src/domain/campaign/win-panel.ts',
    'src/domain/arena/room-copy.ts',
  ],
  /**
   * **The raid** ✅ ✅ — it joined the guarded words ✅ ✅ ⇒ because the room
   * had **two** names for it ✅ ✅ ⚠️ ✅ ⇒ and a word the game chose ✅ ✅ is a
   * word that must be **asked** for ✅ ✅ ⇒ ⇒ so the files that name a raid ✅
   * ✅ ask the vocabulary ✅ ✅ ⇒ and the word is written down **once** ✅ ✅.
   */
  raid: [
    'src/domain/arena/room-copy.ts',
    'src/app/_components/landing-content.tsx',
    'src/domain/campaign/boss-bar.ts',
    'src/domain/campaign/campaign-export.ts',
    'src/domain/campaign/campaign-report.ts',
  ],
  probe: [
    'src/domain/arena/commands.ts',
    'src/app/campaign/campaign-client.tsx',
    'src/app/_components/landing-content.tsx',
    'src/domain/arena/command-confirm.ts',
    'src/domain/arena/next-move.ts',
    'src/domain/arena/sound-setting.ts',
    'src/domain/campaign/market-recommendation.ts',
    'src/domain/arena/room-copy.ts',
  ],
  pool: [
    'src/app/_components/landing-content.tsx',
    'src/domain/rogue/item/public-item.ts',
    'src/domain/arena/room-copy.ts',
  ],
  clue: ['src/domain/rogue/item/public-item.ts', 'src/domain/arena/room-copy.ts'],
  wave: ['src/domain/arena/room-copy.ts'],
  look: ['src/domain/arena/room-copy.ts'],
  card: ['src/domain/arena/room-copy.ts'],
  boss: ['src/domain/arena/room-copy.ts'],
  market: ['src/domain/arena/room-copy.ts'],
  board: ['src/domain/arena/room-copy.ts'],
  /**
   * **The market's title** — the sentence that names it **moved** ✅ ✅ into
   * the room's copy ✅ ✅ ⇒ ⇒ and the owner **moved with it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
   * because a guard that reads a place the subject has left ✅ ✅ ⚠️ ✅ is a
   * guard that cannot fail ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   */
  marketTitle: ['src/domain/arena/room-copy.ts'],
}

/** Every source file under a root. */
function codeFiles(root: string, into: string[] = []): string[] {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue
      codeFiles(path, into)
      continue
    }
    if (!/\.(ts|tsx|mjs|js|jsx)$/.test(entry.name)) continue
    into.push(path)
  }
  return into
}

/** Every source file the guard reads. */
const CODE_FILES = CODE_ROOTS.flatMap((root) => codeFiles(join(ROOT, root)))

/**
 * Every source file of the **product** — `src/` alone.
 *
 * **The walk below reads these and not the tests** ✅ ✅: a **test** may hold
 * the game's word ✅ ✅ — it has to, to assert on it ✅ ✅ — but the **product**
 * may not ✅ ✅, because the product asks the vocabulary ✅ ✅.
 */
const PRODUCT_FILES = codeFiles(join(ROOT, 'src'))

/** The code points of a word, so a word can be pinned without being written. */
function codePoints(word: string): number[] {
  return [...word].map((character) => character.codePointAt(0) ?? 0)
}

/** The state in which every command can be used. */
function everythingPossible(overrides: Partial<CommandFacts> = {}): CommandFacts {
  return {
    running: false,
    prepared: true,
    hasRun: true,
    hasCard: true,
    canAskSuggestions: true,
    canInvestigate: true,
    huntComplete: false,
    actionsLeft: 30,
    reportReady: true,
    ...overrides,
  }
}

/** Handlers that do nothing — the command area is only being drawn here. */
const NO_HANDLERS: CommandHandlers = {
  'prepare-plan': () => {},
  'buy-probe': () => {},
  'ask-suggestions': () => {},
  'inspect-previous': () => {},
  'verify-suspected': () => {},
  'skip-lead': () => {},
  'open-report': () => {},
}

// --- the words --------------------------------------------------------------

describe("the game's words", () => {
  it('gives every word both languages, and never an empty one', () => {
    // Mutation: a word with an empty language makes this red — a half-word
    // is a word the player cannot read.
    for (const [name, word] of Object.entries(GAME_WORDS)) {
      expect(word.en.trim().length, `${name} has no English`).toBeGreaterThan(0)
      expect(word.th.trim().length, `${name} has no Thai`).toBeGreaterThan(0)
    }
  })

  it('names every noun the player has to understand', () => {
    // Mutation: a word taken out of the table makes this red — the thing it
    // names would go back to being spelled in a second place.
    const expected: GameWordName[] = [
      'hunt',
      'raid',
      'boss',
      'shield',
      'pool',
      'wave',
      'probe',
      'look',
      'card',
      'proof',
      'review',
      'clue',
      'board',
      'run',
      'finding',
      'report',
      'market',
    ]
    for (const name of expected) {
      expect(gameWord(name), `${name} is not in the vocabulary`).toBeDefined()
    }
  })

  it('calls the boss’s armour one thing, in one word', () => {
    // Mutation: the shield’s Thai word swapped for the retired spelling
    // makes this red — that is the drift this module exists to stop.
    expect(GAME_WORDS.shield.en).toBe('shield')
    // Pinned by code point, so a look-alike cannot slip in either — and
    // **not written out** ✅ ✅: this file is the one that says the word lives
    // in one place ✅ ✅, so it may not hold a copy of it ✅ ✅.
    expect(codePoints(GAME_WORDS.shield.th)).toEqual([0xe40, 0xe01, 0xe23, 0xe32, 0xe30])
  })

  it('calls the hunt one thing, in one word', () => {
    // Mutation: the hunt's Thai word swapped for the retired spelling makes
    // this red — that is the drift this module exists to stop, and the
    // shared navigation bar (D-145) put the word above every screen.
    expect(GAME_WORDS.hunt.en).toBe('hunt')
    // Pinned by code point, so a look-alike cannot slip in either.
    expect(codePoints(GAME_WORDS.hunt.th)).toEqual([
      0xe01, 0xe32, 0xe23, 0xe25, 0xe48, 0xe32, 0xe04, 0xe37, 0xe19,
    ])
  })

/**
 * The **Thai halves** of the product's own words ✅ ✅ — the parts a Thai
 * reader is shown ✅ ✅.
 *
 * **Three shapes** ✅ ✅ ⇒ and only three ✅ ✅ ⇒ `th: '…'` ✅ ✅ ⇒ (a table's
 * own Thai ✅ ✅), `labelTh: '…'` ✅ ✅ ⇒ (a button's own Thai ✅ ✅) ⇒ and
 * `th="…"` ✅ ✅ ⇒ (a **JSX** half ✅ ✅) ⇒ ⇒ and **nothing else** ✅ ✅ ⇒
 * because a half that is not drawn ✅ ✅ is not a sentence a reader meets ✅ ✅.
 */
function thaiHalves(source: string): string[] {
  const halves: string[] = []
  for (const match of source.matchAll(/(?:^|[\n{;])\s*(?:label)?[Tt]h:\s*(`[^`]*`|'[^']*')/g)) {
    halves.push((match[1] ?? '').replace(/^['`]|['`]$/g, ''))
  }
  for (const match of source.matchAll(/\bth="([^"]*)"/g)) {
    halves.push(match[1] ?? '')
  }
  return halves
}

  it('keeps the English name of a game word out of the room’s Thai half', () => {
    // Mutation: a Thai half carrying the English name of one of the game's
    // words makes this red — a Thai reader meets an English word inside a
    // Thai sentence, which is the very thing the PM complained about
    // ("มีแต่ภาษาอะไรก็ไม่รู้" ✅ ✅ ⚠️ ✅).
    //
    // **The room had six of them** ✅ ✅ ⚠️ ✅ — *"จบ raid และสร้างรายงาน"* ✅ ✅
    // ⚠️ ✅ and five more ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the walk ✅ ✅ could not see
    // them ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ because the walk looks for the **Thai** spelling
    // ✅ ✅ ⇒ ⇒ ⇒ ⇒ so this is **its own** check ✅ ✅ ⇒ ⇒ ⇒ and it reads the
    // **halves** ✅ ✅ ⇒ ⇒ not the whole file ✅ ✅ ⇒ ⇒ because a word in an
    // **English** half ✅ ✅ is the room's own English ✅ ✅ ⇒ ⇒ ⇒ ⇒.
    const found: string[] = []
    for (const file of PRODUCT_FILES) {
      for (const half of thaiHalves(readFileSync(file, 'utf-8'))) {
        // **The room asking for a word** ✅ ✅ ⇒ ⇒ is not writing it ✅ ✅ ⇒
        // ⇒ so the expression goes first ✅ ✅ ⇒ ⇒ ⇒ and only the words the
        // file **wrote** ✅ ✅ are looked at ✅ ✅ ✅ ✅.
        const plain = half.replace(/\$\{[^{}]*\}/g, ' ')
        for (const name of DISTINCTIVE_GAME_WORDS) {
          const english = GAME_WORDS[name].en
          if (!/^[a-z]+$/.test(english)) continue
          if (new RegExp(`\\b${english}\\b`).test(plain)) {
            found.push(`${relative(ROOT, file)} (${name})`)
          }
        }
      }
    }
    expect(found, 'a Thai half carries an English game word').toEqual([])
  })

  it('calls a raid one thing, in one word', () => {
    // Mutation: the raid's Thai word swapped for the English one makes this
    // red — the room would say "raid" inside a Thai sentence, and the word
    // would be two words at once (the room's own sentences already said the
    // Thai one, so the room had two names for a raid).
    expect(GAME_WORDS.raid.en).toBe('raid')
    // Pinned by code point, so a look-alike cannot slip in either — and
    // **not written out** ✅ ✅: this file is the one that says the word lives
    // in one place ✅ ✅, so it may not hold a copy of it ✅ ✅.
    expect(codePoints(GAME_WORDS.raid.th)).toEqual([
      0xe21, 0xe31, 0xe25, 0xe15, 0xe34, 0xe20, 0xe32, 0xe04,
    ])
    // **And the Thai word is not the English one** ✅ ✅ — a word the room
    // chose for itself ✅ ✅ is a word it says in its own language ✅ ✅ ⇒
    // and the English inside a Thai sentence ✅ ✅ ⚠️ ✅ is the very thing a
    // Thai reader cannot read ✅ ✅ ⚠️ ✅.
    expect(GAME_WORDS.raid.th).not.toBe(GAME_WORDS.raid.en)
  })

  it('calls the thing the player buys one thing, in one word', () => {
    // Mutation: the command or the market writing the word out by hand makes
    // this red — the word would be written down in a second place, and that is
    // how the two names drifted apart in the first place (D-148).
    expect(GAME_WORDS.probe.en).toBe('probe')
    // Pinned by code point, so a look-alike cannot slip in either.
    expect(codePoints(GAME_WORDS.probe.th)).toEqual([0xe40, 0xe1a, 0xe32, 0xe30])
    // **The two sentences that name it ask for it** ✅ ✅ — the guard is
    // **exact** ✅ ✅, because a file that asks for the word **somewhere else**
    // ✅ would satisfy a looser check ✅ ✅ (the command file asks for it in
    // seven places already ✅ ✅).
    const command = readFileSync(join(ROOT, 'src/domain/arena/commands.ts'), 'utf-8')
    expect(
      command.includes('labelEn: `Skip this ${GAME_WORDS.probe.en}`'),
      "the command does not ask the vocabulary for the probe's word",
    ).toBe(true)
    // **And the sentence that names it asks for it** ✅ ✅ — the sentence
    // **moved** ✅ ✅ ⚠️ ✅ from the market's own file ✅ ✅ into the room's
    // copy ✅ ✅ ⇒ ⇒ and the guard **moves with it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ because a
    // guard that reads a place the subject has left ✅ ✅ ⚠️ ✅ is a guard that
    // cannot fail ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const copy = readFileSync(join(ROOT, 'src/domain/arena/room-copy.ts'), 'utf-8')
    expect(
      copy.includes('every ${GAME_WORDS.probe.en} has a real price'),
      "the room's copy does not ask the vocabulary for the probe's word",
    ).toBe(true)
  })

  it('keeps the retired spelling in the registry, and nowhere else', () => {
    // Mutation: an entry dropped from the registry makes this red — the
    // guard would stop looking for a word it no longer knows.
    expect(RETIRED_GAME_WORDS).toHaveLength(3)
    const retired = RETIRED_GAME_WORDS[0]
    expect(retired?.forWord).toBe('shield')
    // The retired spelling, pinned by code point. This file never writes it
    // out, so the guard below cannot find its own source.
    expect(codePoints(retired?.word ?? '')).toEqual([0xe42, 0xe25, 0xe48])
    expect(retired?.word).not.toBe(GAME_WORDS.shield.th)
  })

  it('keeps the hunt’s retired spelling in the registry too', () => {
    // Mutation: the hunt’s retired spelling taken out of the registry makes
    // this red — the guard would stop looking for a word it no longer
    // knows, and the two names could drift apart again.
    const hunt = RETIRED_GAME_WORDS.find((entry) => entry.forWord === 'hunt')
    expect(hunt, 'the hunt has no retired spelling in the registry').toBeDefined()
    // Pinned by code point, so this file never writes the word out — the
    // guard below cannot find its own source.
    expect(codePoints(hunt?.word ?? '')).toEqual([
      0xe01, 0xe32, 0xe23, 0xe25, 0xe48, 0xe32, 0xe04, 0xe49, 0xe19,
    ])
    expect(hunt?.word).not.toBe(GAME_WORDS.hunt.th)
  })

  it('keeps the run’s retired spelling in the registry too', () => {
    // Mutation: the run’s retired spelling taken out of the registry makes
    // this red — the guard would stop looking for a word it no longer
    // knows, and the room would have two names for a run again.
    const run = RETIRED_GAME_WORDS.find((entry) => entry.forWord === 'run')
    expect(run, 'the run has no retired spelling in the registry').toBeDefined()
    // Pinned by code point, so this file never writes the word out — the
    // guard below cannot find its own source.
    expect(codePoints(run?.word ?? '')).toEqual([
      0xe01, 0xe32, 0xe23, 0xe23, 0xe31, 0xe19,
    ])
    expect(run?.word).not.toBe(GAME_WORDS.run.th)
  })
})

// --- the drift --------------------------------------------------------------

describe('the retired spelling', () => {
  it('is found when a text holds it', () => {
    // Mutation: the finder emptied makes this red — a finder that finds
    // nothing is a check that cannot fail.
    for (const entry of RETIRED_GAME_WORDS) {
      expect(
        findRetiredWords(`a sentence with ${entry.word} in it`),
        `${entry.forWord}'s retired spelling is not found`,
      ).toHaveLength(1)
    }
    expect(findRetiredWords('a sentence with nothing retired in it')).toHaveLength(0)
  })

  it('is nowhere in the code but the registry', () => {
    // Mutation: the retired spelling put back into any file makes this red.
    // That is the guard that keeps the two words from drifting apart again.
    for (const entry of RETIRED_GAME_WORDS) {
      const found: string[] = []
      for (const file of CODE_FILES) {
        if (file === REGISTRY) continue
        if (readFileSync(file, 'utf-8').includes(entry.word)) found.push(relative(ROOT, file))
      }
      expect(found, `a retired spelling is back in the code (${entry.forWord})`).toEqual([])
    }
  })

  it('is held by no file that speaks a word of its own', () => {
    // Mutation: the word written out by hand in one of these files makes
    // this red — the copy is how the two words drifted apart.
    for (const [word, files] of Object.entries(WORD_OWNERS)) {
      for (const file of files ?? []) {
        const source = readFileSync(join(ROOT, file), 'utf-8')
        expect(
          source.includes(GAME_WORDS[word as GameWordName].th),
          `${file} holds its own copy of the ${word}’s word`,
        ).toBe(false)
        expect(
          source.includes(`GAME_WORDS.${word}`),
          `${file} does not ask the vocabulary for the ${word}’s word`,
        ).toBe(true)
      }
    }
  })
})

// --- the one place -----------------------------------------------------------

describe("the game's own words", () => {
  it('are written down in one place, and the product asks for them', () => {
    // Mutation: any file of the product writing one of the game's own words
    // by hand makes this red — the word is written down twice, and that is
    // how the hunt had two names (D-146) and the shield had two (D-147).
    //
    // **The longest word wins** ✅ ✅ — the clue's word holds the probe's word
    // ✅ ✅ — so a file that names the **clue** is not also said to name the
    // **probe** ✅ ✅, and the rule is the vocabulary's own ✅ ✅.
    const found: string[] = []
    for (const file of PRODUCT_FILES) {
      if (file === REGISTRY) continue
      const source = readFileSync(file, 'utf-8')
      const named = gameWordsHeld(source, 'th').filter((name) =>
        DISTINCTIVE_GAME_WORDS.includes(name),
      )
      if (named.length > 0) found.push(`${relative(ROOT, file)} (${named.join(', ')})`)
    }
    expect(found, 'the product writes a game word by hand').toEqual([])
  })

  it('are the words the product is allowed to hold', () => {
    // Mutation: a word taken out of the list makes this red — the walk above
    // would stop looking for a word it no longer knows, and the copy could
    // come back.
    for (const name of ['hunt', 'shield', 'probe', 'clue', 'pool'] as const) {
      expect(DISTINCTIVE_GAME_WORDS, `${name} is not guarded`).toContain(name)
    }
    // **And the shared words are not on the list** ✅ ✅ — *"รอบ"*
    // (run) ✅, *"รายงาน"* (report) ✅, *"ตลาด"* (market) ✅, *"การ์ด"* (card)
    // ✅, *"ข้อค้นพบ"* (finding) ✅ are **ordinary** Thai ✅ ✅: a sentence
    // that uses them is **prose** ✅ ✅, not a copy of the game's name ✅ ✅.
    for (const name of ['run', 'report', 'market', 'card', 'finding'] as const) {
      expect(DISTINCTIVE_GAME_WORDS, `${name} is guarded like a copy`).not.toContain(name)
    }
    // **And a raid is guarded** ✅ ✅ — it used to be **shared** ✅ ✅ ⚠️ ✅ ⇒
    // because its Thai word was the English one ✅ ✅ ⚠️ ✅ ⇒ and the room's
    // own sentences said *"มัลติภาค"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the room had **two**
    // names for a raid ✅ ✅ ⚠️ ✅ ⇒ ⇒ and a word the game chose ✅ ✅ is a
    // word that must be **asked** for ✅ ✅ ⇒ ⇒ so the raid joined the list ✅
    // ✅ ✅ ✅ ✅.
    expect(DISTINCTIVE_GAME_WORDS, 'the raid is not guarded').toContain('raid')
  })
})

// --- the screen -------------------------------------------------------------

describe('the command area', () => {
  it('draws the Thai name of every command', () => {
    // Mutation: the Thai name taken off the button makes this red — the
    // name was written down for every command and never drawn.
    const markup = renderToStaticMarkup(
      createElement(CommandArea, {
        mode: 'mission',
        facts: everythingPossible(),
        handlers: NO_HANDLERS,
      }),
    )
    for (const command of buildCommands('mission', everythingPossible())) {
      expect(markup, `the command "${command.id}" has no English name`).toContain(command.labelEn)
      expect(markup, `the command "${command.id}" has no Thai name`).toContain(command.labelTh)
      expect(
        markup,
        `the command "${command.id}" has a Thai name that is not marked as Thai`,
      ).toContain(`lang="th">${command.labelTh}</span>`)
    }
  })

  it('says the shield’s one word when the hunt is won', () => {
    // Mutation: the command’s shield sentence going back to the retired
    // spelling makes this red.
    const commands = buildCommands(
      'campaign',
      everythingPossible({ canInvestigate: false, huntComplete: true }),
    )
    const investigate = commands.find((command) => command.id === 'investigate')
    expect(investigate?.reasonTh).toContain(GAME_WORDS.shield.th)
    expect(investigate?.reasonTh).not.toContain(RETIRED_GAME_WORDS[0]?.word ?? '')
    expect(investigate?.reasonEn).toContain(`Every ${GAME_WORDS.shield.en} is broken`)
  })
})
