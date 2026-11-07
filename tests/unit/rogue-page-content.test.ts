import { describe, expect, it } from 'vitest'

import {
  PAGE_CONTENT,
  PAGE_CONTENT_GROUPS as SHOP_GROUPS,
  validatePageContent,
} from '../../demo/pages.mjs'
import { PAGE_ARCHETYPES } from '../../src/domain/rogue/page-archetypes'
import {
  PAGE_CONTENT_BOUNDS,
  PAGE_CONTENT_GROUPS,
  PageContentSchema,
  parsePageContent,
  type PageContentGroup,
} from '../../src/domain/rogue/page-content'

/**
 * The arena's own copy of the shop's **page catalogue** (M9-T4).
 *
 * The shop checks what arrives (`demo/pages.mjs`, by hand — the demo has no
 * dependencies) and the arena checks what it is about to send (this module,
 * with Zod). **Two checkers, one shape**, and this file is what holds them to
 * each other: a shape that drifts in one place is a level the arena thinks it
 * may send and the shop refuses, and a level that is refused at the shop is a
 * level the player was shown and never got.
 *
 * The three things that have to agree are the **groups** (what a level may
 * write), the **slots** (which words of a group it may write) and the
 * **bounds** (how long each word may be). The *wording* of a refusal is the
 * two checkers' own business.
 */

describe('the two catalogues are one catalogue', () => {
  it('holds the same groups as the shop', () => {
    expect([...PAGE_CONTENT_GROUPS].sort()).toEqual([...SHOP_GROUPS].sort())
  })

  it('holds the shop’s identity and the nine kinds of page', () => {
    expect(PAGE_CONTENT_GROUPS[0]).toBe('shop')
    expect([...PAGE_CONTENT_GROUPS].slice(1).sort()).toEqual([...PAGE_ARCHETYPES].sort())
  })

  it('holds the same slots as the shop, group by group', () => {
    for (const group of SHOP_GROUPS) {
      const shopWords = PAGE_CONTENT[group]
      const arenaWords = PAGE_CONTENT_BOUNDS[group as PageContentGroup] as Record<string, number>
      expect(shopWords, `the shop has no group called "${group}"`).toBeDefined()
      expect(arenaWords, `the arena has no group called "${group}"`).toBeDefined()
      expect(
        Object.keys(arenaWords).sort(),
        `the arena and the shop disagree about the slots of "${group}"`,
      ).toEqual(Object.keys(shopWords!).sort())
    }
  })

  it('holds the same bounds as the shop, word by word', () => {
    for (const group of SHOP_GROUPS) {
      const shopWords = PAGE_CONTENT[group]!
      const arenaWords = PAGE_CONTENT_BOUNDS[group as PageContentGroup] as Record<string, number>
      for (const [slot, word] of Object.entries(shopWords)) {
        expect(
          arenaWords[slot],
          `the arena has no bound for "${group}.${slot}"`,
        ).toBe(word.max)
      }
    }
  })
})

