import { describe, expect, it } from 'vitest'

import {
  forgottenPasswordAdvice,
  type DoorMode,
} from '@/domain/people/forgotten-password'

/**
 * The door's answer for a forgotten password (M8-T1, D-071 §6).
 *
 * ## Why this has a test at all
 *
 * D-071 says it plainly: *"the sign-in page must say what to do when a password
 * is forgotten, and the answer has to be honest rather than a dead end."*
 *
 * The arena has **no reset path** — no link, no administrator's page, and no
 * copy of the password (it is only ever a `scrypt` hash). So the honest answer
 * is that **there is no recovery here**, and the only thing left to say is who
 * to ask.
 *
 * A sentence that said only *"ask the operator"* would be a **dead end**: it
 * would point at a thing that does not exist and promise a help that cannot
 * come. So the test pins **what the sentence says**, not merely that a sentence
 * is there — a page that lost the honest wording has to go red.
 *
 * ## Why the wording is in the domain layer
 *
 * It is pure text, but it is **the product's promise**, and a promise that
 * lives only in a JSX file cannot be proved. The page reads it from here; this
 * file is the only copy.
 */
describe("the door's answer for a forgotten password", () => {
  it('says plainly that there is no way to recover it', () => {
    for (const mode of ['room', 'local'] as DoorMode[]) {
      const advice = forgottenPasswordAdvice(mode)
      expect(advice, `${mode} says nothing at all`).not.toBeNull()

      const english = advice?.english ?? ''
      expect(english, `${mode} does not say that recovery is impossible`).toContain(
        'no way to recover it',
      )
      // **And why.** "Ask the operator" on its own would be a dead end.
      expect(english, `${mode} does not say that no copy is kept`).toContain(
        'keeps no copy of it',
      )
      expect(english, `${mode} does not say that there is no reset link`).toContain(
        'no reset link',
      )
    }
  })

  it('says the same thing in Thai, so half the room is not left without an answer', () => {
    for (const mode of ['room', 'local'] as DoorMode[]) {
      const advice = forgottenPasswordAdvice(mode)
      const thai = advice?.thai ?? ''
      expect(thai, `${mode} says nothing in Thai`).not.toBe('')
      expect(thai, `${mode} does not say in Thai that recovery is impossible`).toContain(
        'ไม่มีทางกู้คืน',
      )
      expect(thai, `${mode} does not say in Thai that there is no reset link`).toContain(
        'ไม่มีลิงก์ตั้งรหัสใหม่',
      )
    }
  })

  it('tells a person in the room to ask whoever runs it', () => {
    const advice = forgottenPasswordAdvice('room')
    expect(advice?.english).toContain('Ask whoever runs the room')
    expect(advice?.thai).toContain('ถามผู้ที่ดูแลห้อง')
  })

  it('tells the machine\'s own operator that they may keep working', () => {
    const advice = forgottenPasswordAdvice('local')
    expect(advice?.english).toContain('local operator')
    expect(advice?.thai).toContain('ผู้ปฏิบัติการของเครื่องนี้')
  })

  it('says nothing when the door cannot open at all', () => {
    // An unconfigured room has no key, so nobody can be signed in and nobody
    // has a password to forget. The page says *that* instead.
    expect(forgottenPasswordAdvice('unconfigured')).toBeNull()
  })

  it('never promises a way back that does not exist', () => {
    // The wording says "no reset link" — and that phrase contains the words
    // "reset link". So the promise this test looks for is not a noun but a
    // **promise of delivery**: something the room cannot deliver.
    const promises = [
      'click here',
      'we will email',
      'we will send',
      'an email is on its way',
      'restore your password',
      'reset your password now',
    ]
    for (const mode of ['room', 'local'] as DoorMode[]) {
      const advice = forgottenPasswordAdvice(mode)
      const english = advice?.english ?? ''
      for (const promise of promises) {
        expect(
          english,
          `${mode} promises "${promise}" and the room cannot deliver it`,
        ).not.toContain(promise)
      }
      // And in Thai — the same promise, in the language half the room reads.
      expect(advice?.thai ?? '').not.toContain('เราจะส่งอีเมล')
    }
  })
})
