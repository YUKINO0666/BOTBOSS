import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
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
 * The scripts that carry the rules. **All three** are checked by the same
 * tests — the arena's, the extension's, and the room's (M8).
 */
const SCRIPTS = ['e2-mutation-proof.py', 'e3-mutation-proof.py', 'm8-mutation-proof.py'] as const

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
 */
function mutationTargets(script: string): string[] {
  const source = readFileSync(join(PROOFS, script), 'utf-8')
  // **The id may be the extension's (`E2…`, `E3…`) or the room's (`M8…`).**
  const found = [...source.matchAll(/\(\s*"[EM]\d+"\s*,\s*"([^"]+)"/g)].map((match) => match[1] ?? '')
  expect(found.length, `${script} names no mutations at all`).toBeGreaterThan(0)
  return [...new Set(found)].sort()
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
  }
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

  it('a run where everything went red exits zero', () => {
    const path = resultsFile([
      { id: 'X201', state: 'RED' },
      { id: 'X202', state: 'RED' },
    ])
    const run = runProof('e2-mutation-proof.py', ['--verdict', path])
    expect(run.stdout).toContain('proved (red):    2')
    expect(run.code, `a proof that proved everything exited ${run.code}`).toBe(0)
  })

  it('a run where something stayed green exits non-zero', () => {
    const path = resultsFile([
      { id: 'X201', state: 'RED' },
      { id: 'X202', state: 'GREEN' },
    ])
    const run = runProof('e2-mutation-proof.py', ['--verdict', path])
    expect(run.stdout).toContain('NOT proved:      1')
    // **This is the guard that was missing.** The old scripts printed the same
    // summary and exited 0, so a chain of commands read a proof that had
    // proved nothing as a proof that had passed.
    expect(run.code, `a proof that proved nothing exited ${run.code}`).toBe(1)
  })

  it('a mutation that broke the file is not proved either', () => {
    const path = resultsFile([
      { id: 'X201', state: 'RED' },
      { id: 'X202', state: 'BROKE' },
    ])
    const run = runProof('e2-mutation-proof.py', ['--verdict', path])
    expect(run.stdout).toContain('broken / other:  1')
    expect(run.code, `a broken proof exited ${run.code}`).toBe(1)
  })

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
