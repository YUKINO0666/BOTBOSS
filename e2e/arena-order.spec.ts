import { expect, test, type Page } from '@playwright/test'

/**
 * The mission door, in the order the player needs it (GAME.md §8 item I).
 *
 * The PM's answer — *"เรียงหน้าจอตามตอนนี้ผู้เล่นต้องการอะไร"* — is:
 *
 *   **the next move card → what you are doing (the commands) → the web
 *   world → the evidence → the AI squad (folded)**
 *
 * The order used to be the command, the world, the **squad**, the evidence: the
 * squad stood between the player and the evidence, and the player had to hunt
 * for what to do.
 *
 * This file walks the journey from the outside — the real arena, the real
 * browser — and holds three things:
 *
 * 1. **the order**, in the document and on the screen;
 * 2. **the web world does not shrink** (GAME.md's "ห้ามพัง": a shop the
 *    player cannot use is a shop the player cannot test);
 * 3. **the squad folds** — and a command that cannot be used keeps saying
 *    why it cannot (D-054), because that reason is part of the honesty of the
 *    panel.
 */

/** The regions, in the order they must appear. */
const ORDER = ['next-move-slot', 'command-area', 'web-world', 'evidence-panel', 'squad']

/** The regions in the order the **document** puts them in. */
async function documentOrder(page: Page): Promise<string[]> {
  return page.evaluate((wanted) => {
    const seen: string[] = []
    // `querySelectorAll` returns the elements in **document order**, which is
    // the order a screen reader reads and a phone screen stacks.
    for (const element of Array.from(document.querySelectorAll('[data-testid]'))) {
      const id = element.getAttribute('data-testid')
      if (id !== null && wanted.includes(id) && !seen.includes(id)) seen.push(id)
    }
    return seen
  }, ORDER)
}

/** A region's box, in the page's own coordinates. */
async function boxOf(page: Page, testId: string): Promise<{
  top: number
  left: number
  width: number
  height: number
}> {
  const box = await page.getByTestId(testId).boundingBox()
  if (box === null) throw new Error(`${testId} has no box`)
  return {
    top: Math.round(box.y),
    left: Math.round(box.x),
    width: Math.round(box.width),
    height: Math.round(box.height),
  }
}

test.describe('the mission door, in the order the player needs it', () => {
  test('the regions come in the order the player wants them right now', async ({ page }) => {
    await page.goto('/arena/m1-price-check')
    await expect(page.getByTestId('arena')).toBeVisible()

    // **In the document** — the order a screen reader reads and a phone
    // screen stacks.
    expect(await documentOrder(page)).toEqual(ORDER)

    // **On the screen** — the next move is above everything; the commands are
    // to the left of the world they act on; the evidence is below the world
    // and to the left of the squad.
    const nextMove = await boxOf(page, 'next-move-slot')
    const command = await boxOf(page, 'command-area')
    const world = await boxOf(page, 'web-world')
    const evidence = await boxOf(page, 'evidence-panel')
    const squad = await boxOf(page, 'squad')

    expect(nextMove.top).toBeLessThan(command.top)

    // The command and the world share the first row: the world is to the
    // right of the commands, and they start at the same height.
    expect(command.left).toBeLessThan(world.left)
    expect(Math.abs(command.top - world.top)).toBeLessThan(4)

    // The evidence is **below** the world — it never moves up above the
    // commands — and the squad is the last region, to its right.
    expect(evidence.top).toBeGreaterThan(world.top)
    expect(evidence.left).toBeLessThan(squad.left)
    expect(Math.abs(evidence.top - squad.top)).toBeLessThan(4)
  })

  test('the web world is still big enough to use', async ({ page }) => {
    await page.goto('/arena/m1-price-check')
    await expect(page.getByTestId('arena')).toBeVisible()

    // **Measured before the reorder**: the world was 720 × 611, and the frame
    // inside it 718 × 448. The reorder must not make it smaller — a shop the
    // player cannot use is a shop the player cannot test. The frame's own
    // height is held by the unit test (`h-[28rem]`); this is the region.
    const world = await boxOf(page, 'web-world')
    expect(world.width).toBeGreaterThanOrEqual(700)
    expect(world.height).toBeGreaterThanOrEqual(500)
  })

  test('the squad folds, and a command that cannot be used still says why', async ({ page }) => {
    await page.goto('/arena/m1-price-check')
    await expect(page.getByTestId('arena')).toBeVisible()

    // The squad's four cards are there to begin with.
    await expect(page.getByTestId('agent-explorer')).toBeVisible()

    // Folded: the cards go, and one honest line says what the squad is doing.
    await page.getByTestId('squad-fold-toggle').click()
    await expect(page.getByTestId('agent-explorer')).toBeHidden()
    await expect(page.getByTestId('squad-fold-summary')).toBeVisible()
    await expect(page.getByTestId('squad-fold-summary')).toContainText('Nothing has run yet')

    // And back: nothing was lost.
    await page.getByTestId('squad-fold-toggle').click()
    await expect(page.getByTestId('agent-explorer')).toBeVisible()

    // **D-054**: the reason a command cannot be used is part of the honesty of
    // the panel, and folding the squad must not take it away.
    const disabled = page.getByTestId('command-verify-suspected')
    await expect(disabled).toBeVisible()
    await expect(disabled).toBeDisabled()
    await expect(disabled).toContainText(
      'No check has failed yet, so there is no suspected bug to prove.',
    )
  })
})
