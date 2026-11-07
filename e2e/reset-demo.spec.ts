import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { join } from 'node:path'

/**
 * Resetting the demo store (the player-facing half of D-024).
 *
 * ## What this proves
 *
 * The unit test proves the route's guards. This file proves the thing a
 * player actually does: presses a button, and the shop in the frame below is
 * empty afterwards. Everything here is real — the real arena, the real store,
 * the real browser — so a passing run is evidence rather than a description.
 *
 * ## The store's state is global
 *
 * The demo store keeps a **world** per visitor now (D-079), and the reset
 * clears **every** world — the shop is as it was when the process started. In
 * a room that is every visitor's shop, which is why the button's confirmation
 * says so out loud (the PM, 2026-11-06). Either way it means this file changes
 * the state of a store a developer may be using. The last test cleans up after
 * itself with the store's own reset hook; DEVELOPMENT.md says so out loud.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'
const PRODUCT = { productId: 'doi-tang-kolo', weightGrams: '250' }

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/**
 * The frame that holds the shop, once the arena has drawn it.
 *
 * The frame is served from the **arena's own origin**, under the shop's
 * window (`/shop`) — the store stays on loopback and the arena proxies it
 * (D-071 §4). So the frame is found by the window's path, and by nothing that
 * names the store: a frame pointed at `127.0.0.1:3101` would load nothing for
 * a visitor who is not on this machine.
 */
async function storeFrame(page: import('@playwright/test').Page) {
  await expect(page.getByTestId('web-world-frame')).toBeVisible()
  const origin = new URL(page.url()).origin
  const frame = page.frames().find((f) => f.url().startsWith(`${origin}/shop`))
  expect(frame, 'the frame does not hold the shop').toBeDefined()
  return frame!
}

/** A port nobody is using, on the loopback interface. */
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      probe.close(() => resolve(port))
    })
  })
}

/**
 * A store of our own, built from the source in this repository.
 *
 * The shared store on 3101 is whatever was last started on it, and it may have
 * been started from an older build. A test that claims to prove what the store
 * does has to run against the code in the repository, so this starts its own
 * on a port of its own.
 */
async function startOwnStore(): Promise<{ origin: string; stop: () => void }> {
  const port = await freePort()
  const child = spawn('node', [join(__dirname, '..', 'demo', 'server.mjs')], {
    env: { ...process.env, DEMO_PORT: String(port) },
    stdio: 'ignore',
  })
  const origin = `http://127.0.0.1:${port}`

  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    try {
      await fetch(`${origin}/`)
      return { origin, stop: () => child.kill() }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }

  child.kill()
  throw new Error('the store did not start')
}

test.describe('resetting the demo store', () => {
  test.afterAll(async ({ request }) => {
    // Leave the sandbox the way this file found it.
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  test('the button empties the shop the frame is showing', async ({ page, request }) => {
    // Start from an empty shop, and say so.
    //
    // The store on 3101 is shared and reused (see playwright.config.ts), so
    // whatever a developer left in the cart — or a previous run — is still in
    // it. The assertion below counts the units of one product, so a basket
    // that already held one would make "add one" read as "two", and the test
    // would be measuring a basket the test did not build. Clearing it first
    // makes the precondition explicit instead of inherited.
    //
    // The store's own reset hook is the way to do that; the arena's button is
    // what this file is testing, so it cannot be the thing that sets up.
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })

    await page.goto('/arena/m1-price-check')
    const frame = await storeFrame(page)

    // Put something in the cart through the shop's own page — through the
    // window, on the arena's own origin, because that is where a player's
    // browser reaches the shop.
    const shop = new URL(frame.url()).origin
    await frame.goto(`${shop}/shop/product/${PRODUCT.productId}`)
    await frame.getByRole('button', { name: 'Add to cart' }).click()

    // "Add to cart" posts and lands on the cart. Waiting for that navigation
    // matters: the assertion below used to run while the browser was still on
    // the product page, where the product's name appears once, and pass by
    // luck. On the cart page the name appears twice — in the row and in the
    // quantity label — so the wait is what makes the locator mean one thing.
    await frame.waitForURL(/\/cart/)
    await expect(frame.getByLabel('Qty for Doi Tang Kolo')).toHaveValue('1')

    // Press the button, confirm it, and wait for the arena to reload itself.
    await page.getByTestId('reset-demo-store').click()
    await expect(page.getByTestId('reset-demo-store-confirm')).toBeVisible()
    await expect(page.getByTestId('reset-demo-store-confirm')).toContainText('cannot be undone')

    const reloaded = page.waitForEvent('load', { timeout: 15_000 })
    await page.getByTestId('reset-demo-store-confirm-yes').click()
    await reloaded

    // The shop below is empty now — not the same shop wearing a success message.
    const fresh = await storeFrame(page)
    await expect(fresh.getByText('Your cart is empty.')).toBeVisible()
    await expect(fresh.getByText('Doi Tang Kolo')).toHaveCount(0)
  })

  test('cancelling leaves the cart alone', async ({ page, request }) => {
    await request.post(`${DEMO_ORIGIN}/cart/add`, { form: PRODUCT })

    await page.goto('/arena/m1-price-check')
    await page.getByTestId('reset-demo-store').click()
    await expect(page.getByTestId('reset-demo-store-confirm')).toBeVisible()
    await page.getByTestId('reset-demo-store-cancel').click()

    await expect(page.getByTestId('reset-demo-store-confirm')).toHaveCount(0)
    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Doi Tang Kolo')
  })

  test('a GET cannot reset anything', async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/cart/add`, { form: PRODUCT })

    const response = await request.get('/api/demo/reset')

    expect(response.status()).toBe(405)
    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Doi Tang Kolo')
  })

  test('a request from another site cannot reset anything', async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/cart/add`, { form: PRODUCT })

    const response = await request.post('/api/demo/reset', {
      headers: { origin: 'http://somewhere-else.example' },
    })

    expect(response.status()).toBe(403)
    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Doi Tang Kolo')
  })

  test("the store's own hook refuses a reset that did not come from the arena", async ({
    request,
  }) => {
    // The store is reachable from the player's browser, so any page they visit
    // could post to it. Only the arena's own call may reset it.
    const store = await startOwnStore()
    try {
      await request.post(`${store.origin}/cart/add`, { form: PRODUCT })

      const refused = await request.post(`${store.origin}/__test__/reset`)
      expect(refused.status()).toBe(403)

      const cart = await (await request.get(`${store.origin}/cart`)).text()
      expect(cart).toContain('Doi Tang Kolo')

      // And the arena's own call does work, so the guard is a guard and not a
      // closed door.
      const allowed = await request.post(`${store.origin}/__test__/reset`, {
        headers: ARENA_HEADER,
      })
      expect(allowed.status()).toBe(200)
      expect(await (await request.get(`${store.origin}/cart`)).text()).toContain(
        'Your cart is empty',
      )
    } finally {
      store.stop()
    }
  })
})
