import { describe, expect, it } from 'vitest'

import { collectEvidence, isInside, type FileProbe } from '../src/core/evidence/collector'
import type { ProjectProfile } from '../src/core/project/detector'

/**
 * The evidence collector (E2-T2).
 *
 * > the exit code, the stdout, the stderr, the duration, and the artefacts
 * > the **project** produced
 *
 * ## The three rules this file exists to keep
 *
 * 1. **The artefacts are the project's own, and the extension only names
 *    them.** It takes no screenshot of its own (D-067, FR-06).
 * 2. **The output is scrubbed before it is stored** — a failing test often
 *    prints the thing that broke, and that may be a credential.
 * 3. **Evidence that does not exist is never recorded.** A probe that finds
 *    nothing produces no artefact, because a report that showed a missing
 *    report as though it were there is a lie (rule 7).
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a credential in the output, an output too big
 * to keep, an artefact of a tool the project does not declare, and a probe
 * that finds nothing.
 */

/** A project that declares vitest. */
function aProject(overrides: Partial<ProjectProfile> = {}): ProjectProfile {
  return {
    root: '/workspace/project',
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [],
    sources: ['package.json'],
    ...overrides,
  }
}

/** A probe that answers nothing, unless it is told otherwise. */
function aProbe(found: Record<string, { kind: 'file' | 'directory'; bytes: number }> = {}) {
  return (async (absolute: string) => {
    const entry = found[absolute]
    if (entry === undefined) return null
    return { ...entry, digest: 'abcdef0123456789' }
  }) satisfies FileProbe
}

/** A process that ran and exited. */
function aResult(overrides: Partial<{ code: number | null; stdout: string; stderr: string }> = {}) {
  return {
    // **`null` is a code in its own right** — it is what a killed process has —
    // so it is checked for explicitly rather than defaulted away.
    code: overrides.code === undefined ? 0 : overrides.code,
    stdout: overrides.stdout ?? '5 tests passed',
    stderr: overrides.stderr ?? '',
    durationMs: 42,
  }
}

describe('the output is scrubbed before it is stored', () => {
  it('removes a key that is shaped like one', async () => {
    const bundle = await collectEvidence({
      result: aResult({ stdout: 'the key is sk-ant-api03-abcdefghijklmnop' }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.stdout).not.toContain('sk-ant-api03-abcdefghijklmnop')
    expect(bundle.stdout).toContain('[redacted]')
  })

  it('removes a bearer token', async () => {
    const bundle = await collectEvidence({
      result: aResult({ stdout: 'sent Authorization: Bearer abcdef123456' }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.stdout).not.toContain('abcdef123456')
  })

  it('scrubs stderr as well as stdout', async () => {
    const bundle = await collectEvidence({
      result: aResult({ stderr: 'the key is sk-ant-api03-abcdefghijklmnop' }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.stderr).not.toContain('sk-ant-api03-abcdefghijklmnop')
  })

  it('leaves an ordinary sentence alone', async () => {
    const bundle = await collectEvidence({
      result: aResult({ stdout: 'one test failed: the basket was empty' }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.stdout).toBe('one test failed: the basket was empty')
  })
})

describe('the output is bounded, and the cut is said', () => {
  it('says the output was cut', async () => {
    const huge = 'x'.repeat(1_000_001)
    const bundle = await collectEvidence({
      result: aResult({ stdout: huge }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.truncated).toBe(true)
    expect(bundle.stdout).toContain('the output was cut here')
  })

  it('does not claim a cut when there was none', async () => {
    const bundle = await collectEvidence({
      result: aResult({ stdout: 'all good' }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.truncated).toBe(false)
    expect(bundle.stdout).toBe('all good')
  })
})

describe('the artefacts are the project own, and the extension only names them', () => {
  it('finds the coverage directory the project own tool writes', async () => {
    const bundle = await collectEvidence({
      result: aResult(),
      project: aProject(),
      probe: aProbe({ '/workspace/project/coverage': { kind: 'directory', bytes: 2048 } }),
    })
    expect(bundle.artefacts).toHaveLength(1)
    expect(bundle.artefacts[0]?.kind).toBe('coverage')
    expect(bundle.artefacts[0]?.relativePath).toBe('coverage')
    expect(bundle.artefacts[0]?.bytes).toBe(2048)
  })

  it('does not look for a report of a tool the project does not declare', async () => {
    const bundle = await collectEvidence({
      result: aResult(),
      project: aProject({ testFramework: 'vitest' }),
      probe: aProbe({
        '/workspace/project/playwright-report': { kind: 'directory', bytes: 10 },
        '/workspace/project/test-results': { kind: 'directory', bytes: 10 },
      }),
    })
    expect(bundle.artefacts.map((artefact) => artefact.relativePath)).toEqual([])
  })

  it('records no artefact at all when the probe finds nothing', async () => {
    const bundle = await collectEvidence({
      result: aResult(),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.artefacts).toEqual([])
  })

  it('records nothing when there is no probe at all', async () => {
    const bundle = await collectEvidence({
      result: aResult(),
      project: aProject(),
    })
    expect(bundle.artefacts).toEqual([])
  })

  it('names the tool that writes each artefact', async () => {
    const bundle = await collectEvidence({
      result: aResult(),
      project: aProject(),
      probe: aProbe({ '/workspace/project/coverage': { kind: 'directory', bytes: 1 } }),
    })
    expect(bundle.artefacts[0]?.source).toContain('coverage directory')
  })
})

describe('an artefact may not be read from outside the project', () => {
  it('knows a path that would leave the project', () => {
    expect(isInside('/workspace/project', '/workspace/project/coverage')).toBe(true)
    expect(isInside('/workspace/project', '/workspace/project/src/a.js')).toBe(true)
    expect(isInside('/workspace/project', '/workspace/project')).toBe(true)
    expect(isInside('/workspace/project', '/workspace/other/coverage')).toBe(false)
    expect(isInside('/workspace/project', '/workspace/project/../elsewhere')).toBe(false)
    expect(isInside('/workspace/project', '/workspace/project-other/a.js')).toBe(false)
  })
})

describe('the exit code and the duration are carried', () => {
  it('carries the exit code the command ended with', async () => {
    const bundle = await collectEvidence({
      result: aResult({ code: 1 }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.exitCode).toBe(1)
    expect(bundle.durationMs).toBe(42)
  })

  it('carries a killed process as no exit code at all', async () => {
    const bundle = await collectEvidence({
      result: aResult({ code: null }),
      project: aProject(),
      probe: aProbe(),
    })
    expect(bundle.exitCode).toBeNull()
  })
})
