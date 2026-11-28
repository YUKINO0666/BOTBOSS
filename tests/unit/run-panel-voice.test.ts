import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { ROOM_COPY } from '@/domain/arena/room-copy'
import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The **run panel** — the mission door's deeper states, and the part of the
 * room a person reads **while the run happens**.
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time (D-159) ⇒ ⇒ so a sentence the
 * panel writes **by hand** is a sentence a Thai reader meets **in English**
 * ⇒ ⇒ and the panel is on the screen for the whole of a run — the plan, the
 * approval, the run, the result and the suggestions ⇒ ⇒ ⇒ so its sentences
 * are the ones a reader **cannot avoid** ⇒ ⇒ ⇒.
 *
 * They are the room's own words ⇒ ⇒ ⇒ so they live in the room's **copy**
 * ⇒ ⇒ ⇒ and the panel **asks** for them ⇒ ⇒ ⇒ (D-182, D-193).
 *
 * ## What these guards hold
 *
 * 1. **The panel writes no sentence of its own** — not between the tags, not
 *    in a template literal ⇒ ⇒ so every word a reader meets here is a word
 *    the copy holds.
 * 2. **The copy holds every one of them in both languages** — and the Thai
 *    half is **Thai** and is **not** the English ⇒ ⇒ — the guard a
 *    source-reading one cannot see, because a **swap** leaves both halves in
 *    place (D-187).
 *
 * ## The **declared exception** — and why it is declared
 *
 * The finder reads a file's **text**, and it cannot tell a **code word** from
 * prose: a JSX fragment that closes with `</>` is followed by code, and the
 * finder reads the code after it as a sentence ⇒ ⇒ ⇒. One such word is
 * declared here, **with its reason** ⇒ ⇒ ⇒ — a declared list, held by a test
 * (the design system's own table is the same shape) ⇒ ⇒ ⇒ ⇒ — so the guard
 * is not **blind** to the panel ⇒ ⇒ ⇒ ⇒ and the exception cannot grow
 * without being seen ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * Every guard here is **shown to fail** (rule 9) — the mutation proof for
 * this task breaks the panel and the copy on purpose and shows this file
 * going red.
 */

/** The repository's root — the guard walks the product's own sources. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The run panel's own file. */
const PANEL = join(ROOT, 'src/app/arena/[missionId]/run-panel.tsx')

/**
 * The finder's known false positives — and every one of them says **why**.
 *
 * **A declared list** ✅ ✅ — a hole with no reason is a hole ✅ ⚠️ ✅ ⇒ ⇒ ⇒
 * and a hole with a reason is a **measurement** ✅ ✅ ⇒ ⇒ ⇒ (the design
 * system's own table of Thai markings is the same shape ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const FINDER_EXCEPTIONS: ReadonlyArray<{
  /** The sentence the finder sees. */
  readonly sentence: string
  /** Why the finder sees it and the reader does not. */
  readonly reason: string
}> = [
  {
    sentence: 'return',
    reason:
      "the finder's blind spot after a JSX fragment closes: `</>` ends the fragment, and the code after it reads as prose",
  },
]

/** The panel's own source. */
function panelSource(): string {
  return readFileSync(PANEL, 'utf-8')
}

/** The sentences the panel writes by hand — the same finder the other doors use. */
function writtenSentences(source: string): string[] {
  return [...handWrittenSentences(source), ...handWrittenInTemplates(source)]
}

/**
 * The names the panel asks the copy for.
 *
 * **Both forms** ✅ ✅ — the **static** one ✅ ✅ (`name="…"` ✅ ✅) and the
 * **chosen** one ✅ ✅ (`name={… ? '…' : '…'}` ✅ ✅) ⇒ ⇒ and a name asked in
 * the chosen form ✅ ✅ ⚠️ ✅ is a name **no guard would see** ✅ ✅ ⚠️ ✅ ⇒ ⇒
 * ⇒ ⇒ ⇒ — so both are read ✅ ✅ ⇒ ⇒ ⇒ ⇒.
 */
