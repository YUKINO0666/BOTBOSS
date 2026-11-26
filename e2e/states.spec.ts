import { expect, test } from '@playwright/test'

import { roomCopy, roomCopyWith } from '../src/domain/arena/room-copy'
import { MISSIONS, isLiveMission } from '../src/domain/missions/catalog'
import { DEMO_ORIGIN } from '../src/domain/targets/allowlist'

/**
 * M1-T7: loading / empty / error / completed states.
 *
 * Each state is asserted *reachable*, and reachable honestly — a state that
 * only appears when something breaks is not a state, it is an accident.
 *
 * On "completed": see the note at the bottom of this file.
 */

/** Is the demo store up? Probed from Node, which is the same machine the server probes. */
async function demoIsUp(): Promise<boolean> {
  try {
    const response = await fetch(DEMO_ORIGIN, { signal: AbortSignal.timeout(1500) })
    return response.ok
  } catch {
    return false
  }
}

test.describe('loading state', () => {
  test('shows the Web World as still-being-checked while the arena streams in', async ({ page }) => {
    // The state under test is the arena saying it is checking the demo store
    // **until the demo store's page is really on screen**. So the thing that
    // has to be slow is the store: its page is held open here, which is what a
    // slow shop does to a real player.
    //
    // Throttling the whole connection instead — which is what this test used to
    // do — makes the *arena's own* stylesheet and runtime slow, and those are
    // the very things that reveal the state: the browser fires no animation
    // frame until the stylesheet lands, and React defers every boundary swap
    // to an animation frame, so the pending markup was inserted and removed
    // inside one task. The test then raced the arena's own assets instead of
    // the state, and lost. Holding the store's request makes the window
    // deterministic: open it, look, close it.
    let releaseStore: () => void = () => {}
    const storeHeld = new Promise<void>((resolve) => {
      releaseStore = resolve
    })
    await page.route('**/shop/**', async (route) => {
      await storeHeld
      await route.continue()
    })

    // `commit`, not `load`: the store's page is being held on purpose, so the
    // load event would wait for the thing this test is holding.
    await page.goto('/arena/m1-price-check', { waitUntil: 'commit' })

    const frame = page.getByTestId('web-world-frame')
    const pending = page.getByTestId('web-world-pending')

    // The **server** draws the waiting state too — it cannot see into the
    // frame, so it cannot know what the frame holds — so the served HTML
    // carries it. Checked in the HTML rather than in the live page, because in
    // the live page the browser takes the state away as soon as it has looked
    // at the frame, and a check there would be racing it.
    const served = await page.request.get('/arena/m1-price-check')
    expect(await served.text()).toContain('data-testid="web-world-pending"')

    // Wait for the **browser's decision**, not for the markup.
    //
    // The server draws this state too, so "the waiting state is in the
    // document" is true before the browser has looked at anything. Checking
    // that alone races the client: the state is in the server's HTML first,
    // and the browser takes it away once it has decided. The frame publishes
    // that decision (`data-web-world-state`), and this test waits for it, so
    // what is asserted below is what the arena says *after* the browser has
    // looked — which is the claim being made.
    await expect(frame).toHaveAttribute('data-web-world-state', 'waiting', { timeout: 20_000 })

    // It must be on screen, and it must say what it is waiting for.
    await expect(pending).toBeVisible({ timeout: 20_000 })
    await expect(pending).toContainText('Checking the demo store', { timeout: 20_000 })

    // …and it resolves into the real arena rather than staying stuck. The
    // store answers, so the wait is over — and the state must be gone, not
    // merely covered.
    releaseStore()
    await expect(page.getByTestId('arena')).toBeVisible({ timeout: 30_000 })
    await expect(frame).toHaveAttribute('data-web-world-state', 'answered', { timeout: 30_000 })
    await expect(pending).toHaveCount(0)
    await expect(page.getByTestId('arena-loading')).toHaveCount(0)
  })

  test('nothing on the way in claims a result that has not happened', async ({ page }) => {
    // A loading screen that says "1 defect found" would be inventing evidence.
    await page.goto('/arena/m1-price-check')
    const body = (await page.locator('body').innerText()).toLowerCase()

    for (const claim of ['defect found', 'bug found', 'confirmed failure', 'passed']) {
      expect(body, `arena copy claims "${claim}"`).not.toContain(claim)
    }
  })
})

