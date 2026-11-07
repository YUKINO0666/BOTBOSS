import { expect, test } from '@playwright/test'

/**
 * The room's front door (M8-T1, D-071).
 *
 * The plan's verification for this part is one sentence: *"the sign-in route
 * refuses a request from another site, and a refused sign-in leaves no
 * cookie."* Both are proved here, against the **running** arena — not a mock
 * and not a unit test — because a door that refuses in a test and accepts in
 * the browser is not a door.
 *
 * The e2e server runs in **local** mode (the machine is the perimeter), and
 * that is the point: the cross-site refusal is the same in both modes, and it
 * is the one that matters, because a page on another site must not be able to
 * sign a visitor in or create an account in their name.
 */

/** The arena's own origin — the header a browser sends from the arena's page. */
function arenaOrigin(baseURL: string | undefined): string {
  return new URL(baseURL ?? 'http://127.0.0.1:3010').origin
}

/** The cookies a response set. */
function cookiesOf(response: { headersArray(): { name: string; value: string }[] }): string[] {
  return response
    .headersArray()
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((header) => header.value)
}

test.describe('the room’s front door', () => {
  test('the sign-in page renders, and says what it is for', async ({ page }) => {
    await page.goto('/signin')

    await expect(page.getByTestId('sign-in')).toBeVisible()
    await expect(page.getByTestId('sign-in-submit')).toBeVisible()
    await expect(page.getByTestId('sign-up-submit')).toBeVisible()
  })

  test('the door says what to do when the password is forgotten (D-071 §6)', async ({ page }) => {
    await page.goto('/signin')

    // **The room has no reset path**, so the honest answer is that there is no
    // recovery — and who to ask instead. A link that went nowhere would be a
    // dead end; the truth is not.
    const advice = page.getByTestId('sign-in-forgotten')
    await expect(advice).toBeVisible()
    await expect(advice).toContainText('no way to recover it')
    await expect(advice).toContainText('no reset link')
    // And in Thai — the same answer, in the language half the room reads.
    await expect(advice).toContainText('ไม่มีทางกู้คืน')
  })

  test('a request from another site is refused, and leaves no cookie', async ({ request }) => {
    const response = await request.post('/api/session', {
      headers: { origin: 'http://somewhere-else.example' },
      data: { action: 'create', name: 'Ada', password: 'the correct horse' },
    })

    expect(response.status()).toBe(403)

    // **No cookie at all.** A refusal that still handed out a session would be
    // a door that opens and says no.
    expect(cookiesOf(response)).toHaveLength(0)
  })

  test('a refused sign-in leaves no cookie either', async ({ request }) => {
    const response = await request.post('/api/session', {
      headers: { origin: 'http://somewhere-else.example' },
      data: { action: 'sign-in', name: 'Ada', password: 'the correct horse' },
    })

    expect(response.status()).toBe(403)
    expect(cookiesOf(response)).toHaveLength(0)
  })

  test('the arena’s own page may sign in, and the cookie is a proper one', async ({
    request,
  }, testInfo) => {
    const name = `ada-${Date.now()}`

    const response = await request.post('/api/session', {
      headers: { origin: arenaOrigin(testInfo.project.use.baseURL) },
      data: { action: 'create', name, password: 'the correct horse' },
    })

    expect(response.status()).toBe(200)

    const cookies = cookiesOf(response)
    expect(cookies, 'the sign-in set no cookie').toHaveLength(1)
    // **HttpOnly**: no script on the page can read it.
    expect(cookies[0]).toContain('bba_session=')
    expect(cookies[0]).toContain('HttpOnly')
    // **SameSite=Strict**: it is never sent with another site's request.
    expect(cookies[0]).toContain('SameSite=Strict')
  })

  test('a body that is not a sign-in is refused', async ({ request }, testInfo) => {
    const response = await request.post('/api/session', {
      headers: { origin: arenaOrigin(testInfo.project.use.baseURL) },
      data: { action: 'create', name: 'Ada', password: 'the correct horse', isAdmin: true },
    })

    expect(response.status()).toBe(400)
    expect(cookiesOf(response)).toHaveLength(0)
  })

  test('a password that is wrong says the same thing as a name that is not there', async ({
    request,
  }, testInfo) => {
    const name = `grace-${Date.now()}`
    const origin = arenaOrigin(testInfo.project.use.baseURL)

    await request.post('/api/session', {
      headers: { origin },
      data: { action: 'create', name, password: 'the correct horse' },
    })

    const wrongPassword = await request.post('/api/session', {
      headers: { origin },
      data: { action: 'sign-in', name, password: 'not the password' },
    })
    const noSuchPerson = await request.post('/api/session', {
      headers: { origin },
      data: { action: 'sign-in', name: `nobody-${Date.now()}`, password: 'the correct horse' },
    })

    expect(wrongPassword.status()).toBe(401)
    expect(noSuchPerson.status()).toBe(401)
    // The two answers are the same words, or the route is a list of who is in
    // the room.
    expect(await wrongPassword.text()).toEqual(await noSuchPerson.text())
  })
})
