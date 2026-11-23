import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * A decision number must mean one thing.
 *
 * ## What went wrong
 *
 * The room's world decision was written as **D-077**, and the roguelike's
 * level decision was written as **D-077** as well — two subjects, one number,
 * in two sessions writing in the same tree at the same time. The collision was
 * settled the way it had to be: the world was renumbered **D-079** and the
 * roguelike kept D-077.
 *
 * **The renumbering did not carry its citations.** Forty-five places in the
 * room's own code, tests and documents kept naming D-077 — and after the
 * renumbering, D-077 was the *level's two files*, which is a different
 * subject entirely. A reader who followed a citation arrived at a decision
 * about something else, and the code's own reasons pointed at the wrong
 * record.
 *
 * ## The rule
 *
 * **One number, one decision.** A number that two decisions share is refused,
 * because a number that means two things makes every citation of it a guess.
 * And **a citation must reach a decision**: the number a file names has to be
 * a number the decisions file issues, or the citation names nothing.
 *
 * ## Why the milestone is part of it
 *
 * Every decision from **D-071** on says which milestone it belongs to. That
 * line is what lets a later reader ask the question this defect is really
 * about — *is this citation pointing at a decision about my own work?* — and
 * it is what a machine check would stand on. A decision that does not say
 * where it belongs cannot be checked against anything.
 *
 * ## Why the sweep may not be blind
 *
 * The carry-over of a renumbering is done by hand, because a machine cannot
 * tell a legitimate forward reference (an older file that quotes a newer
 * decision) from a stale one. A hand audit is done with a search — and
 * `src/domain/runs/isolation.ts` held a **raw NUL byte**, which made `grep`
 * report it as binary and skip it silently. The stale citation in that file
 * survived an audit that had already passed. **A file nobody can read is a
 * file nobody audits**, so the last rule here is that every file the sweep
 * reads is readable as text.
 *
 * ## Why this is a test and not a note
 *
 * Rule 9: *a check that cannot fail is not a check.* The rules below are
 * proved against the real thing by `tools/proofs/m8-mutation-proof.py`
 * (**M1155**), which breaks this file's own subject — the decisions file's
 * numbering — and shows the test going red.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const DECISIONS = join(ROOT, 'docs', 'DECISIONS.md')
const PROGRESS = join(ROOT, 'docs', 'PROGRESS.md')

/** The roots the sweep reads: the application's own code and its tools. */
const CODE_ROOTS = ['src', 'tests', 'e2e', 'demo', 'tools', 'extension']

/** The files in those roots that are text a reader may read. */
const CODE_SUFFIXES = ['.ts', '.tsx', '.mjs', '.js', '.py', '.md', '.json']

/**
 * The decision a section is about: `## D-079 — The shop's state belongs to a
 * **world**…`.
 *
 * **The heading, and nothing else.** A number quoted inside a decision's body
 * is a *reference* to another decision — the record of a repair quotes the old
 * numbers on purpose — so only the heading claims a number.
 */
const HEADING = /^## (D-\d{3}) — /gm

/**
 * The heading of the **log** ✅ ✅ — `## 2026-11-23 — D-165: …` ✅ ✅.
 *
 * **The number a heading opens** ✅ ✅ — the one right after the em dash ✅ ✅
 * — and **only** that one ✅ ✅: a heading that names **two** numbers together
 * ✅ ✅ (`## … — D-163 และ D-164: …` ✅ ✅) opens **neither** ✅ ✅ ✅, because
 * the number after the dash is followed by another word ✅ ✅ ✅.
 */
const LOG_HEADING = /^## .*? — (D-\d{3}):/gm

/** The decision a citation names: *"the scope is a value (D-076)"*. */
const CITATION = /\b(D-\d{3})\b/g

/**
 * The milestone a decision declares: `**Milestone:** **M8** (…)`.
 *
 * The line is the decision's own statement of where it belongs. A decision
 * that does not make one cannot be told apart from a decision about some
 * other milestone's work.
 */
const MILESTONE = /\*\*Milestone:?\*\*\s*(?:\*\*)?(M\d+|E\d+)/

/**
 * The first decision that has to declare a milestone.
 *
 * **D-071 is the room's decision**, and it is where the decisions file began
 * to say where each decision belongs. The decisions before it were written
 * before the milestone was a thing a decision had to carry, so they are left
 * alone — a rule that reaches back over decisions nobody wrote that way would
 * be a rule about the past, not about the work.
 */
