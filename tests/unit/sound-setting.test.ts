import { describe, expect, it } from 'vitest'

import {
  CUES,
  CUE_KINDS,
  DEFAULT_SOUND_SETTING,
  SOUND_SETTING_KEY,
  beatBetween,
  cueFor,
  cueParts,
  isSoundSetting,
  readSoundSetting,
  soundPhrases,
  soundPhraseProblems,
  toggleSoundSetting,
  writeSoundSetting,
  type CueFacts,
  type SoundStorage,
} from '@/domain/arena/sound-setting'

/**
 * The game's sound and motion (M10-T9).
 *
 * The PM's answer was **"เพิ่มแต่มีทางปิดและไม่ทำ e2e เปราะ"** — *add it,
 * but with a way to turn it off, and without making the e2e flaky*. This
 * file holds the three promises that answer makes:
 *
 * 1. **The switch says which state it is in** — and says it in both
 *    languages, because the room reads both.
 * 2. **The setting is kept in the browser** — the board's idiom (D-088),
 *    and a storage that refuses is a storage that failed, not a page that
 *    failed.
 * 3. **A cue is data and a beat is a change** — so a cue cannot decide
 *    anything, and a state that did not move is not announced.
 *
 * **Why these rules are here and not in the page**: a sentence buried in a
 * JSX file cannot be proved (rule 9). Every rule below is a judgement in
 * pure code, and each one is shown to go red when it is broken.
 */

/** A storage that is a map, so a test can see exactly what was written. */
function fakeStorage(): SoundStorage & { items: Map<string, string> } {
  const items = new Map<string, string>()
  return {
    items,
    getItem: (key: string): string | null => items.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      items.set(key, value)
    },
  }
}

/** A storage that refuses everything, the way a locked-down browser does. */
function refusingStorage(): SoundStorage {
  return {
    getItem: (): string | null => {
      throw new Error('the browser will not hand over its storage')
    },
    setItem: (): void => {
      throw new Error('the browser will not hand over its storage')
    },
  }
}

/** The facts of a hunt that has just started. */
function aHunt(overrides: Partial<CueFacts> = {}): CueFacts {
  return {
    hasHunt: true,
    shieldsBroken: 0,
    huntComplete: false,
    refused: false,
    prepared: false,
    ...overrides,
  }
}

describe('the switch says which state it is in', () => {
  it('keeps its own rules, and keeps them', () => {
    // **A switch that cannot say which state it is in is a switch that
    // lies** (rule 8: a label that can lie is worse than no label).
    expect(soundPhraseProblems(), 'the switch’s own words break its rules').toEqual([])
  })

  it('says a different state in each state', () => {
    expect(soundPhrases('on').stateEn).not.toBe(soundPhrases('off').stateEn)
    expect(soundPhrases('on').stateTh).not.toBe(soundPhrases('off').stateTh)
  })

  it('offers a different action in each state', () => {
    expect(soundPhrases('on').actionEn).not.toBe(soundPhrases('off').actionEn)
    expect(soundPhrases('on').actionTh).not.toBe(soundPhrases('off').actionTh)
  })

  it('names the thing in both languages, and says the state in both', () => {
    for (const setting of ['on', 'off'] as const) {
      const phrases = soundPhrases(setting)
      expect(phrases.labelEn.length, 'the switch has no English name').toBeGreaterThan(0)
      expect(phrases.labelTh.length, 'the switch has no Thai name').toBeGreaterThan(0)
      expect(phrases.stateEn.length, 'the switch says no state in English').toBeGreaterThan(0)
      expect(phrases.stateTh.length, 'the switch says no state in Thai').toBeGreaterThan(0)
    }
  })
})

describe('the setting is kept in the browser', () => {
  it('is on until the browser says otherwise', () => {
    // The PM asked for the game's sound and animation to be *added* — a
    // setting that is off until it is found is a feature nobody meets.
    expect(DEFAULT_SOUND_SETTING).toBe('on')
    expect(readSoundSetting(fakeStorage())).toBe('on')
  })

  it('is remembered when it is written down', () => {
    const storage = fakeStorage()

    writeSoundSetting(storage, 'off')

    expect(storage.items.get(SOUND_SETTING_KEY)).toBe('off')
    expect(readSoundSetting(storage)).toBe('off')
  })

  it('is kept under one key of its own', () => {
    const storage = fakeStorage()

    writeSoundSetting(storage, 'off')

    expect([...storage.items.keys()]).toEqual([SOUND_SETTING_KEY])
    // The key is the browser's own — the setting never reaches the rows.
    expect(SOUND_SETTING_KEY.startsWith('bot-boss-arena:')).toBe(true)
  })

  it('is the default when the storage refuses', () => {
    expect(readSoundSetting(refusingStorage())).toBe(DEFAULT_SOUND_SETTING)
  })

  it('is the default when what is stored is not a setting', () => {
    const storage = fakeStorage()
    storage.items.set(SOUND_SETTING_KEY, 'maybe')

    expect(readSoundSetting(storage)).toBe(DEFAULT_SOUND_SETTING)
  })

  it('is the default when there is no storage at all', () => {
    expect(readSoundSetting(null)).toBe(DEFAULT_SOUND_SETTING)
  })

  it('writes nothing when there is no storage at all', () => {
    expect(() => writeSoundSetting(null, 'off')).not.toThrow()
  })

  it('does not throw when the storage refuses a write', () => {
    expect(() => writeSoundSetting(refusingStorage(), 'off')).not.toThrow()
  })

  it('knows the two states, and only the two', () => {
    expect(isSoundSetting('on')).toBe(true)
    expect(isSoundSetting('off')).toBe(true)
    expect(isSoundSetting('ON')).toBe(false)
    expect(isSoundSetting('yes')).toBe(false)
    expect(isSoundSetting(undefined)).toBe(false)
  })

  it('turns to the other state', () => {
    expect(toggleSoundSetting('on')).toBe('off')
    expect(toggleSoundSetting('off')).toBe('on')
  })
})

