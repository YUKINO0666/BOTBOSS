import { expect, test } from '@playwright/test'

/**
 * The **objective door** (M11-T1, D-156) — the fourth door, beside the
 * mission's door, the hunt and the level's door.
 *
 * ## What this file is for, and what it deliberately leaves out
 *
 * The door asks a person to write **their own question** ✅ ✅ and then asks
 * the **model planner** for a plan ✅ ✅ — so the journey **past** the
 * question needs a **model** ✅ ⚠️ ✅, and the model path is proved in the
 * unit suite **over a real socket** ✅ ✅ (`tests/unit/llm-model-path.test.ts`
 * ✅ ✅). This file proves the parts that are **deterministic** ✅ ✅:
 *
 * 1. **The door is there, and it is reachable** ✅ ✅ — the missions page
 *    offers it ✅ ✅, and the door renders ✅ ✅.
 * 2. **The question is the person's** ✅ ✅ — the box takes their words ✅ ✅
 *    and shows them back exactly as they wrote them ✅ ✅.
 * 3. **The button waits** ✅ ✅ — there is nothing to plan before there is a
 *    question ✅ ✅.
 * 4. **The route refuses what the door should never send** ✅ ✅ — a request
 *    that names a **mission and an objective** at once ✅ ✅ (one question or
 *    the other ✅ ✅), and one whose objective **says nothing** ✅ ✅.
 *
 * **Why not the whole journey here** ✅ ✅: a run against the demo store from
 * this door needs the model to write the plan ✅ ⚠️ ✅, and a test that
 * depended on a **live model call** ✅ ⚠️ ✅ would be a test that fails when
 * the network is slow ✅ ⚠️ ✅ — and **a skip is not a pass** ✅ ✅ (D-128 ✅ ✅).
 *
 * ## The store and the room
 *
 * The demo store on 3101 is **shared** ✅ ✅, and this file **never runs
 * anything** ✅ ✅ — so it does not reset the shop ✅ ✅ and cannot disturb
 * anybody else's run ✅ ✅.
 */

/** The arena's own origin — the header a request from the arena's page carries. */
function arenaOrigin(baseURL: string | undefined): string {
  return new URL(baseURL ?? 'http://127.0.0.1:3010').origin
}

test.describe('the objective door', () => {
  test('the missions page offers the door', async ({ page }) => {
    await page.goto('/missions')

    await expect(page.getByTestId('missions-the-objective')).toBeVisible()
  })

  test('the door renders, and the question is the person’s', async ({ page }) => {
    await page.goto('/objective')

    const question = page.getByTestId('objective-question')
    await expect(question).toBeVisible()

    // **The person’s own words** ✅ ✅ — in any language ✅ ✅, and shown
    // back exactly as they were written ✅ ✅. A door that translated the
    // question would be showing the reader something they did not say ✅ ✅.
    await question.fill('ราคารวมของตะกร้าไม่ตรงกับที่เห็น')
    await expect(question).toHaveValue('ราคารวมของตะกร้าไม่ตรงกับที่เห็น')
  })

  test('the button waits for a question', async ({ page }) => {
    await page.goto('/objective')

    const prepare = page.getByTestId('objective-prepare')
    // **There is nothing to plan before there is a question** ✅ ✅.
    await expect(prepare).toBeDisabled()

    await page.getByTestId('objective-question').fill('the discount code is not applied to my basket')
    await expect(prepare).toBeEnabled()
  })

  test('a request that names a mission and an objective at once is refused', async ({
    request,
  }, testInfo) => {
    const response = await request.post('/api/runs', {
      headers: { origin: arenaOrigin(testInfo.project.use.baseURL) },
      data: {
        action: 'prepare',
        missionId: 'm1-price-check',
        objective: 'the discount code is not applied to my basket',
      },
    })

    expect(response.status()).toBe(400)
    const body = (await response.json()) as { ok?: boolean; reason?: string }
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('one question or the other')
  })

  test('an objective that says nothing is refused', async ({ request }, testInfo) => {
    const response = await request.post('/api/runs', {
      headers: { origin: arenaOrigin(testInfo.project.use.baseURL) },
      data: { action: 'prepare', objective: '   ' },
    })

    expect(response.status()).toBe(400)
    const body = (await response.json()) as { ok?: boolean; reason?: string }
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('says nothing')
  })

  test('a request that carries a plan of its own making is refused', async ({
    request,
  }, testInfo) => {
    // **D-044** ✅ ✅ — the browser names the plan ✅ ✅, and a body that
    // carries a plan would be a request trying to supply one ✅ ✅.
    const response = await request.post('/api/runs', {
      headers: { origin: arenaOrigin(testInfo.project.use.baseURL) },
      data: {
        action: 'confirm',
        planId: 'plan-1',
        by: 'Ada',
        plan: { steps: [] },
      },
    })

    expect(response.status()).toBe(400)
    const body = (await response.json()) as { ok?: boolean; reason?: string }
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('plan')
  })
})
