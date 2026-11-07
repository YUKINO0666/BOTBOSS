/**
 * What the room's 404 says — and why the wording lives here and not in the page
 * (M8, D-090).
 *
 * ## One page, four questions, one answer
 *
 * The room's "nothing here" page answers four kinds of question:
 *
 * - a **path** that was never there — a mistyped link;
 * - a **mission** id that is not in the catalogue;
 * - a **hunt** that is not the reader's — or that does not exist at all;
 * - a **run** that is not the reader's.
 *
 * All four land on the same page, and the page **cannot tell them apart**:
 * `notFound()` and the proxy's rewrite (`src/proxy.ts`) both render it. That
 * is the design and not a limitation — a *different* answer for a hunt would
 * tell a stranger that the hunt exists, and the answer would carry the very
 * information the 404 exists to withhold.
 *
 * ## What was wrong, and how it was found
 *
 * The page used to say *"No mission is registered under that id"* — a claim
 * that is **true for one** of the four questions above and **false for the
 * other three**. It was found **by hand**, in the room's rehearsal
 * (`tools/room-rehearsal.mjs`): a person asked for another person's hunt and
 * was told that no mission was registered under that id. The **status** was
 * right — 404, "not found", as the PM asked — and the **words** were wrong.
 *
 * ## Why the wording lives here and not in the page
 *
 * The same reason as the door's honest answer for a forgotten password
 * (`src/domain/people/forgotten-password.ts`): a sentence buried in a JSX file
 * **cannot be proved**. A unit test can fail when this wording changes or
 * disappears — and a sentence that cannot fail is not a check (rule 9).
 *
 * The words are also **data** here, and the room's rule about them is a
 * judgement (`notFoundProblems`) rather than a reader's memory: the page may
 * only show copy that the judgement finds no fault with.
 */

/**
 * The kinds of question the room's one 404 answers.
 *
 * All four are served by **the same words** — see the note above.
 */
export type NotFoundSubject = 'path' | 'mission' | 'hunt' | 'run'

/** What the 404 says. */
export type NotFoundCopy = {
  /** The heading. */
  readonly title: string
  /** The English body. */
  readonly english: string
  /** The same thing in Thai — the page shows both, and one alone would leave
   * half the room's readers without an answer. */
  readonly thai: string
}

/**
 * A phrase the 404 must not say, and why.
 *
 * **`misleadingFor` is the load-bearing part.** A phrase that would lead the
 * reader to the wrong conclusion for **none** of the four subjects is a rule
 * that cannot fail — and a rule that cannot fail is not a rule (rule 9). The
 * test holds every rule to that, and holds the rulebook to covering **all
 * four** subjects.
 */
export type NotFoundRule = {
  /** The phrase, as it would appear in the copy. */
  readonly phrase: string
  /** Why it must not be there. */
  readonly why: string
  /** The subjects for which this phrase would send the reader to the wrong
   * conclusion — whether because it names a kind the id is not, or because it
   * says whose the thing was. */
  readonly misleadingFor: readonly NotFoundSubject[]
}

/** A phrase the 404 must say, and why. */
export type NotFoundRequirement = {
  /** The phrase, as it appears in the copy. */
  readonly phrase: string
  /** Why it must be there. */
  readonly why: string
}

/**
 * The room's one answer.
 *
 * **True for all four subjects.** It says there is nothing to show here — not
 * that the thing does not exist, and not whose it was — so it cannot be
 * false for a hunt, a run, a path or a mission, and it cannot tell a stranger
 * that anything is there.
 */
export const NOT_FOUND_COPY: NotFoundCopy = {
  title: 'That page is not here',
  english:
    'There is nothing to show for that id here. The missions are a fixed set, and the rest of the arena is made as you play — ' +
    'so this is a mistyped link, or a link to something that is not here, not a temporary outage.',
  thai:
    'ไม่มีสิ่งใดให้แสดงสำหรับ id นี้ — ภารกิจเป็นชุดคงที่ ส่วนที่เหลือของสนามถูกสร้างขึ้นตามการเล่น ' +
    'จึงเป็นการพิมพ์ผิด หรือลิงก์ที่ชี้ไปยังสิ่งที่ไม่อยู่ที่นี่ — ไม่ใช่ระบบล่มชั่วคราว',
}

