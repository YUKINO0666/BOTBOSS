import { expect, test } from '@playwright/test'

/**
 * **A mission of another app** (M11-T2 — more mission templates; M11-T4 — the
 * other three apps).
 *
 * ## The acceptance criterion, in one sentence
 *
 * **A person opens a mission of another app, sees the plan, confirms it, and
 * the run finds the fault the mission is about.**
 *
 * ## What is proved, and in what order
 *
 * 1. **The mission is there** ✅ ✅ — and the shop's window is **not** ✅ ✅,
 *    because the mission is played on the other app ✅ ✅ and not on the shop
 *    ✅ ✅.
 * 2. **The plan is shown before it is run** ✅ ✅ — the app's **own walk** ✅
 *    ✅ and the check the plan expects ✅ ✅.
 * 3. **Nothing runs until a person says so** ✅ ✅ — and the shop is **armed
 *    for the mission** ✅ ✅, in a world of its own ✅ ✅ (D-079 ✅ ✅).
 * 4. **The run finds the fault** ✅ ✅ — the check the plan expected to fail
 *    **did** fail ✅ ✅, and the finding is one a person may read ✅ ✅ (D-041
 *    ✅ ✅: a rule is a confirmed failure ✅ ✅ and a value is a suspected
 *    defect ✅ ✅).
 *
 * ## **Every** app mission ✅ ✅
 *
 * **One table** ✅ ✅ and **one loop** ✅ ✅ — so the board's mission ✅ ✅, the
 * desk's ✅ ✅, the helpdesk's ✅ ✅ and the program's ✅ ✅ are all proved by
 * **the same** journey ✅ ✅ ✅. A probe that walked one app's route ✅ ⚠️ ✅
 * would leave the other three unproved ✅ ⚠️ ✅ ✅ — and D-023 rule 3 ✅ ✅ says
 * a probe must walk **the route the objective describes** ✅ ✅ ✅.
 *
 * ## The store and its worlds
 *
 * The store on 3101 is **shared** ✅ ✅ — so the file resets it ✅ ✅ first ✅
 * ✅ and leaves it clean ✅ ✅, and it reads the store's **own** answer ✅ ✅
 * about the world that was armed ✅ ✅ — not the screen ✅ ✅, which could be
 * showing a picture of a board ✅ ✅ ✅.
 *
 * **The program's mission is the first that may change the target's state** ✅
 * ✅ — it types a command and presses **Run** ✅ ✅ — so its plan is the
 * game's first **write**-walk ✅ ✅, and the confirmation is what lets it run
 * ✅ ✅ ✅.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** A run opens a browser of its own, and a mission's walk is a real journey. */
const RUN_TIMEOUT = 180_000

/**
 * Every app mission ✅ ✅ — with the app it belongs to ✅ ✅, the app's **own
 * name** ✅ ✅ (the one the page shows ✅ ✅), the fault it is about ✅ ✅, and
 * the page its walk opens ✅ ✅.
 *
 * **The fault is the private face** ✅ ✅ — it never reaches the screen ✅ ✅
 * ✅ — so it is written down **here** ✅ ✅, in the test, and not in the
 * product ✅ ✅ ✅.
 */
const APP_MISSIONS: readonly {
  id: string
  title: string
  /** The mission's name in Thai ✅ ✅ — the room draws **Thai** first ✅ ✅. */
  titleTh: string
  app: string
  appLabel: string
  /** The app's name in Thai ✅ ✅ — the room draws **Thai** first ✅ ✅. */
  appLabelTh: string
  fault: string
  path: string
}[] = [
  {
    id: 'm1-board-sprint-total',
    title: "The Sprint's Total",
    titleTh: 'ยอดรวมของสปรินต์',
    app: 'task-board',
    appLabel: 'Task board',
    appLabelTh: 'บอร์ดงาน',
    fault: 'sprint-total-counts-finished-work',
    path: '/board',
  },
  {
    id: 'm1-desk-day-total',
    title: "The Desk's Total",
    titleTh: 'ยอดรวมของวัน',
    app: 'booking',
    appLabel: 'Booking desk',
    appLabelTh: 'ระบบจอง',
    fault: 'schedule-total-skips-the-last-booking',
    path: '/schedule',
  },
  {
    id: 'm1-helpdesk-queue-total',
    title: "The Queue's Count",
    titleTh: 'จำนวนของคิว',
    app: 'helpdesk',
    appLabel: 'Helpdesk',
    appLabelTh: 'ฝ่ายช่วยเหลือ',
    fault: 'queue-count-misses-the-last-group',
    path: '/queue',
  },
  {
    id: 'm1-program-statement-total',
    title: "The Statement's Sum",
    titleTh: 'ผลรวมของรายการ',
    app: 'ledger',
    appLabel: 'Program',
    appLabelTh: 'โปรแกรม',
    fault: 'statement-total-misses-the-last-line',
    path: '/terminal',
  },
]

/** What the store says about its worlds. */
type Worlds = {
  ok: boolean
  worlds: {
    id: string
    app: string
    armedFaults: string[]
    cart: { productId: string }[]
    orders: { id: string }[]
  }[]
}

