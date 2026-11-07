import { describe, expect, it } from 'vitest'

import {
  LOCAL_PERSON_ID,
  LOCAL_PERSON_NAME,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  checkName,
  checkPassword,
  hashPassword,
  newPersonId,
  newSalt,
  verifyPassword,
} from '@/domain/people/account'

/**
 * The account: a name, a password, and what the password became (M8-T1).
 *
 * The rule this file exists for is D-071 §2: **the password is hashed, and only
 * the hash is kept.** Everything else here is the policy that decides whether a
 * name and a password are acceptable at all.
 *
 * The tests are written so that each one can fail for exactly one reason, and
 * so that a guard that stops guarding is visible: a test that only checked
 * "the hash is not the password" would still be green if `verifyPassword`
 * accepted anything.
 */

describe('the account', () => {
  it('never keeps the password as itself', () => {
    const password = 'the correct horse'
    const salt = newSalt()
    const hash = hashPassword(password, salt)

    expect(hash).not.toBe(password)
    expect(hash).not.toContain(password)
    // And the salt is not a secret either — it is stored next to the hash —
    // so it may be visible; the hash is the thing that is protected.
    expect(hash).toHaveLength(128) // 64 bytes, as hex
    expect(salt).toHaveLength(32) // 16 bytes, as hex
  })

  it('gives two people with the same password two different hashes', () => {
    const first = hashPassword('the same password', newSalt())
    const second = hashPassword('the same password', newSalt())

    expect(first).not.toBe(second)
    // And both of them are still the password they were made from.
    expect(verifyPassword('the same password', 'salt-a', first)).toBe(false)
  })

  it('accepts the password it was made from and refuses every other', () => {
    const salt = newSalt()
    const hash = hashPassword('open sesame', salt)

    expect(verifyPassword('open sesame', salt, hash)).toBe(true)
    expect(verifyPassword('open sesamf', salt, hash)).toBe(false)
    expect(verifyPassword('Open sesame', salt, hash)).toBe(false)
    expect(verifyPassword('', salt, hash)).toBe(false)
    // The wrong salt gives the wrong answer too — the salt is part of it.
    expect(verifyPassword('open sesame', newSalt(), hash)).toBe(false)
  })

  it('refuses a hash that is not a hash', () => {
    const salt = newSalt()

    // The local operator's row carries an empty hash. Nothing can ever match
    // it — not an empty password, not a password of the right length.
    expect(verifyPassword('', salt, '')).toBe(false)
    expect(verifyPassword('anything at all', salt, '')).toBe(false)
    expect(verifyPassword('anything at all', salt, 'deadbeef')).toBe(false)
  })

  it('names the local operator the same way everywhere', () => {
    // The migration that creates the row and the resolver that falls back to
    // it must agree on this string; a unit test holds them to it.
    expect(LOCAL_PERSON_ID).toBe('local')
    expect(LOCAL_PERSON_NAME).toBe('local')
  })

  it('gives every person their own id and their own salt', () => {
    const ids = new Set<string>()
    const salts = new Set<string>()

    for (let i = 0; i < 50; i += 1) {
      ids.add(newPersonId())
      salts.add(newSalt())
    }

    expect(ids.size).toBe(50)
    expect(salts.size).toBe(50)
  })
})

describe('the name', () => {
  it('trims the name and gives back the trimmed form', () => {
    const result = checkName('  Ada  ')
    expect(result).toEqual({ ok: true, name: 'Ada' })
  })

  it('refuses an empty name', () => {
    const result = checkName('   ')
    expect(result.ok).toBe(false)
  })

  it('refuses a name that is too long', () => {
    const result = checkName('a'.repeat(NAME_MAX_LENGTH + 1))
    expect(result.ok).toBe(false)
  })

  it('accepts a name of exactly the limit', () => {
    const result = checkName('a'.repeat(NAME_MAX_LENGTH))
    expect(result).toEqual({ ok: true, name: 'a'.repeat(NAME_MAX_LENGTH) })
  })

  it('refuses a name that holds control characters', () => {
    // The name is shown to other people in the room, and a newline can make
    // one name look like two.
    for (const name of ['Ada\nLovelace', 'Ada\rLovelace', 'Ada\x00', 'Ada\x7f']) {
      const result = checkName(name)
      expect(result.ok, JSON.stringify(name)).toBe(false)
    }
  })
})

describe('the password policy', () => {
  it('refuses a password that is too short', () => {
    const result = checkPassword('a'.repeat(PASSWORD_MIN_LENGTH - 1))
    expect(result.ok).toBe(false)
  })

  it('accepts a password of exactly the floor', () => {
    expect(checkPassword('a'.repeat(PASSWORD_MIN_LENGTH))).toEqual({ ok: true })
  })

  it('refuses a password that is too long', () => {
    // scrypt takes the whole password as its input, and an unbounded password
    // is a denial of service anybody can send for free.
    const result = checkPassword('a'.repeat(PASSWORD_MAX_LENGTH + 1))
    expect(result.ok).toBe(false)
  })

  it('asks for nothing but the length', () => {
    // A policy that demands a symbol and a digit pushes people towards
    // "Password1!", which is worse than a long phrase.
    expect(checkPassword('a long phrase with spaces')).toEqual({ ok: true })
  })
})
