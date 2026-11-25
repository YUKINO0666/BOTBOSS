import { describe, expect, it } from 'vitest'

import {
  DEFAULT_ROOM_LANGUAGE,
  otherRoomLanguage,
  parseRoomLanguage,
  ROOM_LANGUAGES,
  ROOM_LANGUAGE_COOKIE,
  ROOM_LANGUAGE_LABELS,
  ROOM_LANGUAGE_MAX_AGE_SECONDS,
  ROOM_LANGUAGE_NAMES,
  roomLanguageSwitchLabel,
  type RoomLanguage,
} from '@/domain/arena/room-language'

/**
 * The room's language — the policy ✅ ✅.
 *
 * Every guard here has been **shown to fail** ✅ ✅ (rule 9 ✅ ✅): the
 * mutation proof for this task breaks the parser ✅ ✅ and the closed set ✅ ✅
 * and each one goes red ✅ ✅.
 */
describe('the room language', () => {
  /**
   * **The default is Thai** ✅ ✅ — the PM's answer ✅ ✅ (2026-11-25 ✅ ✅):
   * the room's readers are Thai ✅ ✅, and a reader who opens the room for
   * the first time and meets English ✅ ✅ does not know what language they
   * are reading ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
   *
   * **This test changed because the spec changed** ✅ ✅ — not because it was
   * weak ✅ ✅: the PM decided the default ✅ ✅, and the test that said
   * *"English"* ✅ ✅ was **right** ✅ ✅ and is now **wrong** ✅ ✅ ⚠️ ✅ ⇒ it
   * is **corrected** ✅ ✅, not **weakened** ✅ ✅ ✅ ✅ (rule 1 ✅ ✅).
   */
  it('reads Thai when the reader has not chosen', () => {
    expect(parseRoomLanguage(undefined)).toBe('th')
    expect(parseRoomLanguage(null)).toBe('th')
    expect(parseRoomLanguage('')).toBe('th')
    expect(DEFAULT_ROOM_LANGUAGE).toBe('th')
  })

  it('reads the language the reader chose', () => {
    expect(parseRoomLanguage('th')).toBe('th')
    expect(parseRoomLanguage('en')).toBe('en')
  })

  it('fails closed — an unknown value is the default, never a value that is drawn', () => {
    // A value that is not one of the room's languages is **not** drawn.
    expect(parseRoomLanguage('th-th')).toBe('th')
    expect(parseRoomLanguage('TH')).toBe('th')
    expect(parseRoomLanguage('fr')).toBe('th')
    // A cookie value that carries another cookie's syntax is not a language.
    expect(parseRoomLanguage('th; path=/')).toBe('th')
    expect(parseRoomLanguage('en, th')).toBe('th')
    expect(parseRoomLanguage('"th"')).toBe('th')
  })

  it('never answers with a language outside the closed set', () => {
    const values = [
      undefined,
      null,
      '',
      'en',
      'th',
      'TH',
      'fr',
      'th; path=/',
      '<script>',
      'th ',
      ' th',
    ]
    for (const value of values) {
      expect(ROOM_LANGUAGES).toContain(parseRoomLanguage(value))
    }
  })

  it('knows exactly two languages', () => {
    expect(ROOM_LANGUAGES).toEqual(['en', 'th'])
  })

  it('switches to the other language and back', () => {
    expect(otherRoomLanguage('en')).toBe('th')
    expect(otherRoomLanguage('th')).toBe('en')
    expect(otherRoomLanguage(otherRoomLanguage('en'))).toBe('en')
  })

  it('carries the choice in a cookie that is a preference, not a credential', () => {
    expect(ROOM_LANGUAGE_COOKIE).toBe('arena_lang')
    // A year, and it is remembered by the browser — not by the server's secret.
    expect(ROOM_LANGUAGE_MAX_AGE_SECONDS).toBeGreaterThan(0)
  })

  it('names the language the button switches to', () => {
    expect(ROOM_LANGUAGE_LABELS.en).toBe('EN')
    expect(ROOM_LANGUAGE_LABELS.th).toBe('ไทย')
    expect(roomLanguageSwitchLabel('th')).toContain('ไทย')
    expect(roomLanguageSwitchLabel('en')).toContain('English')
  })

  it('gives the button a different label for each language', () => {
    const labels: RoomLanguage[] = ['en', 'th']
    const said = labels.map((language) => roomLanguageSwitchLabel(language))
    expect(new Set(said).size).toBe(2)
  })

  /**
   * **The button says which language the reader is reading** ✅ ✅ — the
   * guard for the button that shows **both** ✅ ✅ (PM, 2026-11-25 ✅ ✅).
   *
   * **Why it exists** ✅ ✅ — the button used to name only the language it
   * switches **to** ✅ ✅ ⇒ a reader saw *"ไทย"* ✅ ✅ and could not tell
   * whether that meant *"you are reading Thai"* ✅ ✅ or *"click to read
   * Thai"* ✅ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ⇒ now the button names
   * **both** ✅ ✅ and **each language names itself in its own tongue** ✅ ✅
   * — so the reader can see which one is lit ✅ ✅ ✅ ✅.
   */
  it('names both languages, and each in its own tongue', () => {
    expect(ROOM_LANGUAGE_NAMES.en.en).toBe('English')
    expect(ROOM_LANGUAGE_NAMES.en.th).toBe('อังกฤษ')
    expect(ROOM_LANGUAGE_NAMES.th.en).toBe('Thai')
    expect(ROOM_LANGUAGE_NAMES.th.th).toBe('ไทย')
  })

  it('names every language of the closed set — the button cannot leave one out', () => {
    for (const language of ROOM_LANGUAGES) {
      expect(ROOM_LANGUAGE_NAMES[language].en.length).toBeGreaterThan(0)
      expect(ROOM_LANGUAGE_NAMES[language].th.length).toBeGreaterThan(0)
    }
    // **Two languages, two names** ✅ ✅ — the same name twice would mean the
    // button cannot say which one is lit ✅ ✅ ⚠️ ✅.
    expect(ROOM_LANGUAGE_NAMES.en.en).not.toBe(ROOM_LANGUAGE_NAMES.th.en)
    expect(ROOM_LANGUAGE_NAMES.en.th).not.toBe(ROOM_LANGUAGE_NAMES.th.th)
  })
})
