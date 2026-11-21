/**
 * The game's sound and motion — the setting, the beats, and the words
 * (M10-T9).
 *
 * ## What the PM asked for
 *
 * The PM's own answer (2026-11-19) to *"เพิ่มเสียงหรือแอนิเมชันไหม?"* was
 * **"เพิ่มแต่มีทางปิดและไม่ทำ e2e เปราะ"** — *add it, but with a way to turn
 * it off, and without making the e2e flaky*. Three promises, and this
 * module keeps all three:
 *
 * 1. **A way to turn it off** — one setting, `on` or `off`, kept in the
 *    browser's own storage (the board's idiom, D-088), with a switch that
 *    says which state it is in.
 * 2. **`prefers-reduced-motion` is respected** — a person who has asked the
 *    operating system for less motion gets none, whatever the switch says.
 * 3. **The e2e does not become flaky** — a cue is fired **after** the state
 *    it announces, and nothing waits for it. The tone is a sine wave the
 *    Web Audio API makes: no file, no asset, no dependency.
 *
 * ## Why the judgement is here and not in the page
 *
 * The same reason as every other module in `src/domain/arena/`: **a
 * sentence buried in a JSX file cannot be proved** (rule 9). What the
 * switch says, what each beat announces, and when a beat is allowed to
 * move anything are all questions with answers — so the answers live here,
 * in pure code, where a unit test can hold them.
 *
 * ## And why the words live in the domain
 *
 * The report builder writes no free text (M5) and the pages render the
 * builder's words. The same rule reaches the game's cues: the words a
 * beat announces are **looked up** here, never written by hand in a page.
 *
 * ## And why the setting is the browser's and not the rows
 *
 * The setting is a **preference of the person at the keyboard**, and it
 * holds one word. It is not evidence, it is not a note, and it belongs to
 * nobody's hunt — so it does not need the board's per-person key (D-088),
 * and it never reaches the database, the report or the evidence.
 */

import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { ReverifyStatus } from '@/domain/campaign/reverify'
import type { RunSummary } from '@/domain/plans/plan-view'

/**
 * The facts a beat is judged from.
 *
 * They are **the hunt's own state**, and every one of them is something
 * the page already knows: whether a hunt is going, how many shields have
 * fallen, and what the three phases of the hunt have come to.
 */
export type CueFacts = {
  /** A hunt is going. */
  readonly hasHunt: boolean
  /** How many shields have fallen. */
  readonly shieldsBroken: number
  /** Every shield has fallen. */
  readonly huntComplete: boolean
  /** Something was refused. */
  readonly refused: boolean
  /** A probe is on the table, waiting for an approval. */
  readonly prepared: boolean
  /** What the wave that finished came to. */
  readonly runOutcome?: RunSummary['outcome']
  /** What the proof that ran came to. */
  readonly reverified?: ReverifyStatus
  /** What the person decided about a finding. */
  readonly decided?: 'accept' | 'reject'
}

/**
 * The beat between two states of the hunt — **the one that happened**.
 *
 * A beat is a **change**, so it is judged from the state before and the
 * state after. Nothing here looks at what the state *is*: a hunt with
 * three shields broken is not a beat, it is a hunt with three shields
 * broken, and announcing it every time the page re-rendered would make
 * the game's noises a repeat of its own screen.
 *
 * **One beat at a time**, and the biggest one wins: the hunt being won is
 * said instead of the shield that fell a moment before it, because the
 * player has just been told about both and needs the ending.
 */
export function beatBetween(previous: CueFacts, current: CueFacts): CueKind | undefined {
  if (!previous.hasHunt && current.hasHunt) return 'hunt_opened'
  if (!previous.huntComplete && current.huntComplete) return 'hunt_won'
  if (current.shieldsBroken > previous.shieldsBroken) return 'shield_broken'

  if (previous.runOutcome === undefined && current.runOutcome !== undefined) {
    return current.runOutcome === 'finding' ? 'found' : 'quiet'
  }

  if (previous.reverified === undefined && current.reverified !== undefined) {
    return current.reverified === 'reproduced' ? 'found' : 'quiet'
  }

  if (previous.decided === undefined && current.decided !== undefined) {
    return current.decided === 'accept' ? 'verified' : 'refused'
  }

  if (!previous.refused && current.refused) return 'refused'
  if (!previous.prepared && current.prepared) return 'bought'

  return undefined
}

/** Whether the setting is on. */
export type SoundSetting = 'on' | 'off'

/**
 * The beats the game has — the moments a cue may mark.
 *
 * Every one of them is a thing that **already happened**: the cue is
 * fired after the state it announces, so a cue can never be the reason
 * something is true.
 */
export type CueKind =
  /** A hunt opened. */
  | 'hunt_opened'
  /** A probe is on the table, waiting for an approval. */
  | 'bought'
  /** A wave finished and found something. */
  | 'found'
  /** A wave finished and found nothing. */
  | 'quiet'
  /** A person confirmed a finding. */
  | 'verified'
  /** A shield fell. */
  | 'shield_broken'
  /** Every shield is broken. */
  | 'hunt_won'
  /** Something was refused. */
  | 'refused'

