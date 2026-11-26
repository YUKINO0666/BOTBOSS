import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import NotFound, { NotFoundBody } from '@/app/not-found'
import {
  NOT_FOUND_COPY,
  NOT_FOUND_REQUIREMENTS,
  NOT_FOUND_RULES,
  notFoundProblems,
  type NotFoundCopy,
  type NotFoundSubject,
} from '@/domain/arena/not-found'

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The room's 404 (M8, D-090).
 *
 * ## The defect, and the shape of the fix
 *
 * The room's "nothing here" page used to say *"No mission is registered under
 * that id"* — a claim that is **true for one** of the four questions the page
 * answers (a path, a mission, a hunt, a run) and **false for the other
 * three**. It was found **by hand**, in the room's rehearsal
 * (`tools/room-rehearsal.mjs`): a person asked for another person's hunt and
 * was told that no mission was registered under that id.
 *
 * The status was right — 404, "not found", as the PM asked — and the **words**
 * were wrong. The fix is one page whose words are true for every subject.
 *
 * ## What this file holds
 *
 * The room's rule about the page's words, as a **judgement** rather than as a
 * reader's memory:
 *
 * - the shipped words satisfy the rule;
 * - every rule the rulebook names is **caught** by the judgement (a guard no
 *   test could fail is not a guard);
 * - every rule would **mislead for at least one subject** — a rule that could
 *   not mislead is not a rule (rule 9);
 * - every subject is guarded by at least one rule;
 * - every phrase the page must say is **enforced**;
 * - the words **name no owner**, because a 404 that says whose the thing was
 *   would tell a stranger that it exists.
 */

/**
 * The phrases the rulebook must hold.
 *
 * The rulebook is an **agreement**, not an accident: dropping a rule from it
 * is how a copy that was refused yesterday would be shipped tomorrow. The
 * list below is the agreement, and this test is what holds it.
 */
const AGREED_PHRASES = [
  'no mission is registered under that id',
  'ไม่พบภารกิจที่มี id นี้',
  'a mission that no longer ships',
  'ภารกิจที่ถูกนำออกไปแล้ว',
  'yours',
  'someone else',
  'ของคุณ',
  'ของคนอื่น',
]

/** A copy with one phrase added, for the tests that need one. */
function withPhrase(copy: NotFoundCopy, phrase: string): NotFoundCopy {
  return { ...copy, english: `${copy.english} ${phrase}` }
}