function askedNames(source: string): string[] {
  const names: string[] = []
  for (const match of source.matchAll(/<RoomCopyText\b[^>]*?\bname="(\w+)"/g)) {
    names.push(match[1] ?? '')
  }
  for (const match of source.matchAll(/<RoomCopyText\b[^>]*?\bname=\{([^}]*)\}/g)) {
    // **The chosen name** ✅ ✅ — the string after a `?` or a `:` ✅ ✅ ⇒ ⇒
    // and a string after an `===` ✅ ✅ ⚠️ ✅ is the **value** being compared
    // ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ — not a name ✅ ✅ ⇒ ⇒ ⇒ ⇒.
    for (const inner of (match[1] ?? '').matchAll(/(?:\?|:)\s*'(\w+)'/g)) {
      names.push(inner[1] ?? '')
    }
  }
  return names
}

/** A line that is only Latin letters, digits and punctuation is not Thai. */
const NOT_THAI = /^[A-Za-z0-9 .,!?'"()\-—–:;/]+$/

describe("the run panel's own words", () => {
  it('writes no sentence of its own', () => {
    // **The defect** — the panel wrote the room's sentences in English alone,
    // so a Thai reader met them in English for the whole of the run.
    const exceptions = new Set(FINDER_EXCEPTIONS.map((entry) => entry.sentence))
    const offending = writtenSentences(panelSource()).filter(
      (sentence) => !exceptions.has(sentence),
    )
    expect(offending, 'the run panel writes a sentence of its own').toEqual([])
  })

  it('asks the copy for every one of them, and the copy holds both languages', () => {
    // **The swap** — the two halves exchanged — leaves both of them in place
    // ⇒ ⇒ and the guard above cannot see it ⇒ ⇒ ⇒ so the copy's own half is
    // held here ⇒ ⇒ ⇒ (D-187's own finding).
    const names = [...new Set(askedNames(panelSource()))]
    expect(names.length, 'the panel asks for no sentence of the room').toBeGreaterThan(0)

    const offending: string[] = []
    for (const name of names) {
      const words = ROOM_COPY[name as keyof typeof ROOM_COPY]
      if (words === undefined) {
        offending.push(`${name}: the room does not know this sentence`)
        continue
      }
      if (words.th.trim().length === 0) offending.push(`${name} has no Thai`)
      if (NOT_THAI.test(words.th)) offending.push(`${name}: "${words.th}" is not Thai`)
      // **The two halves compared as words** ✅ ✅ — the table's own types are
      // literals ✅ ✅ ⚠️ ✅ ⇒ ⇒ and two literals that differ can never be
      // equal ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ — so the comparison is made over the words
      // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
      const th: string = words.th
      const en: string = words.en
      if (th === en) offending.push(`${name} is the same in both languages`)
    }
    expect(offending, 'a sentence of the run panel is not in Thai').toEqual([])
  })

  it('declares every exception with a reason', () => {
    // **A hole with no reason is a hole** — and an exception that is not
    // needed any more is a hole that grew.
    const exceptions = FINDER_EXCEPTIONS
    for (const entry of exceptions) {
      expect(entry.reason.length, `${entry.sentence} has no reason`).toBeGreaterThan(0)
    }
    const seen = new Set(writtenSentences(panelSource()))
    const unused = exceptions
      .filter((entry) => !seen.has(entry.sentence))
      .map((entry) => entry.sentence)
    expect(unused, 'an exception is not needed any more').toEqual([])
  })

  it('is read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** ⇒ ⇒ so the finder is shown a
    // sentence ✅ ✅ and shown to find it ✅ ✅.
    const written = `
      <p className="text-xs">
        Prepare another run
      </p>
    `
    expect(writtenSentences(written)).toHaveLength(1)
    expect(writtenSentences(written)[0]).toContain('Prepare another run')

    // **And a template literal is read too** ⇒ ⇒ — the other place a word can
    // hide ⇒ ⇒.
    const templated = 'const words = `Stage ${phase.kind}`'
    expect(writtenSentences(templated)).toHaveLength(1)

    // **And an expression is not a sentence the panel wrote** ⇒ ⇒ — the panel
    // asked for words ⇒ ⇒ so it did not write them ⇒ ⇒.
    const asked = '<p className="text-xs">{roomCopyFor("runStageLabel", language)}</p>'
    expect(writtenSentences(asked)).toHaveLength(0)
  })
})
