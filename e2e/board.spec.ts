import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * The detective's board is per person, in the same browser (M8, D-071).
 *
 * The PM's question was: *"the board is in the browser — is it per browser or
 * per person?"* and the answer is **per person**. This file is that answer,
 * against the running arena: **one browser**, one cookie jar, one
 * `localStorage` — and **two people**, one after the other, on the same
 * machine.
 *
 * ## Why this cannot be a unit test
 *
 * The rules of the board are pure and are proved in
 * `tests/unit/m8-board-store.test.ts` — the key, the encoding, the board that
 * was kept before, and the caller that belongs to nobody. What only the
 * browser can show is the **wiring**: that the page asks the room who is
 * calling, hands that id down to the board, and that the board is written
 * into the browser's own storage under a key that names the person. A page
 * that passed the wrong id would break nothing in the domain and leak
 * everything in the room.
 *
 * ## What was already true, and what this file proves
 *
 * The board was kept under the **hunt's** id alone, and the hunt is the
 * person's own (M8-T2) — so the board was already the player's own notes,
 * **by accident**, and **nothing had leaked**. This file proves the two
 * things that are now true **on their own**: the key names the person, and
 * the second person sees an empty board.
 *
 * ## The e2e server runs in **local** mode
 *
 * On loopback the machine is the perimeter, so the arena does not demand a
 * sign-in (D-025). That does not weaken this file: a **signed-in** person is
 * a real person in either mode (`personForCookie` asks the cookie first), so
 * the two people here are two people with two scopes of their own, and the
 * pages they see are the pages the room would show them.
 */

/** The password both people use. It never reaches the browser's storage. */
const PASSWORD = 'the correct horse'

/** A name no other test uses, so two people never collide. */
function aName(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

/** Who the room thinks is calling, as the room itself answers. */
async function personIdOf(context: BrowserContext): Promise<string> {
  const who = await context.request.get('/api/session')
  expect(who.status()).toBe(200)
  const body = (await who.json()) as { person?: { id?: string } | null }
  const id = body.person?.id ?? ''
  expect(id, 'the room did not say who is calling').not.toBe('')
  return id
}

/** Create an account, and sign in as its owner. */
async function createAccount(context: BrowserContext, name: string, origin: string): Promise<string> {
  const response = await context.request.post('/api/session', {
    headers: { origin },
    data: { action: 'create', name, password: PASSWORD },
  })

  expect(response.status(), `the room would not take ${name}`).toBe(200)
  return personIdOf(context)
}

/** Sign in as somebody who already has an account. */
async function signIn(
  context: BrowserContext,
  name: string,
  origin: string,
): Promise<string> {
  const response = await context.request.post('/api/session', {
    headers: { origin },
    data: { action: 'sign-in', name, password: PASSWORD },
  })

  expect(response.status(), `${name} could not sign in`).toBe(200)
  return personIdOf(context)
}

/**
 * The hunt's own name, as the page knows it.
 *
 * The hunt's live scope is published under its id, and the page's own link to
 * the hunt's report carries that id — so the test reads it from the page
 * rather than inventing one.
 */
async function huntId(page: Page): Promise<string> {
  const href = await page.locator('a[href^="/campaigns/"]').first().getAttribute('href')
  return href?.split('/').pop() ?? ''
}

/** Open a hunt, and wait until the page says the pool is there. */
async function openTheHunt(page: Page): Promise<void> {
  await page.goto('/campaign')

  const start = page.getByTestId('campaign-start')
  const restart = page.getByTestId('campaign-restart')

  await expect(start.or(restart)).toBeVisible()
  if (await start.isVisible()) {
    await start.click()
  } else {
    await restart.click()
  }

  await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')
}

/** Write a note on the board, and wait until the board shows it. */
async function writeNote(page: Page, text: string): Promise<void> {
  await page.getByTestId('board-note-input').fill(text)
  await page.getByTestId('board-add-note').click()
  await expect(page.getByTestId('board-notes')).toContainText(text)
}
/** Everything the browser's own storage holds, as the browser sees it. */
async function storageOf(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const held: Record<string, string> = {}
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key === null) continue
      held[key] = window.localStorage.getItem(key) ?? ''
    }
    return held
  })
}

test.describe('the detective’s board', () => {
  test('is per person, in one browser', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin

    // **One browser.** One cookie jar, one `localStorage`, two people.
    const context = await browser.newContext({ baseURL })
    try {
      // --- the first person -------------------------------------------------
      const adaName = aName('ada')
      const adaId = await createAccount(context, adaName, origin)

      const page = await context.newPage()
      await openTheHunt(page)
      const adaHunt = await huntId(page)
      expect(adaHunt, 'the first person has no hunt of their own').not.toBe('')

      await writeNote(page, 'Ada saw it first')

      // **The board says it kept the note** ✅ ✅ — the write is not silent
      // ✅ ✅ ✅, and this is the only place the browser can say so ✅ ✅.
      await expect(page.getByTestId('board-kept')).toBeVisible()
      // **And the pinned list is there, and says it is empty** ✅ ✅ — the
      // player can see where a pin would go ✅ ✅ ✅.
      await expect(page.getByTestId('board-pins-empty')).toBeVisible()

      // **The key names the person and the hunt.** This is the assertion that
      // a unit test in the domain cannot make: the page took the id the
      // cookie proved, carried it down, and the board was written under it.
      const adaKey = `bot-boss-arena:board:${adaId}:${adaHunt}`
      const held = await storageOf(page)
      expect(
        Object.keys(held),
        'the board was not written under a key that names the person',
      ).toContain(adaKey)
      expect(held[adaKey]).toContain('Ada saw it first')

      // And **not** under the old key, which named the hunt alone.
      expect(
        Object.keys(held),
        'the board went back to a key two people share',
      ).not.toContain(`bot-boss-arena:board:${adaHunt}`)

      // --- the second person, on the same machine ---------------------------
      const graceId = await createAccount(context, aName('grace'), origin)
      expect(graceId, 'the second person is the first person').not.toBe(adaId)

      await openTheHunt(page)
      const graceHunt = await huntId(page)
      expect(graceHunt, 'the two people share one hunt').not.toBe(adaHunt)

      // **Her board is empty.** Not Ada's, not a note of somebody else's.
      await expect(page.getByTestId('board-notes')).not.toContainText('Ada saw it first')
      await expect(page.getByTestId('board-notes-empty')).toBeVisible()
      // **And the pinned list is there for her too** ✅ ✅ — the board is
      // hers, and an empty one says so ✅ ✅ ✅.
      await expect(page.getByTestId('board-pins-empty')).toBeVisible()

      // Her own key holds nothing of Ada's.
      const after = await storageOf(page)
      const graceKey = `bot-boss-arena:board:${graceId}:${graceHunt}`
      expect(after[graceKey] ?? '', 'the second person’s board holds the first person’s note').not.toContain(
        'Ada saw it first',
      )

      // And **Ada's note is still there**, under Ada's key — the second person
      // did not take it, and it did not disappear.
      expect(after[adaKey], 'the first person’s note was taken by the second').toContain(
        'Ada saw it first',
      )

      // --- and the first person comes back ----------------------------------
      await signIn(context, adaName, origin)
      await page.goto('/campaign')

      await expect(page.getByTestId('board-notes')).toContainText('Ada saw it first')
    } finally {
      await context.close()
    }
  })
})