describe("the room's 404", () => {
  it('says words the room’s own rule finds no fault with', () => {
    expect(notFoundProblems(NOT_FOUND_COPY)).toEqual([])
  })

  it('refuses the sentence the page used to say', () => {
    const old = withPhrase(
      NOT_FOUND_COPY,
      'No mission is registered under that id. Nothing is created at runtime — so this is a mistyped link.',
    )
    const problems = notFoundProblems(old)

    expect(problems.length).toBeGreaterThan(0)
    expect(problems.join(' ')).toContain('no mission is registered under that id')
  })

  it('refuses the Thai of the sentence the page used to say', () => {
    const old = withPhrase(NOT_FOUND_COPY, 'ไม่พบภารกิจที่มี id นี้')
    const problems = notFoundProblems(old)

    expect(problems.length).toBeGreaterThan(0)
    expect(problems.join(' ')).toContain('ไม่พบภารกิจที่มี id นี้')
  })

  it('holds the rulebook to the phrases the room agreed on', () => {
    const phrases = NOT_FOUND_RULES.map((rule) => rule.phrase)

    for (const phrase of AGREED_PHRASES) {
      expect(phrases, `the rulebook lost the rule about "${phrase}"`).toContain(phrase)
    }
  })

  it('catches every rule it names — a guard no test could fail is not a guard', () => {
    for (const rule of NOT_FOUND_RULES) {
      const problems = notFoundProblems(withPhrase(NOT_FOUND_COPY, rule.phrase))

      expect(
        problems.length,
        `the rule "${rule.phrase}" is in the rulebook but the judgement does not catch it`,
      ).toBeGreaterThan(0)
    }
  })

  it('holds every rule to a subject it would mislead for', () => {
    for (const rule of NOT_FOUND_RULES) {
      expect(
        rule.misleadingFor.length,
        `the rule "${rule.phrase}" could never mislead, so it guards nothing`,
      ).toBeGreaterThan(0)
    }
  })

  it('guards all four subjects — a path, a mission, a hunt and a run', () => {
    const guarded = new Set<NotFoundSubject>()
    for (const rule of NOT_FOUND_RULES) {
      for (const subject of rule.misleadingFor) guarded.add(subject)
    }

    expect([...guarded].sort()).toEqual(['hunt', 'mission', 'path', 'run'])
  })

  it('enforces every phrase the page must say', () => {
    for (const requirement of NOT_FOUND_REQUIREMENTS) {
      const without = {
        ...NOT_FOUND_COPY,
        english: NOT_FOUND_COPY.english.replace(requirement.phrase, ''),
        thai: NOT_FOUND_COPY.thai.replace(requirement.phrase, ''),
      }
      const problems = notFoundProblems(without)

      expect(
        problems.length,
        `the page must say "${requirement.phrase}" and the judgement does not insist`,
      ).toBeGreaterThan(0)
    }
  })

  it('says the reader is not looking at a broken arena', () => {
    expect(NOT_FOUND_COPY.english).toContain('not a temporary outage')
    expect(NOT_FOUND_COPY.thai).toContain('ไม่ใช่ระบบล่มชั่วคราว')
  })

  it('names no owner — the answer must not say whose the thing was', () => {
    const owners = ['yours', 'your ', 'someone else', 'another person', 'ของคุณ', 'ของคนอื่น']
    const words = `${NOT_FOUND_COPY.title} ${NOT_FOUND_COPY.english} ${NOT_FOUND_COPY.thai}`.toLowerCase()

    for (const owner of owners) {
      expect(words.includes(owner.toLowerCase()), `the 404 says "${owner}"`).toBe(false)
    }
  })

  it('answers in both languages — one alone leaves half the room without an answer', () => {
    expect(NOT_FOUND_COPY.english.trim()).not.toBe('')
    expect(NOT_FOUND_COPY.thai.trim()).not.toBe('')
  })
})

describe("the room's 404 page", () => {
  it('shows the module’s words and writes none of its own', () => {
    const html = renderToStaticMarkup(createElement(NotFoundBody, { language: 'th' }))

    expect(html).toContain(NOT_FOUND_COPY.title)
    expect(html).toContain(NOT_FOUND_COPY.english)
    expect(html).toContain(NOT_FOUND_COPY.thai)
  })

  it('does not say the sentence the page used to say', () => {
    const html = renderToStaticMarkup(createElement(NotFoundBody, { language: 'th' }))

    expect(html).not.toContain('No mission is registered under that id')
    expect(html).not.toContain('ไม่พบภารกิจที่มี id นี้')
  })

  it('still offers the two places that do exist', () => {
    const html = renderToStaticMarkup(createElement(NotFoundBody, { language: 'th' }))

    expect(html).toContain('href="/missions"')
    expect(html).toContain('href="/"')
  })

  it('is the page that hands the body the reader’s language', () => {
    // **The page reads the cookie** ✅ ✅ ⇒ ⇒ ⇒ and the **body** ✅ ✅ takes the
    // **language** ✅ ✅ ⇒ ⇒ ⇒ ⇒ because the strip's pictures carry their names
    // in an **attribute** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (D-159 ✅ ✅, D-178 ✅ ✅).
    const source = readFileSync(join(ROOT, 'src/app/not-found.tsx'), 'utf8')

    expect(source).toContain('ROOM_LANGUAGE_COOKIE')
    expect(source).toContain('<NotFoundBody language={language} />')
    expect(NotFound).toBeTypeOf('function')
  })
})
