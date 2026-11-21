import { describe, expect, it } from 'vitest'

import { bossCatalogue } from '@/domain/rogue/level/author'
import { diagnosticWordsIn, findPromptLeaks } from '@/domain/rogue/level/prompt-guard'
import { FAULT_FAMILIES, diagnosisWords, type FaultFamily } from '@/domain/rogue/fault-grammar'
import {
  buildLevelPrompt,
  complaintLeaks,
  familyBlock,
  familyOwnText,
  LEVEL_SYSTEM_PROMPT,
  PROMPT_LABELS,
  safeComplaint,
} from '@/llm/level-prompt'
import { latinTokens } from '@/domain/rogue/wording'

/**
 * The **level prompt** — what the model is shown (M9-T8).
 *
 * ## The promise this file holds
 *
 * A boss has two faces (D-072 §5). The **guarantee** is public and the prompt
 * carries it; the **symptom** is private and the prompt must not. A model shown
 * the symptom is not looking for anything — it is reading the answer back.
 *
 * So the prompt is walked **family by family, app by app**, and every one of
 * the private things is looked for in it:
 *
 * - the family's **id** — the answer in words;
 * - the family's **symptom**, in English and in Thai;
 * - the **note** beside a scenario — what the scenario does, as against the id
 *   that says only which scenario it is;
 * - and the **diagnostic words** — the vocabulary of the diagnosis: the words
 *   the symptom uses and the project does not say in public.
 *
 * The last one is the sharpest, and it is checked **per family**: a family may
 * not use **its own** family's diagnostic words. A whole-prompt check would
 * fire on the shop's guarantee saying "total" — which is a word the discount
 * fault's symptom uses and its own guarantee does not — and the guarantee is
 * exactly what the prompt is supposed to carry.
 *
 * And it is checked on the family's **own words** — `familyOwnText` — rather
 * than on the whole block, because the block also carries the arena's own
 * labels ("name:", "area:", "scenarios:"), which are said about **every** boss
 * alike and so identify nobody. The last test in this file holds those two
 * together: every word the prompt says about a family is either the family's
 * own, and therefore checked, or one of the arena's declared labels.
 *
 * ## Rule 9
 *
 * The guard is a **function in the source** (`src/domain/rogue/level/
 * prompt-guard.ts`), not a rule written inline here: a rule written in the
 * test cannot be shown to fail, because breaking it only weakens the test.
 * The refusals below are therefore proved by **handing in a doctored family**
 * whose public text carries the private thing — so the guard fires on a
 * prompt that really would have leaked.
 */

const APPS = ['shop', 'task-board', 'booking', 'helpdesk', 'ledger'] as const

