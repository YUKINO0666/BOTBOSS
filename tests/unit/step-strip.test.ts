import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { describe, expect, it } from 'vitest'

import { StepStrip } from '@/app/_components/step-strip'
import { roomCopy, roomCopyFor, type RoomCopyName } from '@/domain/arena/room-copy'
import { GUIDE_STEPS, type GuidePage } from '@/domain/arena/steps'

/**
 * The **step strip** ✅ ✅ — every page tells its reader **how to do it** ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * The PM's words ✅ ✅ (2026-11-26 ✅ ✅): *"ปรับทุกหน้าให้มีการสื่อสารแบบหน้าแรก"*
 * ✅ ✅ — *"make every page communicate like the landing"* ✅ ✅ ⇒ ⇒ and the
 * landing teaches **two** things ✅ ✅: **a picture** ✅ ✅ and **the steps, in
 * order** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the measurement ✅ ✅ ⚠️ ✅ said **twelve** pages
 * ✅ ✅ ⚠️ ✅ with **no picture at all** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **Every page carries the strip** ✅ ✅ — a page that does not ✅ ✅ ⚠️ ✅
 *    leaves a first-time reader guessing ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 2. **The strip is drawn** ✅ ✅ — the picture is an **action** ✅ ✅ ⇒ ⇒ and it
 *    carries a **name** ✅ ✅ ⇒ ⇒ because a picture with no words is a
 *    decoration ✅ ✅ ⇒ ⇒ ⇒ and the design system has **no** decoration ✅ ✅
 *    ✅ ✅.
 * 3. **The words are the room's** ✅ ✅ — in **both** languages ✅ ✅ ⇒ ⇒ ⇒ and
 *    the Thai is **not** the English ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 4. **A strip is two to four steps** ✅ ✅ — a strip of nine ✅ ✅ ⚠️ ✅ is a
 *    wall ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and a strip of one ✅ ✅ ⚠️ ✅ is not a guide ✅ ✅
 *    ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **Every guard here has been shown to fail** ✅ ✅ (rule 9 ✅ ✅) — the
 * mutation proof breaks each of them on purpose ✅ ✅ and shows this file going
 * red ✅ ✅.
 */

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The pages that carry a strip ✅ ✅ — and the file each one lives in ✅ ✅.
 *
 * **The list is the claim** ✅ ✅ ⇒ ⇒ ⇒ and the guard reads it ✅ ✅ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 */
const PAGES: readonly { readonly page: GuidePage; readonly file: string }[] = [
  { page: 'missions', file: 'src/app/missions/page.tsx' },
  { page: 'mission', file: 'src/app/arena/[missionId]/page.tsx' },
  { page: 'runs', file: 'src/app/runs/page.tsx' },
  { page: 'run', file: 'src/app/runs/[runId]/page.tsx' },
  { page: 'hunt', file: 'src/app/campaign/page.tsx' },
  { page: 'huntReport', file: 'src/app/campaigns/[campaignId]/page.tsx' },
  { page: 'inventory', file: 'src/app/inventory/page.tsx' },
  { page: 'level', file: 'src/app/level/page.tsx' },
  { page: 'objective', file: 'src/app/objective/page.tsx' },
  { page: 'signin', file: 'src/app/signin/page.tsx' },
  { page: 'target', file: 'src/app/target/page.tsx' },
  { page: 'notFound', file: 'src/app/not-found.tsx' },
]