describe('the beats', () => {
  it('has a cue for every beat the game has', () => {
    for (const kind of CUE_KINDS) {
      expect(cueFor(kind).kind, `the beat "${kind}" has no cue of its own`).toBe(kind)
    }
    expect(Object.keys(CUES).sort()).toEqual([...CUE_KINDS].sort())
  })

  it('says each beat in both languages', () => {
    for (const kind of CUE_KINDS) {
      const cue = cueFor(kind)
      expect(cue.saysEn.length, `the beat "${kind}" says nothing in English`).toBeGreaterThan(0)
      expect(cue.saysTh.length, `the beat "${kind}" says nothing in Thai`).toBeGreaterThan(0)
    }
  })

  it('never gives two different beats the same pitch', () => {
    // A cue you cannot tell apart by ear is a cue that says nothing.
    const pitches = CUE_KINDS.map((kind) => cueFor(kind).hz)
    expect(new Set(pitches).size, 'two different beats share one pitch').toBe(pitches.length)
  })

  it('gives every beat a tone that lasts', () => {
    for (const kind of CUE_KINDS) {
      const cue = cueFor(kind)
      expect(cue.ms, `the beat "${kind}" has no length`).toBeGreaterThan(0)
      expect(cue.hz, `the beat "${kind}" has no pitch`).toBeGreaterThan(0)
    }
  })

  it('carries no code, so it cannot decide anything', () => {
    // **The rule that keeps the e2e from becoming flaky**: a cue is data.
    // It has no callback and no promise, so no page can be waiting for it.
    for (const kind of CUE_KINDS) {
      const cue = cueFor(kind)
      for (const [name, value] of Object.entries(cue)) {
        expect(['string', 'number'], `the cue "${kind}" carries a ${name} that is not data`).toContain(
          typeof value,
        )
      }
    }
  })
})

describe('a beat is a change', () => {
  it('says nothing when the hunt has not moved', () => {
    expect(beatBetween(aHunt(), aHunt())).toBeUndefined()
  })

  it('says the hunt opening when a hunt begins', () => {
    expect(beatBetween(aHunt({ hasHunt: false }), aHunt())).toBe('hunt_opened')
  })

  it('says a probe is on the table when one is bought', () => {
    expect(beatBetween(aHunt(), aHunt({ prepared: true }))).toBe('bought')
  })

  it('says something was found when a wave found something', () => {
    expect(beatBetween(aHunt(), aHunt({ runOutcome: 'finding' }))).toBe('found')
  })

  it('says the wave found nothing when it found nothing', () => {
    expect(beatBetween(aHunt(), aHunt({ runOutcome: 'no_finding' }))).toBe('quiet')
    expect(beatBetween(aHunt(), aHunt({ runOutcome: 'inconclusive' }))).toBe('quiet')
  })

  it('says a shield fell when one falls', () => {
    expect(beatBetween(aHunt(), aHunt({ shieldsBroken: 1 }))).toBe('shield_broken')
  })

  it('says the hunt is won when every shield has fallen', () => {
    expect(
      beatBetween(aHunt({ shieldsBroken: 4 }), aHunt({ shieldsBroken: 5, huntComplete: true })),
    ).toBe('hunt_won')
  })

  it('says the finding stands when a person confirms it', () => {
    expect(beatBetween(aHunt(), aHunt({ decided: 'accept' }))).toBe('verified')
  })

  it('says the arena refused when something is refused', () => {
    expect(beatBetween(aHunt(), aHunt({ refused: true }))).toBe('refused')
  })

  it('says the biggest beat when two happen at once', () => {
    // The hunt being won is said instead of the shield that fell a moment
    // before it: the player has been told about both.
    expect(
      beatBetween(
        aHunt({ shieldsBroken: 4 }),
        aHunt({ shieldsBroken: 5, huntComplete: true, runOutcome: 'finding' }),
      ),
    ).toBe('hunt_won')
  })

  it('does not announce a state that was already there', () => {
    // A hunt with three shields broken is not a beat — it is a hunt with
    // three shields broken, and announcing it on every render would make
    // the game's noises a repeat of its own screen.
    expect(beatBetween(aHunt({ shieldsBroken: 3 }), aHunt({ shieldsBroken: 3 }))).toBeUndefined()
  })
})

describe('the switch and the operating system', () => {
  it('lets the tone, the words and the movement through when the switch is on', () => {
    const parts = cueParts('on', false)

    expect(parts.tone).toBe(true)
    expect(parts.words).toBe(true)
    expect(parts.motion).toBe(true)
  })

  it('turns the whole cue off when the switch is off', () => {
    const parts = cueParts('off', false)

    expect(parts.tone).toBe(false)
    expect(parts.words).toBe(false)
    expect(parts.motion).toBe(false)
  })

  it('takes the movement away when the operating system asks for less motion', () => {
    const parts = cueParts('on', true)

    expect(parts.motion, 'the banner moved even though the machine asked it not to').toBe(false)
    // **The request is about movement and about nothing else** — the tone
    // and the words stay.
    expect(parts.tone).toBe(true)
    expect(parts.words).toBe(true)
  })

  it('gives the operating system nothing to take away when the switch is off', () => {
    const parts = cueParts('off', true)

    expect(parts.tone).toBe(false)
    expect(parts.words).toBe(false)
    expect(parts.motion).toBe(false)
  })
})