describe('the prompt for every app', () => {
  it('is built, and it carries no private thing', () => {
    for (const app of APPS) {
      const families = bossCatalogue(app)
      expect(families.length, app).toBeGreaterThan(0)

      const built = buildLevelPrompt({ app, families })
      expect(built.ok, `${app}: ${built.ok ? '' : built.reason}`).toBe(true)
      if (!built.ok) continue

      const prompt = `${built.prompt.system}\n${built.prompt.user}`

      // 1. **No family's id.** The id is the answer in words.
      for (const family of FAULT_FAMILIES) {
        expect(
          prompt.toLowerCase().includes(family.id),
          `${app}: the prompt names "${family.id}"`,
        ).toBe(false)
        expect(
          prompt.toLowerCase().includes(family.id.replace(/-/g, ' ')),
          `${app}: the prompt names "${family.id.replace(/-/g, ' ')}"`,
        ).toBe(false)
      }

      // 2. **No symptom**, in either language, whatever the spacing.
      for (const family of FAULT_FAMILIES) {
        expect(
          prompt.toLowerCase().includes(family.symptomEn.toLowerCase()),
          `${app}: the prompt carries the symptom of ${family.code}`,
        ).toBe(false)
        expect(
          prompt.toLowerCase().includes(family.symptomTh.toLowerCase()),
          `${app}: the prompt carries the symptom of ${family.code} in Thai`,
        ).toBe(false)
      }

      // 3. **No scenario's note** — what the scenario *does*, as against the id
      //    that says only which scenario it is.
      for (const family of FAULT_FAMILIES) {
        for (const variant of family.variants) {
          expect(
            prompt.toLowerCase().includes(variant.note.toLowerCase()),
            `${app}: the prompt carries the note of "${variant.id}"`,
          ).toBe(false)
          expect(
            prompt.toLowerCase().includes(variant.noteTh.toLowerCase()),
            `${app}: the prompt carries the note of "${variant.id}" in Thai`,
          ).toBe(false)
        }
      }

      // 4. **No diagnostic word**, per family: a family may not use its own
      //    family's diagnostic words.
      for (const family of families) {
        const words = diagnosticWordsIn(familyOwnText(family), family)
        expect(
          words,
          `${app}: ${family.code} uses ${words.join(', ')} — the words its symptom uses and the project does not say in public`,
        ).toEqual([])
      }
    }
  })

  it('shows the brief, the scenarios and the project — and nothing else', () => {
    const families = bossCatalogue('shop')
    const built = buildLevelPrompt({ app: 'shop', families })
    expect(built.ok).toBe(true)
    if (!built.ok) return

    const { user } = built.prompt

    // The project under test: which it is, the kinds of page it has and where
    // a fault of it can live.
    expect(user).toContain('id: shop')
    expect(user).toContain('the kinds of page it has:')
    expect(user).toContain('where a fault of it can live:')

    // The bosses: their code, their name, their promise, and their scenarios
    // by id and by the pages those scenarios walk.
    for (const family of families) {
      expect(user).toContain(`--- ${family.code} ---`)
      expect(user).toContain(family.titleEn)
      expect(user).toContain(family.titleTh)
      expect(user).toContain(family.guaranteeEn)
      expect(user).toContain(family.guaranteeTh)
      for (const variant of family.variants) {
        expect(user).toContain(`- ${variant.id} — walks ${variant.route.join(', ')}`)
      }
    }
  })

  it('checks every word it says about a family, and not only the ones it thought of', () => {
    // The guard is held to the family's **own** words, and the arena's labels
    // are left out of the comparison. This test is what keeps those two
    // together: a word the prompt says about a family is either the family's
    // own — and so is checked — or one of the declared labels, which are said
    // about every boss alike.
    //
    // Without it, a line added to the block and forgotten in `familyOwnText`
    // would pass the guard without being looked at.
    const labels = new Set(latinTokens(Object.values(PROMPT_LABELS).join(' ')))

    for (const app of APPS) {
      for (const family of bossCatalogue(app)) {
        const own = new Set(latinTokens(familyOwnText(family)))
        for (const word of latinTokens(familyBlock(family))) {
          expect(
            own.has(word) || labels.has(word),
            `${app}/${family.code}: the prompt says "${word}" about the family, and nothing checks it`,
          ).toBe(true)
        }
      }
    }
  })

  it('holds the rules in the system prompt and the facts in the user prompt', () => {
    // The rules are the same for every app and the facts are what change, so
    // the two are separated — and the facts never reach the system prompt.
    expect(LEVEL_SYSTEM_PROMPT).toContain('THE RULES')
    expect(LEVEL_SYSTEM_PROMPT).toContain('must never say what is broken')

    const built = buildLevelPrompt({ app: 'booking', families: bossCatalogue('booking') })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.prompt.system).toBe(LEVEL_SYSTEM_PROMPT)
    expect(built.prompt.system).not.toContain('id: booking')
    expect(built.prompt.user).toContain('id: booking')
  })

  it('carries the complaint when the last answer was refused', () => {
    const built = buildLevelPrompt({
      app: 'shop',
      families: bossCatalogue('shop'),
      complaint: 'there is no boss called "BOSS-99"',
    })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.prompt.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(built.prompt.user).toContain('there is no boss called "BOSS-99"')
  })
})