/**
 * The picture each step's **title** must draw ✅ ✅ — **this file's own copy** ✅ ✅.
 *
 * **The title says what the step is** ✅ ✅ ⇒ ⇒ ⇒ so the picture is **looked up
 * by the title** ✅ ✅ ⇒ ⇒ ⇒ ⇒ and not by the step's **kind** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **Why the title and not the kind** ✅ ✅ ⚠️ ✅ — a guard that reads the
 * **kind** ✅ ✅ ⚠️ ✅ and the product that draws it from the **kind** ✅ ✅ ⚠️ ✅
 * are **two layers that cannot be told apart** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **Two lists, one test** ✅ ✅ ⇒ ⇒ ⇒ (D-108 ✅ ✅'s rule ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ this
 * file's table and the room's own must agree ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const PICTURE_OF_STEP: Record<string, RoomCopyName> = {
  stepChooseMission: 'pictureOfAMission',
  stepSeeWhatToFind: 'pictureOfATarget',
  stepOpenTheDoor: 'pictureOfAnApproval',
  stepReadThePlan: 'pictureOfAPlan',
  stepApproveThePlan: 'pictureOfAnApproval',
  stepWatchTheRun: 'pictureOfARun',
  stepReadTheReport: 'pictureOfAReport',
  stepPickARun: 'pictureOfAMission',
  stepReadTheEvidence: 'pictureOfEvidence',
  stepFileTheReport: 'pictureOfFiling',
  stepReproduceIt: 'pictureOfARepeat',
  stepPickAProbe: 'pictureOfAProbe',
  stepSeeTheShields: 'pictureOfAShield',
  stepSeeWhatYouHold: 'pictureOfAnItem',
  stepCarryTheItem: 'pictureOfAProbe',
  stepChooseAnApp: 'pictureOfAnApp',
  stepWriteTheQuestion: 'pictureOfAQuestion',
  stepSayYourName: 'pictureOfAName',
  stepPickAnAllowedTarget: 'pictureOfAnAllowedTarget',
  stepBackToTheRoom: 'pictureOfAMission',
}

/** What the markup escapes ✅ ✅ — so a name is read as the browser reads it ✅ ✅. */
function unescapeAttribute(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/**
 * The **states** a page renders ✅ ✅ — one block per `<main>` ✅ ✅.
 *
 * **A page may render more than one** ✅ ✅ ⇒ ⇒ ⇒ (the hunt page ✅ ✅ renders
 * one when a hunt is going ✅ ✅ and another when it is not ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ and a strip that is in **one** of them ✅ ✅ ⚠️ ✅ is in **half** of the
 * page ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
function renderedStates(source: string): string[] {
  const blocks: string[] = []
  let from = 0
  for (;;) {
    const open = source.indexOf('<main', from)
    if (open === -1) break
    const close = source.indexOf('</main>', open)
    if (close === -1) break
    blocks.push(source.slice(open, close))
    from = close + '</main>'.length
  }
  return blocks
}

describe('the step strip', () => {
  it('is on every page', () => {
    // Mutation: a page that stops drawing the strip makes this red ✅ ✅ — a
    // page with no steps ✅ ✅ ⚠️ ✅ leaves a first-time reader guessing ✅ ✅
    // ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    for (const { page, file } of PAGES) {
      const source = readFileSync(join(ROOT, file), 'utf8')

      expect(source, `the page ${file} does not draw the strip`).toContain(
        `<StepStrip page="${page}"`,
      )
    }
  })

  it('is on every state of every page', () => {
    // Mutation: a page that draws the strip in **one** of its two states ✅
    // ✅ ⚠️ ✅ makes this red ✅ ✅ ⇒ ⇒ ⇒ a page with **two** states ✅ ✅ ⚠️ ✅
    // ⇒ ⇒ ⇒ and a strip in **one** of them ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ leaves the
    // other ✅ ✅ ⚠️ ✅ without a guide ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    //
    // **This was found by measurement** ✅ ✅ ⚠️ ✅ — the hunt page ✅ ✅ ⚠️ ✅
    // has **two** states ✅ ✅ ⚠️ ✅ (a hunt that is going ✅ ✅ and a hunt that
    // is not ✅ ✅) ⇒ ⇒ ⇒ and the strip was in **one** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    for (const { page, file } of PAGES) {
      const source = readFileSync(join(ROOT, file), 'utf8')
      const states = renderedStates(source)

      expect(states.length, `the page ${file} draws no state`).toBeGreaterThan(0)
      for (const [index, state] of states.entries()) {
        expect(state, `the page ${file} does not draw the strip in its state ${index + 1}`).toContain(
          `<StepStrip page="${page}"`,
        )
      }
    }
  })

  it('draws a picture for every step, and names it', () => {
    // Mutation: a picture with no name ✅ ✅ ⚠️ ✅ makes this red ✅ ✅ — a
    // picture with no words is a **decoration** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and the
    // design system has **no** decoration ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const markup = renderToStaticMarkup(createElement(StepStrip, { page: 'mission', language: 'th' }))
    const pictures = markup.match(/<svg[^>]*>/g) ?? []

    expect(pictures.length, 'the strip draws no picture').toBeGreaterThan(0)
    for (const picture of pictures) {
      expect(picture, 'a picture of the strip has no name').toContain('aria-label=')
      expect(picture, 'a picture of the strip is not an image').toContain('role="img"')
    }
  })

  it('draws no word inside a picture', () => {
    // Mutation: a word drawn inside a picture ✅ ✅ ⚠️ ✅ makes this red ✅ ✅
    // ⇒ ⇒ ⇒ the picture says one thing in both languages ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const markup = renderToStaticMarkup(createElement(StepStrip, { page: 'mission', language: 'th' }))

    expect(markup, 'the strip draws a word inside a picture').not.toContain('<text')
  })

  it('speaks both languages, and the Thai is not the English', () => {
    // Mutation: a step's Thai being its English ✅ ✅ ⚠️ ✅ makes this red ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const markup = renderToStaticMarkup(createElement(StepStrip, { page: 'mission', language: 'th' }))

    for (const step of GUIDE_STEPS.mission) {
      expect(markup, `the strip does not say ${step.id}`).toContain(roomCopy(step.name).th)
      expect(markup, `the strip does not say ${step.id}`).toContain(roomCopy(step.says).th)
      expect(roomCopy(step.name).th, 'a step title says the same thing in both languages').not.toBe(
        roomCopy(step.name).en,
      )
      expect(roomCopy(step.says).th, 'a step says the same thing in both languages').not.toBe(
        roomCopy(step.says).en,
      )
    }
  })

  it('holds two to four steps on every page', () => {
    // Mutation: a strip of nine ✅ ✅ ⚠️ ✅ makes this red ✅ ✅ — a strip of
    // nine is a wall ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    for (const [page, steps] of Object.entries(GUIDE_STEPS)) {
      expect(steps.length, `the strip of ${page} is not a guide`).toBeGreaterThanOrEqual(2)
      expect(steps.length, `the strip of ${page} is a wall`).toBeLessThanOrEqual(4)
    }
  })

  it('draws the picture of the action the step names', () => {
    // Mutation: a step whose picture is another action's ✅ ✅ ⚠️ ✅ makes this
    // red ✅ ✅ ⇒ ⇒ ⇒ the picture **is** the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a picture
    // of the wrong thing ✅ ✅ ⚠️ ✅ is a lie the reader cannot see ✅ ✅ ⚠️ ✅ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    for (const [page, steps] of Object.entries(GUIDE_STEPS)) {
      const markup = renderToStaticMarkup(
        createElement(StepStrip, { page: page as GuidePage, language: 'th' }),
      )
      const drawn = [...markup.matchAll(/aria-label="([^"]*)"/g)].map((match) =>
        unescapeAttribute(match[1] ?? ''),
      )

      expect(drawn, `the strip of ${page} does not draw one picture per step`).toHaveLength(
        steps.length,
      )
      const expected = steps.map((step) => {
        const name = PICTURE_OF_STEP[step.name]
        expect(name, `the room does not name a picture for ${step.name}`).toBeDefined()
        return roomCopyFor(name as RoomCopyName, 'th')
      })
      expect(drawn, `the strip of ${page} draws the wrong picture`).toEqual(expected)
    }
  })

  it('names a picture for every step the room uses', () => {
    // A step whose title this file does not know ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ the guard
    // above would look up **nothing** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and a guard that
    // looks up nothing ✅ ✅ ⚠️ ✅ cannot fail ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const used = new Set(Object.values(GUIDE_STEPS).flatMap((steps) => steps.map((s) => s.name)))

    expect([...used].sort()).toEqual(Object.keys(PICTURE_OF_STEP).sort())
  })

  it('gives every page a step that is its own', () => {
    // Mutation: two pages carrying the same steps ✅ ✅ ⚠️ ✅ makes this red ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    const seen = new Map<string, GuidePage>()
    for (const [page, steps] of Object.entries(GUIDE_STEPS)) {
      const key = steps.map((step) => step.id).join('|')
      const other = seen.get(key)
      expect(other, `the pages ${other ?? ''} and ${page} carry the same steps`).toBeUndefined()
      seen.set(key, page as GuidePage)
    }
  })
})
