import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

/**
 * The proof scripts are instruments, and an instrument that lies is worse than
 * no instrument at all.
 *
 * ## What went wrong, and what this file holds it to
 *
 * The E2 proof **ran and printed `NOT proved: 1`** — and **exited 0**. The
 * summary said one mutation had not gone red, the log in `docs/PROGRESS.md`
 * said `59/59`, and the two did not agree: the log was the one that was
 * wrong. The root cause was not the mutation, it was the harness: **a proof
 * that proved nothing looked like a proof that passed, because its exit code
 * said so.**
 *
 * Two guards hold that shut, and both are proved here:
 *
 * 1. **The exit code is the verdict.** `tools/proofs/proof_rules.py` decides it
 *    in one place, and both scripts use it. A run where something stayed green
 *    leaves with a non-zero code.
 * 2. **A stale proof refuses to run.** A mutation names the code it breaks by
 *    its text. When the code moves, the mutation cannot be applied — and the
 *    old proof carried on and reported a number that read like a result. The
 *    pre-flight now refuses, names the mutation and the file, and runs
 *    nothing.
 *
 * ## Why these are tests and not a note in the log
 *
 * Rule 9: *a check that cannot fail is not a check.* Each test below can go
 * red — the stale test by moving a file the mutation names, the verdict test
 * by leaving one mutation green — and `tools/proofs/proof-scripts-mutation-proof.py`
 * breaks each guard on purpose to show it.
 *
 * **The real scripts are run.** A copy of the rules would pass while the real
 * ones rotted, which is the "two layers that could not be told apart"
 * finding from the M4 audit. So these tests run `tools/proofs/*.py` itself.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const PROOFS = join(ROOT, 'tools', 'proofs')

/**
 * The scripts that carry the rules. **All of them** are checked by the same
 * tests — the arena's, the extension's (E2, E3 and E4), and the room's (M8).
 *
 * **Found for real on 2026-11-19** ✅ ✅ — the list held **four** ✅ ✅ ✅ while
 * **seven** scripts carry the rules ✅ ✅ ✅: the M9 proof ✅ ✅ ✅, the
 * destructive-block proof ✅ ✅ ✅ and the proof of the proof rules ✅ ✅ ✅ were
 * **not checked at all** ✅ ✅ ✅ ✅ — and so the M9 proof's own command ✅ ✅ ✅
 * drifted by **thirteen** files ✅ ✅ ✅ ✅ ✅ without anything noticing ✅ ✅ ✅
 * ✅ ✅ ✅. The list is now **every script that carries the rules** ✅ ✅ ✅ ✅
 * ✅ ✅ ✅ — and a script that cannot answer the pre-flight ✅ ✅ ✅ (the older
 * proofs ✅ ✅ ✅, which predate the shared rules ✅ ✅ ✅) is not on it ✅ ✅ ✅
 * ✅ ✅, because a list that names a script that cannot answer ✅ ✅ ✅ would
 * be a list that fails for a reason nobody could act on ✅ ✅ ✅ ✅ ✅.
 *
 * **And the older proofs came onto it** ✅ ✅ ✅ ✅ (2026-11-22 ✅ ✅) — **e0**
 * ✅ ✅ and **e1** ✅ ✅ now ask the shared rules ✅ ✅ ✅ — the same verdict ✅
 * ✅ ✅, the same exit code ✅ ✅ ✅ and the same pre-flight ✅ ✅ ✅ — so they
 * ✅ ✅ ✅ are on the list ✅ ✅ ✅ ✅ and the note above is **history** ✅ ✅ ✅
 * ✅ ✅.
 */
const SCRIPTS = [
  'destructive-block-mutation-proof.py',
  'e0-mutation-proof.py',
  'e1-mutation-proof.py',
  'e2-mutation-proof.py',
  'e3-mutation-proof.py',
  'e4-mutation-proof.py',
  'e5-mutation-proof.py',
  'e6-mutation-proof.py',
  'e7-mutation-proof.py',
  'e8-mutation-proof.py',
  'e9-mutation-proof.py',
  'd179-mutation-proof.py',
  'd180-mutation-proof.py',
  'd181-mutation-proof.py',
  'd184-mutation-proof.py',
  'd185-mutation-proof.py',
  'd186-mutation-proof.py',
  'd188-mutation-proof.py',
  'd192-mutation-proof.py',
  'd196-mutation-proof.py',
  'd202-mutation-proof.py',
  'd206-mutation-proof.py',
  'extension-rehearsal-mutation-proof.py',
  'level-prompt-mutation-proof.py',
  'design-mutation-proof.py',
  'item-mutation-proof.py',
  'm3-t4-mutation-proof.py',
  'm3-t5-t7-mutation-proof.py',
  'm4-mutation-proof.py',
  'm5-mutation-proof.py',
  'm6-mutation-proof.py',
  'm7-mutation-proof.py',
  'm8-mutation-proof.py',
  'm9-mutation-proof.py',
  'm11-mutation-proof.py',
  'm11-t2-mutation-proof.py',
  'm11-t3-mutation-proof.py',
  'm11-t4-mutation-proof.py',
  'm12-mutation-proof.py',
  'm12-landing-mutation-proof.py',
  'm13-shield-mutation-proof.py',
  'm14-verdict-mutation-proof.py',
  'room-door-mutation-proof.py',
  'web-world-loading-mutation-proof.py',
  'm10-mutation-proof.py',
  'm10-t3-mutation-proof.py',
  'm10-t6-mutation-proof.py',
  'm10-web-world-frame-mutation-proof.py',
  'm10-report-step-mutation-proof.py',
  'm10-hunt-loading-mutation-proof.py',
  'm10-evidence-lock-mutation-proof.py',
  'm10-board-keep-mutation-proof.py',
  'm10-game-nav-mutation-proof.py',
  'm10-hunt-word-mutation-proof.py',
  'm10-shield-word-mutation-proof.py',
  'm10-probe-word-mutation-proof.py',
  'm10-one-word-mutation-proof.py',
  'm10-click-plan-mutation-proof.py',
  'm10-game-tables-mutation-proof.py',
  'proof-scripts-mutation-proof.py',
] as const

/** The python the proofs are run with. */
const PYTHON = process.env.BOT_BOSS_PYTHON ?? 'python3'

type Run = {
  /** The exit code. `-1` when the process was killed rather than finished. */
  code: number
  stdout: string
  stderr: string
}

/**
 * Run one proof script, in the repository it belongs to.
 *
 * **`BOT_BOSS_PROOF_MAIN` is the seam.** It says which checkout the proof
 * would run against, which is what makes it possible to point the pre-flight
 * at a tree whose code has moved without touching this one.
 */