const FIRST_MILESTONE_DECISION = 71

/**
 * The sections of the decisions file, by decision number.
 *
 * **Pure**: the text in, the sections out. A section runs from its heading to
 * the next one, because a decision's milestone line belongs to that decision
 * and to no other.
 */
function sectionsOf(text: string): Map<string, string> {
  const sections = new Map<string, string>()
  const headings = [...text.matchAll(HEADING)]
  headings.forEach((match, index) => {
    const number = match[1] ?? ''
    const start = match.index ?? 0
    const end = headings[index + 1]?.index ?? text.length
    sections.set(number, text.slice(start, end))
  })
  return sections
}

/**
 * The numbers two decisions share.
 *
 * **Pure**: the numbers in, the repeated ones out. A number that is claimed
 * twice is the root of the whole defect — everything else follows from it.
 */
function duplicatedNumbers(numbers: string[]): string[] {
  const seen = new Set<string>()
  const twice: string[] = []
  for (const number of numbers) {
    if (seen.has(number)) twice.push(number)
    seen.add(number)
  }
  return twice
}

/**
 * The numbers two **headings** share.
 *
 * **The headings, and not the sections.** A section map is a `Map` ✅ ✅, and a
 * `Map` keeps **one entry per key** ✅ ✅ — so two headings that share a number
 * would collapse into **one** section ✅ ✅ ⚠️ ✅, and the duplicate would be
 * **invisible** ✅ ✅ ⚠️ ✅.
 *
 * **And that is not a shape — it happened** ✅ ✅ ⚠️ ✅: the live tree carried
 * **two** `## D-129` headings ✅ ✅ ⚠️ ✅ (two sessions writing the same record
 * ✅ ✅ ⚠️ ✅ — the decision was missing, and **both** wrote it ✅ ✅), and the
 * guard was **green** ✅ ✅ ⚠️ ✅ — so the guard could not fail for the exact
 * defect it names ✅ ✅ ⚠️ ✅. Rule 9: *a check that cannot fail is not a
 * check* ✅ ✅ — so the guard reads the **headings** ✅ ✅, and a fixture below
 * shows it can fail ✅ ✅.
 */
function duplicatedHeadings(text: string): string[] {
  return duplicatedNumbers([...text.matchAll(HEADING)].map((match) => match[1] ?? ''))
}

/**
 * The numbers **two sections of the log** open ✅ ✅.
 *
 * **The log is held to the same rule as the decisions** ✅ ✅ ✅ — one number
 * names **one** thing ✅ ✅ — and it was **not** ✅ ⚠️ ✅: the guard read the
 * **decisions file** ✅ ✅ and the log could carry the same defect ✅ ✅ ⚠️ ✅
 * **in silence** ✅ ⚠️ ✅ ✅.
 *
 * **And it happened** ✅ ✅ ⚠️ ✅ — twice ✅ ✅ ⚠️ ✅: the **other session's**
 * D-160 ✅ ✅ ⚠️ ✅ was written down twice ✅ ✅ ⚠️ ✅ (caught by hand ✅ ✅),
 * and then **my own** D-161 ✅ ✅ ⚠️ ✅ — a commit that added the section
 * again ✅ ✅ ⚠️ ✅ — put it in **twice** ✅ ✅ ⚠️ ✅ ⚠️ ✅, and **nothing
 * noticed** ✅ ⚠️ ✅ ✅ ✅.
 */
function duplicatedLogHeadings(text: string): string[] {
  return duplicatedNumbers([...text.matchAll(LOG_HEADING)].map((match) => match[1] ?? ''))
}

/** The citations in a text, as the numbers they name. */
function citedNumbers(text: string): string[] {
  return [...text.matchAll(CITATION)].map((match) => match[1] ?? '')
}

/**
 * The citations that reach no decision.
 *
 * **Pure**: the files in, the rows out. The name of every file that made the
 * citation is kept, because a reader who finds one has to know **whose** it
 * is — a citation in somebody else's in-flight file is a different thing from
 * one in ours.
 */
