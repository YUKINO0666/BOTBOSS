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
})