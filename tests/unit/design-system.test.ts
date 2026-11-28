import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { Bilingual } from '@/app/_components/bilingual'
import { FuelGauge } from '@/app/_components/fuel-gauge'
import { ROOM_COPY } from '@/domain/arena/room-copy'

/**
 * The design system's own rules, guarded.
 *
 * ## What went wrong
 *
 * The design pass of 2026-11-07 closed four deviations the design document
 * listed — the console's density on a phone, the weight of prose, the fuel
 * gauge, and the two languages standing together — and **left no guard behind
 * at all**. Nothing in the suite could go red if any of the four was undone.
 * A rule nothing can fail is not a rule, it is a sentence in a document, and
 * the project has spent eight milestones proving that sentence wrong.
 *
 * So this file is the guard, and it holds **the rules as the code states
 * them**. Two layers, and this is the first:
 *
 * 1. **This file** — the source-level facts: the stylesheet says what the
 *    rule says, the components are used where the rule says, and the two
 *    components render what they promise.
 * 2. **`e2e/design-system.spec.ts`** — the same rules as the **browser**
 *    computes them: the type that is actually 14 pixels on a phone, the
 *    weight that is actually 400, the pair that is actually beside its
 *    translation.
 *
 * The second layer is the one that proves the rules *hold*; the first is the
 * one that says **where** they are written down, and it is cheap enough to
 * run on every change.
 *
 * ## Why the rules are checked in the source at all
 *
 * Because a rendered page cannot tell a reader **which** rule was broken. It
 * can say "the type is the wrong size"; only the source says "the step was
 * moved into a layer, where the utilities it overrides beat it". And that
 * failure is silent: the page looks almost right, and the difference is a
 * number of pixels that nobody would look at.
 *
 * ## Why this file is a test and not a note
 *
 * Rule 9: *a check that cannot fail is not a check.* Every rule below is
 * proved against the real thing by `tools/proofs/design-mutation-proof.py`,
 * which breaks each one on purpose and shows this file going red. The
 * mutations are **M2001**–**M2016**; the three rendered rules are proved
 * against the e2e by **M2017**–**M2019**.
 *
 * ## What a source-level check can and cannot say
 *
 * It says the rule is **written down** and **used where it should be**. It
 * does not say the browser honours it — that is the e2e's job, and the two
 * are kept apart on purpose so that neither one is asked a question it
 * cannot answer.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const APP = join(ROOT, 'src', 'app')
const STYLESHEET = join(APP, 'globals.css')

/**
 * The app's own files, by their path relative to the repository.
 *
 * **The app and not the whole tree**: the design system's rules are about
 * the screens, and `src/app/**` is where the screens are.
 *
 * **The directory is a parameter**: a walk that always read the same folder
 * would walk it for ever, and the first run of this file said so loudly —
 * `Maximum call stack size exceeded` — which is exactly what a guard that
 * cannot fail looks like before it is fixed.
 */
function appFiles(dir: string, into: Map<string, string> = new Map()): Map<string, string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) appFiles(path, into)
    else if (entry.isFile() && (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts'))) {
      into.set(relative(ROOT, path), readFileSync(path, 'utf-8'))
    }
  }
  return into
}

/** The stylesheet, read once. */
const stylesheet = readFileSync(STYLESHEET, 'utf-8')

/**
 * The body of the rule whose selector is `selector`.
 *
 * Braces are counted, so a rule that holds another rule comes back whole.
 * An empty string means the rule is not there at all.
 */
function cssRule(css: string, selector: string): string {
  const marker = `${selector} {`
  const at = css.indexOf(marker)
  if (at < 0) return ''
  const open = at + marker.length - 1
  let depth = 0
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1
    else if (css[i] === '}') {
      depth -= 1
      if (depth === 0) return css.slice(open + 1, i)
    }
  }
  return ''
}