/**
 * The phrases the 404 must not say.
 *
 * Each one is a way the answer could send the reader to the **wrong
 * conclusion** — either by naming a kind the id might not be (the first four)
 * or by saying **whose** the thing was (the last four, which are wrong for
 * every subject: nothing on a 404 belongs to anybody, and saying otherwise
 * would tell a stranger that it exists).
 */
export const NOT_FOUND_RULES: readonly NotFoundRule[] = [
  {
    phrase: 'no mission is registered under that id',
    why:
      'This is the sentence the page used to say. It holds for a mission id and sends the reader to the wrong conclusion for a path, a hunt and a run — ' +
      'and the hunt is the case the room must not get wrong, because a stranger asks for one.',
    misleadingFor: ['path', 'hunt', 'run'],
  },
  {
    phrase: 'ไม่พบภารกิจที่มี id นี้',
    why: 'The Thai of the sentence above — the same defect in the other language the room reads.',
    misleadingFor: ['path', 'hunt', 'run'],
  },
  {
    phrase: 'a mission that no longer ships',
    why:
      'It names the kind the id might not be, and it claims a change to the catalogue that the reader cannot see.',
    misleadingFor: ['path', 'hunt', 'run'],
  },
  {
    phrase: 'ภารกิจที่ถูกนำออกไปแล้ว',
    why: 'The Thai of the phrase above.',
    misleadingFor: ['path', 'hunt', 'run'],
  },
  {
    phrase: 'yours',
    why:
      'A 404 that says whose the thing was tells a stranger that it exists — the answer would carry the information it exists to withhold. ' +
      'It is wrong for every subject: nothing on a 404 belongs to anybody.',
    misleadingFor: ['path', 'mission', 'hunt', 'run'],
  },
  {
    phrase: 'someone else',
    why: 'The same leak from the other side: it says the thing belongs to a person, which is a claim about ownership the 404 must not make.',
    misleadingFor: ['path', 'mission', 'hunt', 'run'],
  },
  {
    phrase: 'ของคุณ',
    why: 'The Thai of "yours" — and the room has a Thai-reading half.',
    misleadingFor: ['path', 'mission', 'hunt', 'run'],
  },
  {
    phrase: 'ของคนอื่น',
    why: 'The Thai of "someone else’s" — a claim about whose the thing was.',
    misleadingFor: ['path', 'mission', 'hunt', 'run'],
  },
]

/** The phrases the 404 must say. */
export const NOT_FOUND_REQUIREMENTS: readonly NotFoundRequirement[] = [
  {
    phrase: 'not a temporary outage',
    why:
      'The reader has to know the arena is not broken — the page said this before, and it is true for every subject.',
  },
  {
    phrase: 'ไม่ใช่ระบบล่มชั่วคราว',
    why: 'The same reassurance in Thai.',
  },
]

/**
 * What is wrong with this copy — an empty list means the copy may be shown.
 *
 * **The judgement is pure and the copy is data**, so the room's rule about
 * the page's words is a thing a test can hold rather than a thing a reader
 * has to remember. Every problem carries the reason, so a page that is
 * refused can say why.
 */
export function notFoundProblems(copy: NotFoundCopy): string[] {
  const problems: string[] = []
  const texts = [copy.title, copy.english, copy.thai].map((text) => text.toLowerCase())

  for (const rule of NOT_FOUND_RULES) {
    const phrase = rule.phrase.toLowerCase()
    if (texts.some((text) => text.includes(phrase))) {
      problems.push(`${rule.why} — it says "${rule.phrase}".`)
    }
  }

  for (const requirement of NOT_FOUND_REQUIREMENTS) {
    const phrase = requirement.phrase.toLowerCase()
    if (!texts.some((text) => text.includes(phrase))) {
      problems.push(`it does not say "${requirement.phrase}" — ${requirement.why}`)
    }
  }

  if (copy.english.trim() === '' || copy.thai.trim() === '') {
    problems.push(
      'one of the two languages is empty — the page shows both, and one alone leaves half the room without an answer',
    )
  }

  return problems
}
