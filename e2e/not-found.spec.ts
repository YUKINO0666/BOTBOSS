import { expect, test } from '@playwright/test'

import { NOT_FOUND_COPY } from '../src/domain/arena/not-found'

/**
 * The room's 404 (M8, D-090).
 *
 * One page answers for four kinds of question — a path that was never there, a
 * **mission** id that is not in the catalogue, a **hunt** that is not the
 * reader's, and a **run** that is not the reader's — and it cannot tell them
 * apart. That is the design: a different answer for a hunt would tell a
 * stranger that the hunt exists.
 *
 * The page used to say *"No mission is registered under that id"*, which is
 * true for one of the four and false for the other three. The **hunt** case is
 * the one the room must not get wrong, because a stranger asks for one — and
 * it is proved here, against the running arena, in `e2e/two-people.spec.ts`.
 *
 * This file holds the two answers that are about the arena itself: the
 * **proxy's** rewrite for an unknown mission id, and the shared page for a
 * path that was never there.
 */

test.describe("the room's 404", () => {
  test('an unknown mission id answers with the true words', async ({ page }) => {
    const response = await page.goto('/arena/m1-no-such-mission')
    expect(response?.status()).toBe(404)

    const body = await page.content()
    expect(body).toContain(NOT_FOUND_COPY.english)
    expect(body).toContain(NOT_FOUND_COPY.thai)
    expect(body).not.toContain('No mission is registered under that id')
    expect(body).not.toContain('ไม่พบภารกิจที่มี id นี้')
  })

  test('a path that was never there answers with the same words', async ({ page }) => {
    const response = await page.goto('/no/such/page')
    expect(response?.status()).toBe(404)

    const body = await page.content()
    expect(body).toContain(NOT_FOUND_COPY.english)
    expect(body).toContain(NOT_FOUND_COPY.thai)
  })

  test('the 404 names no owner — it does not say whose the thing was', async ({ page }) => {
    await page.goto('/arena/m1-no-such-mission')
    const body = await page.content()

    for (const owner of ['yours', 'someone else', 'ของคุณ', 'ของคนอื่น']) {
      expect(body.toLowerCase().includes(owner.toLowerCase()), `the 404 says "${owner}"`).toBe(false)
    }
  })
})