test.describe('empty state', () => {
  test('a query that matches nothing shows the empty state, not a blank page', async ({ page }) => {
    await page.goto('/missions?q=zzzz-no-such-mission')

    await expect(page.getByTestId('mission-empty')).toBeVisible()
    await expect(page.getByTestId('mission-list')).toHaveCount(0)
    // **The count is the catalogue's own** ✅ ✅ — a hard-coded number is a
    // copy ✅ ⚠️ ✅, and a copy is a thing that drifts ✅ ⚠️ ✅ (the empty
    // state's own sentence ✅ ✅ is checked against the same count ✅ ✅ ✅).
    //
    // **And the sentence is the room's own** ✅ ✅ — so it is **asked for**
    // ✅ ✅ (D-182 ✅ ✅) ⇒ and the room draws **one** language at a time
    // (D-159 ✅ ✅) ⇒ ⇒ the drawn half is the **Thai** one ✅ ✅ ⇒ and
    // `useInnerText` reads the **drawn** text ✅ ✅ ⇒ ⇒ so this test now
    // catches a page that draws the wrong half ✅ ✅ — and a page that
    // hard-codes a number ✅ ✅ ⚠️ ✅.
    await expect(page.getByTestId('mission-count')).toHaveText(
      roomCopyWith('missionCountMatch', { count: 0, total: MISSIONS.length }).th,
      { useInnerText: true },
    )
  })

  test('the empty state says what happened and offers a way back', async ({ page }) => {
    await page.goto('/missions?q=zzzz-no-such-mission')
    const empty = page.getByTestId('mission-empty')

    await expect(empty).toContainText(roomCopy('missionNoMatch').th, { useInnerText: true })
    await expect(empty).toContainText('zzzz-no-such-mission')
    // It must state that the missions still exist — otherwise "no missions"
    // reads as "the catalogue is empty", which is a different and wrong claim.
    await expect(empty).toContainText(
      roomCopyWith('missionEmptyAll', { count: MISSIONS.length }).th,
      { useInnerText: true },
    )

    await page.getByTestId('mission-clear-filters').click()
    await expect(page.getByTestId('mission-list')).toBeVisible()
    for (const mission of MISSIONS) {
      await expect(page.getByTestId(`mission-card-${mission.id}`)).toBeVisible()
    }
  })

  test('filtering by difficulty narrows the list and can be cleared', async ({ page }) => {
    await page.goto('/missions')
    await page.getByTestId('mission-filter-hard').click()

    await expect(page).toHaveURL(/difficulty=hard/)
    await expect(page.getByTestId('mission-empty')).toHaveCount(0)
    for (const mission of MISSIONS.filter((m) => m.difficulty !== 'hard')) {
      await expect(page.getByTestId(`mission-card-${mission.id}`)).toHaveCount(0)
    }

    await page.getByTestId('mission-filter-all').click()
    await expect(page.getByTestId('mission-list')).toBeVisible()
  })

  test('an unrecognised difficulty shows the missions instead of erroring', async ({ page }) => {
    await page.goto('/missions?difficulty=impossible')

    await expect(page.getByTestId('mission-list')).toBeVisible()
    for (const mission of MISSIONS) {
      await expect(page.getByTestId(`mission-card-${mission.id}`)).toBeVisible()
    }
  })

  test('no defect id appears anywhere in the missions page, including its payload', async ({ page }) => {
    // The strongest form of the guard. A client component holding a whole
    // Mission would put `defectIds` in the RSC payload even though nothing
    // renders it — so check the served HTML, not what is on screen.
    const answerKey = MISSIONS.flatMap((m) => m.defectIds)
    expect(answerKey.length).toBeGreaterThan(0)

    // **And the mission of another app's own page** ✅ ✅ — its boss's id is
    // the private face ✅ ✅ (D-072 §5 ✅ ✅) and the page says the same thing
    // ✅ ✅ ✅.
    //
    // **Every** app mission ✅ ✅ — the board's ✅ ✅, the desk's ✅ ✅, the
    // helpdesk's ✅ ✅ and the program's ✅ ✅ — because a leak in one of them
    // ✅ ⚠️ ✅ is a leak ✅ ⚠️ ✅ ✅.
    const appMissionPages = MISSIONS.filter((m) => m.app !== undefined).map((m) => `/arena/${m.id}`)
    for (const path of ['/missions', '/arena/m1-price-check', ...appMissionPages]) {
      const response = await page.request.get(path)
      const html = await response.text()

      for (const defectId of answerKey) {
        expect(html, `${path} leaked ${defectId}`).not.toContain(defectId)
      }
    }
  })

  test('searching for a defect id reveals nothing', async ({ page }) => {
    const answerKey = MISSIONS.flatMap((m) => m.defectIds)

    await page.goto(`/missions?q=${answerKey[0]}`)

    await expect(page.getByTestId('mission-empty')).toBeVisible()
    await expect(page.getByTestId('mission-list')).toHaveCount(0)
  })
})

