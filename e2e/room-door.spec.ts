import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { join } from 'node:path'

/**
 * The room's door, and the **journey through it** (D-071, M8-T1).
 *
 * ## The one sentence this file proves
 *
 * **A visitor who opens the room is sent to the door; a visitor who signs in
 * at the door ends up in the room.**
 *
 * ## Why it needs a room of its own
 *
 * The suite's own arena runs in **local** mode — on loopback the machine is
 * the perimeter, so the door is not asked for and the journey past it never
 * happens. That is the right default for the rest of the suite (it is why
 * `e2e/session.spec.ts` can sign people in through the API), but it means
 * **no other file walks the room's own path**. So this file starts an arena
 * of its own, in **room** mode, on a port of its own, with a **key of its
 * own** — the room's own three settings (D-071 §5) — and walks the journey
 * in a real browser.
 *
 * ## What was broken here, and how it was found
 *
 * **The visitor never got in.** The door answered an unsigned request for `/`
 * with a redirect to `/signin`, and Next.js kept that answer in the **client
 * Router Cache**, keyed by `/`. So after signing in, the form's
 * `router.push('/')` found a *matching prefetch* and **replayed the old
 * answer** — the visitor was sent straight back to the sign-in page they had
 * just left, and read it as a door that refused them.
 *
 * The room's own rehearsal (`tools/room-rehearsal.mjs`) found it, and this
 * file is the **guard**: it walks the same journey in a browser and fails if
 * the visitor does not end up in the room.
 *
 * ## The fix, in one line
 *
 * After the session changes, the browser **asks the server again** — a
 * request that does not read the cache. Everything this tab held belonged to
 * somebody who was not signed in, and in a room whose pages are per person
 * (D-071, M8-T5) that is not a detail.
 *
 * ## Why it is a browser test and not a unit test
 *
 * The thing that went wrong lives in the **client Router Cache** — a browser
 * behaviour, in the browser's own words. A unit test could only read the
 * source and say what it *looks* like; only a browser can show that the
 * visitor really arrives. So this file is where the guard lives, and the
 * mutation proof for it (`tools/proofs/room-door-mutation-proof.py`) breaks
 * the fix on purpose and shows this file going red.
 */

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
 * A room of our own.
 *
 * The three settings are the room's own (D-071 §5): **room** mode, **one
 * named address** — never the wildcard — and a **key**. The key is made here
 * and never written down; it dies with the server, which is the only place it
 * is ever read.
 */
async function startRoom(): Promise<{ origin: string; stop: () => void }> {
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`

  const child = spawn(
    'node',
    [join(__dirname, '..', 'tools', 'run.mjs'), 'node_modules/.bin/next', 'start', '-p', String(port)],
    {
      cwd: join(__dirname, '..'),
      env: {
        ...process.env,
        BOT_BOSS_ROOM: '1',
        BOT_BOSS_BIND_HOST: '127.0.0.1',
        BOT_BOSS_SESSION_SECRET: randomBytes(32).toString('hex'),
      },
      stdio: 'ignore',
    },
  )

  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/signin`)
      if (response.status === 200) {
        return { origin, stop: () => child.kill() }
      }
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }

  child.kill()
  throw new Error('the room did not open')
}

/** A name nobody else in the lab is using. */
function aName(): string {
  return `visitor-${Math.random().toString(36).slice(2, 10)}`
}

test.describe("the room's door", () => {
  test('a visitor who signs in ends up in the room', async ({ browser }) => {
    const room = await startRoom()
    const context = await browser.newContext({ baseURL: room.origin })

    try {
      const page = await context.newPage()

      // **The door.** The room is open, so a request for the landing page
      // carries no session — and the door sends it to the sign-in page.
      await page.goto('/')
      await expect(page).toHaveURL(/\/signin$/)

      // **The sign-in form**, driven the way a person drives it.
      await page.getByTestId('sign-in-name').fill(aName())
      await page.getByTestId('sign-in-password').fill('the correct horse')
      await page.getByTestId('sign-up-submit').click()

      // **And the visitor is in the room.**
      //
      // This is the assertion the defect broke: the browser replayed the
      // door's own cached redirect and put the visitor back on the sign-in
      // page, so the room opened and swallowed the person.
      await page.waitForURL((url) => !url.pathname.startsWith('/signin'), { timeout: 30_000 })
      expect(new URL(page.url()).pathname, 'the visitor did not get into the room').toBe('/')
      await expect(page.getByTestId('landing')).toBeVisible()

      // **The session is real** — the landing page was served to somebody
      // the arena knows, and the browser still holds that session after the
      // request that carried it.
      const who = await context.request.get('/api/session')
      expect(who.status()).toBe(200)
      const body = (await who.json()) as { person?: { name?: string } | null }
      expect(body.person?.name, 'the room does not know who came in').not.toBe('')
    } finally {
      await context.close()
      room.stop()
    }
  })

  test('the door asks again for every page of the room', async ({ browser }) => {
    const room = await startRoom()
    const context = await browser.newContext({ baseURL: room.origin })

    try {
      const page = await context.newPage()

      // **A second door, for a second visitor** — the other browser context
      // carries no cookie, so the door asks again. The room is not open to
      // everybody; it is open to people who sign in.
      const other = await browser.newContext({ baseURL: room.origin })
      try {
        const stranger = await other.newPage()
        await stranger.goto('/campaign')
        await expect(stranger).toHaveURL(/\/signin$/)
      } finally {
        await other.close()
      }

      // **And the first visitor is still let in** — because the door asks
      // about the session, not about the browser.
      await page.goto('/signin')
      await page.getByTestId('sign-in-name').fill(aName())
      await page.getByTestId('sign-in-password').fill('the correct horse')
      await page.getByTestId('sign-up-submit').click()
      await page.waitForURL((url) => !url.pathname.startsWith('/signin'), { timeout: 30_000 })

      await page.goto('/campaign')
      await expect(page).not.toHaveURL(/\/signin$/)
    } finally {
      await context.close()
      room.stop()
    }
  })
})