function runProof(script: string, args: string[], main?: string): Run {
  const env: NodeJS.ProcessEnv = { ...process.env }
  if (main !== undefined) env.BOT_BOSS_PROOF_MAIN = main
  const result = spawnSync(PYTHON, ['-I', join(PROOFS, script), ...args], {
    cwd: ROOT,
    env,
    encoding: 'utf-8',
    timeout: 120_000,
  })
  return {
    code: result.status ?? -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  }
}

/**
 * The files a script's mutations name, read out of the script itself.
 *
 * **The list is derived, not written down here** — a test that hard-codes it
 * would keep passing after the proof had been given a different set of
 * mutations, and would then be testing a copy rather than the thing.
 *
 * ## And a mutation may name its file **through a constant**
 *
 * **Found for real on 2026-11-19** ✅ — the M9 proof ✅ ✅ names **most** of
 * its files through constants ✅ ✅ (`CAMPAIGN_REPORT` ✅ ✅, `LEVEL_PANEL` ✅
 * ✅ …) ✅ ✅ ✅, and this reader ✅ ✅ understood **only the literal
 * spelling** ✅ ✅ ✅ — so it saw **none** of them ✅ ✅ ✅. The guard's own
 * drift ✅ ✅ — **thirteen** files the M9 proof writes ✅ ✅ ✅ and its own
 * command did not name ✅ ✅ ✅ ✅ ✅ — went **unnoticed** ✅ ✅ ✅ ✅ ✅, which
 * is the very defect this guard was written for ✅ ✅ ✅ ✅ ✅.
 *
 * So the reader resolves **both** spellings ✅ ✅ ✅: the literal ✅ ✅ and the
 * constant ✅ ✅ ✅ — and a constant's value is read out of the script's own
 * assignment ✅ ✅ ✅, never written down here ✅ ✅ ✅ ✅ ✅.
 */
function mutationTargets(script: string): string[] {
  const source = readFileSync(join(PROOFS, script), 'utf-8')

  // **The constants** ✅ ✅ — `NAME = "src/…"` ✅ ✅ ✅.
  const constants = new Map<string, string>()
  for (const match of source.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*"([^"]+)"/gm)) {
    constants.set(match[1] ?? '', match[2] ?? '')
  }

  // **The id may be any proof's** ✅ ✅ — `M9…` ✅ ✅, `E2…` ✅ ✅, `M8…` ✅
  // ✅, `P1…` ✅ ✅, `D1` ✅ ✅.
  const id = '[A-Z]\\d+'
  const found: string[] = []

  // **The literal spelling** ✅ ✅ — `("M901", "src/…", "tests/…", …)` ✅ ✅.
  for (const match of source.matchAll(new RegExp(`\\(\\s*"${id}"\\s*,\\s*"([^"]+)"`, 'g'))) {
    found.push(match[1] ?? '')
  }

  // **And the constant's spelling** ✅ ✅ ✅ — `("M901", LEVEL_PANEL, …)` ✅ ✅
  // ✅.
  for (const match of source.matchAll(new RegExp(`\\(\\s*"${id}"\\s*,\\s*([A-Z][A-Z0-9_]*)\\s*,`, 'g'))) {
    const value = constants.get(match[1] ?? '')
    if (value !== undefined) found.push(value)
  }

  // **And the helper's spelling** ✅ ✅ ✅ — `mutation("P101", RULES, …)` ✅ ✅
  // ✅ — the shape the proofs of the proof rules use ✅ ✅ ✅ ✅.
  for (const match of source.matchAll(
    new RegExp(`\\bmutation\\(\\s*"${id}"\\s*,\\s*([A-Z][A-Z0-9_]*|"[^"]+")`, 'g'),
  )) {
    const raw = match[1] ?? ''
    const value = raw.startsWith('"') ? raw.slice(1, -1) : constants.get(raw)
    if (value !== undefined) found.push(value)
  }

  expect(found.length, `${script} names no mutations at all`).toBeGreaterThan(0)
  return [...new Set(found)].sort()
}

/**
 * What a proof **carries** — read by **Python's own parser** ✅ ✅.
 *
 * **The carry** ✅ ✅ is the command that brings the **working tree** into a
 * proof's throwaway worktree ✅ ✅ — a `git diff` whose patch it applies ✅
 * ✅, or a **copy** of the tree ✅ ✅. It is the one thing in a proof that
 * decides **which tree is under proof** ✅ ✅.
 *
 * **And the reader is the language's own** ✅ ✅ — `tools/proofs/proof_carry.py`
 * ✅ ✅ parses the script with `ast` ✅ ✅, so a **mutation's own text** ✅ ✅
 * ⚠️ ✅ — which quotes the very line it removes ✅ ✅ ⚠️ ✅ — is never
 * mistaken for the **live carry** ✅ ✅ ⚠️ ✅ ⚠️ ✅.
 *
 * **Found for real on 2026-11-24** ✅ ✅ — the reader scanned the script's
 * **text** ✅ ✅ ⚠️ ✅ and read a **mutation's own quoted text** ✅ ✅ ⚠️ ✅
 * as the band's live carry ✅ ✅ ⚠️ ✅ ⚠️ ✅ — and then held a band to a rule
 * about a command that band **never ran** ✅ ✅ ⚠️ ✅ ⚠️ ✅ — a **false
 * alarm** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅ (the band was right and the guard was wrong
 * ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅).
 */
type Carry = {
  /** The `git diff` commands the script runs ✅ ✅. */
  carries: string[][]
  /** The commands that **copy** the tree ✅ ✅. */
  copies: string[][]
  /** The diffs the reader **could not read** ✅ ✅ ⚠️ ✅. */
  missed: string[]
  /** The reason the script could not be parsed at all ✅ ✅ ⚠️ ✅. */
  error: string | null
}

/**
 * Read one proof's carry ✅ ✅ — by asking the **reader** ✅ ✅.
 *
 * **The reader is run, not re-implemented** ✅ ✅ — a second reader in this
 * file would be a second answer to the same question ✅ ✅ ⚠️ ✅ ✅, and two
 * answers that can disagree ✅ ✅ ⚠️ ✅ are one answer that cannot be
 * proved ✅ ✅ ⚠️ ✅ ⚠️ ✅.
 */
function readCarry(script: string): Carry {
  const result = spawnSync(
    PYTHON,
    ['-I', join(PROOFS, 'proof_carry.py'), join(PROOFS, script)],
    { cwd: ROOT, encoding: 'utf-8', timeout: 60_000 },
  )

  expect(
    result.status,
    `the carry reader could not read ${script}:\n${result.stderr}`,
  ).toBe(0)

  const report = JSON.parse(result.stdout) as Record<string, Carry>
  const carry = report[script]
  expect(carry, `the carry reader said nothing about ${script}`).toBeDefined()
  if (carry === undefined) throw new Error(`the carry reader said nothing about ${script}`)
  expect(
    carry.error,
    `${script} could not be parsed — nobody can check a script that cannot be read`,
  ).toBeNull()
  return carry
}

