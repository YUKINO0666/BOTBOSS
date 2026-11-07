import { readFileSync } from 'node:fs'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { PAGE_CONTENT, PAGE_CONTENT_GROUPS, validatePageContent } from '../../demo/pages.mjs'
import { server, reset } from '../../demo/server.mjs'
import { createDemoSession } from './helpers/demo-probes'

/**
 * The shop's **page catalogue** (M9-T4).
 *
 * A roguelike needs a new level every run, and a new level is the same shop
 * with new **numbers** (M9-T3) and new **words** (this file). The words are
 * what make a level feel like a different shop: its name, what the front page
 * calls itself, what it says when the basket is empty.
 *
 * M9-T4's acceptance has three clauses, and this file has one section for
 * each:
 *
 * 1. **no raw markup reaches the page** — a word is text on the page, never
 *    markup in it, and the shop's own `esc()` is what makes that true;
 * 2. **a page outside the catalogue is refused** — the catalogue is closed, and
 *    a refused arming leaves the shop as it was;
 * 3. **the default pages are unchanged** — the shop nobody armed renders the
 *    shop of today, word for word.
 *
 * The third clause is checked against a **checked-in fixture**
 * (`fixtures/default-page-words.json`): the words the shop printed before the
 * catalogue existed. Two things are held to it — the catalogue's own defaults
 * (so a default cannot drift) and the pages the shop prints (so a handler
 * cannot drift away from the catalogue). The fixture was captured from the
 * shop at `HEAD`, and the pages of the shop at `HEAD` and the pages of this
 * shop were compared byte for byte (the output is in `docs/PROGRESS.md`).
 */

/** The words the shop printed before the catalogue existed. */
const TODAY = JSON.parse(
  readFileSync(new URL('./fixtures/default-page-words.json', import.meta.url), 'utf8'),
) as Record<string, Record<string, string>>

/** @type {string} */
let base = ''

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('server did not bind')
  base = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
})

beforeEach(() => reset())

afterEach(() => reset())

/**
 * Arm the shop's words the way the arena does: the door, and the header it
 * needs.
 *
 * The body may carry the words, a scenario, or both — the shop applies them
 * together, so a shop is never half-written.
 */
async function arm(
  body: Record<string, unknown>,
  init: { header?: boolean } = {},
): Promise<{ status: number; answer: Record<string, unknown> }> {
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' }
  if (init.header !== false) headers['X-Demo-Reset'] = '1'

  const response = await fetch(`${base}/__test__/scenario`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, answer }
}

/** A visitor of a fresh world. */
function visitor() {
  return createDemoSession(() => base)
}

/** The words of the shop of today, for one group. */
function today(group: string): Record<string, string> {
  const words = TODAY[group]
  if (words === undefined) throw new Error(`the fixture has no group called "${group}"`)
  return words
}

describe('the catalogue is closed', () => {
  it('is the shop’s identity and the nine kinds of page', () => {
    expect(PAGE_CONTENT_GROUPS).toContain('shop')
    expect(PAGE_CONTENT_GROUPS).toHaveLength(10)
    for (const group of PAGE_CONTENT_GROUPS) {
      expect(PAGE_CONTENT[group], `the catalogue has no group called "${group}"`).toBeDefined()
    }
  })

  it('refuses a page outside the catalogue, and keeps the words it had', async () => {
    const armed = await arm({ content: { home: { heading: 'The Guild' } } })
    expect(armed.status).toBe(200)

    // A page the shop has never heard of.
    const refused = await arm({ content: { nowhere: { heading: 'Nowhere' } } })
    expect(refused.status).toBe(400)

    // And the shop still says what it said before the refusal.
    const page = await visitor().text('/')
    expect(page).toContain('The Guild')
    expect(page).not.toContain('Nowhere')
  })

  it('refuses a word the shop has no slot for', async () => {
    const refused = await arm({ content: { home: { nonsense: 'Words' } } })
    expect(refused.status).toBe(400)
    expect(String(refused.answer.reason)).toContain('nonsense')
  })

  it('refuses a word that is not text', async () => {
    expect((await arm({ content: { home: { heading: 42 } } })).status).toBe(400)
    expect((await arm({ content: { home: { heading: '' } } })).status).toBe(400)
    expect((await arm({ content: { home: { heading: null } } })).status).toBe(400)
    expect((await arm({ content: { home: { heading: { text: 'Shop' } } } })).status).toBe(400)
  })

  it('refuses a word that is longer than the slot allows', async () => {
    const longest = PAGE_CONTENT.home!.tagline!.max
    const refused = await arm({ content: { home: { tagline: 'x'.repeat(longest + 1) } } })
    expect(refused.status).toBe(400)

    // The word that is exactly as long as the slot allows is fine.
    const accepted = await arm({ content: { home: { tagline: 'x'.repeat(longest) } } })
    expect(accepted.status).toBe(200)
  })

  it('refuses a set of words that is not an object', async () => {
    expect((await arm({ content: 'words' })).status).toBe(400)
    expect((await arm({ content: ['home'] })).status).toBe(400)
    expect((await arm({ content: { home: 'words' } })).status).toBe(400)
  })

  it('cannot write the words a finding is read through', async () => {
    // "Subtotal", "In stock", "Add to cart" — these are the words a check
    // reads and a plan clicks. They are the shop's own, and there is no slot
    // for them: a level that could rewrite them could write a finding off the
    // page.
    for (const [group, slot] of [
      ['basket', 'subtotal'],
      ['home', 'inStock'],
      ['home', 'addToCart'],
    ] as const) {
      const refused = await arm({ content: { [group]: { [slot]: 'Anything' } } })
      expect(refused.status, `${group}.${slot} must not be writable`).toBe(400)
    }
  })
})