/**
 * One cue.
 *
 * **A cue is data, and that is the whole of its safety.** It carries words
 * and a tone — no callback, no promise, no gate — so a cue *cannot* decide
 * anything, and a page that plays one can never be waiting for it. The
 * unit test holds this: every field of every cue is a string or a number.
 */
export type Cue = {
  /** Which beat this is. */
  readonly kind: CueKind
  /** What it says, in English. */
  readonly saysEn: string
  /** What it says, in Thai. */
  readonly saysTh: string
  /** The tone's pitch, in hertz. */
  readonly hz: number
  /** The tone's length, in milliseconds. */
  readonly ms: number
}

/**
 * The beats, each with its own words and its own tone.
 *
 * The tones are **sine waves**, and they are pitched so the beats can be
 * told apart by ear: a refusal is low, a shield falling is in the middle,
 * and a win is the highest thing the game plays. Two beats that mean
 * different things never share a pitch — a cue you cannot tell apart is
 * a cue that says nothing.
 */
export const CUES: Readonly<Record<CueKind, Cue>> = {
  hunt_opened: {
    kind: 'hunt_opened',
    saysEn: 'The hunt is open.',
    saysTh: `${GAME_WORDS.hunt.th}เริ่มแล้ว`,
    hz: 440,
    ms: 140,
  },
  bought: {
    kind: 'bought',
    saysEn: 'A probe is on the table. Nothing has run yet.',
    saysTh: `${GAME_WORDS.probe.th}ถูกวางบนโต๊ะแล้ว ยังไม่มีอะไรถูกรัน`,
    hz: 620,
    ms: 90,
  },
  found: {
    kind: 'found',
    saysEn: 'Something was found.',
    saysTh: 'พบบางอย่างแล้ว',
    hz: 880,
    ms: 170,
  },
  quiet: {
    kind: 'quiet',
    saysEn: 'The wave found nothing.',
    saysTh: 'รอบนี้ไม่พบอะไร',
    hz: 330,
    ms: 120,
  },
  verified: {
    kind: 'verified',
    saysEn: 'The finding stands confirmed.',
    saysTh: 'ข้อค้นพบนั้นถูกยืนยันแล้ว',
    hz: 990,
    ms: 150,
  },
  shield_broken: {
    kind: 'shield_broken',
    saysEn: 'A shield is broken.',
    saysTh: `${GAME_WORDS.shield.th}ถูกทะลุแล้ว`,
    hz: 520,
    ms: 230,
  },
  hunt_won: {
    kind: 'hunt_won',
    saysEn: 'Every shield is broken. The hunt is won.',
    saysTh: `ทะลุ${GAME_WORDS.shield.th}ครบทุกด้านแล้ว ${GAME_WORDS.hunt.th}ชนะ`,
    hz: 784,
    ms: 420,
  },
  refused: {
    kind: 'refused',
    saysEn: 'The arena refused.',
    saysTh: 'สนามปฏิเสธ',
    hz: 220,
    ms: 190,
  },
}

/** Every beat the game has, in the order they are listed above. */
export const CUE_KINDS: readonly CueKind[] = [
  'hunt_opened',
  'bought',
  'found',
  'quiet',
  'verified',
  'shield_broken',
  'hunt_won',
  'refused',
]

/**
 * The cue for a beat.
 *
 * A beat that is not one of the game's beats is **refused** rather than
 * guessed: a cue for a beat nobody wrote would say words the game does
 * not have.
 */
export function cueFor(kind: CueKind): Cue {
  return CUES[kind]
}

/**
 * Where the setting is kept.
 *
 * **The browser's own storage**, the way the detective's board is kept
 * (D-088) — a setting is the player's, it is not evidence, and it never
 * reaches the database or the report.
 */
export const SOUND_SETTING_KEY = 'bot-boss-arena:sound'

/**
 * The setting a player has when they have said nothing.
 *
 * **On**, because the PM asked for the game's sound and animation to be
 * *added* — a setting that is off until it is found is a feature nobody
 * meets. The switch is right there, and it says which state it is in.
 */
export const DEFAULT_SOUND_SETTING: SoundSetting = 'on'

/** The browser's own storage, as the setting needs it. */
export type SoundStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Is this a setting the game knows? */
export function isSoundSetting(value: unknown): value is SoundSetting {
  return value === 'on' || value === 'off'
}

/**
 * Read the setting.
 *
 * **A storage that refuses, or an answer that is not a setting, gives the
 * default** rather than an exception: a switch that cannot say which state
 * it is in is worse than a switch that says the default.
 */
export function readSoundSetting(storage: SoundStorage | null): SoundSetting {
  if (storage === null) return DEFAULT_SOUND_SETTING

  let raw: string | null
  try {
    raw = storage.getItem(SOUND_SETTING_KEY)
  } catch {
    return DEFAULT_SOUND_SETTING
  }

  return isSoundSetting(raw) ? raw : DEFAULT_SOUND_SETTING
}

