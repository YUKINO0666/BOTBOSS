import fs from 'node:fs'

import { expect, test, type APIRequestContext } from '@playwright/test'

import { runExportTitle } from '../src/domain/reports/export'
import { readIn } from './reader-language'

/**
 * The run report (M5-T4, M5-T5).
 *
 * M5-T4 asks for the report's fields to be *shown*: the objective, the steps,
 * the status, the title, the severity, the confidence, the verification
 * status, the reproduction steps, the expected against the actual, the
 * evidence references and the next step. This file is the proof that they are
 * all there — and it is deliberately **end to end**: a real run against the
 * real shop, the real records in the real database, and the page that reads
 * them back.
 *
 * **Every word on the page came out of the database.** The page does not
 * write a sentence about the run; it hands the stored rows to the report
 * builder and draws what comes back. So the assertions below are assertions
 * about the records, seen through the page.
 *
 * M5-T5 is here too: a rerun makes a **new** run, and the old one is left
 * exactly as it was. The demo store has one basket for everybody, so the
 * store is reset between the two runs — otherwise the second run's basket
 * would be the first one's basket plus two more products, the free-shipping
 * threshold would hide the defect, and the test would be measuring the
 * leftovers instead of the rerun.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

/** Reset the shop, so a run starts from the state it promises. */
async function resetTheStore(request: APIRequestContext) {
  await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

test.describe('the run report', () => {
  test.beforeEach(async ({ request }) => {
    await resetTheStore(request)
  })

  test.afterAll(async ({ request }) => {
    await resetTheStore(request)
  })

  test('the report speaks the reader\u2019s language', async ({ page }) => {
    // **The report was English** ✅ ✅ ⚠️ ✅ ⇒ and the room draws **one**
    // language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a Thai reader met the whole
    // report in English ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
    //
    // **The room's own words are drawn in the reader's language** ✅ ✅ ⇒ and
    // **the target's own** ✅ ✅ ✅ ✅ (the check's reason ✅ ✅) stay English
    // ✅ ✅ ⇒ because they are **evidence** ✅ ✅ ⇒ and a report that
    // translated them ✅ ✅ ⚠️ ✅ would be quoting the target in a language it
    // never used ✅ ✅ ⚠️ ✅ ✅ ✅.
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()

    // **The room's own headings are in Thai** ✅ ✅ — and the English is in the
    // document ✅ ✅ but **not drawn** ✅ ✅ ⇒ so the reading is `innerText`
    // ✅ ✅ (what is drawn ✅ ✅) and not `textContent` ✅ ✅ ⚠️ ✅ (which
    // includes the language the room hides ✅ ✅ ⚠️ ✅) ⇒ **rule 10** ✅ ✅.
    const drawn = await page
      .getByTestId('report')
      .evaluate((node) => (node as HTMLElement).innerText)
    expect(drawn, 'the report does not draw its Thai').toContain('ขั้นตอน')
    expect(drawn, 'the report draws both languages').not.toContain('The steps, in the order they happened')

    // **And the room's own sentences are in Thai too** ✅ ✅ — the outcome ✅ ✅
    // and the next step ✅ ✅.
    expect(drawn, "the report's own sentences are not in Thai").toContain('เป้าหมายขัดแย้งกับตัวเอง')

    // **And the room's own sentence is not drawn in English** ✅ ✅ ⚠️ ✅ — the
    // **strength's** own words ✅ ✅ ⇒ what the strength means ✅ ✅ ⇒ ⇒ they
    // are the **room's own** speech ✅ ✅ ⇒ ⇒ so they travel as a **pair** ✅
    // ✅ ⇒ ⇒ ⇒ and the room **hides** the half the reader is not reading ✅ ✅
    // ⇒ ⇒ ⇒ ⇒ ⇒ so the English is **not drawn** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the
    // reading above is `innerText` ✅ ✅ — what is **drawn** ✅ ✅ ⇒ ⇒ ⇒ and
    // not `textContent` ✅ ✅ ⚠️ ✅ (which keeps the language the room hides
    // ✅ ✅ ⚠️ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ (D-177 ✅ ✅).
    expect(
      drawn,
      'the report draws the room’s own words in English',
    ).not.toContain('the target contradicts itself')
  })

  test('the report tells its reader how to do it (D-178)', async ({ page }) => {
    // **The report is a page too** ✅ ✅ ⇒ ⇒ ⇒ and it tells its reader **how
    // to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and each step's **picture** ✅ ✅ is the
    // action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()

    const strip = page.getByTestId('step-strip-run')
    await expect(strip, 'the report has no steps').toBeVisible()

    const steps = strip.locator('li')
    const count = await steps.count()
    expect(count, `the report has ${count} steps`).toBeGreaterThanOrEqual(2)
    expect(count, `the report has ${count} steps`).toBeLessThanOrEqual(4)

    for (let index = 0; index < count; index += 1) {
      const picture = steps.nth(index).locator('svg[role="img"]')
      await expect(picture, `step ${index + 1} of the report has no picture`).toHaveCount(1)
      const name = await picture.getAttribute('aria-label')
      expect(name, `step ${index + 1} of the report has a picture with no name`).toBeTruthy()
    }
  })

  test('every field of the report is on the page', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The report is a page of its own, and the run links to it.
    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    await expect(page).toHaveURL(/\/runs\/run-/)

    // **The objective** — what the run was for, in the mission's own words.
    await expect(page.getByTestId('report-objective')).toContainText(
      'Add two products to the cart',
    )

    // **The status**, in the spec's vocabulary and in words.
    await expect(page.getByTestId('report-status')).toContainText('confirmed_failure')
    await expect(page.getByTestId('report-status-phrase')).toContainText('contradicts itself')

    // **The verdict** — the plain answer, in words (PDS §5.3, §6.4). The
    // code is still on the page, in the run's technical line, because the
    // guard that reads it must still find it (rule 10) — but the **answer**
    // the player reads is a sentence, not a code.
    await expect(page.getByTestId('report-verdict')).toBeVisible()
    await expect(page.getByTestId('report-verdict')).toContainText('Confirmed bug')
    await expect(page.getByTestId('report-verdict-meaning')).toContainText('contradicts itself')
    await expect(page.getByTestId('report-finding-verdict')).toContainText('Confirmed bug')

    // **The technical detail is closed by default** (PDS §7) — the codes are
    // there, and they are **not shown** until a reader asks for them, and a
    // player never has to open them to know what the run found.
    const detail = page.getByTestId('report-finding-detail')
    await expect(detail).not.toHaveAttribute('open', '')
    await expect(page.getByTestId('report-severity')).not.toBeVisible()

    // **And asking opens them** — nothing is hidden without being asked for.
    await detail.locator('summary').click()
    await expect(page.getByTestId('report-severity')).toBeVisible()
    await expect(page.getByTestId('report-classification')).toHaveText('confirmed_failure')

    // **The title** — the target's own words, taken from the check's reason.
    await expect(page.getByTestId('report-title')).not.toBeEmpty()
    await expect(page.getByTestId('report-finding-description')).toContainText('This is a rule')

    // **The severity**, **the confidence** and **the verification status** —
    // the three numbers a reader takes away, each with the sentence that says
    // what it means.
    await expect(page.getByTestId('report-severity')).toHaveText('high')
    await expect(page.getByTestId('report-confidence')).toHaveText('1')
    await expect(page.getByTestId('report-verification-status')).toHaveText('verified')
    await expect(page.getByTestId('report-classification')).toHaveText('confirmed_failure')
    await expect(page.getByTestId('report-confidence-note')).toContainText('confidence is complete')
    await expect(page.getByTestId('report-severity-note')).toContainText('Severity is an estimate')

    // **The steps**, and **the reproduction steps** — the same steps, written
    // twice: once as what the run did, and once as what a reader follows.
    // The steps are in words, not in action names: a reader follows
    // "read the text of the subtotal line", not "read_text".
    await expect(page.getByTestId('report-steps')).toContainText('read the text of')
    await expect(page.getByTestId('report-steps')).toContainText('Subtotal')
    await expect(page.getByTestId('report-repro-steps')).toContainText('1. ')

    // **Expected against actual** — what the kind of check expects, and what
    // the target actually printed.
    await expect(page.getByTestId('report-expected')).toContainText('total')
    await expect(page.getByTestId('report-actual')).not.toBeEmpty()

    // **The evidence references** — where the artefacts are, relative to the
    // evidence store's root.
    await expect(page.getByTestId('report-evidence')).toContainText('runs/')
    await expect(page.getByTestId('report-evidence')).toContainText('actions.jsonl')

    // **The next step**, and why the run stopped.
    await expect(page.getByTestId('report-next-step')).toContainText('ready to file')
    await expect(page.getByTestId('report-stop')).toContainText('plan_complete')
  })

  test('the report leaves the arena as a file (M9-T26)', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()

    // The run's own id, from the page's own URL.
    const runId = page.url().split('/').pop() ?? ''
    expect(runId).toMatch(/^run-/)

    // **The links are on the report page** — the export is a thing a reader
    // can take, not a thing they must ask the server for by hand.
    await expect(page.getByTestId('report-export-markdown')).toBeVisible()
    await expect(page.getByTestId('report-export-json')).toBeVisible()

    // **The room's own name** ✅ ✅ — read from the page ✅ ✅ ⇒ ⇒ before the
    // switch ✅ ✅ ⇒ ⇒ because a refresh ✅ ✅ ⚠️ ✅ can empty the tab's title
    // for a moment ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒.
    const roomName = await page.title()

    // **The reader's language** ✅ ✅ — a file has no CSS ✅ ✅ ⇒ so the file
    // is written in **one** language ✅ ✅ ⇒ the reader's ✅ ✅ ⇒ and the room's
    // default is **Thai** ✅ ✅ ⇒ so the reader says which one they want ✅ ✅.
    await readIn(page, 'en')

    // **The Markdown is the report, in words.** The reader clicks the link and
    // the file arrives — the same status, the same sentence about what it
    // means, and the finding the page showed.
    const [markdown] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('report-export-markdown').click(),
    ])
    expect(markdown.suggestedFilename()).toBe(`run-${runId}-report.md`)
    const asMarkdown = fs.readFileSync(await markdown.path(), 'utf8')
    expect(asMarkdown).toContain('# BOT BOSS ARENA — run report')
    expect(asMarkdown).toContain('confirmed_failure')
    expect(asMarkdown).toContain('contradicts itself')

    // **The JSON is the report, as data** — the same fields, the same words.
    const [json] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('report-export-json').click(),
    ])
    expect(json.suggestedFilename()).toBe(`run-${runId}-report.json`)
    const asJson = JSON.parse(fs.readFileSync(await json.path(), 'utf8')) as {
      runId: string
      status: string
      statusPhrase: string
      statusPhraseTh: string
      plannerMode: string
      finding?: { classification: string }
      checks: { verdict: string }[]
    }
    expect(asJson.runId).toBe(runId)
    expect(asJson.status).toBe('confirmed_failure')
    expect(asJson.plannerMode).toBe('scripted')
    expect(asJson.finding?.classification).toBe('confirmed_failure')
    // **The checks keep their verdicts** — a check that could not be judged
    // must not arrive as one that passed.
    expect(asJson.checks.every((check) => check.verdict !== undefined)).toBe(true)

    // **And the Thai reader's file is Thai** ✅ ✅ — the room draws one
    // language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ and a file has no CSS ✅ ✅ ⇒ so
    // the file speaks **the reader's** language ✅ ✅ ⇒ and the same report ✅
    // ✅ ⇒ says the same thing ✅ ✅ ⇒ in Thai ✅ ✅.
    //
    // **The sentence comes from the JSON** ✅ ✅ — the machine's copy ✅ ✅ ⇒
    // which is the same for both readers ✅ ✅ ⇒ ⇒ so the Thai file is checked
    // against **the report's own Thai** ✅ ✅ ⇒ and not against a sentence
    // written here ✅ ✅ ⇒ which would be a second copy that could drift ✅ ✅
    // ⚠️ ✅.
    await readIn(page, 'th')
    const [thaiMarkdown] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('report-export-markdown').click(),
    ])
    const asThai = fs.readFileSync(await thaiMarkdown.path(), 'utf8')

    expect(asThai).toContain(`# ${runExportTitle(roomName, 'th')}`)
    expect(asThai).toContain(asJson.statusPhraseTh)
    expect(asThai).not.toContain(asJson.statusPhrase)
  })

  test('a rerun makes a new run and leaves the old one intact (M5-T5)', async ({ page, request }) => {
    // The first run.
    await page.goto('/arena/m1-price-check')
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    const firstUrl = page.url()
    const firstTitle = await page.getByTestId('report-title').textContent()
    const firstSteps = await page.getByTestId('report-steps').textContent()

    // The shop is reset, so the rerun starts from the state it promises.
    await resetTheStore(request)

    // The rerun: the same mission, a new run.
    await page.goto('/arena/m1-price-check')
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    const secondUrl = page.url()

    // Two runs, two records, distinct ids.
    expect(secondUrl).not.toBe(firstUrl)
    expect(secondUrl).toMatch(/\/runs\/run-/)
    await expect(page.getByTestId('report-status')).toContainText('confirmed_failure')

    // And the old run is exactly as it was: it is still there, and it still
    // says what it said.
    await page.goto(firstUrl)
    await expect(page.getByTestId('report')).toBeVisible()
    expect(await page.getByTestId('report-title').textContent()).toBe(firstTitle)
    expect(await page.getByTestId('report-steps').textContent()).toBe(firstSteps)
  })
})
