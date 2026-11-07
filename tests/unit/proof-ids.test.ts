import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * A mutation id must mean one thing.
 *
 * ## What went wrong
 *
 * The room's proof (`tools/proofs/m8-mutation-proof.py`) and the roguelike's
 * (`tools/proofs/m9-mutation-proof.py`) were written side by side, and **fifty
 * three ids named a mutation in both**. "M1014" was the 404's rulebook in one
 * file and the app catalogue's family in the other, and `docs/PROGRESS.md`
 * cited both — so a reader who followed a citation arrived at a guard that
 * had never been broken, and a reader who checked the log found the same id
 * meaning two different things on the same page.
 *
 * The M8 proof's docstring claimed its newest range was "a range no other
 * proof uses", and `CLAUDE.md` repeated the claim. **Both were false**, and a
 * claim that is false is worse than no claim: it tells the next person that
 * the question is settled.
 *
 * ## The rule
 *
 * **An id may be named by one mutation, in one proof.** The one exception is
 * the band the arena's own proofs have shared since M4 — `M01`–`M47`, across
 * `m3-t4`, `m4` and `m5` — and the exception is *bounded*: it may not grow,
 * and a fourth script that touches the band is refused as surely as a script
 * that reaches outside it.
 *
 * ## Why this is a test and not a note
 *
 * Rule 9: *a check that cannot fail is not a check.* The two rules below are
 * proved against the real thing by `tools/proofs/m8-mutation-proof.py`
 * (M1150–M1152), which breaks this file's own subject — the ids in the proof
 * scripts — and shows the test going red.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const PROOFS = join(ROOT, 'tools', 'proofs')

/**
 * The id in a mutation tuple: `("M801", "src/…", "tests/…", …`.
 *
 * **The same shape every proof script uses**, so the list is read out of the
 * scripts themselves rather than written down here — a list written down would
 * keep passing after a proof had been given a different set of mutations, and
 * would then be testing a copy rather than the thing.
 *
 * **The id must be at the start of a line.** A mutation quotes the code it
 * breaks, and a quoted id is *not* a second mutation that happens to share a
 * name — it is the same one, written down again. One of this file's own
 * mutations quotes an id to break it, and a loose match would count the quote
 * as a collision and send the reader after a mutation that was never run.
 */
