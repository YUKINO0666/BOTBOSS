import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  BRAND_ACCENTS,
  DEFAULT_BRAND_ACCENT,
  DEFAULT_BRAND_NAME_EN,
  MAX_BRAND_NAME_CHARS,
  defaultBrand,
  parseBrand,
} from '@/domain/arena/brand'
import { runExportTitle } from '@/domain/reports/export'
import { campaignExportTitle } from '@/domain/campaign/campaign-export'

/**
 * The room's **own identity** (M11-T3 — the limited white-label).
 *
 * ## What this holds
 *
 * 1. **A deployment may rename the room** ✅ — and the name is **the
 *    deployment's** ✅ ✅, in one field ✅ and in the language the deployment
 *    writes it in ✅ ✅.
 * 2. **An unset name is not a refusal** ✅ — it is the product's own name ✅ ✅.
 * 3. **A name that cannot be used is refused, and the reason says why** ✅ ✅.
 * 4. **The accent is a closed set** ✅ — a name the room knows ✅ ✅, never a
 *    colour a person wrote ✅ ✅ — and the room's **stylesheet** holds a rule
 *    for **every** accent the catalogue names ✅ ✅ (two lists, held together
 *    by a test ✅ — D-108's rule ✅ ✅).
 * 5. **And the pages ask the brand** ✅ — they do not carry a name of their
 *    own ✅ ✅, because a page with the name written into it would show the
 *    wrong room's name ✅ ✅.
 *
 * ## Why the name is a **name** and not a colour
 *
 * A colour a person wrote is a colour nobody chose ✅ — it could be illegible
 * ✅, it could be invisible against the background ✅, and it could be
 * **markup** ✅. So the deployment names an accent ✅ and the stylesheet
 * holds the colours ✅ ✅.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

describe('the room’s own identity', () => {
  it('is the product’s own, when the deployment names none', () => {
    const parsed = parseBrand({})

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    // **The literal, not the constant** ✅ — a test that reads the same thing
    // the code reads ✅ cannot fail when the code changes ✅ ✅, and the room's
    // own name is **a fact** ✅, not a derivation ✅ ✅.
    expect(parsed.brand.nameEn).toBe('BOT BOSS ARENA')
    expect(parsed.brand.nameTh).toBe('BOT BOSS ARENA')
    expect(parsed.brand.accent).toBe(DEFAULT_BRAND_ACCENT)
  })

  it('is what the default says it is', () => {
    expect(defaultBrand().nameEn).toBe('BOT BOSS ARENA')
    expect(defaultBrand().accent).toBe(DEFAULT_BRAND_ACCENT)
    // **And the constants are the same facts** ✅ — the room's name and its
    // accent ✅, written down once ✅ ✅.
    expect(DEFAULT_BRAND_NAME_EN).toBe('BOT BOSS ARENA')
  })

  it('takes the name the deployment gives it', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_NAME: '  LAB ARENA  ' })

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.brand.nameEn).toBe('LAB ARENA')
  })

  it('takes the Thai name the deployment gives it', () => {
    const parsed = parseBrand({
      BOT_BOSS_ARENA_NAME: 'LAB ARENA',
      BOT_BOSS_ARENA_NAME_TH: 'สนามแลป',
    })

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.brand.nameTh).toBe('สนามแลป')
  })

  it('falls back to the English name when the deployment names no Thai one', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_NAME: 'LAB ARENA' })

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.brand.nameTh).toBe('LAB ARENA')
  })

  it('treats an empty name as no name', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_NAME: '   ' })

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.brand.nameEn).toBe(DEFAULT_BRAND_NAME_EN)
  })

  it('refuses a name that is too long, and says how long it was', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_NAME: 'x'.repeat(MAX_BRAND_NAME_CHARS + 1) })

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain(String(MAX_BRAND_NAME_CHARS + 1))
    expect(parsed.reason).toContain(String(MAX_BRAND_NAME_CHARS))
  })

  it('refuses a name that carries a control character', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_NAME: 'LAB\nARENA' })

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('control character')
  })

  it('takes an accent the room wears', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_ACCENT: ' Amber ' })

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.brand.accent).toBe('amber')
  })

  it('refuses an accent the room does not wear, and names the ones it does', () => {
    const parsed = parseBrand({ BOT_BOSS_ARENA_ACCENT: '#ff0000' })

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('#ff0000')
    for (const accent of BRAND_ACCENTS) {
      expect(parsed.reason).toContain(accent)
    }
  })
})

describe('the room wears what it says', () => {
  it('has a rule in the stylesheet for every accent the catalogue names', () => {
    const stylesheet = readFileSync(join(ROOT, 'src', 'app', 'globals.css'), 'utf-8')

    for (const accent of BRAND_ACCENTS) {
      expect(
        stylesheet,
        `the stylesheet has no rule for the accent "${accent}" — a room that names an accent it does not wear would show the old colour`,
      ).toContain(`html[data-accent='${accent}']`)
    }
  })

  it('names no accent the catalogue does not know', () => {
    const stylesheet = readFileSync(join(ROOT, 'src', 'app', 'globals.css'), 'utf-8')
    const named = [...stylesheet.matchAll(/html\[data-accent='([a-z-]+)'\]/g)].map((match) => match[1] ?? '')

    expect(named.sort()).toEqual([...BRAND_ACCENTS].sort())
  })

  it('holds the accent in a name, never in a colour a person wrote', () => {
    // **The catalogue's names are the room's** ✅ — and the stylesheet's rule
    // is keyed by **that** name ✅ ✅, so a deployment's colour can never
    // reach the page ✅ ✅.
    const stylesheet = readFileSync(join(ROOT, 'src', 'app', 'globals.css'), 'utf-8')
    const rule = /html\[data-accent='cyan'\] \{([^}]*)\}/.exec(stylesheet)

    expect(rule, 'the stylesheet has no rule for the default accent').not.toBeNull()
    expect(rule?.[1]).toContain('--color-arena-accent')
    // **The rule sets a colour** ✅ — it does not take one from the document ✅ ✅.
    expect(rule?.[1]).not.toContain('attr(')
  })
})

describe('the pages ask the brand', () => {
  it('the landing page has no name of its own', () => {
    // **The landing's body** ✅ ✅ — the page ✅ ✅ reads the cookie ✅ ✅ ⇒
    // and the **content** ✅ ✅ draws the landing ✅ ✅ ⇒ so the name the
    // deployment gave ✅ ✅ is asked of **the content** ✅ ✅ ⇒ and **neither**
    // file holds a name of its own ✅ ✅ ⚠️ ✅ ⇒ so a deployment that renames
    // the room renames it here ✅ ✅ ✅ ✅.
    const content = readFileSync(
      join(ROOT, 'src', 'app', '_components', 'landing-content.tsx'),
      'utf-8',
    )
    const page = readFileSync(join(ROOT, 'src', 'app', 'page.tsx'), 'utf-8')

    expect(content).toContain('deployment().brand')
    expect(content).not.toContain('BOT BOSS ARENA')
    expect(page).not.toContain('BOT BOSS ARENA')
  })

  it('the shell wears the accent the deployment named', () => {
    const layout = readFileSync(join(ROOT, 'src', 'app', 'layout.tsx'), 'utf-8')

    expect(layout).toContain('data-accent={brand.accent}')
    expect(layout).not.toContain('BOT BOSS ARENA')
  })
})

describe('the files that leave carry the room’s name', () => {
  it('the run report is titled with the room’s name', () => {
    expect(runExportTitle('LAB ARENA', 'en')).toBe('LAB ARENA — run report')
  })

  it('the hunt report is titled with the room’s name', () => {
    expect(campaignExportTitle('LAB ARENA', 'en')).toBe('LAB ARENA — hunt report')
  })
})
