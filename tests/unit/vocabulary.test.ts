import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { CommandArea, type CommandHandlers } from '@/app/_components/command-area'
import { buildCommands, type CommandFacts } from '@/domain/arena/commands'
import {
  GAME_WORDS,
  RETIRED_GAME_WORDS,
  findRetiredWords,
  gameWord,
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
 * ## What this file proves
 *
 * 1. **The words exist and are whole** — every word has both languages.
 * 2. **The shield has one word** — and the word is pinned by its code
 *    points, so a look-alike cannot slip in.
 * 3. **A retired spelling is nowhere in the code** — the guard walks every
 *    source file, which is the half that keeps the two words from drifting
 *    back apart. **It walks every retired spelling** ✅ — the shield's ✅ and
 *    the hunt's ✅ (D-146 ✅).
 * 4. **The command area draws the Thai name** — the rendered markup, not the
 *    source, so a name that is written down and never drawn fails here.
 * 5. **The files that speak a word do not hold a copy of it** — they ask the
 *    vocabulary.
 *
 * ## Rule 9
 *
 * Every guard below names the change that turns it red. The retired-word
 * guard is proved by putting the retired spelling into a file and watching
 * this file fail; the rendered guard is proved by taking the Thai name off
 * the button.
 */

/** The repository's root — the guard walks the code from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The roots the retired-word guard reads. */
const CODE_ROOTS = ['src', 'tests', 'e2e'] as const

/** The file that is allowed to hold a retired spelling: the registry itself. */
const REGISTRY = join(ROOT, 'src', 'domain', 'arena', 'vocabulary.ts')

/**
 * The files that speak the game's words and must therefore **ask** for them.
 *
 * **The shield's word** ✅ — the hunt's own pages, the win panel, the next
 * move, the sound cues and the command area ✅ now ask the vocabulary ✅ ✅
 * (D-147 ✅ ✅) — so the word is written down in **one** place ✅ ✅.
 */
const VOCABULARY_OWNERS = [
  'src/domain/arena/commands.ts',
  'src/app/campaign/campaign-client.tsx',
  'src/app/campaign/page.tsx',
  'src/app/campaigns/[campaignId]/page.tsx',
  'src/domain/campaign/win-panel.ts',
  'src/domain/arena/next-move.ts',
  'src/domain/arena/sound-setting.ts',
] as const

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
    expect(GAME_WORDS.shield.th).toBe('เกราะ')
    // Pinned by code point, so a look-alike cannot slip in either.
    expect(codePoints(GAME_WORDS.shield.th)).toEqual([0xe40, 0xe01, 0xe23, 0xe32, 0xe30])
  })

  it('calls the hunt one thing, in one word', () => {
    // Mutation: the hunt's Thai word swapped for the retired spelling makes
    // this red — that is the drift this module exists to stop, and the
    // shared navigation bar (D-145) put the word above every screen.
    expect(GAME_WORDS.hunt.en).toBe('hunt')
    expect(GAME_WORDS.hunt.th).toBe('การล่าคืน')
    // Pinned by code point, so a look-alike cannot slip in either.
    expect(codePoints(GAME_WORDS.hunt.th)).toEqual([
      0xe01, 0xe32, 0xe23, 0xe25, 0xe48, 0xe32, 0xe04, 0xe37, 0xe19,
    ])
  })

  it('calls the thing the player buys one thing, in one word', () => {
    // Mutation: the command or the market writing the word out by hand makes
    // this red — the word would be written down in a second place, and that is
    // how the two names drifted apart in the first place (D-148).
    expect(GAME_WORDS.probe.en).toBe('probe')
    expect(GAME_WORDS.probe.th).toBe('เบาะ')
    // **The two sentences that name it ask for it** ✅ ✅ — the guard is
    // **exact** ✅ ✅, because a file that asks for the word **somewhere else**
    // ✅ would satisfy a looser check ✅ ✅ (the command file asks for it in
    // seven places already ✅ ✅).
    const command = readFileSync(join(ROOT, 'src/domain/arena/commands.ts'), 'utf-8')
    expect(
      command.includes('labelEn: `Skip this ${GAME_WORDS.probe.en}`'),
      "the command does not ask the vocabulary for the probe's word",
    ).toBe(true)
    const market = readFileSync(join(ROOT, 'src/app/campaign/campaign-client.tsx'), 'utf-8')
    expect(
      market.includes('every ${GAME_WORDS.probe.en} has a real price'),
      "the market does not ask the vocabulary for the probe's word",
    ).toBe(true)
  })

  it('keeps the retired spelling in the registry, and nowhere else', () => {
    // Mutation: an entry dropped from the registry makes this red — the
    // guard would stop looking for a word it no longer knows.
    expect(RETIRED_GAME_WORDS).toHaveLength(2)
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
    // Mutation: the shield’s Thai word written out by hand in one of these
    // files makes this red — the copy is how the two words drifted apart.
    for (const file of VOCABULARY_OWNERS) {
      const source = readFileSync(join(ROOT, file), 'utf-8')
      expect(
        source.includes(GAME_WORDS.shield.th),
        `${file} holds its own copy of the shield’s word`,
      ).toBe(false)
      expect(
        source.includes('GAME_WORDS.shield'),
        `${file} does not ask the vocabulary for the shield’s word`,
      ).toBe(true)
    }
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