const ID = /^[ \t]*(?:\(|mutation\()?"([A-Z]\d+)"\s*,/gm

/**
 * The scripts that may share an id with each other, and the band they may
 * share it in.
 *
 * **The band is the arena's own history.** `m3-t4`, `m4` and `m5` were written
 * in the same months and all three numbered from `M01`; renumbering them
 * would rewrite a ledger of proved results to no end. They are left alone, and
 * the exception is bounded so that nothing else can join them.
 *
 * **The band is `M`-prefixed.** The extension's proofs number from `E`, and
 * `E001` is not `M01`: a band that counted the number alone would swallow
 * the extension's first six ids.
 */
const GRANDFATHERED = ['m3-t4-mutation-proof.py', 'm4-mutation-proof.py', 'm5-mutation-proof.py']
const BAND = { from: 1, to: 47 }

/** The number in an id: `M1014` is 1014. */
function numberOf(id: string): number {
  return Number.parseInt(id.slice(1), 10)
}

/** Is this id inside the band the three old proofs share? */
function inBand(id: string): boolean {
  return id.startsWith('M') && numberOf(id) >= BAND.from && numberOf(id) <= BAND.to
}

/** The scripts in the folder that carry mutations. */
function proofScripts(): string[] {
  return readdirSync(PROOFS)
    .filter((name) => name.endsWith('-mutation-proof.py'))
    .sort()
}

/** The ids a script names, in the order it names them. */
function idsOf(name: string): string[] {
  const source = readFileSync(join(PROOFS, name), 'utf-8')
  return [...source.matchAll(ID)].map((match) => match[1] ?? '')
}

/**
 * The ids more than one script names.
 *
 * **A map, not a list**: the question is never "is this id shared" but "which
 * proofs share it", because that is what a reader of a citation needs.
 */
function sharedIds(scripts: string[]): Map<string, string[]> {
  const owners = new Map<string, Set<string>>()
  for (const script of scripts) {
    for (const id of idsOf(script)) {
      const seen = owners.get(id) ?? new Set<string>()
      seen.add(script)
      owners.set(id, seen)
    }
  }
  const shared = new Map<string, string[]>()
  for (const [id, scripts_] of owners) {
    if (scripts_.size > 1) shared.set(id, [...scripts_].sort())
  }
  return shared
}

/**
 * The ids that may be shared, and the reason each one may not.
 *
 * **Empty is the answer that means the rule holds.** A shared id is allowed
 * only when it is inside the band *and* every script that names it is one of
 * the three that have always shared it — so a new script that reaches into
 * the band is refused as surely as one that reaches outside it.
 */
function forbidden(ids: Map<string, string[]>): Array<{ id: string; scripts: string[]; reason: string }> {
  const found: Array<{ id: string; scripts: string[]; reason: string }> = []
  for (const [id, scripts] of ids) {
    const banded = inBand(id)
    const outside = scripts.filter((script) => !GRANDFATHERED.includes(script))
    if (banded && outside.length === 0) continue
    const reason = banded
      ? `${id} is in the shared band ${BAND.from}–${BAND.to}, but ${outside.join(', ')} is not one of the three proofs that have always shared it`
      : `${id} is outside the shared band ${BAND.from}–${BAND.to}, and ${scripts.join(', ')} both name it`
    found.push({ id, scripts, reason })
  }
  return found
}

describe('the rule the ids have to keep', () => {
  it('lets the band be shared by the three proofs that have always shared it', () => {
    const ids = new Map([['M01', ['m3-t4-mutation-proof.py', 'm4-mutation-proof.py']]])
    expect(forbidden(ids)).toEqual([])
  })

  it('refuses a fourth script that reaches into the band', () => {
    const ids = new Map([['M01', ['m3-t4-mutation-proof.py', 'm4-mutation-proof.py', 'm8-mutation-proof.py']]])
    const found = forbidden(ids)
    expect(found).toHaveLength(1)
    expect(found[0]?.id).toBe('M01')
    expect(found[0]?.reason).toContain('m8-mutation-proof.py')
  })

  it('refuses two modern proofs that share an id outside the band', () => {
    const ids = new Map([['M1014', ['m8-mutation-proof.py', 'm9-mutation-proof.py']]])
    const found = forbidden(ids)
    expect(found).toHaveLength(1)
    expect(found[0]?.id).toBe('M1014')
    expect(found[0]?.reason).toContain('outside the shared band')
  })
})

describe('the ids in the proofs that are here', () => {
  const scripts = proofScripts()

  it('names a mutation once and once only, inside one proof', () => {
    for (const script of scripts) {
      const ids = idsOf(script)
      const seen = new Set<string>()
      const twice: string[] = []
      for (const id of ids) {
        if (seen.has(id)) twice.push(id)
        seen.add(id)
      }
      expect(twice, `${script} names ${twice.join(', ')} more than once`).toEqual([])
    }
  })

  it('names a mutation in one proof only, apart from the band the three old ones share', () => {
    const found = forbidden(sharedIds(scripts))
    expect(
      found.map((row) => row.reason),
      'an id that two proofs share says nothing about which proof it came from',
    ).toEqual([])
  })

  it('keeps the exception to the three old proofs, and no more', () => {
    // **The exception is bounded from both ends.** It may not grow into a
    // band that another script may join, and it may not be the reason a
    // shared id is allowed anywhere else.
    for (const script of scripts) {
      if (GRANDFATHERED.includes(script)) continue
      for (const id of idsOf(script)) {
        expect(inBand(id), `${script} names ${id}, which is inside the shared band`).toBe(false)
      }
    }
  })
})

/**
 * The citation half of the rule: **a citation must reach a guard.**
 *
 * The guard above holds that an id names one mutation, in one proof. This one
 * holds the other end of the same sentence — a **citation** written in the
 * application's own code must name an id that **some proof actually has**. An
 * id that exists nowhere reaches no guard at all: the reader follows it and
 * arrives at nothing, which is the same failure as an id that means two things.
 *
 * **It was found, not imagined.** `tests/unit/demo-store.test.ts` said the
 * proof broke its assertions at "M940–M949". That range belonged to the
 * roguelike's proof once this milestone's ids moved, so the citation pointed
 * at another proof's guards — and the file's own assertions are broken by
 * **M1123** and **M1124** and by nothing else.
 *
 * **The scope is the application's own code** — `src`, `tests`, `e2e` and
 * `demo` — because that is where a citation misleads a reader of the code. The
 * **documents** are outside it on purpose: the entry that records this
 * renumbering quotes the **old** ids on purpose, and a guard that refused
 * those would refuse the record of its own repair.
 */

/** The roots the guard reads: the application's own code. */
const CODE_ROOTS = ['src', 'tests', 'e2e', 'demo']

/** The files in those roots that are code. */
const CODE_SUFFIXES = ['.ts', '.tsx', '.mjs', '.js']

/**
 * The id in a citation: *"the proof breaks this at M1014"*.
 *
 * **The letter matters.** `E001` is the extension's first id and `M01` is the
 * arena's; a pattern that counted the number alone would read one as the
 * other, and would then send the reader after a guard that is not there.
 */
const CITATION = /\b([ME]\d{2,4})\b/g

/** Every id the proofs have. */
function knownIds(): Set<string> {
  const known = new Set<string>()
  for (const script of proofScripts()) {
    for (const id of idsOf(script)) known.add(id)
  }
  return known
}

/** The citations in a text. */
function citedIds(text: string): string[] {
  return [...text.matchAll(CITATION)].map((match) => match[1] ?? '')
}

/** The citations in a set of files, by id. */
function citationsByFile(files: Map<string, string>): Map<string, string[]> {
  const cited = new Map<string, string[]>()
  for (const [file, text] of files) {
    for (const id of citedIds(text)) {
      const where = cited.get(id) ?? []
      where.push(file)
      cited.set(id, where)
    }
  }
  return cited
}

/**
 * The citations that reach no guard.
 *
 * **Pure**: the citations in, the rows out. The name of every file that made
 * the citation is kept, because a reader who finds one has to know **whose**
 * it is — a citation in somebody else's in-flight file is a different thing
 * from one in ours.
 */
function dangling(cited: Map<string, string[]>, known: Set<string>): Array<{ id: string; files: string[] }> {
  const rows: Array<{ id: string; files: string[] }> = []
  for (const [id, files] of cited) {
    if (!known.has(id)) rows.push({ id, files: [...files].sort() })
  }
  return rows.sort((a, b) => a.id.localeCompare(b.id))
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

/** The code the guard reads: the application's own code. */
function codeFiles(): Map<string, string> {
  const files = new Map<string, string>()
  for (const root of CODE_ROOTS) {
    const base = join(ROOT, root)
    if (existsSync(base)) codeFilesIn(base, files)
  }
  // **The guard does not read itself.** Its own fixtures are citations of ids
  // that exist nowhere — that is what a fixture *is* — so a scan that counted
  // them would always find one and always be right for the wrong reason.
  files.delete(relative(ROOT, fileURLToPath(import.meta.url)))
  return files
}

describe('a citation must reach a guard', () => {
  it('finds a citation that no proof names', () => {
    // **A known set of its own**, so the fixture cannot be broken by a proof
    // that grows later: the id is dangling because this set does not have it,
    // not because the tree happens not to.
    const known = new Set(['M1014'])
    const cited = citationsByFile(new Map([['tests/unit/demo-store.test.ts', 'the proof breaks this at M777.']]))
    expect(dangling(cited, known)).toEqual([{ id: 'M777', files: ['tests/unit/demo-store.test.ts'] }])
  })

  it('does not report a citation that reaches a guard', () => {
    const known = new Set(['M1014'])
    const cited = citationsByFile(new Map([['tests/unit/demo-store.test.ts', 'the proof breaks this at M1014.']]))
    expect(dangling(cited, known)).toEqual([])
  })

  it('finds no dangling citation in the application’s own code', () => {
    const found = dangling(citationsByFile(codeFiles()), knownIds())
    expect(
      found.map((row) => `${row.id} in ${row.files.join(', ')}`),
      'a citation of an id no proof names reaches no guard at all',
    ).toEqual([])
  })
})
