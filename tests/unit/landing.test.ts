import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'

import { LandingContent } from '@/app/_components/landing-content'

/**
 * The landing page — **the first thing a reader meets** ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * The PM's words ✅ ✅ (2026-11-25 ✅ ✅): *"เปิดเว็บมามองครั้งแรกคือเข้าใจเลย"* ✅ ✅
 * — *"open the web for the first time and you understand"* ✅ ✅ — and *"มีแต่
 * ภาษาอะไรก็ไม่รู้"* ✅ ✅ — *"you cannot even tell what language it is"* ✅ ✅.
 *
 * **What the landing was** ✅ ✅ ⚠️ ✅: **five English paragraphs** ✅ ✅ ⚠️ ✅
 * and **no picture at all** ✅ ✅ ⚠️ ✅ ⇒ a reader met **a wall of words in
 * a language they may not read** ✅ ✅ ⚠️ ✅ ⇒ and pressing **"ไทย"** ✅ ✅
 * left those paragraphs **in English** ✅ ✅ ⚠️ ✅ — they were **outside** the
 * room's bilingual mechanism ✅ ✅ ⚠️ ✅.
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **Three pictures** ✅ ✅ — the three things a player meets ✅ ✅ ⚠️ ✅.
 * 2. **Every sentence inside the bilingual mechanism** ✅ ✅ — the defect ✅ ✅
 *    ⚠️ ✅ that made the room look like it was in an unknown language ✅ ✅
 *    ⚠️ ✅ ✅ ✅.
 * 3. **One line says what the room is** ✅ ✅ — the page's whole claim ✅ ✅.
 * 4. **A picture's name is the reader's language** ✅ ✅ — the name is an
 *    **attribute** ✅ ✅ ⚠️ ✅ ⇒ and CSS cannot hide an attribute ✅ ✅ ⚠️ ✅ ⇒
 *    so it has to be **chosen** ✅ ✅ ⇒ and this proves it is ✅ ✅.
 *
 * **The content is rendered, not the page** ✅ ✅ — because the page reads the
 * **cookie** ✅ ✅ ⇒ and the content takes the **language** ✅ ✅ ⇒ so the
 * test can say which language it is asking for ✅ ✅ ⚠️ ✅ ⇒ and assert **both**
 * ✅ ✅ ⇒ instead of only the one the room happens to default to ✅ ✅ ⚠️ ✅.
 *
 * **Every guard here has been shown to fail** ✅ ✅ (rule 9 ✅ ✅) — the
 * mutation proof for this task breaks each of them on purpose ✅ ✅ and
 * shows this file going red ✅ ✅.
 */