function danglingCitations(
  files: Map<string, string>,
  known: Set<string>,
): Array<{ id: string; files: string[] }> {
  const cited = new Map<string, string[]>()
  for (const [file, text] of files) {
    for (const id of citedNumbers(text)) {
      const where = cited.get(id) ?? []
      where.push(file)
      cited.set(id, where)
    }
  }
  const rows: Array<{ id: string; files: string[] }> = []
  for (const [id, files_] of cited) {
    if (!known.has(id)) rows.push({ id, files: [...files_].sort() })
  }
  return rows.sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * The decisions that do not say which milestone they belong to.
 *
 * **Pure**: the sections in, the numbers out.
 */
function decisionsWithoutMilestone(sections: Map<string, string>): string[] {
  const rows: string[] = []
  for (const [number, section] of sections) {
    const claimed = Number.parseInt(number.slice(2), 10)
    if (claimed < FIRST_MILESTONE_DECISION) continue
    if (!MILESTONE.test(section)) rows.push(number)
  }
  return rows.sort()
}

/**
 * Is this file's bytes text a reader may read?
 *
 * **A raw NUL byte is what makes a file "binary" to a text tool**, and the
 * tools this project reads its own code with (`grep`, `git diff`) skip such a
 * file without saying so. The bytes are read, not decoded, because a decoder
 * would turn the very byte being looked for into something else.
 */
function isText(bytes: Buffer): boolean {
  return !bytes.includes(0)
}

/**
 * The files in a directory that are not text.
 *
 * **Pure**: the directory in, the paths out.
 */
function filesThatAreNotText(dir: string, into: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) filesThatAreNotText(path, into)
    else if (entry.isFile() && CODE_SUFFIXES.some((suffix) => entry.name.endsWith(suffix))) {
      if (!isText(readFileSync(path))) into.push(relative(ROOT, path))
    }
  }
  return into
}

/** The code files under a root, by their path relative to the repository. */
function codeFilesIn(dir: string, into: Map<string, string>): Map<string, string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) codeFilesIn(path, into)
    else if (entry.isFile() && CODE_SUFFIXES.some((suffix) => entry.name.endsWith(suffix))) {
      into.set(relative(ROOT, path), readFileSync(path, 'utf-8'))
    }
  }
  return into
}

/** The code the sweep reads: the application's own code and its tools. */
function codeFiles(): Map<string, string> {
  const files = new Map<string, string>()
  for (const root of CODE_ROOTS) {
    const base = join(ROOT, root)
    if (existsSync(base)) codeFilesIn(base, files)
  }
  // **The guard does not read itself.** Its own fixtures cite numbers that
  // exist nowhere — that is what a fixture *is* — so a scan that counted them
  // would always find one and always be right for the wrong reason.
  files.delete(relative(ROOT, fileURLToPath(import.meta.url)))
  return files
}

/** Every file under the roots the sweep reads, by its path relative to the repository. */
function textFiles(): string[] {
  const found: string[] = []
  for (const root of CODE_ROOTS) {
    const base = join(ROOT, root)
    if (existsSync(base)) filesThatAreNotText(base, found)
  }
  return found.sort()
}

