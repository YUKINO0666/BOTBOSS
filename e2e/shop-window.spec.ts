import { expect, test, type Page } from '@playwright/test'

/**
 * The shop's window (D-071 §4, M8-T4).
 *
 * ## What this proves
 *
 * The demo store stays on loopback (D-017) and the **arena** serves the shop's
 * pages from its own origin, so the only thing facing the internet is the
 * arena. That is a claim about the *browser*, so it is proved in a browser:
 *
 * 1. the frame is the arena's own origin, and never names the store's;
 * 2. the shop's own links keep the frame on the arena's origin — the shop's
 *    navigation works, and it does not leave the room;
 * 3. the window refuses the store's **back door** (`/__test__/*`) and any path
 *    the shop does not serve — the window is not a tunnel to the store;
 * 4. the window does not carry the store's reset key — a visitor cannot clear
 *    every shop in the room;
 * 5. the shop's own door is **limited**, because a door on the open internet
 *    that can be guessed without limit is not a door;
 * 6. and the reset hook still refuses another origin — the guard the proxy
 *    sits behind did not move.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'
const PRODUCT = { productId: 'doi-tang-kolo', weightGrams: '250' }

/** The store's reset key. The arena holds it; a visitor must not. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/**
 * The frame that holds the shop, and the origin it is served from.
 *
 * The frame is found by the **window's path** and by nothing that names the
 * store: a frame pointed at `127.0.0.1:3101` would load nothing for a visitor
 * who is not on this machine, so finding it by the store's origin would pass
 * on this machine and fail everywhere else.
 */
async function shopFrame(page: Page): Promise<{ frame: import('@playwright/test').Frame; origin: string }> {
  await expect(page.getByTestId('web-world-frame')).toBeVisible()
  const origin = new URL(page.url()).origin
  const frame = page.frames().find((candidate) => candidate.url().startsWith(`${origin}/shop`))
  expect(frame, 'the frame does not hold the shop').toBeDefined()
  return { frame: frame!, origin }
}

test.describe('the shop\'s window', () => {
  test('the frame is the arena\'s own origin, and never names the store', async ({ page }) => {
    await page.goto('/arena/m1-price-check')
    const { frame, origin } = await shopFrame(page)

    expect(frame.url()).toBe(`${origin}/shop/cart`)
    expect(frame.url()).not.toContain('3101')
    expect(frame.url()).not.toContain(DEMO_ORIGIN)

    // The shop's own words are on the page: the frame is the real shop
    // rendered through the window, not a placeholder that looks like one.
    await expect(frame.getByRole('link', { name: 'Orders' })).toBeVisible()
  })

  test('the shop\'s own links keep the frame on the arena\'s origin', async ({ page }) => {
    await page.goto('/arena/m1-price-check')
    const { frame, origin } = await shopFrame(page)

    // The store writes `href="/"`; the window rewrites it to `href="/shop"`.
    // The link exists only if the rewriting happened.
    const home = frame.locator('header a[href="/shop"]').first()
    await expect(home).toBeVisible()
    await home.click()

    await frame.waitForURL(`${origin}/shop`)
    expect(frame.url().startsWith(origin)).toBe(true)
    expect(frame.url()).not.toContain('3101')
  })

  test('the window refuses the store\'s back door', async ({ request }) => {
    const read = await request.get('/shop/__test__/reset', { failOnStatusCode: false })
    expect(read.status()).toBe(404)

    // With the store's own reset key as well: the key is the arena's, and the
    // path is not published either way.
    const posted = await request.post('/shop/__test__/reset', {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
    expect(posted.status()).toBe(404)
  })

  test('the window refuses a path the shop does not serve', async ({ request }) => {
    const nowhere = await request.get('/shop/nowhere', { failOnStatusCode: false })
    expect(nowhere.status()).toBe(404)

    const underTheBackDoor = await request.get('/shop/__test__/worlds', {
      failOnStatusCode: false,
    })
    expect(underTheBackDoor.status()).toBe(404)
  })

  test('the window refuses the method the shop does not answer', async ({ request }) => {
    const read = await request.get('/shop/cart/add', { failOnStatusCode: false })
    expect(read.status()).toBe(405)

    const posted = await request.post('/shop/cart', { failOnStatusCode: false })
    expect(posted.status()).toBe(405)
  })

  test('the window does not carry the store\'s reset key', async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/cart/add`, { form: PRODUCT })

    // A request through the window, carrying the key the store's own hook
    // wants. The window must not carry it upstream.
    await request.post('/shop/cart/add', {
      headers: ARENA_HEADER,
      form: PRODUCT,
      failOnStatusCode: false,
    })

    // The store's own world still holds the product. A reset would have
    // cleared **every** world, so this is what "no reset happened" looks like.
    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Doi Tang Kolo')
  })

  test('the shop\'s own door is limited', async ({ request }) => {
    // The shop's sign-in is a guess surface: a person who is guessing does not
    // fail cleanly, they try again. So the window counts **attempts**, and
    // after the limit it answers without asking the shop at all.
    test.setTimeout(180_000)

    let status = 0
    for (let attempt = 0; attempt < 61; attempt += 1) {
      const response = await request.post('/shop/login', {
        form: { email: 'nobody@example.com', password: 'wrong' },
        failOnStatusCode: false,
      })
      status = response.status()
    }

    expect(status).toBe(429)
  })

  test('the reset hook still refuses another origin', async ({ request }) => {
    const refused = await request.post('/api/demo/reset', {
      headers: { origin: 'http://somewhere-else.example' },
      failOnStatusCode: false,
    })

    expect(refused.status()).toBe(403)
  })
})
