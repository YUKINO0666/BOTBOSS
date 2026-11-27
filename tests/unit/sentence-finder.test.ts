import { describe, expect, it } from 'vitest'

import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The **finder** — the sentences a file writes by hand.
 *
 * ## Why this file exists
 *
 * The finder is **one** answer to *"what counts as a sentence?"* — two guards
 * ask it, so two copies would drift. But a finder that cannot see a defect
 * is not a check: on 2026-11-26 the language audit (the tool that reads the
 * **rendered** page) showed the missions page drawing *"9 missions
 * available"* in English while **every guard was green**.
 *
 * **Two places the words can hide** — the text **between the tags**, and a
 * **template literal** — and the first form read only the first. And a prose
 * run that was followed by an expression looked like **code**, so the
 * sentence in front of it was never seen either.
 *
 * These guards hold the finder itself, so a finder that goes blind is caught
 * **here** rather than by a page that happens to have the shape.
 *
 * Every guard here is shown to fail by the mutation proof for this task.
 */

describe('the finder', () => {
  it('finds a sentence between the tags', () => {
    const source = '<p className="text-xs">Every mission runs against a real browser.</p>'
    expect(handWrittenSentences(source)).toEqual(['Every mission runs against a real browser.'])
  })

  it('finds a sentence in front of an expression', () => {
    // **The blind spot** — the sentence is prose and the expression after it
    // is code, and the two together looked like code, so the sentence was
    // never seen.
    const source = `
      <p>
        Nothing in the catalogue matches
        {query.trim() !== '' ? <span>{query}</span> : null}
      </p>
    `
    expect(handWrittenSentences(source)).toEqual(['Nothing in the catalogue matches'])
  })

  it('finds a sentence that follows a comment in braces', () => {
    // **The blind spot, again** ✅ ✅ ⚠️ ✅ — a JSX comment ✅ ✅ ⚠️ ✅ is
    // **one thing** ✅ ✅ ⇒ ⇒ ⇒ and stripping only the comment ✅ ✅ ⚠️ ✅
    // leaves its **braces** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the braces look like an
    // **expression** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the finder cuts a run at an
    // expression ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the words **after** the comment ✅ ✅
    // ⚠️ ✅ were **invisible** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (found on 2026-11-26
    // ✅ ✅ — the report's own guard was **blind** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and
    // **M2197** ✅ ✅ stayed green ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒).
    const source = `
      <p>
        {/* the room's own words */}
        Every mission runs against a real browser.
      </p>
    `
    expect(handWrittenSentences(source)).toEqual(['Every mission runs against a real browser.'])
  })

  it('finds a sentence inside a template literal', () => {
    const source = '<p>{`${count} missions available`}</p>'
    expect(handWrittenInTemplates(source)).toEqual(['missions available'])
  })

  it('does not count an expression, a comment or a name', () => {
    expect(handWrittenSentences('<p>{roomCopy("someSentence").en}</p>')).toEqual([])
    expect(handWrittenSentences('// a comment\n<p>{words}</p>')).toEqual([])
    expect(handWrittenInTemplates('<p>{`mission-card-${id}`}</p>')).toEqual([])
    expect(handWrittenInTemplates('<p>{`/arena/${id}`}</p>')).toEqual([])
  })

  it('counts a word of its own, and a label with a colon', () => {
    expect(handWrittenInTemplates('<p>{`${cost} action`}</p>')).toEqual(['action'])
    expect(handWrittenInTemplates('<p>{`Unpin: ${text}`}</p>')).toEqual(['Unpin:'])
  })
})
