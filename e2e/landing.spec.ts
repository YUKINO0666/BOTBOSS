import { expect, test } from '@playwright/test'

/**
 * Core end-to-end check for the landing journey (spec §10.A).
 *
 * Also asserts the "no console errors" criterion, because a page that renders
 * while throwing in the console is not a page that works.
 */

test.describe('landing page', () => {
  test('loads without console errors', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))

    await page.goto('/')

    await expect(page.getByTestId('landing')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'BOT BOSS ARENA' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('wears the room’s own identity (M11-T3)', async ({ page }) => {
    await page.goto('/')

    // **The name is the room’s own** ✅ — the product’s own, because this
    // deployment names none ✅ ✅.
    await expect(page.getByRole('heading', { name: 'BOT BOSS ARENA' })).toBeVisible()
    await expect(page).toHaveTitle('BOT BOSS ARENA')

    // **And the accent is a name the room wears** ✅ ✅ — never a colour a
    // person wrote ✅ ✅.
    const accent = await page.locator('html').getAttribute('data-accent')
    expect(accent).toBe('cyan')
  })

  test('offers both primary calls to action', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByTestId('cta-play-demo')).toBeVisible()
    await expect(page.getByTestId('cta-test-my-website')).toBeVisible()
  })

  test('Play Demo leads to mission selection', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('cta-play-demo').click()

    await expect(page).toHaveURL(/\/missions$/)
    await expect(page.getByTestId('missions')).toBeVisible()
    await expect(page.getByTestId('mission-list')).toBeVisible()
    await expect(page.getByTestId('mission-card-m1-price-check')).toBeVisible()
  })

  test('Test My Website leads to the authorization gate', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('cta-test-my-website').click()

    await expect(page).toHaveURL(/\/target$/)
    await expect(page.getByTestId('blocked-state')).toBeVisible()
  })

  test('back links return to the landing page', async ({ page }) => {
    await page.goto('/missions')
    await page.getByRole('link', { name: /back to the arena/i }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('landing')).toBeVisible()
  })

  /**
   * The hunt has to be reachable **by clicking**.
   *
   * The hunt is the game's own shape (D-052), and it was built behind a URL
   * that nothing pointed at: the landing page offered the demo and the
   * blocked target, the missions page offered the five raids, and the hunt was
   * somewhere a player had to be told about. The e2e reached it by typing the
   * address, so nothing was red.
   *
   * So the link is now a thing the e2e checks — a page that cannot be reached
   * is a page that does not exist, however good it looks.
   */
  test('the hunt is one click away from the landing page', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('cta-the-hunt-link').click()

    await expect(page).toHaveURL(/\/campaign$/)
    await expect(page.getByTestId('campaign')).toBeVisible()
    await expect(page.getByTestId('campaign-header')).toBeVisible()
  })

  test('the hunt is one click away from the missions page', async ({ page }) => {
    await page.goto('/missions')
    await page.getByTestId('missions-the-hunt').click()

    await expect(page).toHaveURL(/\/campaign$/)
    await expect(page.getByTestId('campaign')).toBeVisible()
  })
})