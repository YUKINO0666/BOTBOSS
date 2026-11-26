import { expect, test } from '@playwright/test'

import { difficultyWord } from '../src/domain/arena/room-copy'
import { MISSIONS } from '../src/domain/missions/catalog'

/**
 * Mission selection and the arena shell (spec §5 main layout, §10.A, §10.D).
 *
 * The arena must render every region the spec names, must not fake the parts
 * that do not exist yet, and must not throw in the console. Whether the demo
 * store is running or not is an environment fact, not a product fact — so the
 * tests assert that exactly one honest state is shown, rather than asserting a
 * particular one.
 */

/** Collect console errors for the life of the test. */
function watchConsole(page: import('@playwright/test').Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

test.describe('mission selection', () => {
  test('lists every mission in the catalogue', async ({ page }) => {
    await page.goto('/missions')

    await expect(page.getByTestId('mission-list')).toBeVisible()
    for (const mission of MISSIONS) {
      await expect(page.getByTestId(`mission-card-${mission.id}`)).toBeVisible()
      // **The room's word for the difficulty** ✅ ✅ — the catalogue holds the
      // value (*easy*, *medium*, *hard*) and the room holds the word (D-150)
      // ⇒ so the badge no longer draws the raw value ✅ ✅ ⇒ and the room
      // draws **one** language at a time (D-159) ⇒ ⇒ the drawn half is the
      // **Thai** one ✅ ✅ ⇒ and `useInnerText` reads the **drawn** text ✅ ✅
      // (the other half is in the document, and the reader never meets it).
      await expect(page.getByTestId(`mission-difficulty-${mission.id}`)).toHaveText(
        difficultyWord(mission.difficulty).th,
        { useInnerText: true },
      )
    }
  })

  test('carries the objective in both languages, and draws one', async ({ page }) => {
    await page.goto('/missions')
    const card = page.getByTestId('mission-card-m1-price-check')

    // **The card carries both languages** ✅ ✅ — the Thai is not missing ✅ ✅
    // and not a footnote ✅ ✅.
    await expect(card.getByText(MISSIONS[0]!.objectiveEn)).toHaveCount(1)
    await expect(card.getByText(MISSIONS[0]!.objectiveTh)).toHaveCount(1)

    // **And the room draws one of them** ✅ ✅ — **Thai first** ✅ ✅ (the
    // room's default ✅ ✅, 2026-11-25 ✅ ✅). A pair in two columns halved the
    // measure ✅ ✅ and shredded the Thai ✅ ✅, so the room draws **one** ✅ ✅.
    await expect(card.getByRole('heading', { name: MISSIONS[0]!.titleTh })).toBeVisible()
    await expect(card.getByText(MISSIONS[0]!.objectiveTh)).toBeVisible()
    await expect(card.getByText(MISSIONS[0]!.objectiveEn)).toBeHidden()

    // **And the reader switches** ✅ ✅ — the card comes with them ✅ ✅.
    await page.getByTestId('room-language-toggle').click()
    await expect(card.getByRole('heading', { name: MISSIONS[0]!.titleEn })).toBeVisible()
    await expect(card.getByText(MISSIONS[0]!.objectiveEn)).toBeVisible()
    await expect(card.getByText(MISSIONS[0]!.objectiveTh)).toBeHidden()
  })

  test('selecting a mission opens the arena', async ({ page }) => {
    await page.goto('/missions')
    await page.getByTestId('mission-card-m1-guard-the-gate').click()

    await expect(page).toHaveURL(/\/arena\/m1-guard-the-gate$/)
    // **The heading the reader is given** ✅ ✅ — the **Thai** ✅ ✅ (the
    // room's default ✅ ✅, 2026-11-25 ✅ ✅).
    await expect(page.getByRole('heading', { name: 'ป้องกันประตูทางเข้า' })).toBeVisible()
  })
})

test.describe('arena shell', () => {
  test('renders every region the spec names', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    // A. mission header
    await expect(page.getByTestId('arena-header')).toBeVisible()
    await expect(page.getByTestId('run-stage')).toBeVisible()
    await expect(page.getByTestId('action-budget')).toBeVisible()
    await expect(page.getByTestId('run-status')).toBeVisible()
    await expect(page.getByTestId('success-criteria')).toBeVisible()

    // B. web world, C. squad, D. evidence, E. commands
    await expect(page.getByTestId('web-world')).toBeVisible()
    await expect(page.getByTestId('squad')).toBeVisible()
    for (const role of ['planner', 'explorer', 'chaos-tester', 'verifier']) {
      await expect(page.getByTestId(`agent-${role}`)).toBeVisible()
    }
    await expect(page.getByTestId('evidence-panel')).toBeVisible()
    await expect(page.getByTestId('command-area')).toBeVisible()
  })

  test('loads without console errors', async ({ page }) => {
    const errors = watchConsole(page)
    await page.goto('/arena/m1-price-check')
    await expect(page.getByTestId('arena')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('shows exactly one honest web-world state', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    // Whether the demo store happens to be running is not this test's business,
    // but rendering both states, or neither, would be dishonest.
    const frame = page.getByTestId('web-world-frame')
    const offline = page.getByTestId('web-world-offline')

    await expect(frame.or(offline).first()).toBeVisible()
    const bothVisible =
      (await frame.isVisible().catch(() => false)) && (await offline.isVisible().catch(() => false))
    expect(bothVisible).toBe(false)
  })

  test('says plainly that commands are unavailable rather than faking them', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    // M4-T2 changed the shape of this region, and this assertion changed with
    // it — it is **not** the same test with a new name. The old one looked for
    // a test id that no longer exists (`command-verify-the-suspected-bug`) and
    // for a slogan ("disabled rather than faked") that was never a reason. What
    // the spec asks for is stronger: a command that cannot be used must say
    // **why** it cannot, in both languages, so the assertion is now on the real
    // reason rather than on a string that could be anything.
    const command = page.getByTestId('command-verify-suspected')
    await expect(command).toBeVisible()
    await expect(command).toBeDisabled()
    await expect(command).toHaveAttribute('data-available', 'no')

    // The reason is **specific**: it says what is missing, not merely that the
    // command is off.
    await expect(command).toContainText(
      'No check has failed yet, so there is no suspected bug to prove.',
    )
    await expect(command).toContainText(
      'ยังไม่มีการตรวจสอบใดที่ล้มเหลว จึงไม่มีบั๊กที่สงสัยให้ยืนยัน',
    )

    // And "unavailable" on its own is never a reason.
    await expect(command).not.toContainText(/^unavailable$/i)
  })

  test('says plainly that no evidence exists yet', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    await expect(page.getByTestId('evidence-panel')).toContainText('No evidence collected yet')
  })

  test('an unknown mission id is a 404, not a blank page', async ({ page }) => {
    const response = await page.goto('/arena/m1-does-not-exist')

    expect(response?.status()).toBe(404)
  })

  test('a hint is never shown before an attempt is made', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    const hint = MISSIONS.find((m) => m.hintTh)?.hintTh
    if (hint) await expect(page.getByText(hint)).toHaveCount(0)
  })
})