/**
 * The value of one declaration inside a rule body.
 *
 * **Exact** ✅ ✅ — `background` does not answer for `background-color` ✅ ✅,
 * because the property is matched as a **whole name** ✅ ✅ ⇒ ⇒ and a rule
 * that declares `background-color` only ✅ ✅ does not look like a rule that
 * declares `background` ✅ ✅ ⇒ ⇒ and a guard that asked *"is the word in
 * the rule?"* ✅ ⚠️ ✅ would say yes ✅ ⚠️ ✅ ⇒ ⇒ so this asks **which**
 * declaration holds the value ✅ ✅.
 *
 * **A comment is not a declaration** ✅ ✅ — the block comments are removed
 * first ✅ ✅ ⇒ ⇒ and a rule that *mentions* a property in its own prose ✅
 * ⚠️ ✅ does not look like a rule that declares it ✅ ✅.
 *
 * An empty string means the rule does not declare it at all.
 */
function declaration(rule: string, property: string): string {
  const body = rule.replace(/\/\*[\s\S]*?\*\//g, '')
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`(?:^|[;{])\\s*${escaped}\\s*:\\s*([^;]*)`).exec(body)
  return match ? (match[1] ?? '').trim() : ''
}

/**
 * The `@layer` blocks the stylesheet holds, as the ranges they cover.
 *
 * **Why this matters at all**: Tailwind's utilities live in a layer, and in
 * CSS an **unlayered** rule beats a layered one whatever their specificity.
 * So a rule that overrides a utility has to sit outside every layer — and a
 * rule that is quietly moved into one stops working, with no error and no
 * warning. That is the whole reason this check exists.
 */
function layerRanges(css: string): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = []
  // **A comment is not a layer** ✅ ✅ ⚠️ ✅ — and the stylesheet explains
  // itself in comments ✅ ✅ ⇒ a comment that says *"`@layer components`"* ✅ ✅
  // used to be read as the **opening** of a layer ✅ ✅ ⚠️ ✅ ⇒ every rule
  // after it was counted as layered ✅ ✅ ⚠️ ✅ ⇒ the guard said a rule that
  // is **outside** every layer ✅ ✅ ⚠️ ✅ was **inside** one ✅ ✅ ⚠️ ✅ ⚠️ ✅
  // ⇒ **found while building the landing page** ✅ ✅ (2026-11-25 ✅ ✅) ⇒
  // and a guard that a **comment** can fool ✅ ✅ ⚠️ ✅ is a guard that cannot
  // fail ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅.
  const opening = /@layer\s/g
  let match = opening.exec(css)
  while (match !== null) {
    if (insideAComment(css, match.index)) {
      match = opening.exec(css)
      continue
    }
    const open = css.indexOf('{', match.index)
    if (open < 0) break
    let depth = 0
    for (let i = open; i < css.length; i += 1) {
      if (css[i] === '{') depth += 1
      else if (css[i] === '}') {
        depth -= 1
        if (depth === 0) {
          ranges.push({ from: match.index, to: i })
          break
        }
      }
    }
    match = opening.exec(css)
  }
  return ranges
}

/** Is the character at `index` inside a CSS comment? ✅ ✅ */
function insideAComment(css: string, index: number): boolean {
  const before = css.slice(0, index)
  const lastOpen = before.lastIndexOf('/*')
  const lastClose = before.lastIndexOf('*/')
  return lastOpen > lastClose
}

/** The opening tag that holds the character at `index`. */
function tagAt(text: string, index: number): string {
  const start = text.lastIndexOf('<', index)
  if (start < 0) return ''
  const end = text.indexOf('>', index)
  if (end < 0) return ''
  return text.slice(start, end + 1)
}

/**
 * Is a bold **title** just above this point?
 *
 * The rule the Weight Rule states is that bold belongs to a screen's title:
 * the English side is an `h1`, and the Thai half of a title pair carries the
 * same weight so that the two say the same thing. So a bold `p` is only
 * right when it stands right beside the bold `h1` it translates.
 */
function titleJustAbove(text: string, index: number): boolean {
  const lines = text.slice(0, index).split('\n')
  const window = lines.slice(Math.max(0, lines.length - 12)).join('\n')
  return /<h1[^>]*font-bold/.test(window)
}

/** The rule heads inside a block — the lines that open a rule. */
function ruleHeads(block: string): string[] {
  return block
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.endsWith('{'))
}