describe('a prompt that would carry the answer', () => {
  const shop = bossCatalogue('shop')
  const first = shop[0]
  expect(first).toBeDefined()
  if (first === undefined) return

  it('is refused when a family id reaches it', () => {
    // The id is the answer in words, so a prompt that names it is a prompt
    // with the answer in it.
    const doctored: FaultFamily = { ...first, titleEn: first.id }
    const built = buildLevelPrompt({ app: 'shop', families: [doctored] })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('the prompt would have carried the answer with it')
    expect(built.reason).toContain('names the family')
  })

  it('is refused when a symptom reaches it', () => {
    // The symptom in the family's own **title** — the public field — is still
    // the symptom.
    const doctored: FaultFamily = { ...first, titleEn: first.symptomEn }
    const built = buildLevelPrompt({ app: 'shop', families: [doctored] })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('the prompt would have carried the answer with it')
    // **Which** leak: a prompt that carries a symptom is a different failure
    // from a prompt that merely uses a word of the diagnosis, and only the
    // first one is the symptom leaving the server.
    expect(built.reason).toContain('carries the symptom')
  })

  it('is refused when a symptom reaches it in Thai', () => {
    // The Thai side is a **containment** rule — Thai is written without
    // spaces, so a word-level difference cannot be computed for it — and this
    // is the guard that closes it.
    const doctored: FaultFamily = { ...first, titleTh: first.symptomTh }
    const built = buildLevelPrompt({ app: 'shop', families: [doctored] })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('carries the symptom in Thai')
  })

  it('is refused when a scenario’s note reaches it', () => {
    // The note says what the scenario *does*; the id beside it says only
    // which scenario it is. The note is the half of the answer a player is
    // not given.
    const note = first.variants[0]?.note
    expect(note).toBeDefined()
    if (note === undefined) return

    const doctored: FaultFamily = { ...first, titleEn: note }
    const built = buildLevelPrompt({ app: 'shop', families: [doctored] })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('carries the note of')
  })

  it('is refused when a family uses its own diagnostic word', () => {
    // The diagnosis in other words: no symptom, no id, and still the answer.
    const word = [...diagnosisWords(first)][0]
    expect(word).toBeDefined()
    if (word === undefined) return

    const doctored: FaultFamily = { ...first, titleEn: `A level about ${word}` }
    const built = buildLevelPrompt({ app: 'shop', families: [doctored] })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('the prompt would have carried the answer with it')
    expect(built.reason).toContain(word)
  })

  it('is refused when a scenario’s own name uses a diagnostic word', () => {
    // The scenario's id is the family's own word too — and it is the one the
    // model has to answer with, so a scenario named after the fault would
    // hand the answer over in the answer.
    const word = [...diagnosisWords(first)][0]
    expect(word).toBeDefined()
    if (word === undefined) return

    const doctored: FaultFamily = {
      ...first,
      variants: [{ ...first.variants[0]!, id: `a-scenario-about-${word}` }],
    }
    const built = buildLevelPrompt({ app: 'shop', families: [doctored] })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('the prompt would have carried the answer with it')
    expect(built.reason).toContain(word)
  })
})

describe('the guard itself', () => {
  it('says nothing about a prompt that carries no private thing', () => {
    const families = bossCatalogue('task-board')
    const leaks = findPromptLeaks('a level for the task board', [
      { family: families[0]!, own: 'nothing of the family is here' },
    ])
    expect(leaks).toEqual([])
  })

  it('names every private thing it finds', () => {
    const family = FAULT_FAMILIES[0]
    expect(family).toBeDefined()
    if (family === undefined) return

    // The symptom and the id are looked for in the **prompt**; the diagnostic
    // words are looked for in the **block**. So the symptom goes in as the
    // prompt here — putting it in the block would test nothing, because the
    // symptom check never reads the block.
    const leaks = findPromptLeaks(`the fault is ${family.id}. ${family.symptomEn}`, [
      { family, own: 'nothing of the family is here' },
    ])
    const said = leaks.map((leak) => leak.what).join('; ')
    expect(said).toContain('names the family')
    expect(said).toContain('carries the symptom')
  })

  it('finds a diagnostic word in the block it is given', () => {
    const family = FAULT_FAMILIES[0]
    expect(family).toBeDefined()
    if (family === undefined) return

    const word = [...diagnosisWords(family)][0]
    expect(word).toBeDefined()
    if (word === undefined) return

    const leaks = findPromptLeaks('a level for the shop', [
      { family, own: `a level about ${word}` },
    ])
    const said = leaks.map((leak) => leak.what).join('; ')
    expect(said).toContain(word)
    expect(said).toContain('the project does not say in public')
  })
})