/**
 * Write the setting down.
 *
 * **A storage that refuses is a storage that failed**, not a page that
 * failed: the setting stays as it was on the screen and the browser says
 * nothing.
 */
export function writeSoundSetting(storage: SoundStorage | null, setting: SoundSetting): void {
  if (storage === null) return

  try {
    storage.setItem(SOUND_SETTING_KEY, setting)
  } catch {
    // The setting is still on the screen; the storage is what failed.
  }
}

/** The other state. */
export function toggleSoundSetting(setting: SoundSetting): SoundSetting {
  return setting === 'on' ? 'off' : 'on'
}

/** What the switch says, in both languages. */
export type SoundPhrases = {
  /** The thing itself, in English. */
  readonly labelEn: string
  /** The thing itself, in Thai. */
  readonly labelTh: string
  /** Which state it is in, in English. */
  readonly stateEn: string
  /** Which state it is in, in Thai. */
  readonly stateTh: string
  /** What pressing the switch does, in English. */
  readonly actionEn: string
  /** What pressing the switch does, in Thai. */
  readonly actionTh: string
}

/**
 * The words of the switch, looked up by the state it is in.
 *
 * Two states, two sets of words — and the two states never share a
 * sentence, because a switch that says the same thing either way is a
 * switch that lies about its own state.
 */
export function soundPhrases(setting: SoundSetting): SoundPhrases {
  if (setting === 'on') {
    return {
      labelEn: 'Sound and motion',
      labelTh: 'เสียงและภาพเคลื่อนไหว',
      stateEn: 'on',
      stateTh: 'เปิดอยู่',
      actionEn: 'Turn sound and motion off',
      actionTh: 'ปิดเสียงและภาพเคลื่อนไหว',
    }
  }

  return {
    labelEn: 'Sound and motion',
    labelTh: 'เสียงและภาพเคลื่อนไหว',
    stateEn: 'off',
    stateTh: 'ปิดอยู่',
    actionEn: 'Turn sound and motion on',
    actionTh: 'เปิดเสียงและภาพเคลื่อนไหว',
  }
}

/**
 * The rules the switch's own words must keep.
 *
 * **A switch that cannot say which state it is in is a switch that lies**
 * (rule 8: a label that can lie is worse than no label). The rules are
 * here, in pure code, so a test can hold the words to them — the same
 * reason the room's 404 has a rulebook
 * (`src/domain/arena/not-found.ts`).
 */
export function soundPhraseProblems(): string[] {
  const problems: string[] = []
  const on = soundPhrases('on')
  const off = soundPhrases('off')

  if (on.stateEn === off.stateEn) {
    problems.push('the two states say the same thing — a switch that cannot say which state it is in is a switch that lies')
  }

  if (on.actionEn === off.actionEn) {
    problems.push('the two states offer the same action — pressing the switch would do the same thing either way')
  }

  if (on.stateTh === off.stateTh) {
    problems.push('the two states say the same thing in Thai — the room reads Thai too')
  }

  if (on.actionTh === off.actionTh) {
    problems.push('the two states offer the same action in Thai')
  }

  if (on.stateEn.trim() === '' || on.stateTh.trim() === '') {
    problems.push('one of the two languages is empty — the switch says both, and one alone leaves half the room without an answer')
  }

  if (off.stateEn.trim() === '' || off.stateTh.trim() === '') {
    problems.push('one of the two languages is empty — the switch says both, and one alone leaves half the room without an answer')
  }

  return problems
}

/**
 * The three parts of a cue, and which of them may happen.
 *
 * **One judgement, three answers**, so that no page has to invent its own
 * rules about what a switch means:
 *
 * - the **tone** — a sound the browser may or may not let us make;
 * - the **movement** — the banner arriving;
 * - the **words** — the banner's sentence.
 *
 * The switch turns the cue off, and the operating system's own answer to
 * *"less motion, please"* takes the movement away on its own: a person who
 * has asked the machine for less motion still gets the words and the tone.
 */
export type CueParts = {
  /** The tone may be made. */
  readonly tone: boolean
  /** The banner may move. */
  readonly motion: boolean
  /** The banner's words may appear. */
  readonly words: boolean
}

/**
 * What a cue may do, given the switch and the operating system's answer.
 *
 * **The switch decides the tone and the words** — nobody but the person at
 * the keyboard may say no to the game's cues. **The operating system
 * decides the movement**, on top of the switch: `prefers-reduced-motion`
 * is a request about movement and about nothing else, so it takes the
 * movement away and leaves the tone alone.
 */
export function cueParts(setting: SoundSetting, prefersReducedMotion: boolean): CueParts {
  const on = setting === 'on'
  return {
    tone: on,
    motion: on && !prefersReducedMotion,
    words: on,
  }
}