describe('the two checkers give the same answer', () => {
  /**
   * The cases both checkers are asked about.
   *
   * Every one of them is a thing a level could try to write, and every one of
   * them has to get the **same answer** from the shop and from the arena.
   */
  const cases: { name: string; content: unknown }[] = [
    { name: 'no words at all', content: {} },
    { name: 'the shop’s own name', content: { shop: { name: 'The Guild' } } },
    { name: 'one word of one group', content: { home: { heading: 'Level Seven' } } },
    { name: 'every group at once', content: Object.fromEntries(SHOP_GROUPS.map((group) => [group, {}])) },
    { name: 'a group nobody wrote', content: { home: undefined } },
    { name: 'a word nobody wrote', content: { home: { heading: undefined } } },
    { name: 'a group outside the catalogue', content: { nowhere: { heading: 'Nowhere' } } },
    { name: 'a slot outside the catalogue', content: { home: { nonsense: 'Words' } } },
    { name: 'the shop’s own slot, taken from another group', content: { basket: { heading: 'Cart' }, home: { heading: 'Shop' } } },
    { name: 'a word that is empty', content: { home: { heading: '' } } },
    { name: 'a word that is a number', content: { home: { heading: 42 } } },
    { name: 'a word that is nothing', content: { home: { heading: null } } },
    { name: 'a word that is an object', content: { home: { heading: { text: 'Shop' } } } },
    { name: 'a word that is a list', content: { home: { heading: ['Shop'] } } },
    { name: 'a group that is not an object', content: { home: 'words' } },
    { name: 'words that are not an object', content: 'words' },
    { name: 'words that are a list', content: ['home'] },
    { name: 'words that are nothing', content: null },
    { name: 'a payload riding along with a valid word', content: { home: { heading: 'Shop', surprise: 'extra' } } },
  ]

  it('refuse the same things', () => {
    for (const { name, content } of cases) {
      const shop = validatePageContent(content)
      const arena = parsePageContent(content)
      expect(shop.ok, `the shop took "${name}"`).toBe(arena.ok)
    }
  })

  it('accept the same things, and agree on what they accepted', () => {
    for (const { name, content } of cases) {
      const shop = validatePageContent(content)
      const arena = parsePageContent(content)
      if (!shop.ok || !arena.ok) continue
      expect(arena.content, `the two checkers disagree about "${name}"`).toEqual(shop.content)
    }
  })

  it('refuse a word that is one character too long, in every group', () => {
    for (const group of SHOP_GROUPS) {
      const shopWords = PAGE_CONTENT[group]!
      for (const [slot, word] of Object.entries(shopWords)) {
        const tooLong = { [group]: { [slot]: 'x'.repeat(word.max + 1) } }
        expect(validatePageContent(tooLong).ok, `the shop took a long "${group}.${slot}"`).toBe(false)
        expect(parsePageContent(tooLong).ok, `the arena took a long "${group}.${slot}"`).toBe(false)

        // And exactly as long as it may be is fine — the bound is a bound and
        // not a suggestion.
        const exact = { [group]: { [slot]: 'x'.repeat(word.max) } }
        expect(validatePageContent(exact).ok, `the shop refused an exact "${group}.${slot}"`).toBe(true)
        expect(parsePageContent(exact).ok, `the arena refused an exact "${group}.${slot}"`).toBe(true)
      }
    }
  })
})

describe('the arena refuses a set of words the shop would not take', () => {
  it('names the group and the word that is wrong', () => {
    const refused = parsePageContent({ nowhere: { heading: 'Nowhere' } })
    expect(refused.ok).toBe(false)
    if (refused.ok) return
    expect(refused.reason).toContain('nowhere')
  })

  it('tells the caller everything that is wrong at once', () => {
    // A model that wrote three things wrong should be able to fix all three
    // from one refusal, not one thing per attempt.
    const refused = parsePageContent({
      home: { heading: '' },
      nowhere: { heading: 'Nowhere' },
    })
    expect(refused.ok).toBe(false)
    if (refused.ok) return
    expect(refused.reason).toContain('home.heading')
    expect(refused.reason).toContain('nowhere')
  })

  it('is strict: a payload cannot ride along with a valid word', () => {
    const refused = PageContentSchema.safeParse({ home: { heading: 'Shop', surprise: 'extra' } })
    expect(refused.success).toBe(false)
  })

  it('keeps the catalogue’s own list of groups and words apart from the archetypes', () => {
    // The groups a level may **write words** for are the archetypes and the
    // shop's identity — and a group that is not one of them is not a group.
    expect(PAGE_CONTENT_GROUPS).toHaveLength(PAGE_ARCHETYPES.length + 1)
    for (const group of PAGE_CONTENT_GROUPS) {
      expect([...SHOP_GROUPS]).toContain(group)
    }
  })
})