test.describe('a mission of another app', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  for (const mission of APP_MISSIONS) {
    test(`${mission.id}: the mission is there, and the shop’s window is not`, async ({ page }) => {
      await page.goto(`/arena/${mission.id}`)

      await expect(page.getByTestId('arena')).toBeVisible()
      // **The heading the reader is given** ✅ ✅ — the **Thai** ✅ ✅ (the
      // room's default ✅ ✅, 2026-11-25 ✅ ✅) ⇒ and the English is **in the
      // document** ✅ ✅ and **not drawn** ✅ ✅ ⇒ the room draws one ✅ ✅.
      const heading = page.getByRole('heading', { name: mission.titleTh })
      await expect(heading).toBeVisible()
      await expect(heading.locator('[lang="en"]')).toBeHidden()

      // **The shop's window is not the thing being tested** ✅ ✅ — the mission
      // is played on the other app ✅ ✅, and the screen says so ✅ ✅.
      await expect(page.getByTestId('web-world')).toHaveCount(0)
      await expect(page.getByTestId('web-world-other-app')).toContainText(mission.appLabelTh)

      // **And the mission is deployed** ✅ ✅ — the arena arms the shop for it
      // ✅ ✅ — so the notice must not be there ✅ ✅.
      await expect(page.getByTestId('mission-not-deployed')).toHaveCount(0)
    })

    test(`${mission.id}: shows the plan, and runs nothing until a person says so`, async ({
      page,
      request,
    }) => {
      await page.goto(`/arena/${mission.id}`)

      await page.getByTestId('run-prepare').click()

      // **The plan is shown in full** ✅ ✅ — the app's **own walk** ✅ ✅ (the
      // app's own pages ✅ ✅) and the check it expects ✅ ✅.
      await expect(page.getByTestId('run-plan')).toBeVisible()
      await expect(page.getByTestId('run-plan-steps')).toContainText('navigate')
      await expect(page.getByTestId('run-plan-checks').locator('li')).not.toHaveCount(0)

      // **And where it came from** (rule 8) ✅ ✅ — the app's own walk is code
      // ✅ ✅, so no model had a hand in it ✅ ✅ ✅.
      await expect(page.getByTestId('run-plan')).toContainText('scripted')

      // **Nothing has run** ✅ ✅.
      await expect(page.getByTestId('run-running')).toHaveCount(0)
      await expect(page.getByTestId('run-done')).toHaveCount(0)

      // **And the shop is armed for the mission** ✅ ✅ — checked against the
      // store ✅ ✅, not against the screen ✅ ✅ ✅.
      //
      // **The store's own default world** ✅ ✅ — the one a request without a
      // world cookie gets ✅ ✅ — is the **shop's** ✅ ✅, with the shop's own
      // faults on ✅ ✅. So the assertion asks about **the mission's app** ✅ ✅
      // and not about every world that happens to hold a fault ✅ ✅ ✅.
      const worlds = (await (
        await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
      ).json()) as Worlds
      const armed = worlds.worlds.filter((world) => world.app === mission.app)
      expect(armed.length, `no ${mission.app} world was armed`).toBeGreaterThan(0)
      for (const world of armed) {
        expect(world.armedFaults).toEqual([mission.fault])
      }
    })

    test(`${mission.id}: a person confirms the plan, and the run finds the fault`, async ({
      page,
    }) => {
      await page.goto(`/arena/${mission.id}`)

      await page.getByTestId('run-prepare').click()
      await expect(page.getByTestId('run-plan')).toBeVisible()

      // **The confirmation carries a name** ✅ ✅ — a confirmation with nobody
      // on it is not one ✅ ✅ ✅.
      await page.getByTestId('run-confirm-name').fill('the tester')
      await page.getByTestId('run-confirm').click()

      // **The run happens** ✅ ✅ — a real browser ✅ ✅, against the real app
      // the mission armed ✅ ✅ ✅.
      await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

      // **And the run found the fault** ✅ ✅ — the check the plan expected to
      // fail **did** fail ✅ ✅ ✅.
      await expect(page.getByTestId('run-summary')).toContainText('checks failed')
      await expect(page.getByTestId('run-checks')).toContainText('fail')
      // **And the arena says what it is** ✅ ✅ — a **rule** is a confirmed
      // failure ✅ ✅ (D-041 ✅ ✅): the total against the lines above it are
      // the app's **own** numbers ✅ ✅ ✅.
      await expect(page.getByTestId('run-classification')).toHaveText(/confirmed_failure/)
      // **And the plain answer** ✅ ✅ — the PDS's own four answers ✅ ✅
      // (PDS §5.3 ✅ ✅) ⇒ ⇒ so a player who cannot read a code ✅ ✅ still
      // knows what the run found ✅ ✅ ⇒ ⇒.
      await expect(page.getByTestId('run-verdict')).toContainText('Confirmed bug')
    })

    test(`${mission.id}: the Explorer refuses, and says why`, async ({ page }) => {
      await page.goto(`/arena/${mission.id}`)

      await page.getByTestId('run-prepare').click()
      await expect(page.getByTestId('run-plan')).toBeVisible()
      await page.getByTestId('run-confirm-name').fill('the tester')
      await page.getByTestId('run-confirm').click()
      await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

      // **The Explorer is asked** ✅ ✅ — and it has nothing to say ✅ ✅: its
      // eyes are the **target's pages** ✅ ✅, and a mission of another app ✅
      // ✅ is played on **that** app ✅ ✅, so a suggestion written from them
      // would be about the **shop** ✅ ⚠️ ✅ ✅.
      await page.getByTestId('suggest-ask').click()

      // **And it says so** ✅ ✅ — with a reason that names the app ✅ ✅,
      // because a refusal with no reason teaches nobody anything ✅ ✅ ✅
      // (D-048 ✅ ✅).
      await expect(page.getByTestId('suggest-error')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByTestId('suggest-error')).toContainText(mission.app)
    })
  }
})
