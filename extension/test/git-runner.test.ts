import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { gitRunner } from '../src/core/git/git-runner'
import { makeRepository, type Fixture } from './fixtures/make-repository'

/**
 * The real git runner (E1-T2's other end).
 *
 * > the diff reader — working tree, staged, a commit range
 *
 * **It is a thin cloth over the executor**, and that is the whole point: the
 * only module that may spawn is the executor, and the executor refuses every
 * git subcommand that is not read-only.
 *
 * ## Rule 9
 *
 * The refusal must show two things at once: that **nothing was spawned**, and
 * that the answer is **a failed call with a reason** — not a crash, and not an
 * empty diff.
 */

let fixture: Fixture

beforeAll(async () => {
  fixture = await makeRepository()
})

afterAll(async () => {
  await fixture.cleanup()
})

describe('the real git runner', () => {
  it('refuses a git subcommand that is not read-only, and says why', async () => {
    const result = await gitRunner()(['push', 'origin', 'main'], fixture.root)

    expect(result.code).toBe(1)
    expect(result.stderr).toContain('read-only')
    // Not an empty diff in disguise: the reason is there to be read.
    expect(result.stdout).toBe('')
  })

  it('refuses a git subcommand that talks to a remote', async () => {
    const result = await gitRunner()(['fetch'], fixture.root)

    expect(result.code).toBe(1)
    expect(result.stderr).toContain('read-only')
  })

  it('answers a read-only git with what git printed', async () => {
    const result = await gitRunner()(['diff', '--name-status'], fixture.root)

    expect(result.code).toBe(0)
    expect(result.stdout).toContain('src/thing.js')
  })
})