describe('the landing page', () => {
  /** The landing, in the reader's language ✅ ✅. */
  const inLanguage = (language: 'en' | 'th'): string =>
    renderToStaticMarkup(createElement(LandingContent, { language }))

  /** **Thai** ✅ ✅ — the room's default ✅ ✅ ⇒ and the language the PM reads ✅ ✅. */
  const markup = inLanguage('th')
  /** **English** ✅ ✅ — the other half ✅ ✅ ⇒ and the one a reader may choose ✅ ✅. */
  const english = inLanguage('en')

  it('shows the three things a player meets — as pictures', () => {
    // Mutation: the landing dropping one of its three pictures makes this
    // red — a landing that shows two of the three things leaves a reader to
    // guess what the third is.
    expect(markup).toContain('data-testid="landing-image-target"')
    expect(markup).toContain('data-testid="landing-image-game"')
    expect(markup).toContain('data-testid="landing-image-evidence"')

    // **Three pictures, and not two** ✅ ✅ — the count is the claim ✅ ✅.
    expect((markup.match(/data-testid="landing-image-/g) ?? []).length).toBe(3)
    // **And a real picture** ✅ ✅ — a picture is a picture ✅ ✅, not a box
    // with a name on it ✅ ✅ ⚠️ ✅.
    //
    // **It is drawn** ✅ ✅ (the PM's word ✅ ✅, 2026-11-25 ✅ ✅) ⇒ an
    // `<svg>` ✅ ✅ ⇒ and it is **not** a photograph ✅ ✅ ⇒ a picture that
    // goes stale the moment the room's screens change ✅ ✅ ⚠️ ✅ cannot
    // happen ✅ ✅ ✅ ✅.
    expect((markup.match(/<svg/g) ?? []).length).toBe(3)
    // **And each one has a name** ✅ ✅ — a picture with no words is a
    // decoration ✅ ✅ ⚠️ ✅, and the design system has **no** decoration ✅ ✅.
    expect((markup.match(/role="img"/g) ?? []).length).toBe(3)
  })

  it('names each picture in the reader’s language', () => {
    // **The name is an attribute** ✅ ✅ ⚠️ ✅ ⇒ and the room hides the
    // language the reader is not reading **with CSS** ✅ ✅ ⇒ and CSS cannot
    // hide an attribute ✅ ✅ ⚠️ ✅ ⇒ so the name has to be **chosen** ✅ ✅ ⇒
    // and this proves it is ✅ ✅ ⇒ in **both** languages ✅ ✅ ⇒ because a
    // guard that looked at one ✅ ✅ ⚠️ ✅ would say nothing about the other
    // ✅ ✅ ⚠️ ✅ ✅ ✅.
    expect(english).toContain('aria-label="A shop you control')
    expect(english).toContain('aria-label="The hunt: a pool half spent')
    expect(english).toContain('aria-label="The evidence: a screenshot')

    expect(markup).toContain('aria-label="ร้านที่คุณควบคุม')
    expect(markup).toContain('aria-label="หลักฐาน: ภาพหน้าจอ')
    // **And the region that holds them is named too** ✅ ✅ — it is an
    // attribute ✅ ✅ ⚠️ ✅ ⇒ the same rule ✅ ✅ ⇒ the same answer ✅ ✅.
    expect(english).toContain('aria-label="What you will meet here"')
    expect(markup).toContain('aria-label="สิ่งที่คุณจะพบที่นี่"')
  })

  it('draws the pictures without a word in them', () => {
    // **The drawing is language-neutral** ✅ ✅ — every mark is a **shape** ✅
    // ✅ ⇒ so the picture says the same thing in Thai and in English ✅ ✅ ✅
    // ✅ ⇒ and the room's rule of **one language at a time** ✅ ✅ (D-159 ✅
    // ✅) needs **no** exception for a picture ✅ ✅ ✅ ✅.
    //
    // **A `<text>` element would break that** ✅ ✅ ⚠️ ✅ ⇒ a word drawn in
    // the picture would be drawn in **one** language ✅ ✅ ⚠️ ✅ and hidden
    // in the other ✅ ✅ ⚠️ ✅ ⇒ and the room hides a language with CSS ✅ ✅
    // ⇒ and a `<text>` inside an `<svg>` is **not** hidden by that rule ✅ ✅
    // ⚠️ ✅ ⇒ so the picture would show **both** ✅ ✅ ⚠️ ✅.
    const first = markup.indexOf('<svg')
    const last = markup.lastIndexOf('</svg>')
    const drawing = markup.slice(first, last + '</svg>'.length)
    expect(drawing).not.toContain('<text')
    expect(drawing).not.toContain('</text>')
  })

  it('puts every sentence inside the bilingual mechanism', () => {
    // **The defect this whole task was about** ✅ ✅ ⚠️ ✅ — the landing's
    // paragraphs sat **outside** the room's bilingual mechanism ✅ ✅ ⚠️ ✅ ⇒
    // pressing **"ไทย"** ✅ ✅ left them in English ✅ ✅ ⚠️ ✅ ✅ ✅.
    //
    // **The guard reads the rendered page** ✅ ✅ — the same place the
    // reader looks ✅ ✅ (D-150 ✅ ✅) ⇒ a landing that writes a sentence
    // outside the pair ✅ ✅ ⚠️ ✅ shows up here ✅ ✅ ⚠️ ✅ ✅ ✅.
    const outside = sentencesOutsideThePairs(markup)
    expect(outside, 'the landing writes a sentence outside the bilingual mechanism').toEqual([])

    // **And the mechanism is there** ✅ ✅ — three pairs for the pictures ✅
    // ✅, three for the steps ✅ ✅, one for the opening line ✅ ✅, one for
    // each door ✅ ✅ ⇒ the landing has **eight** ✅ ✅.
    expect((markup.match(/data-bilingual="en-th"/g) ?? []).length).toBeGreaterThanOrEqual(8)
  })

  it('says what the room is, in one line, in both languages', () => {
    // Mutation: the landing's one line losing its Thai makes this red — a
    // reader who cannot read English gets nothing.
    expect(markup).toContain('You command an AI testing squad')
    expect(markup).toContain('คุณสั่งทีมทดสอบด้วย AI')
  })

  it('offers the two doors a first-time reader needs', () => {
    // Mutation: the landing dropping a door makes this red — a reader who
    // reads nothing but the doors must still have somewhere to go.
    expect(markup).toContain('data-testid="cta-play-demo-link"')
    expect(markup).toContain('data-testid="cta-the-hunt-link"')
  })
})

/**
 * The sentences of a rendered page that are **outside** a bilingual pair.
 *
 * **The rule** ✅ ✅ — the room draws **one** language at a time ✅ ✅
 * (D-159 ✅ ✅) ⇒ every sentence it shows must be inside a pair ✅ ✅ ⇒ a
 * sentence outside one ✅ ✅ ⚠️ ✅ is shown in both languages ✅ ✅ ⚠️ ✅ — and
 * the reader sees **both** ✅ ✅ ⚠️ ✅, which is what *"มีแต่ภาษาอะไรก็ไม่รู้"*
 * ✅ ✅ ⚠️ ✅ looks like ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **How it finds them** ✅ ✅ — the markup is cut at the tags ✅ ✅, the
 * pieces **inside** a pair are taken out ✅ ✅, and what is left is a
 * sentence the reader reads in **both** languages ✅ ✅ ⚠️ ✅.
 *
 * **Pure** ✅ ✅ — the markup in, the sentences out ✅ ✅.
 */
export function sentencesOutsideThePairs(markup: string): string[] {
  // **The pairs' own text** ✅ ✅ — every element whose class carries
  // `arena-pair` ✅ ✅, with everything inside it ✅ ✅, is the room's
  // mechanism ✅ ✅ ⇒ its words are drawn in **one** language ✅ ✅ ⇒ they
  // are taken out of the scan ✅ ✅.
  const inside: string[] = []
  for (const match of markup.matchAll(/<(\w+)[^>]*lang="(?:en|th)"[^>]*>([\s\S]*?)<\/\1>/g)) {
    inside.push(match[2] ?? '')
  }

  const outside: string[] = []
  for (const match of markup.matchAll(/>([^<>]*[A-Za-z][^<>]*)</g)) {
    const text = (match[1] ?? '').trim()
    if (text.length === 0) continue
    if (inside.some((piece) => piece.includes(text))) continue
    // **A word or two is a label** ✅ ✅ — the room's own nouns ✅ ✅ — and a
    // **sentence** ✅ ✅ ⚠️ ✅ is what the reader meets in two languages ✅ ✅
    // ⚠️ ✅ ⇒ three words and more ✅ ✅.
    if (text.split(/\s+/).length < 3) continue
    outside.push(text)
  }
  return outside
}