/**
 * The places where the Thai is marked, and why each one is there.
 *
 * **The rule**: a statement in two languages is a pair — two columns of the
 * same measure, both sides carrying the same weight — and the Thai is marked
 * `lang="th"` so a screen reader reads it in Thai and the browser breaks
 * Thai lines where Thai breaks them.
 *
 * **The exceptions**, and each one says why:
 *
 * - The **component itself** marks the Thai half. That is the one place the
 *   marking belongs.
 * - The **three titles** whose English side is a heading. A heading is not
 *   phrasing content, so it cannot live inside the pair's `span`; the pair
 *   grid is written out by hand instead. The rule still holds — two columns
 *   of the same measure — but the component cannot be used.
 * - The **two clues**, which are written in Thai alone. There is no English
 *   side to pair them with, and the language is marked so the screen reader
 *   reads them in Thai.
 * - The **two glosses** in the sign-in form. They sit inside a form label,
 *   where a two-column grid would break the label in two.
 *
 * A Thai that appears anywhere else is a statement that has lost its other
 * half — or a pair that was written by hand and never said so.
 */
const THAI_MARKINGS: Array<{ file: string; count: number; reason: string }> = [
  {
    file: 'src/app/_components/bilingual.tsx',
    count: 1,
    reason: 'the component marks the Thai half of every pair it draws',
  },
  {
    file: 'src/app/_components/landing-content.tsx',
    count: 1,
    reason: "the room's own name, in Thai — the English side is a heading, so the pair grid is written by hand",
  },
  {
    file: 'src/app/arena/[missionId]/page.tsx',
    count: 1,
    reason: "the screen title's Thai half — the English side is a heading, so the pair grid is written by hand",
  },
  {
    file: 'src/app/campaign/page.tsx',
    count: 1,
    reason: "the hunt's screen title's Thai half — the same reason",
  },
  {
    file: 'src/app/missions/page.tsx',
    count: 1,
    reason: "the mission card's title — the English side is a heading inside the link, so the pair grid is written by hand",
  },
  {
    file: 'src/app/campaign/campaign-client.tsx',
    count: 1,
    reason: 'the clue is written in Thai alone, so there is no English side to pair it with; the language is marked so it is read in Thai',
  },
  {
    file: 'src/app/campaigns/[campaignId]/page.tsx',
    count: 1,
    reason: 'the clue again, on the hunt report',
  },
  {
    file: 'src/app/level/level-panel.tsx',
    count: 1,
    reason: "the boss's title — the English side is a heading, so the pair grid is written by hand",
  },
  {
    file: 'src/app/_components/run-level.tsx',
    count: 3,
    reason: "the boss's title, the promise it makes, and the level's objective in Thai — the English side of the title is a heading, so the pair grid is written by hand",
  },
]

describe('the weight rule', () => {
  it('states the base weight rather than leaving it to the browser', () => {
    // The rule is *stated*, so a reader of the stylesheet can see that prose
    // is regular — rather than finding out that it happened to be.
    expect(
      /body\s*\{[^}]*font-weight:\s*400;/.test(stylesheet),
      'the body rule does not state a weight of 400 — prose is regular by accident',
    ).toBe(true)
  })

  it('uses no weight but the three the rule names', () => {
    // 600 for a label, 700 for a title, 400 for prose. A fifth weight would
    // be a new rule nobody wrote down.
    const banned = ['font-medium', 'font-light', 'font-thin', 'font-extrabold', 'font-black']
    const found: string[] = []
    for (const [file, text] of appFiles(APP)) {
      for (const weight of banned) {
        if (text.includes(weight)) found.push(`${weight} in ${file}`)
      }
    }
    expect(found, 'the weight rule names 400, 600 and 700, and nothing else').toEqual([])
  })

  it('keeps the bold weight for a title alone', () => {
    const wrong: string[] = []
    for (const [file, text] of appFiles(APP)) {
      for (const match of text.matchAll(/font-bold/g)) {
        const index = match.index ?? 0
        const tag = tagAt(text, index)
        const isTitle = /^<h1[\s>]/.test(tag)
        const isThaiHalfOfATitle = tag.includes('lang="th"') && titleJustAbove(text, index)
        if (!isTitle && !isThaiHalfOfATitle) wrong.push(`${file}: ${tag}`)
      }
    }
    expect(
      wrong,
      'bold belongs to a screen title — an h1, or the Thai half standing beside it',
    ).toEqual([])
  })
})