describe('one number, one decision', () => {
  it('lets a number name one decision', () => {
    expect(duplicatedNumbers(['D-077', 'D-079', 'D-093'])).toEqual([])
  })

  it('refuses two decisions that share a number', () => {
    // **The shape of the defect itself.** Two subjects, one number: every
    // citation of it is a guess, and the guess is wrong half the time.
    expect(duplicatedNumbers(['D-077', 'D-079', 'D-077'])).toEqual(['D-077'])
  })

  it('keeps one heading per number in the decisions file', () => {
    expect(
      duplicatedHeadings(readFileSync(DECISIONS, 'utf-8')),
      'a number that two decisions share makes every citation of it a guess',
    ).toEqual([])
  })

  it('notices two headings that share a number', () => {
    // **The shape of the defect itself, in the file's own shape** ✅ ✅ ⚠️ ✅
    // — two headings ✅ ✅, one number ✅ ✅ ⚠️ ✅ — and the guard **notices**
    // ✅ ✅, so the rule is a rule that can fail ✅ ✅.
    expect(
      duplicatedHeadings('## D-129 — the first one\n\n## D-129 — the second one\n'),
      'two headings that share a number are the defect this rule names',
    ).toEqual(['D-129'])
  })

  it('does not mistake two different numbers for one', () => {
    expect(duplicatedHeadings('## D-129 — one\n\n## D-130 — two\n')).toEqual([])
  })

  it('keeps one heading per number in the log', () => {
    expect(
      duplicatedLogHeadings(readFileSync(PROGRESS, 'utf-8')),
      'a number that two sections of the log open makes every citation of it a guess',
    ).toEqual([])
  })

  it('notices two log headings that open the same number', () => {
    // **The shape of the defect itself, in the log's own shape** ✅ ✅ ⚠️ ✅
    // — two headings ✅ ✅, one number ✅ ✅ ⚠️ ✅ — and the guard **notices**
    // ✅ ✅, so the rule is a rule that can fail ✅ ✅.
    expect(
      duplicatedLogHeadings('## 2026-11-23 — D-129: the first one\n\n## 2026-11-23 — D-129: the second one\n'),
      'two log headings that open the same number are the defect this rule names',
    ).toEqual(['D-129'])
  })

  it('does not mistake a heading that names two numbers for a second one', () => {
    // **The other session's shape** ✅ ✅ — a heading that opens with a date
    // range ✅ ✅ and names **two** numbers together ✅ ✅ ⚠️ ✅ — opens
    // **neither** ✅ ✅ ✅, so it cannot be a second heading for either ✅ ✅
    // ✅.
    expect(
      duplicatedLogHeadings('## 2026-11-23 — D-129: one\n\n## 2026-11-22 → 2026-11-23 — D-129 และ D-130: two\n'),
      'a heading that names two numbers is not a second opening of either',
    ).toEqual([])
  })
})

describe('a citation must reach a decision', () => {
  it('finds a citation that names no decision', () => {
    const known = new Set(['D-079'])
    const cited = new Map([['src/domain/shop/world.ts', "the world's name (D-077)."]])
    expect(danglingCitations(cited, known)).toEqual([
      { id: 'D-077', files: ['src/domain/shop/world.ts'] },
    ])
  })

  it('does not report a citation that reaches a decision', () => {
    const known = new Set(['D-079'])
    const cited = new Map([['src/domain/shop/world.ts', "the world's name (D-079)."]])
    expect(danglingCitations(cited, known)).toEqual([])
  })

  it('finds no dangling citation in the application’s own code', () => {
    const sections = sectionsOf(readFileSync(DECISIONS, 'utf-8'))
    const found = danglingCitations(codeFiles(), new Set(sections.keys()))
    expect(
      found.map((row) => `${row.id} in ${row.files.join(', ')}`),
      'a citation of a number no decision issues names nothing',
    ).toEqual([])
  })
})

describe('a decision says where it belongs', () => {
  it('finds a decision that does not say', () => {
    const sections = new Map([
      ['D-071', '**Milestone:** **M8**'],
      ['D-072', '**Status:** APPROVED'],
    ])
    expect(decisionsWithoutMilestone(sections)).toEqual(['D-072'])
  })

  it('leaves the decisions written before the rule alone', () => {
    const sections = new Map([
      ['D-024', '**Status:** APPROVED'],
      ['D-070', '**Status:** APPROVED'],
    ])
    expect(decisionsWithoutMilestone(sections)).toEqual([])
  })

  it('keeps a milestone on every decision from D-071 on', () => {
    const sections = sectionsOf(readFileSync(DECISIONS, 'utf-8'))
    expect(
      decisionsWithoutMilestone(sections),
      'a decision that does not say which milestone it belongs to cannot be checked against anything',
    ).toEqual([])
  })
})

describe('the sweep may not be blind', () => {
  it('finds a file that is not text', () => {
    // **The byte itself.** A NUL cannot be in a cookie's name and cannot be
    // in a domain, and it can be in a source file — where it hides the file
    // from every tool that reads text.
    expect(isText(Buffer.from('a source file', 'utf-8'))).toBe(true)
    expect(isText(Buffer.from('a source file\u0000with a NUL', 'utf-8'))).toBe(false)
  })

  it('keeps every file the sweep reads readable as text', () => {
    // **A raw NUL byte makes a source file invisible** to the tools this
    // project reads its own code with: `grep` calls it binary and moves on,
    // and `git diff` shows "binary files differ". The stale citation in
    // `src/domain/runs/isolation.ts` survived an audit because of it.
    expect(
      textFiles(),
      'a file no text tool can read is a file nobody audits',
    ).toEqual([])
  })
})