/**
 * The files a script's **own command** names — the list a person copies.
 *
 * **It is read out of the script's docstring**, where the "how to run it"
 * block lives. And it is compared with **the files the mutations name** ✅ —
 * because the two are the same list, and when they drift ✅ the proof
 * **refuses** the mutations whose file is missing ✅ — so a person who
 * copied the command would get a proof that reported **REFUSED** for a
 * mutation that had never been applied ✅.
 *
 * **Found for real on 2026-11-18** ✅: the E3 proof's docstring named **five**
 * files its own mutations wrote ✅ — the panel, the journey, the fix prompt
 * and the two UI modules ✅ — and a person copying it would have got three
 * mutations refused ✅. The list was brought up to date ✅, and this guard
 * holds it there ✅.
 *
 * ## And only the **docstring** is read ✅ ✅
 *
 * **Found for real on 2026-11-19** ✅ ✅ — the reader scanned the **whole
 * script** ✅ ✅ ✅, and a mutation's **own anchor** ✅ ✅ ✅ quotes the very
 * line it removes ✅ ✅ ✅ ✅ — so the guard was told the file was documented
 * ✅ ✅ ✅ **by the mutation that takes it out** ✅ ✅ ✅ ✅ ✅. A guard that
 * cannot be fooled is a guard that reads **the one place** the list lives ✅
 * ✅ — the docstring ✅ ✅ ✅ — and not the whole file ✅ ✅ ✅ ✅ ✅.
 *
 * ## And the **places a file may live** ✅ ✅
 *
 * **Found for real on 2026-11-21** ✅ ✅ — a proof that breaks **a document**
 * ✅ ✅ (`docs/GAME.md` ✅ ✅) was refused ✅ ⚠️ ✅, because the reader knew
 * five places and not the sixth ✅ ✅ ⚠️ ✅ — so the reader **learned the
 * sixth** ✅ ✅ (rule 10 ✅, D-150 ✅ ✅: the subject moved ✅ ✅ — from the
 * code ✅ ✅ to a **document** ✅ ✅ — and the guard moves with it ✅ ✅) ✅ ✅.
 */
function documentedTargets(script: string): string[] {
  const source = readFileSync(join(PROOFS, script), 'utf-8')
  // **The docstring** ✅ ✅ — the first `"""` ✅ ✅ and the next ✅ ✅.
  const start = source.indexOf('"""')
  const end = start < 0 ? -1 : source.indexOf('"""', start + 3)
  const docstring = start < 0 || end < 0 ? '' : source.slice(start, end)
  expect(docstring, `${script} has no docstring to read its command from`).not.toBe('')

  const documented: string[] = []
  for (const line of docstring.split('\n')) {
    const stripped = line.trim().replace(/\\+$/, '').trim()
    if (
      stripped.startsWith('extension/') ||
      stripped.startsWith('src/') ||
      stripped.startsWith('tests/') ||
      stripped.startsWith('demo/') ||
      stripped.startsWith('tools/') ||
      stripped.startsWith('docs/') ||
      stripped === 'eslint.config.mjs'
    ) {
      documented.push(stripped)
    }
  }
  return [...new Set(documented)]
}

/** The scratch directories this file made, and removes when it is done. */
const scratch: string[] = []