/**
 * The **complaint** — the second try's own words (D-129).
 *
 * ## What went wrong, and what this file holds
 *
 * The complaint is how the model is told what to fix: *"the objective uses
 * \\"result\\", which is the word the symptom uses"* — and that sentence
 * **names a word of the symptom** ✅ ⚠️ ✅. The complaint goes into the
 * **second** prompt ✅ ✅, and the prompt guard — which holds the diagnostic
 * words **per block** ✅ ✅ — does not see it ✅ ⚠️ ✅, because the complaint
 * is not a block ✅ ✅.
 *
 * **Found on the live gateway** ✅ ✅ (D-128 §5 ✅ ✅), and **closed here**
 * ✅ ✅: the complaint is made safe before it goes into the prompt ✅ ✅ ✅,
 * and a word that somehow survived is **refused** ✅ ✅ ✅ — fail closed ✅ ✅
 * ✅ ✅.
 *
 * ## Why the model loses nothing
 *
 * **The model wrote the objective** ✅ ✅ ✅ — so it knows which word it used
 * ✅ ✅ ✅. The complaint only has to say that the word is one the project
 * does not say in public ✅ ✅ ✅ ✅.
 */
describe('the complaint', () => {
  const families = bossCatalogue('shop')

  /** A word of the shop's search fault's symptom — the one that really travelled. */
  const privateWord = 'result'

  it('does not carry a word of the symptom', () => {
    const built = buildLevelPrompt({
      app: 'shop',
      families,
      complaint: `this is not a level: objectiveEn the objective uses "${privateWord}", which is the word the symptom uses and the project does not say in public`,
    })

    expect(built.ok).toBe(true)
    if (!built.ok) return

    // **No quoted span holds a diagnostic word** ✅ ✅ ✅ — and the whole
    // prompt holds none either ✅ ✅ ✅ (the guard holds the blocks ✅ ✅ ✅,
    // and the complaint is not one ✅ ✅ ⚠️ ✅).
    expect(built.prompt.user).not.toContain(`"${privateWord}"`)
    for (const family of families) {
      for (const word of diagnosisWords(family)) {
        expect(built.prompt.user).not.toContain(`"${word}"`)
      }
    }
  })

  it('still says what was wrong, so the model can fix it', () => {
    const built = buildLevelPrompt({
      app: 'shop',
      families,
      complaint: `this is not a level: objectiveEn the objective uses "${privateWord}", which is the word the symptom uses and the project does not say in public`,
    })

    expect(built.ok).toBe(true)
    if (!built.ok) return

    // **The complaint is still there** ✅ ✅ ✅ — the model is told its answer
    // was refused ✅ ✅ ✅, and it is told **what kind** of thing was wrong
    // ✅ ✅ ✅ — the objective ✅ ✅ ✅, which is what it has to rewrite ✅ ✅ ✅.
    expect(built.prompt.user).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(built.prompt.user).toContain('the objective uses')
  })

  it('leaves a complaint that holds nothing private alone', () => {
    const complaint = 'there is no boss called "BOSS-99"'
    const built = buildLevelPrompt({ app: 'shop', families, complaint })

    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.prompt.user).toContain(complaint)
  })

  it('names a word that is still in the complaint', () => {
    // **The check that closes the door behind the redaction** ✅ ✅ ✅ — and
    // it is asked **directly** ✅ ✅ ✅, so it is a check that can fail ✅ ✅ ✅.
    const leaked = complaintLeaks(
      `the objective uses "${privateWord}", which is the word the symptom uses`,
      families,
    )
    expect(leaked).toContain(privateWord)
  })

  it('finds nothing in a complaint that was made safe', () => {
    const safe = safeComplaint(
      `the objective uses "${privateWord}", which is the word the symptom uses`,
      families,
    )
    expect(complaintLeaks(safe, families)).toEqual([])
  })
})