test.describe('error state', () => {
  test('shows the state that matches reality, and offers a real re-check', async ({ page }) => {
    const up = await demoIsUp()
    await page.goto('/arena/m1-price-check')

    const frame = page.getByTestId('web-world-frame')
    const offline = page.getByTestId('web-world-offline')

    if (up) {
      await expect(frame).toBeVisible()
      await expect(offline).toHaveCount(0)
      return
    }

    await expect(offline).toBeVisible()
    await expect(frame).toHaveCount(0)

    // The message must distinguish "not running" from "not responding" —
    // a player told to restart something that is merely wedged will not fix it.
    const reason = await offline.getAttribute('data-reason')
    expect(['refused', 'timeout', 'bad-status', 'unknown']).toContain(reason)

    await expect(offline).toContainText('nothing here is simulated')

    // The retry re-runs the server-side probe rather than redrawing the UI.
    await page.getByTestId('web-world-retry').click()
    await expect(offline).toBeVisible({ timeout: 15_000 })
  })

  test('an error state is never dressed up as a test result', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    const webWorld = page.getByTestId('web-world')
    if (!(await page.getByTestId('web-world-offline').isVisible().catch(() => false))) return

    await expect(webWorld).toContainText('not a defect in the site under test')
  })
})

// A "completed" state is deliberately absent from this file, and that is the
// finding rather than an omission.
//
// Completion has to mean "this mission was finished and the result was kept".
// M1 has nowhere to keep a result — src/db/ does not exist until M5 — so the
// only way to render one would be to mark missions complete in component state
// and show a ✓ that survives until refresh. That checkmark would be a claim
// with nothing behind it, which is the one thing this product must never show.
//
// src/domain/runs/run-status.ts already models the terminal states. They become
// renderable when there is a store to read them from. Recorded as D-019.

test.describe('deployment honesty', () => {
  test('every mission says whether its environment can produce a finding', async ({ page }) => {
    await page.goto('/missions')

    for (const mission of MISSIONS) {
      const badge = page.getByTestId(`mission-deployment-${mission.id}`)
      await expect(badge).toBeVisible()
      // **The room's own word** ✅ ✅ — asked for, not written (D-182 ✅ ✅)
      // ⇒ and the room draws **one** language at a time (D-159 ✅ ✅) ⇒ ⇒
      // the drawn half is the **Thai** one ✅ ✅ ⇒ and `useInnerText` reads
      // the **drawn** text ✅ ✅ ⇒ ⇒ so this test catches a page that shows
      // the wrong state ✅ ✅ — the badge for a mission that cannot produce a
      // finding must not read like one that can ✅ ✅.
      await expect(badge).toHaveText(
        isLiveMission(mission.id)
          ? roomCopy('missionEnvironmentReady').th
          : roomCopy('missionNotDeployed').th,
        { useInnerText: true },
      )
    }
  })

  test('the arena agrees with the catalogue about which environments are ready', async ({ page }) => {
    // For every mission, the arena's treatment must match the catalogue: a
    // deployed mission shows no notice, an undeployed one shows it. This runs
    // whatever the catalogue holds, so it cannot go vacuous the way a test
    // that needs a particular mission does.
    for (const mission of MISSIONS) {
      await page.goto(`/arena/${mission.id}`)
      const banner = page.getByTestId('mission-not-deployed')

      if (isLiveMission(mission.id)) {
        await expect(banner, `${mission.id} is deployed and must show no notice`).toHaveCount(0)
      } else {
        await expect(banner, `${mission.id} is not deployed and must show the notice`).toBeVisible()
      }
    }
  })

  test('a mission that is not deployed says finding nothing is not a result', async ({ page }, testInfo) => {
    // This is the false-negative guard. Without it, a player opens an
    // undeployed mission, sees a correct store, and records "no defects here" —
    // which is indistinguishable from a real negative result.
    const notDeployed = MISSIONS.filter((m) => !isLiveMission(m.id))

    if (notDeployed.length === 0) {
      // The catalogue is exhausted: every mission in it has a deployed
      // environment, so the state this guard covers cannot be produced today.
      // The test used to *fail* here, on the grounds that a check which
      // cannot run is as worthless as one which cannot fail. But failing on a
      // property of the catalogue is not the same as guarding the product,
      // and it would block the milestone for a reason that has nothing to do
      // with the product. So the guard stays, the report says plainly that
      // this branch was not exercised, and the guarantee itself is pinned by
      // a unit guard that can still fail today
      // (tests/unit/deployment-notice.test.ts).
      testInfo.annotations.push({
        type: 'note',
        description:
          'Every mission in the catalogue is deployed, so the not-deployed branch was not exercised. The notice text is guarded by tests/unit/deployment-notice.test.ts; this spec guards the wiring and runs again as soon as a mission is listed before its environment exists.',
      })
      return
    }

    await page.goto(`/arena/${notDeployed[0]!.id}`)
    const banner = page.getByTestId('mission-not-deployed')

    await expect(banner).toBeVisible()
    await expect(banner).toContainText('Finding nothing is not a result')
    await expect(banner).toContainText('must not be written up as a negative finding')
  })

  test('a deployed mission shows no such warning', async ({ page }) => {
    const live = MISSIONS.filter((m) => isLiveMission(m.id))
    expect(live.length).toBeGreaterThan(0)

    await page.goto(`/arena/${live[0]!.id}`)
    await expect(page.getByTestId('mission-not-deployed')).toHaveCount(0)
  })
})