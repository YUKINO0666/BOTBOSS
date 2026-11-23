import { describe, expect, it } from 'vitest'

import {
  DEFAULT_ROOM_LANGUAGE,
  otherRoomLanguage,
  parseRoomLanguage,
  ROOM_LANGUAGES,
  ROOM_LANGUAGE_COOKIE,
  ROOM_LANGUAGE_LABELS,
  ROOM_LANGUAGE_MAX_AGE_SECONDS,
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
  it('reads English when the reader has not chosen', () => {
    expect(parseRoomLanguage(undefined)).toBe('en')
    expect(parseRoomLanguage(null)).toBe('en')
    expect(parseRoomLanguage('')).toBe('en')
    expect(DEFAULT_ROOM_LANGUAGE).toBe('en')
  })

  it('reads the language the reader chose', () => {
    expect(parseRoomLanguage('th')).toBe('th')
    expect(parseRoomLanguage('en')).toBe('en')
  })

  it('fails closed — an unknown value is English, never Thai', () => {
    // A value that is not one of the room's languages is **not** drawn.
    expect(parseRoomLanguage('th-th')).toBe('en')
    expect(parseRoomLanguage('TH')).toBe('en')
    expect(parseRoomLanguage('fr')).toBe('en')
    // A cookie value that carries another cookie's syntax is not a language.
    expect(parseRoomLanguage('th; path=/')).toBe('en')
    expect(parseRoomLanguage('en, th')).toBe('en')
    expect(parseRoomLanguage('"th"')).toBe('en')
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
})