describe('the console on a phone', () => {
  /** The block that steps the console's type up below the wide breakpoint. */
  const phone = cssRule(stylesheet, '@media (max-width: 63.999rem)')

  it('steps the type up one notch', () => {
    // A step, not a new scale: 12 becomes 14 and 14 becomes 16, and the
    // system's own two sizes are the ones it started from.
    expect(
      /font-size:\s*0\.875rem/.test(cssRule(phone, "[data-density='console'] .text-xs")),
      'the label does not step from 12 to 14 on a phone',
    ).toBe(true)
    expect(
      /font-size:\s*1rem/.test(cssRule(phone, "[data-density='console'] .text-sm")),
      'the prose does not step from 14 to 16 on a phone',
    ).toBe(true)
  })

  it('scopes the step to the console, so it touches the arena and the hunt and nothing else', () => {
    const heads = ruleHeads(phone)
    expect(heads.length, 'the phone block has no rules at all').toBeGreaterThan(0)
    expect(
      heads.filter((head) => !head.includes("[data-density='console']")),
      'a rule of the phone block reaches outside the console',
    ).toEqual([])
  })

  it('keeps the step out of every layer', () => {
    // **The silent failure**: a rule that overrides a utility has to be
    // unlayered, because Tailwind's utilities are in a layer and an
    // unlayered rule beats a layered one. Move the step into a layer and it
    // stops working — with nothing to say so.
    const ranges = layerRanges(stylesheet)
    const phoneAt = stylesheet.indexOf('@media (max-width: 63.999rem)')
    const bodyAt = phoneAt + '@media (max-width: 63.999rem) {'.length
    const layered = ruleHeads(phone).filter((head) => {
      const at = bodyAt + phone.indexOf(head)
      return ranges.some((range) => at > range.from && at < range.to)
    })
    expect(layered, 'a rule of the phone step sits inside a layer, where the utilities beat it').toEqual([])
  })

  it('marks exactly the working screens as consoles', () => {
    // **The list is the rule** ✅ ✅ — a working screen that is not on it ✅ ✅
    // is an accident ✅ ✅ ⚠️ ✅, and a screen that is on it and does not carry
    // the mark ✅ ✅ ⚠️ ✅ is one too ✅ ✅ ⚠️ ✅.
    //
    // **The two reports joined the console in M12-T6** ✅ ✅ — the run's report
    // ✅ ✅ and the hunt's report ✅ ✅ — because their type was the desk's size
    // on a phone ✅ ✅ ⚠️ ✅ while every other working screen stepped up ✅ ✅ ✅.
    const densities: Record<string, number> = {}
    for (const [file, text] of appFiles(APP)) {
      const count = (text.match(/data-density="console"/g) ?? []).length
      if (count > 0) densities[file] = count
    }
    expect(
      densities,
      'the consoles are named here — a working screen that is not on this list is an accident',
    ).toEqual({
      'src/app/arena/[missionId]/page.tsx': 1,
      'src/app/campaign/page.tsx': 2,
      'src/app/campaigns/[campaignId]/page.tsx': 1,
      'src/app/inventory/page.tsx': 1,
      'src/app/level/page.tsx': 1,
      'src/app/objective/page.tsx': 1,
      'src/app/runs/[runId]/page.tsx': 1,
    })
  })
})