describe('the door', () => {
  it('is closed to anything that is not the arena', async () => {
    const answer = await arm({ content: { home: { heading: 'The Guild' } } }, { header: false })
    expect(answer.status).toBe(403)
  })

  it('arms the words and the scenario together, or neither', async () => {
    // A scenario the shop refuses and words the shop accepts: the shop must
    // not write the words.
    const refused = await arm({
      content: { home: { heading: 'The Guild' } },
      scenario: { products: 'not a catalogue' },
    })
    expect(refused.status).toBe(400)

    const page = await visitor().text('/')
    expect(page).not.toContain('The Guild')
  })
})

describe('no raw markup reaches the page', () => {
  it('escapes a word that carries markup', async () => {
    const armed = await arm({
      content: { home: { heading: '<script>alert(1)</script>' } },
    })
    expect(armed.status).toBe(200)

    const page = await visitor().text('/')
    expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(page).not.toContain('<script>alert(1)</script>')
  })

  it('escapes the shop’s own name, in the header and in the title', async () => {
    const armed = await arm({
      content: { shop: { name: '"><img src=x onerror=alert(1)>' } },
    })
    expect(armed.status).toBe(200)

    const page = await visitor().text('/')
    expect(page).toContain('&quot;&gt;&lt;img src=x onerror=alert(1)&gt;')
    expect(page).not.toContain('<img')
  })

  it('escapes a word wherever the page prints it', async () => {
    const words = '<b>bold</b>'
    const armed = await arm({
      content: {
        home: { tagline: words },
        basket: { heading: words },
        promo: { label: words },
        checkout: { notice: words },
        orders: { heading: words },
        account: { signInHeading: words },
      },
    })
    expect(armed.status).toBe(200)

    const shop = visitor()
    const pages = [
      await shop.text('/'),
      await shop.text('/cart'),
      await shop.text('/login'),
    ]
    for (const page of pages) {
      expect(page).not.toContain('<b>bold</b>')
    }
    expect(pages[0]).toContain('&lt;b&gt;bold&lt;/b&gt;')
  })

  it('keeps the page’s structure whatever the word says', async () => {
    const armed = await arm({
      content: { home: { heading: '</h1><h1>Injected' } },
    })
    expect(armed.status).toBe(200)

    const page = await visitor().text('/')
    // One heading on the page — the shop's own, with the word inside it.
    expect(page.match(/<h1>/g)).toHaveLength(1)
    expect(page).toContain('&lt;/h1&gt;&lt;h1&gt;Injected')
  })
})

describe('a level’s words reach the page', () => {
  it('writes the words of the page it names', async () => {
    const armed = await arm({
      content: {
        shop: { name: 'The Guild' },
        home: { heading: 'Level Seven' },
        basket: { heading: 'Satchel' },
      },
    })
    expect(armed.status).toBe(200)

    const shop = visitor()
    const home = await shop.text('/')
    expect(home).toContain('<h1>Level Seven</h1>')
    expect(home).toContain('<strong>The Guild</strong>')

    const cart = await shop.text('/cart')
    expect(cart).toContain('<h1>Satchel</h1>')
  })

  it('writes the words of the world it is armed on', async () => {
    // The words may be armed on a world that already exists, and not only on
    // the world the next visitor walks into.
    const shop = visitor()
    await shop.text('/')
    const worldId = shop.cookie('world')
    expect(worldId, 'the visitor has no world').toBeTypeOf('string')

    const armed = await arm({ content: { home: { heading: 'Level Seven' } }, worldId })
    expect(armed.status).toBe(200)

    const page = await shop.text('/')
    expect(page).toContain('<h1>Level Seven</h1>')
  })

  it('leaves the shop’s own words alone where the level wrote none', async () => {
    const armed = await arm({ content: { home: { heading: 'Level Seven' } } })
    expect(armed.status).toBe(200)

    const page = await visitor().text('/')
    // The tagline was not written, so it is the shop's own.
    expect(page).toContain(today('home').tagline!)
  })

  it('leaves the words a finding is read through alone', async () => {
    const armed = await arm({ content: { home: { heading: 'Level Seven' } } })
    expect(armed.status).toBe(200)

    const shop = visitor()
    await shop.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const cart = await shop.text('/cart')

    // The summary's lines are the shop's own, whatever the level wrote.
    expect(cart).toContain('Subtotal')
    expect(cart).toContain('Shipping')
    expect(cart).toContain('VAT 7%')

    // And so is the stock line, which is on the product card.
    const home = await shop.text('/')
    expect(home).toContain('In stock')
  })
})