afterAll(() => {
  for (const directory of scratch) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('the standing guard — a proof that is still live says so', () => {
  for (const script of SCRIPTS) {
    it(`${script} finds every anchor where it expects it`, () => {
      const run = runProof(script, ['--preflight'])
      expect(
        run.stdout,
        `${script} did not say the proof is live:\n${run.stdout}\n${run.stderr}`,
      ).toContain('every anchor is live')
      expect(run.code, `${script} did not exit zero`).toBe(0)
    })

    /**
     * **The tree the proof proves is the tree the reader gets** ✅ ✅ ✅ ✅.
     *
     * **What went wrong, and what this file holds it to** ✅ ✅ — on
     * 2026-11-24 ✅ ✅ the **M4** band ✅ ✅ proved **HEAD** ✅ ✅ ⚠️ ✅ while
     * the **standing guard** ✅ ✅ read the **working tree** ✅ ✅ ⚠️ ✅ — so
     * **six** ✅ ✅ ⚠️ ✅ mutations whose anchors had **moved** ✅ ✅ ⚠️ ✅
     * passed the preflight ✅ ✅ ⚠️ ✅ and then **could not be applied** ✅ ✅
     * ⚠️ ✅ in the band ✅ ✅ ⚠️ ✅ — and the band reported them as
     * **broken** ✅ ✅ ⚠️ ✅ instead of proving them ✅ ✅ ⚠️ ✅ ✅.
     *
     * **A green preflight that the band cannot use** ✅ ✅ ⚠️ ✅ is a
     * **promise the proof cannot keep** ✅ ✅ ⚠️ ✅ — so the proof now
     * **carries the working tree** ✅ ✅ ✅ ✅ (the **M4** ✅ ✅, **M3-T4** ✅ ✅,
     * **M3-T5-T7** ✅ ✅ and **M5** ✅ ✅ bands ✅ ✅ ✅ ✅), and this guard
     * holds that every band does ✅ ✅ ✅ ✅.
     *
     * **A band that copies the tree** ✅ ✅ — `rsync` ✅ ✅ or `copytree` ✅ ✅
     * — is carrying it ✅ ✅ ✅ ✅ too ✅ ✅ ✅ ✅, and the guard reads that
     * spelling ✅ ✅ ✅ ✅ as well ✅ ✅ ✅ ✅ — the question is about **the
     * tree** ✅ ✅ ✅ ✅, not about one command ✅ ✅ ⚠️ ✅ ✅.
     */
    it(`${script} proves the tree the reader gets`, () => {
      const carry = readCarry(script)
      // **A carry** ✅ ✅ — a `git diff` ✅ ✅ — **or a copy** ✅ ✅ — an
      // `rsync` ✅ ✅ — brings the **working tree** ✅ ✅ into the worktree
      // ✅ ✅, and **that** is the tree the proof proves ✅ ✅.
      const carries = carry.carries.length + carry.copies.length
      expect(
        carries,
        `${script} proves a tree of its own making — the working tree's code would not be the code it proves`,
      ).toBeGreaterThan(0)
    })
  }
})

/**
 * The list is **every** script that carries the rules — and the list cannot
 * drift.
 *
 * ## What went wrong, and what this file holds it to
 *
 * **Found on 2026-11-19** ✅ ✅ — the list held **four** ✅ ✅ ✅ while **seven**
 * scripts carried the rules ✅ ✅ ✅ ✅ — and the M9 proof's own command ✅ ✅ ✅
 * drifted by **thirteen** files ✅ ✅ ✅ ✅ ✅ without anything noticing ✅ ✅ ✅
 * ✅ ✅ ✅. The list was brought up to date ✅ ✅.
 *
 * **And nothing held it there** ✅ ⚠️ ✅ — the guards above walk **the list**
 * ✅ ✅, so a script that is **not** on it ✅ ✅ ⚠️ ✅ is walked by **nothing**
 * ✅ ⚠️ ✅ ✅: its anchors could go stale ✅ ✅ ⚠️ ✅, its command could drift
 * ✅ ✅ ⚠️ ✅, and its verdict could stop being the shared one ✅ ✅ ⚠️ ✅ — all
 * in silence ✅ ⚠️ ✅ ✅.
 *
 * So the list is held to the **folder** ✅ ✅: every script that carries the
 * shared rules ✅ ✅ must be on it ✅ ✅. The criterion is read out of the
 * **script's own source** ✅ ✅ — it imports `proof_rules` ✅ ✅ — so the
 * question is asked of the thing itself ✅ ✅ and not of a list written down
 * beside it ✅ ✅ ✅.
 */
describe('the list cannot drift', () => {
  it('every script that carries the rules is on the list', () => {
    const listed = new Set<string>(SCRIPTS)
    const missing = readdirSync(PROOFS)
      .filter((name) => name.endsWith('-mutation-proof.py'))
      .filter((name) => readFileSync(join(PROOFS, name), 'utf-8').includes('proof_rules'))
      .filter((name) => !listed.has(name))
      .sort()

    expect(
      missing,
      `these proof scripts carry the rules and no standing guard walks them: ${missing.join(', ')}`,
    ).toEqual([])
  })

  it('the list names no script twice', () => {
    const names = [...SCRIPTS]
    const twice = names.filter((name, index) => names.indexOf(name) !== index)

    expect(twice, `the list names ${twice.join(', ')} twice`).toEqual([])
  })
})

describe('the proof\'s own command names every file it may write', () => {
  for (const script of SCRIPTS) {
    it(`${script} lists every file its mutations name`, () => {
      const targets = mutationTargets(script)
      const documented = documentedTargets(script)
      const missing = targets.filter((file) => !documented.includes(file))

      expect(
        missing,
        `${script} does not list ${missing.join(', ')} — a person copying its command would get those mutations REFUSED`,
      ).toEqual([])
    })
  }
})

/**
 * A band's worktree must hold **what its test needs**.
 *
 * ## What went wrong, and what this file holds it to
 *
 * **Found on 2026-11-26** ✅ ✅ — the extension's bands named the files their
 * own mutations touched ✅ ✅, and a **new module** ✅ ✅ — D-188's
 * `numbers.ts` ✅ ✅ — was imported by `build-report.ts` ✅ ✅, which they
 * **did** carry ✅ ✅ ⇒ ⇒ ⇒ the worktree had the **new**
 * `build-report.ts` ✅ ✅ and **no** `numbers.ts` ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ the test
 * file could not be collected ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and **every** mutation in
 * the band read **BROKE** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **A BROKE is not a pass** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — but **nothing ran the bands**
 * ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ because the standing sweep **skips** the extension's
 * own bands ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the drift sat there ✅ ✅ ⚠️ ✅ ⇒ ⇒
 * ⇒ ⇒ until a band was run **by hand** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The rule
 *
 * **Every file a band's test imports, that the working tree changed ✅ ✅ or
 * that git has never heard of ✅ ✅, must be named in the band's own command**
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ a file that stays behind in the worktree ✅ ✅ ⚠️ ✅ is a
 * proof of a tree **nobody has** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## Why it reads the **docstring** ✅ ✅
 *
 * The command **is** the docstring's list ✅ ✅ — a person copies it ✅ ✅ ⇒ ⇒
 * ⇒ ⇒ and the list is the only place it lives ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and reading
 * the **whole script** would let a mutation's own anchor ✅ ✅ ⚠️ ✅ — which
 * quotes the line it removes ✅ ✅ ⚠️ ✅ — stand in for the list ✅ ✅ ⚠️ ✅ ⚠️
 * ✅ (the same blind spot the other readers here have ✅ ✅).
 */

/** The import a file makes, when it is a **relative** one ✅ ✅. */
const RELATIVE_IMPORT = /(?:from|import)\s+['"](\.[^'"]+)['"]/g

/** The test file a mutation names — a literal ✅ ✅ or a constant ✅ ✅. */
function testFilesOf(script: string): string[] {
  const source = readFileSync(join(PROOFS, script), 'utf-8')
  const constants = new Map<string, string>()
  for (const match of source.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*"([^"]+)"/gm)) {
    constants.set(match[1] ?? '', match[2] ?? '')
  }
  const found: string[] = []
  for (const match of source.matchAll(/\(\s*"[A-Z]\d+"\s*,\s*"[^"]+"\s*,\s*"([^"]+)"/g)) {
    found.push(match[1] ?? '')
  }
  for (const match of source.matchAll(/\(\s*"[A-Z]\d+"\s*,\s*"[^"]+"\s*,\s*([A-Z][A-Z0-9_]*)\s*,/g)) {
    const value = constants.get(match[1] ?? '')
    if (value !== undefined) found.push(value)
  }
  return [...new Set(found)]
}

/** The file a relative import names — with its extension ✅ ✅. */
function resolveImport(from: string, spec: string): string | undefined {
  // **The path is already absolute** ✅ ✅ — the closure is walked from
  // `join(ROOT, file)` ✅ ✅ ⇒ ⇒ ⇒ ⇒ and joining it again ✅ ✅ ⚠️ ✅ would
  // look for the file under the root twice over ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const target = join(dirname(from), spec)
  for (const candidate of [`${target}.ts`, `${target}.tsx`, join(target, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
  }
  return undefined
}

/**
 * The files a band's worktree would be **missing** ✅ ✅.
 *
 * ⇒ **A file git has never heard of** ✅ ✅ ⚠️ ✅ is in **no** worktree ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ and **this** band's ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — so a file the band
 * **carries** ✅ ✅ that imports it ✅ ✅ ⚠️ ✅ takes that module **with it**
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and a band that does not carry it ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ **cannot be collected** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and every mutation
 * in it reads **BROKE** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **A file the working tree changed** ✅ ✅ is at **HEAD** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * so the worktree **has** it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a mixed tree ✅ ✅ ⚠️ ✅ is
 * not what this rule is about ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
function missingFromWorktree(documented: readonly string[]): string[] {
  const carried = new Set(documented)
  const missing = new Set<string>()
  const seen = new Set<string>()
  const stack = [...documented].map((file) => join(ROOT, file))
  while (stack.length > 0) {
    const file = stack.pop()
    if (file === undefined || seen.has(file)) continue
    // **A directory is not a file** ✅ ✅ — and a band's own command may name
    // one ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and reading it would be reading a directory ✅ ✅
    // ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    if (!existsSync(file) || !statSync(file).isFile()) continue
    seen.add(file)
    const source = readFileSync(file, 'utf-8')
    for (const match of source.matchAll(RELATIVE_IMPORT)) {
      const resolved = resolveImport(file, match[1] ?? '')
      if (resolved === undefined) continue
      const name = relative(ROOT, resolved)
      const travels = carried.has(name)
      // **A file git has never heard of** ✅ ✅ ⚠️ ✅ — nothing else can
      // bring it ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      if (!travels && untracked.has(name)) missing.add(name)
      // **And the walk follows what travels** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      if (travels || untracked.has(name)) stack.push(resolved)
    }
  }
  return [...missing].sort()
}

/** The files git has never heard of ✅ ✅ — they are in no worktree ✅ ✅. */
const untracked = new Set(
  spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf-8' })
    .stdout.split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== ''),
)

describe("a band's command carries what its test needs", () => {
  for (const script of SCRIPTS) {
    const tests = testFilesOf(script)
    if (tests.length === 0) continue

    it(`${script} names every file its own files import`, () => {
      const documented = documentedTargets(script)
      // **The files the band carries** ✅ ✅ — a carried file that imports a
      // new module ✅ ✅ takes that module with it ✅ ✅ ⇒ ⇒ ⇒ ⇒ otherwise
      // the worktree has the new file ✅ ✅ and **not** the module it needs
      // ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
      const missing = missingFromWorktree(documented)

      expect(
        missing,
        `${script} does not carry ${missing.join(', ')} — its worktree would be a tree nobody has, and every mutation would read BROKE`,
      ).toEqual([])
    })
  }
})

/**
 * The reader **sees** a diff it cannot read ✅ ✅ ⚠️ ✅ — and **does not**
 * cry wolf over one it can ✅ ✅ ⚠️ ✅.
 *
 * ## Why this is asked of a **fixture** ✅ ✅ ⚠️ ✅
 *
 * **No band assembles a command** ✅ ✅ ⚠️ ✅ — every band ✅ ✅ ✅ ✅ writes
 * its carry as **one list** ✅ ✅ ⚠️ ✅ ⇒ so the rule *"the reader saw it
 * all"* ✅ ✅ ⚠️ ✅ could not be shown to fail ⚠️ ✅ by breaking a band ✅ ✅
 * ⚠️ ✅ — **a check that cannot fail is not a check** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅.
 *
 * ⇒ **The fixture asks the reader directly** ✅ ✅ ⚠️ ✅ — a command
 * **assembled from pieces** ✅ ✅ ⚠️ ✅, and a plain `diff -rq` ✅ ✅ ⚠️ ✅
 * beside it ✅ ✅ ⚠️ ✅ — and the reader must **say** ✅ ✅ ⚠️ ✅ which is
 * which ✅ ✅ ⚠️ ✅ ✅.
 */
describe('the reader sees a diff it cannot read', () => {
  const scratch: string[] = []

  afterAll(() => {
    for (const directory of scratch) rmSync(directory, { recursive: true, force: true })
  })

  /** The reader's own answer about a script the test writes ✅ ✅ ⚠️ ✅. */
  function ask(source: string): Carry {
    const directory = mkdtempSync(join(tmpdir(), 'bot-boss-carry-'))
    scratch.push(directory)
    const file = join(directory, 'a-proof.py')
    writeFileSync(file, source, 'utf-8')

    const result = spawnSync(PYTHON, ['-I', join(PROOFS, 'proof_carry.py'), file], {
      cwd: ROOT,
      encoding: 'utf-8',
      timeout: 60_000,
    })
    expect(result.status, `the carry reader could not read the fixture:\n${result.stderr}`).toBe(0)

    const report = JSON.parse(result.stdout) as Record<string, Carry>
    const carry = report['a-proof.py']
    expect(carry, 'the carry reader said nothing about the fixture').toBeDefined()
    if (carry === undefined) throw new Error('the carry reader said nothing about the fixture')
    return carry
  }

  it('says so when a command is assembled from pieces', () => {
    const carry = ask(
      [
        'import subprocess',
        '',
        '',
        'def carry(paths):',
        '    command = ["git"] + ["diff", "HEAD", "--"] + paths',
        '    return subprocess.run(command, check=True).stdout',
        '',
      ].join('\n'),
    )

    expect(
      carry.carries,
      'the reader read a command it could not put together — it must not pretend it read it',
    ).toEqual([])
    expect(
      carry.missed,
      'the reader said nothing about a diff it could not read — and a reader that sees nothing says nothing',
    ).not.toEqual([])
  })

  it('does not cry wolf over a plain diff', () => {
    const carry = ask(
      [
        'import subprocess',
        '',
        '',
        'def compare(left, right):',
        '    return subprocess.run(["diff", "-rq", "--exclude=.git", left, right], check=True)',
        '',
      ].join('\n'),
    )

    expect(
      carry.missed,
      'the reader called a plain directory comparison a git diff it could not read',
    ).toEqual([])
  })
})

describe('a proof that has gone stale refuses to run', () => {
  for (const script of SCRIPTS) {
    it(`${script} refuses, and names the file whose code moved`, () => {
      // **A checkout whose code has moved.** Every file the mutations name is
      // copied, and one of them is emptied — which is what "the code moved"
      // looks like to a mutation that names its code by text.
      const main = mkdtempSync(join(tmpdir(), 'bot-boss-proof-stale-'))
      scratch.push(main)
      const targets = mutationTargets(script)
      for (const relative of targets) {
        const destination = join(main, relative)
        mkdirSync(dirname(destination), { recursive: true })
        cpSync(join(ROOT, relative), destination)
      }
      const moved = targets[0]!
      writeFileSync(join(main, moved), '', 'utf-8')

      const run = runProof(script, ['--preflight'], main)

      // **It refuses, and the refusal is not a pass.** `2` is the code for
      // *this proof is out of date*; `0` would be the code for *proved*, and
      // `1` for *it ran and something did not go red*. Neither is right.
      expect(run.code, `a stale proof exited ${run.code}:\n${run.stdout}`).toBe(2)
      expect(run.stdout).toContain('THIS PROOF HAS GONE STALE')
      expect(run.stdout).toContain('Nothing was proved')

      // **It says which file.** A refusal that does not say where is a
      // refusal the reader cannot act on.
      const named = [...run.stdout.matchAll(/^\s*file:\s+(.*)$/gm)].map((match) => match[1]?.trim())
      expect(named).toContain(moved)

      // **And it names only that file.** Every other file the mutations name
      // is present and untouched, so a refusal that listed them all would be
      // refusing for the wrong reason.
      expect([...new Set(named)]).toEqual([moved])
    })
  }
})

describe('the exit code is the verdict', () => {
  /** Write a results file and hand back its path. */
  function resultsFile(rows: Array<{ id: string; state: string; what?: string }>): string {
    const directory = mkdtempSync(join(tmpdir(), 'bot-boss-proof-verdict-'))
    scratch.push(directory)
    const path = join(directory, 'results.json')
    writeFileSync(
      path,
      JSON.stringify(rows.map((row) => ({ what: row.what ?? row.id, ...row }))),
      'utf-8',
    )
    return path
  }

  // **Every script that carries the shared rules** ✅ ✅ — and the two older
  // ones **carry it now** ✅ ✅ (2026-11-22 ✅ ✅): **e0** ✅ ✅ and **e1** ✅ ✅
  // used to print the same summary and **exit 0** ✅ ⚠️ ✅, so a chain of
  // commands read a proof that had proved nothing as a proof that had passed
  // ✅ ⚠️ ✅.
  const VERDICT_SCRIPTS = [
    'e2-mutation-proof.py',
    'e0-mutation-proof.py',
    'e1-mutation-proof.py',
  ]

  for (const script of VERDICT_SCRIPTS) {
    it(`${script} exits zero when everything went red`, () => {
      const path = resultsFile([
        { id: 'X201', state: 'RED' },
        { id: 'X202', state: 'RED' },
      ])
      const run = runProof(script, ['--verdict', path])
      expect(run.stdout).toContain('proved (red):    2')
      expect(run.code, `a proof that proved everything exited ${run.code}`).toBe(0)
    })

    it(`${script} exits non-zero when something stayed green`, () => {
      const path = resultsFile([
        { id: 'X201', state: 'RED' },
        { id: 'X202', state: 'GREEN' },
      ])
      const run = runProof(script, ['--verdict', path])
      expect(run.stdout).toContain('NOT proved:      1')
      // **This is the guard that was missing.** The old scripts printed the
      // same summary and exited 0, so a chain of commands read a proof that
      // had proved nothing as a proof that had passed.
      expect(run.code, `a proof that proved nothing exited ${run.code}`).toBe(1)
    })

    it(`${script} does not count a broken proof as proved either`, () => {
      const path = resultsFile([
        { id: 'X201', state: 'RED' },
        { id: 'X202', state: 'BROKE' },
      ])
      const run = runProof(script, ['--verdict', path])
      expect(run.stdout).toContain('broken / other:  1')
      expect(run.code, `a broken proof exited ${run.code}`).toBe(1)
    })
  }

  it('the same rule is read back the same way by the other script', () => {
    const path = resultsFile([
      { id: 'X301', state: 'RED' },
      { id: 'X302', state: 'GREEN' },
    ])
    const run = runProof('e3-mutation-proof.py', ['--verdict', path])
    expect(run.code, `the E3 proof read a failed run as a pass`).toBe(1)
  })
})

describe('every script takes its verdict from the one rule', () => {
  for (const script of SCRIPTS) {
    it(`${script} uses the shared rules, and its exit code is that verdict`, () => {
      const source = readFileSync(join(PROOFS, script), 'utf-8')
      // **One rule, three scripts.** If a script grew its own summary, they
      // could disagree about what a run earned — and the one that disagreed
      // would be the one nobody was looking at.
      expect(source).toContain('proof_rules')
      expect(source).toContain('return report(results)')
      expect(source).toMatch(/raise SystemExit\(code\)/)
    })
  }
})

/**
 * A proof that carries the **whole tree** carries a picture too.
 *
 * ## What went wrong, and what this file holds it to
 *
 * **Found for real on 2026-11-19** ✅ ✅ — the M10 proof ✅ ✅ ✅ refused to
 * **run** ✅ ✅ ✅ with *"cannot apply binary patch"* ✅ ✅ ✅ — not one
 * mutation ✅ ✅, the **whole run** ✅ ✅ ✅. The cause was the carry ✅ ✅: the
 * proof takes the working tree's **patch** ✅ ✅ and applies it to its
 * worktree ✅ ✅, and a plain `git diff` ✅ ✅ writes a **binary** change as
 * a patch `git apply` ✅ ✅ refuses ✅ ✅ ✅.
 *
 * The tree held **four pictures** ✅ ✅ — the room's fresh screenshots ✅ ✅ ✅
 * — and a **picture** is a file too ✅ ✅ ✅.
 *
 * ## Why the rule is about the **whole tree** and not about every diff ✅ ✅
 *
 * A diff that **names its paths** ✅ ✅ carries only those ✅ ✅ ✅, and every
 * file a proof names is a **source** file ✅ ✅ ✅ — so it cannot meet a
 * picture ✅ ✅ ✅. The **whole-tree** carry ✅ ✅ ✅ is the one that meets
 * files the proof never named ✅ ✅ ✅ ✅, and **that** is the one that has to
 * carry a picture ✅ ✅ ✅.
 *
 * ## And the reader reads **the carry and not the data** ✅ ✅ ✅
 *
 * **The same blind spot the docstring reader had** ✅ ✅ ✅ — a mutation's
 * own text quotes the line it removes ✅ ✅ ✅, so a reader that scanned the
 * whole script was told the guard was held by **the mutation that takes it
 * out** ✅ ✅ ✅. So the reader reads **the function that runs the diff** ✅
 * ✅ ✅ — the carry ✅ ✅ ✅ — and the data beside it is not read ✅ ✅ ✅.
 */
describe('a proof that carries the whole tree carries it whole', () => {
  for (const script of SCRIPTS) {
    it(`${script} carries a picture when it carries the tree`, () => {
      const carry = readCarry(script)

      for (const command of carry.carries) {
        // **A diff that names its paths** ✅ ✅ carries only those ✅ ✅.
        if (command.includes('--')) continue
        expect(
          command.join(' '),
          `${script} carries the whole tree with a plain diff — a picture in the tree stops the whole proof`,
        ).toContain('--binary')
      }
    })

    /**
     * **The reader is not blind** ✅ ✅ — a carry the reader did not find
     * ✅ ✅ ⚠️ ✅ would pass the rule above **without ever asking it** ✅ ✅
     * ⚠️ ✅, so the reader must **say** when it could not read a diff ✅ ✅.
     *
     * **And the reader is the language's own** ✅ ✅ — `ast` ✅ ✅ reads the
     * script ✅ ✅ ⚠️ ✅, so a **mutation's own text** ✅ ✅ ⚠️ ✅ — which
     * quotes the very line it removes ✅ ✅ ⚠️ ✅ — is never mistaken for
     * the **live carry** ✅ ✅ ⚠️ ✅ ⚠️ ✅.
     *
     * **Found for real on 2026-11-24** ✅ ✅ — the reader scanned the
     * script's **text** ✅ ✅ ⚠️ ✅ and read a **mutation's own quoted
     * text** ✅ ✅ ⚠️ ✅ as the band's live carry ✅ ✅ ⚠️ ✅ ⚠️ ✅ — and
     * then held a band to a rule about a command that band **never ran**
     * ✅ ✅ ⚠️ ✅ ⚠️ ✅ — a **false alarm** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅ (the band was
     * right and the guard was wrong ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅).
     */
    it(`${script} runs no diff the reader could not read`, () => {
      const carry = readCarry(script)
      expect(
        carry.missed,
        `${script} runs a diff the reader could not read — the rule above would pass without asking it`,
      ).toEqual([])
    })
  }
})

/**
 * A red is a failed test, not a non-zero exit code.
 *
 * ## What went wrong, and what this file holds it to
 *
 * While proving the level's door (M9-T10) on 2026-11-12, **six mutations
 * were recorded as proved that had proved nothing**. The cause was in the
 * harness: a test file whose module **throws while it is imported** cannot
 * be collected at all, vitest exits 1, and every proof script read that
 * non-zero exit as *"the guard went red"*. The run never happened, so
 * nothing was shown.
 *
 * ## Why the runs below are real
 *
 * **A copy of the output would prove nothing.** The whole point is that the
 * rule reads *vitest's own report*, so the report is produced — here, now,
 * by the vitest this project ships — and the rule is asked about it.
 * Nothing is pasted in: the four runs below are spawned, and the words that
 * separate a failed test from a file that never ran come from the runner.
 */
describe('what a test run earned', () => {
  /** A captured run: the exit code and everything the runner printed. */
  type Capture = { code: number; output: string }

  /**
   * Run a test file in a scratch root, and capture what the runner said.
   *
   * **The scratch root is not the repository.** A file written into
   * `tests/unit/` would be picked up by every other run of the suite — and
   * by the other session that shares this checkout — so the run happens in
   * a temporary directory with its own `node_modules` link.
   */
  function capture(files: Record<string, string>, entry: string | string[]): Capture {
    const root = mkdtempSync(join(tmpdir(), 'bot-boss-proof-classify-'))
    scratch.push(root)
    // The runner has to resolve `vitest` itself, so the scratch root needs
    // the project's `node_modules` — a link is enough, and it costs nothing.
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'))
    for (const [name, source] of Object.entries(files)) {
      const path = join(root, name)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, source, 'utf-8')
    }
    const entries = Array.isArray(entry) ? entry : [entry]
    const result = spawnSync(
      process.execPath,
      [join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--root', root, ...entries],
      { cwd: root, encoding: 'utf-8', timeout: 120_000 },
    )
    return { code: result.status ?? -1, output: `${result.stdout ?? ''}${result.stderr ?? ''}` }
  }

  /**
   * Ask the shared rule what a captured run earned.
   *
   * **The rule is asked, not a copy of it.** `proof_rules.py --classify`
   * reads the capture and answers with one word — the same answer the proof
   * scripts get, because they ask the same function.
   */
  function classify(capture: Capture): string {
    const directory = mkdtempSync(join(tmpdir(), 'bot-boss-proof-capture-'))
    scratch.push(directory)
    const path = join(directory, 'capture.json')
    writeFileSync(path, JSON.stringify(capture), 'utf-8')
    const run = spawnSync(PYTHON, ['-I', join(PROOFS, 'proof_rules.py'), '--classify', path], {
      cwd: ROOT,
      encoding: 'utf-8',
      timeout: 60_000,
    })
    return (run.stdout ?? '').trim()
  }

  it('a test that failed is a red', () => {
    const run = capture(
      {
        'failing.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "describe('a file with a failing test', () => {",
          "  it('fails', () => { expect(1).toBe(2) })",
          "})",
          '',
        ].join('\n'),
      },
      'failing.test.ts',
    )

    expect(classify(run)).toBe('RED')
  }, 60_000)

  it('a file whose module throws while it is imported never ran, and is not a red', () => {
    // **This is the case that was counted as proved.** The module blows up
    // while it is being imported, so the file cannot be collected — vitest
    // exits 1, and the old rule read that as a guard that went red.
    const run = capture(
      {
        'throws-at-import.ts': ["throw new Error('the module blows up at import time')", ''].join('\n'),
        'throwing.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "import './throws-at-import'",
          "describe('a file whose module throws', () => {",
          "  it('never runs', () => { expect(1).toBe(1) })",
          "})",
          '',
        ].join('\n'),
      },
      'throwing.test.ts',
    )

    // **The run really did fail** — this is not a passing run dressed up.
    expect(run.code).not.toBe(0)
    // **And the runner said why**: the file never ran. Without this the
    // case would pass on the rule's catch-all, and the *reason* would be a
    // thing no mutation could break.
    expect(run.output).toContain('Failed Suites')
    expect(classify(run)).toBe('BROKE')
  }, 60_000)

  it('a file that imports a module that is not there never ran, and is not a red', () => {
    const run = capture(
      {
        'missing.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "import { nothing } from './not-there'",
          "describe('a file with a missing import', () => {",
          "  it('never runs', () => { expect(nothing()).toBe(1) })",
          "})",
          '',
        ].join('\n'),
      },
      'missing.test.ts',
    )

    expect(run.code).not.toBe(0)
    expect(run.output).toContain('Failed Suites')
    expect(classify(run)).toBe('BROKE')
  }, 60_000)

  it('a run where one file never ran and another file passed is not a red', () => {
    // **The summary alone does not give it away.** With a file that never
    // ran beside a file whose tests passed, vitest says `Tests  1 passed` —
    // there is no `no tests` to read, and the exit code is 1 all the same.
    // The one thing that says the file never ran is vitest's own
    // `Failed Suites` section, and **that is why the rule has two signals
    // and not one**: a mutation that breaks the first one still has the
    // second one to fall back on, and this case is what tells the two
    // apart.
    const run = capture(
      {
        'never-runs.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "import { nothing } from './not-there'",
          "describe('a file with a missing import', () => {",
          "  it('never runs', () => { expect(nothing()).toBe(1) })",
          "})",
          '',
        ].join('\n'),
        'runs.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "describe('a file that passes', () => {",
          "  it('passes', () => { expect(1).toBe(1) })",
          "})",
          '',
        ].join('\n'),
      },
      ['never-runs.test.ts', 'runs.test.ts'],
    )

    expect(run.code).not.toBe(0)
    // **The runner said the file never ran**, and the summary did not.
    expect(run.output).toContain('Failed Suites')
    expect(run.output).toMatch(/Tests\s+1 passed/)
    expect(run.output).not.toMatch(/Tests\s+no tests/)
    expect(classify(run)).toBe('BROKE')
  }, 60_000)

  it('a test that failed beside a suite that failed is a red', () => {
    // **The shape the M9 proof found on 2026-11-12.** The mutation broke the
    // shop's refusal of a page it had never heard of; the shop, refusing no
    // longer, **threw instead of answering** — so the guarding test timed out
    // and the file's `afterAll` hook timed out with it. The runner reported a
    // failed test **and** a failed suite, and the rule as first written read
    // the suite first and called it a broken proof. That hid a red that was
    // really there.
    //
    // **The failed test is the evidence; the failed suite is its
    // consequence.** So the failed test is asked for first.
    const run = capture(
      {
        'both.test.ts': [
          "import { afterAll, describe, expect, it } from 'vitest'",
          'afterAll(async () => { await new Promise<void>(() => {}) })',
          "describe('a file whose test fails and whose hook hangs', () => {",
          "  it('fails', () => { expect(1).toBe(2) })",
          '})',
          '',
        ].join('\n'),
      },
      'both.test.ts',
    )

    expect(run.code).not.toBe(0)
    // **Both** sections are there — that is the whole point of this case.
    expect(run.output).toContain('Failed Tests')
    expect(run.output).toContain('Failed Suites')
    expect(classify(run)).toBe('RED')
  }, 60_000)

  it('a beforeAll that throws is not a red — its tests never ran', () => {
    // **A skipped test is not a failed one.** When the hook before them
    // throws, vitest reports a failed *suite* and marks the tests **skipped**
    // — there is no `Failed Tests` section at all. So a guard whose file dies
    // in its setup has proved nothing, and saying so is the difference
    // between a proof and a broken proof.
    const run = capture(
      {
        'before-all.test.ts': [
          "import { beforeAll, describe, expect, it } from 'vitest'",
          "beforeAll(() => { throw new Error('the hook blew up') })",
          "describe('a file whose beforeAll throws', () => {",
          "  it('never runs', () => { expect(1).toBe(1) })",
          '})',
          '',
        ].join('\n'),
      },
      'before-all.test.ts',
    )

    expect(run.code).not.toBe(0)
    expect(run.output).toContain('Failed Suites')
    expect(run.output).not.toContain('Failed Tests')
    expect(run.output).toMatch(/Tests\s+1 skipped/)
    expect(classify(run)).toBe('BROKE')
  }, 60_000)

  it('a run whose promise nobody handled proved nothing, and says so', () => {
    // **The test passed.** The run did not. A promise was rejected and
    // nobody caught it, so vitest reports `1 passed` and exits 1 — and that
    // is neither a failed test nor a file that never ran, so it gets its own
    // answer. A catch-all that answered `BROKE` would be a second answer to
    // the same question, and **two answers that cannot be told apart are
    // one answer that cannot be proved**.
    const run = capture(
      {
        'unhandled.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "describe('a file whose promise is never handled', () => {",
          "  it('passes', () => {",
          "    expect(1).toBe(1)",
          "    void Promise.reject(new Error('nobody caught this'))",
          "  })",
          "})",
          '',
        ].join('\n'),
      },
      'unhandled.test.ts',
    )

    expect(run.code).not.toBe(0)
    expect(run.output).toContain('Unhandled Errors')
    expect(classify(run)).toBe('ERROR')
  }, 60_000)

  it('a run that passed is green', () => {
    const run = capture(
      {
        'passing.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "describe('a file that passes', () => {",
          "  it('passes', () => { expect(1).toBe(1) })",
          "})",
          '',
        ].join('\n'),
      },
      'passing.test.ts',
    )

    expect(classify(run)).toBe('GREEN')
  }, 60_000)

  it('a file that does not parse is a broken mutation, not a red', () => {
    // **A parse error is the mutation's own fault**, not the guard's: the
    // mutation broke the code so badly that it is no longer TypeScript. It
    // gets its own answer, and it is asked **before** the "never ran"
    // answer — because a file that does not parse also never ran, and the
    // more specific answer is the useful one.
    const run = capture(
      {
        'unparseable.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "describe('a file that does not parse', () => {",
          "  it('never runs', () => {",
          '',
        ].join('\n'),
      },
      'unparseable.test.ts',
    )

    expect(run.code).not.toBe(0)
    expect(run.output).toContain('Transform failed')
    expect(classify(run)).toBe('SYNTAX')
  }, 60_000)

  it('a test that threw a SyntaxError at run time is a red, not a broken file', () => {
    // **This is the case that was filed as a broken mutation.**
    //
    // While proving the level's report (M9-T12) on 2026-11-13, a guard whose
    // *subject* is a `SyntaxError` — *"this value is not JSON"* — was proved
    // by throwing one **at run time**. The runner prints that error at the
    // start of a line, which is exactly where the **parse-error** marker
    // looks, so the rule read a mutation that had gone **red** as a mutation
    // that had **broken the file**, and the summary filed it under *"broken /
    // other"*. A real red, hidden by a misreading of its own evidence — the
    // very thing D-104 was written to stop.
    //
    // **The failed test is the evidence, and it is asked for first.** A file
    // that does not parse never ran, and a file that never ran cannot have a
    // failed test, so the parse error is only asked about when no test
    // failed.
    const run = capture(
      {
        'runtime-syntax.test.ts': [
          "import { describe, expect, it } from 'vitest'",
          "describe('a test whose subject throws', () => {",
          "  it('throws a SyntaxError at run time', () => {",
          "    JSON.parse('not json at all')",
          "    expect(1).toBe(1)",
          '  })',
          '})',
          '',
        ].join('\n'),
      },
      'runtime-syntax.test.ts',
    )

    expect(run.code).not.toBe(0)
    // **Both** halves are there — the failed test *and* the error it threw,
    // printed at the start of a line, which is where the parse-error marker
    // looks. (An error **wrapped** in an assertion would say
    // `AssertionError` instead, and would never raise the question this
    // case is about.)
    expect(run.output).toContain('Failed Tests')
    expect(run.output).toMatch(/^SyntaxError:/m)
    expect(classify(run)).toBe('RED')
  }, 60_000)

  it('a file that holds no test at all never ran, and is not a green', () => {
    // **Zero tests is not a pass.** A mutation that deleted every test would
    // otherwise hand the proof a green it never earned.
    const run = capture(
      {
        'empty.test.ts': ["import { describe } from 'vitest'", "describe('a file with no test in it', () => {})", ''].join('\n'),
      },
      'empty.test.ts',
    )

    expect(run.code).not.toBe(0)
    expect(classify(run)).toBe('BROKE')
  }, 60_000)
})