describe('a pair of languages', () => {
  it('draws one language at a time, and never two columns', () => {
    const pair = cssRule(stylesheet, '.arena-pair')
    expect(/display:\s*grid/.test(pair), 'the pair is not a grid').toBe(true)
    expect(/grid-template-columns:\s*1fr/.test(pair), 'the pair is not one column').toBe(true)
    // **And never two** ✅ ✅ — a two-column pair halved the measure ✅ ✅
    // (about 35 characters instead of the system's 70 ✅ ✅) and gave the Thai
    // about 45 pixels in a narrow column ✅ ✅, which broke it into one word
    // per line ✅ ✅ (the room drew one language at a time instead ✅ ✅ —
    // PM, 2026-11-22 ✅ ✅).
    expect(
      /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)/.test(stylesheet),
      'the pair is two columns again — the measure is halved and the Thai is shredded',
    ).toBe(false)
  })

  it('does not draw the language the reader is not reading', () => {
    // **An English room draws the English** ✅ ✅ — and the Thai is in the
    // document ✅ ✅ but **not drawn** ✅ ✅.
    expect(
      /html\[data-lang='en'\][^{]*\.arena-pair[^{]*\[lang='th'\][^{]*\{[^}]*display:\s*none/.test(
        stylesheet,
      ),
      'an English room still draws its Thai',
    ).toBe(true)
    expect(
      /html\[data-lang='th'\][^{]*\.arena-pair[^{]*\[lang='en'\][^{]*\{[^}]*display:\s*none/.test(
        stylesheet,
      ),
      'a Thai room still draws its English',
    ).toBe(true)
  })

  /**
   * **The rule must not be breakable by a utility class** ✅ ✅ ⚠️ ✅.
   *
   * **Found while building the landing page** ✅ ✅ ⚠️ ✅ (2026-11-25 ✅ ✅) —
   * the rule lived **inside** `@layer components` ✅ ✅ ⚠️ ✅ ⇒ Tailwind's
   * **utilities** layer ✅ ✅ ⚠️ ✅ won ✅ ✅ ⚠️ ✅ ⇒ a caller who wrote
   * `className="block"` ✅ ✅ ⚠️ ✅ drew **both** languages ✅ ✅ ⚠️ ✅ ⇒
   * *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ⇒ and **the guard above passed
   * while the room was broken** ✅ ✅ ⚠️ ✅ ⇒ a guard that reads the **text**
   * of the rule ✅ ✅ ⚠️ ✅ and not its **place** ✅ ✅ ⚠️ ✅ is a guard that
   * cannot fail ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅.
   *
   * **So the rule sits outside every layer** ✅ ✅ ⚠️ ✅ — an unlayered rule
   * beats a layered one whatever its specificity ✅ ✅ ⚠️ ✅ ⇒ **no** utility
   * class can draw the language the reader is not reading ✅ ✅ ⚠️ ✅ ✅ ✅.
   */
  it('keeps the one-language rule outside every layer', () => {
    const layers = layerRanges(stylesheet)
    for (const selector of [
      "html[data-lang='en'] .arena-pair > [lang='th']",
      "html[data-lang='th'] .arena-pair > [lang='en']",
    ]) {
      const at = stylesheet.indexOf(`${selector} {`)
      expect(at, `${selector} is not in the stylesheet at all`).toBeGreaterThan(-1)
      const inside = layers.find((range) => at >= range.from && at <= range.to)
      expect(
        inside,
        `${selector} is inside a layer — a utility class can draw the language the reader is not reading`,
      ).toBeUndefined()
    }
  })

  it('marks the English half of every pair it draws', () => {
    // **The room knows which half to draw** ✅ ✅ — by the `lang` ✅ ✅ — so a
    // pair whose English half is unmarked ✅ ✅ is a pair the room cannot
    // switch ✅ ✅.
    const pairs: string[] = []
    for (const [file, text] of appFiles(APP)) {
      if (!text.includes('arena-pair')) continue
      // **The component itself** ✅ ✅ — it marks both halves ✅ ✅.
      if (file.endsWith('bilingual.tsx')) continue
      pairs.push(file)
      expect(
        text,
        `${file} draws a pair but never marks its English half — the room cannot switch it away`,
      ).toContain('lang="en"')
    }
    expect(pairs.length, 'the room no longer draws a pair anywhere').toBeGreaterThan(0)
  })

  it('renders the pair as one measure and one language', () => {
    const markup = renderToStaticMarkup(
      createElement(Bilingual, { en: 'The price is right', th: 'ราคาถูกต้องไหม', className: 'text-sm' }),
    )
    expect(markup).toContain('data-bilingual="en-th"')
    expect((markup.match(/lang="th"/g) ?? []).length, 'the Thai half is not marked').toBe(1)
    expect(
      (markup.match(/class="text-sm"/g) ?? []).length,
      'the two sides do not carry the same measure — the Thai is quieter than the English',
    ).toBe(2)
  })

  it('marks the Thai in one place, and says why the exceptions exist', () => {
    const found: Record<string, number> = {}
    for (const [file, text] of appFiles(APP)) {
      const count = (text.match(/\slang=["']th["']/g) ?? []).length
      if (count > 0) found[file] = count
    }
    const declared: Record<string, number> = {}
    for (const row of THAI_MARKINGS) {
      expect(row.reason.length, `${row.file} has no reason`).toBeGreaterThan(0)
      declared[row.file] = row.count
    }
    expect(
      found,
      'a Thai that is not in the table is a statement that lost its other half',
    ).toEqual(declared)
  })
})

describe('the fuel gauge', () => {
  it('draws the bar in one component, in two places', () => {
    const importers: string[] = []
    for (const [file, text] of appFiles(APP)) {
      if (text.includes("from '@/app/_components/fuel-gauge'")) importers.push(file)
    }
    expect(importers.sort()).toEqual([
      'src/app/arena/[missionId]/run-panel.tsx',
      'src/app/campaign/campaign-client.tsx',
    ])
    expect(appFiles(APP).get('src/app/campaign/campaign-client.tsx') ?? '').toContain(
      'testId="campaign-pool-bar"',
    )
    expect(appFiles(APP).get('src/app/arena/[missionId]/run-panel.tsx') ?? '').toContain(
      'testId="run-fuel-bar"',
    )
  })

  it('keeps the bar out of the pages', () => {
    const mentions: string[] = []
    for (const [file, text] of appFiles(APP)) {
      if (text.includes('arena-fuel')) mentions.push(file)
    }
    expect(mentions, 'the bar is the gauge’s to draw, and the gauge is one component').toEqual([
      'src/app/_components/fuel-gauge.tsx',
    ])
    expect((stylesheet.match(/\.arena-fuel\s*\{/g) ?? []).length, 'the stylesheet holds more than one bar').toBe(1)
    expect((stylesheet.match(/\.arena-fuel-fill\s*\{/g) ?? []).length).toBe(1)
  })

  it('ramp: cyan above a third, marigold at a third, ember below a sixth', () => {
    const at = (remaining: number, total: number): string =>
      renderToStaticMarkup(createElement(FuelGauge, { remaining, total }))

    expect(at(30, 30)).toContain('bg-arena-accent')
    expect(at(10, 30)).toContain('bg-arena-warn')
    expect(at(4, 30)).toContain('bg-arena-fail')
  })

  it('fills the bar by what is left of it', () => {
    const at = (remaining: number, total: number): string =>
      renderToStaticMarkup(createElement(FuelGauge, { remaining, total }))

    expect(at(30, 30)).toContain('width:100%')
    expect(at(10, 30)).toContain('width:33%')
    expect(at(0, 30)).toContain('width:0%')
  })

  it('shows empty rather than dividing by nothing', () => {
    const markup = renderToStaticMarkup(createElement(FuelGauge, { remaining: 10, total: 0 }))
    expect(markup).toContain('width:0%')
  })
})

/**
 * The regions are **ledgers**, not boxes ✅ ✅ (M12-T2 ✅ ✅).
 *
 * ## What went wrong
 *
 * The room drew **every** thing the same way: a rounded rectangle with a
 * border around it, and the same one inside it. Six probes on sale were six
 * boxes ✅ ✅, and **six prices that cannot be put side by side are six
 * prices that cannot be weighed** ✅ ✅. Seven commands were seven boxes ✅ ✅,
 * and a command that opens something is a card ✅ ✅ — a command that does
 * **not** is a row of a list ✅ ✅, and the room drew both as cards ✅ ✅. Four
 * roles were four cards ✅ ✅, and a squad is **four lines of one thing** ✅ ✅.
 *
 * ## Where each rule is held
 *
 * - **The market is a table** — the **source** holds it ✅ ✅, because the
 *   browser cannot turn a `<table>` into anything else ✅ ✅.
 * - **A row carries no box** — the **browser** holds it ✅ ✅, because a
 *   border is a computed fact ✅ ✅ and a class name is not a border ✅ ✅
 *   (D-150 ✅ ✅). That half is `e2e/design-system.spec.ts` ✅ ✅.
 */
describe('the regions are ledgers, not boxes', () => {  it('draws the market as a table, so its prices line up', () => {
    // **The market sells goods with prices** ✅ ✅ (M12-T2 ✅ ✅), and a price
    // is only a price if the prices **line up** ✅ ✅ — so the market is a
    // table ✅ ✅ and its probes are **rows** ✅ ✅. Six boxes could not be
    // compared ✅ ✅; six rows with the numbers in the same columns can ✅ ✅.
    const market = appFiles(APP).get('src/app/campaign/campaign-client.tsx') ?? ''

    expect(market, 'the market has no table of its own').toContain(
      'data-testid="campaign-market-table"',
    )
    expect(
      market,
      'the market’s probes are not rows of that table — their prices cannot line up',
    ).toMatch(/<tr[^>]*data-testid=\{`lead-\$\{lead\.id\}`\}/)
  })
})

/**
 * The room's own copy lives in the domain ✅ ✅.
 *
 * ## Why this file holds it ✅ ✅
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅), so every
 * string it shows must carry **both** ✅ ✅ — and a string that carries only
 * one ✅ ✅ is a string a **Thai** room shows in English ✅ ✅ ⚠️ ✅.
 *
 * The hunt had **about thirty** of those ✅ ✅ ⚠️ ✅, and they lived in the
 * **page** ✅ ✅ — where they could not be found ✅ ✅, could not be checked
 * ✅ ✅ and could not be translated ✅ ✅.
 *
 * ## The rule ✅ ✅
 *
 * **The hunt asks the room's copy for its headings** ✅ ✅ — and a heading
 * that writes its own words ✅ ✅ is a heading that will be English in a Thai
 * room ✅ ✅ ⚠️ ✅.
 */
describe("the room's own copy", () => {
  it('holds every sentence of the room in both languages', () => {
    // Mutation: a sentence with an empty language makes this red — a
    // half-sentence is a sentence the reader cannot read.
    for (const [name, words] of Object.entries(ROOM_COPY)) {
      expect(words.en.trim().length, `${name} has no English`).toBeGreaterThan(0)
      expect(words.th.trim().length, `${name} has no Thai`).toBeGreaterThan(0)
      // **And the Thai is Thai** ✅ ✅ — a copy that says "AI Squad" in both
      // languages ✅ ✅ is an English room ✅ ✅.
      expect(
        words.th,
        `${name} is written in Latin letters — it is not Thai`,
      ).not.toMatch(/^[A-Za-z0-9 .,!?'"()\-]+$/)
    }
  })

  it('draws every heading of the hunt from the copy, not from the page', () => {
    const source = appFiles(APP).get('src/app/campaign/campaign-client.tsx') ?? ''
    const headings = [...source.matchAll(/<h[123][^>]*>([\s\S]{0,200}?)<\/h[123]>/g)]
    expect(
      headings.length,
      'the hunt draws no heading at all — this guard would prove nothing',
    ).toBeGreaterThan(5)
    for (const [, body] of headings) {
      const text = body ?? ''
      expect(
        text,
        `a heading of the hunt writes its own words: ${text.trim().slice(0, 60)}`,
      ).toMatch(/<(RoomCopyText\s+name="[a-zA-Z]+"|Bilingual\b)/)
    }
  })
})

/**
 * The room wears one design system ✅ ✅ — the one the deployment's own
 * document describes ✅ ✅: **four steps of near-black** ✅ ✅, a **hairline**
 * on every edge ✅ ✅, **no shadow** ✅ ✅, **Inter with ss03** ✅ ✅, and
 * **one white pill** for the primary action ✅ ✅.
 *
 * ## Why this block exists ✅ ✅
 *
 * The room's colour used to mean **two** things ✅ ✅ — *"act here"* ✅ ✅ and
 * *"measured"* ✅ ✅ — and the second design gives the action to **white** ✅ ✅
 * ⇒ the accent means **one** thing less ✅ ✅ ⇒ and a link painted in it ✅ ✅
 * is now a **violation** ✅ ✅ ⇒ so the rule needs a guard of its own ✅ ✅.
 *
 * **The two layers are kept apart** ✅ ✅ — this file holds the **source**
 * facts ✅ ✅ (what the stylesheet says ✅ ✅ and what the pages write ✅ ✅),
 * and `e2e/design-system.spec.ts` holds the **browser's** facts ✅ ✅ (the
 * colour the browser computed ✅ ✅).
 */
describe("the room's own colour", () => {
  it('paints no link in the accent, because the accent no longer means "act here"', () => {
    // **The source half** ✅ ✅ — a `<Link>` whose class names the accent ✅ ✅
    // is a link painted in a colour that means *"measured"* ✅ ✅ ⇒ and a
    // reader cannot tell it from a measured value ✅ ✅ ⚠️ ✅ ⇒ so it is
    // refused here ✅ ✅.
    const offenders: string[] = []
    for (const [file, text] of appFiles(APP)) {
      for (const link of text.matchAll(/<Link[\s\S]{0,400}?>/g)) {
        if (link[0].includes('text-arena-accent')) offenders.push(file)
      }
    }
    expect(
      offenders,
      'a link is painted in the room\'s colour — the accent means "measured", not "a link"',
    ).toEqual([])
  })

  it('holds four steps of ground, each one a step closer to the reader', () => {
    // **The ladder** ✅ ✅ — canvas ✅ ✅, surface ✅ ✅, surface-elevated ✅ ✅
    // and surface-card ✅ ✅ ⇒ and **each one is its own colour** ✅ ✅ ⇒
    // depth is made of the ground ✅ ✅ and of nothing else ✅ ✅.
    const ladder = [
      '--color-arena-bg',
      '--color-arena-panel',
      '--color-arena-inset',
      '--color-arena-card',
    ]
    const values = ladder.map((token) => {
      const at = stylesheet.indexOf(`${token}:`)
      expect(at, `the room has no ${token} — the ladder is a step short`).toBeGreaterThan(-1)
      const line = stylesheet.slice(at, stylesheet.indexOf(';', at))
      return line.split(':').slice(1).join(':').trim()
    })
    expect(new Set(values).size, 'two steps of the ladder wear the same colour').toBe(4)
  })

  it('has no shadow anywhere', () => {
    // **The system is flat** ✅ ✅ — depth is the ladder ✅ ✅ and a shadow is
    // a second way of saying the same thing ✅ ✅ ⚠️ ✅ ⇒ and two ways is one
    // too many ✅ ✅.
    expect(
      /box-shadow/.test(stylesheet),
      'the room grows a shadow — the ground says how far away a thing is',
    ).toBe(false)
  })

  it('is written in Inter, with the stylistic set that gives it its voice', () => {
    // **The signature** ✅ ✅ — `ss03` swaps in Inter's alternate `g` ✅ ✅,
    // and without it the body reads as plain Inter ✅ ✅ ⚠️ ✅ ⇒ the one
    // detail that makes it this system ✅ ✅.
    expect(stylesheet, 'the room is not written in Inter').toMatch(/font-family:[^;]*'Inter'/)
    expect(
      stylesheet,
      "the type loses ss03 — the body reads as plain Inter",
    ).toMatch(/font-feature-settings:[^;]*'ss03'/)
  })

  it('gives the primary action to one white pill', () => {
    // **One** ✅ ✅ — the white pill is the room's primary action ✅ ✅, and
    // the stylesheet holds it as a class of its own ✅ ✅ ⇒ so a screen can
    // point at it ✅ ✅ ⇒ and there is no second primary colour ✅ ✅.
    const cta = cssRule(stylesheet, '.arena-cta')
    expect(cta, 'the room has no white pill').not.toBe('')
    // **The pill's fill** ✅ ✅ — and not merely the token **somewhere** in
    // the rule ✅ ⚠️ ✅ ⇒ the pill's **border** wears the same token ✅ ✅ ⇒
    // ⇒ a guard that only asked *"is the token in the rule?"* ✅ ⚠️ ✅ would
    // pass a pill painted in the accent ✅ ⚠️ ✅ ⇒ ⇒ and **that is exactly
    // what M2235 did** ✅ ✅ (it stayed green ✅ ⚠️ ✅ — a finding ✅ ✅, not a
    // pass ✅ ✅) ⇒ ⇒ so the guard asks **which declaration** holds it ✅ ✅.
    expect(
      declaration(cta, 'background'),
      'the white pill is not filled white — the room has a second primary colour',
    ).toBe('var(--color-arena-primary)')
    expect(cta, 'the white pill is not a pill').toContain('border-radius: 9999px')
    // **And white is white** ✅ ✅ — the token itself ✅ ✅ ⇒ so a room that
    // painted its primary action in any other colour ✅ ⚠️ ✅ is caught here
    // ✅ ✅ and not only in the browser ✅ ✅.
    const at = stylesheet.indexOf('--color-arena-primary:')
    expect(at, 'the room has no primary colour').toBeGreaterThan(-1)
    const value = stylesheet.slice(at, stylesheet.indexOf(';', at)).split(':').slice(1).join(':').trim()
    expect(value, 'the primary action is not white').toBe('#ffffff')
  })
})