describe('the default pages are unchanged', () => {
  it('the catalogue’s defaults are the words the shop printed before it', () => {
    for (const group of Object.keys(TODAY)) {
      const words = PAGE_CONTENT[group]
      expect(words, `the catalogue has no group called "${group}"`).toBeDefined()
      for (const [slot, value] of Object.entries(TODAY[group]!)) {
        expect(
          words![slot]?.value,
          `the catalogue’s "${group}.${slot}" is not the word the shop used to print`,
        ).toBe(value)
      }
    }
  })

  it('the shop prints the catalogue’s words on the page that renders them', async () => {
    const shop = visitor()

    // The front page: the shop's identity, the front page's own words, the
    // search box and the count of what the search found.
    const home = await shop.text('/')
    expect(home).toContain(today('shop').name!)
    expect(home).toContain(`<h1>${today('home').heading}</h1>`)
    expect(home).toContain(today('home').subtitle!)
    expect(home).toContain(today('home').tagline!)
    expect(home).toContain(today('search').label!)
    expect(home).toContain(today('search').placeholder!)
    expect(home).toContain(today('search').categoryLabel!)
    expect(home).toContain(today('search').allCategories!)
    expect(countNoun(home)).toBe(today('list').countMany)

    // One result, and the count is in the singular.
    const one = await shop.text('/?q=Akha')
    expect(countNoun(one)).toBe(today('list').countOne)

    // The product page.
    const product = await shop.text('/product/doi-tang-kolo')
    expect(product).toContain(today('product').originLabel!)
    expect(product).toContain(today('product').roastedLabel!)

    // The basket: empty, then with something in it.
    const empty = await shop.text('/cart')
    expect(empty).toContain(today('basket').emptyTh!)

    await shop.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const basket = await shop.text('/cart')
    expect(basket).toContain(`<h1>${today('basket').heading}</h1>`)
    expect(basket).toContain(today('basket').subtitle!)
    expect(basket).toContain(today('basket').summaryHeading!)
    expect(basket).toContain(today('promo').label!)

    await shop.post('/cart/promo', { code: 'WELCOME10' })
    const promoted = await shop.text('/cart')
    expect(promoted).toContain(today('promo').appliedLabel!)

    // The account pages.
    const signUp = await shop.text('/signup')
    expect(signUp).toContain(`<h1>${today('account').signUpHeading}</h1>`)
    expect(signUp).toContain(today('account').signUpSubtitle!)
    expect(signUp).toContain(`<title>${today('account').titleSignUp} —`)

    const signIn = await shop.text('/login')
    expect(signIn).toContain(`<h1>${today('account').signInHeading}</h1>`)
    expect(signIn).toContain(today('account').signInSubtitle!)
    expect(signIn).toContain(`<title>${today('account').titleSignIn} —`)

    // The checkout and the orders, as a customer who has signed in.
    const customer = visitor()
    await customer.post('/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await customer.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })

    const checkout = await customer.text('/checkout')
    expect(checkout).toContain(`<h1>${today('checkout').heading}</h1>`)
    expect(checkout).toContain(today('checkout').subtitle!)
    expect(checkout).toContain(today('checkout').notice!)

    const orders = await customer.text('/orders')
    expect(orders).toContain(`<h1>${today('orders').heading}</h1>`)
    expect(orders).toContain(today('orders').subtitle!)
    expect(orders).toContain(today('orders').emptyTh!)
  })

  it('the shop’s own checker agrees with the catalogue it holds', () => {
    // The checker and the catalogue are one file's two halves: a word the
    // catalogue does not have cannot be written, and a word the catalogue has
    // can.
    const checked = validatePageContent({ home: { heading: 'Level Seven' } })
    expect(checked.ok).toBe(true)
    if (!checked.ok) return
    expect(checked.content.home?.heading).toBe('Level Seven')
    // A word the catalogue does not have is refused.
    expect(validatePageContent({ home: { nonsense: 'Words' } }).ok).toBe(false)
  })
})

/**
 * The noun the count line carries — "6 products", "1 product".
 *
 * The number is the shop's own business; the noun is the shop's **wording**,
 * and that is what this task is about.
 */
function countNoun(html: string): string | null {
  const match = /<h2>(\d+) ([^<]+)<\/h2>/.exec(html)
  if (match === null) return null
  return match[2]!.trim()
}
