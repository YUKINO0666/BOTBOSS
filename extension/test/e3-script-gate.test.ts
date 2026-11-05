import { describe, expect, it } from 'vitest'

import { judgeScriptBinding } from '../src/core/planning/gate'
import type { Binding } from '../src/core/planning/script-binding'

/**
 * The script binding's judgment (E3-T8, D-068 §6).
 *
 * > The approval binds **the argv, the cwd, and the text of the project
 * > script the command came from** — and the text is **checked again at the
 * > moment of the spawn**.
 *
 * ## The rules this file exists to keep
 *
 * 1. **Could the script be read at all?** No → refused. An extension that
 *    cannot confirm what would run does not run it.
 * 2. **Does the approval cover a script, exactly when the command runs
 *    one — both ways.** An approval with no script digest for a
 *    script-bound command is refused; an approval *with* one for a command
 *    that runs no script is refused too.
 * 3. **Is it the same script?** The file and the name must match.
 * 4. **Has it changed?** The digest must still be the one the approval
 *    carries, and the one the person was shown.
 *
 * ## Rule 9
 *
 * Every branch is shown refusing — and each refusal says **which** reason it
 * gave, so a guard that refused for the wrong reason would be caught.
 */

/** The binding of the project's own `test` script. */
const SHOWN: Binding = {
  kind: 'script',
  file: 'package.json',
  name: 'test',
  digest: 'digest-of-the-approved-text',
}

/** The same script, unchanged. */
const CURRENT: Binding = { ...SHOWN }

/** A command that runs no script of its own. */
const ARGV: Binding = { kind: 'argv' }

describe('a script that cannot be read is refused', () => {
  it('refuses when the current binding is nothing at all', () => {
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: SHOWN.digest,
      current: null,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('SCRIPT_UNREADABLE')
  })

  it('says why it refused', () => {
    const verdict = judgeScriptBinding({ shown: SHOWN, approved: SHOWN.digest, current: null })
    if (verdict.ok) return
    expect(verdict.reason).toContain('could not be read')
  })
})

describe('a command that runs no script is bound by the argv alone', () => {
  it('accepts it when the approval says nothing about a script', () => {
    const verdict = judgeScriptBinding({ shown: ARGV, approved: undefined, current: ARGV })
    expect(verdict.ok).toBe(true)
  })

  it('refuses an approval that carries a script for it', () => {
    // **The approval was given for something else.**
    const verdict = judgeScriptBinding({
      shown: ARGV,
      approved: SHOWN.digest,
      current: ARGV,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
  })

  it('refuses a command that was shown bound to a script and runs none', () => {
    // **What was shown is not what would run.**
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: undefined,
      current: ARGV,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
    expect(verdict.reason).toContain('does not run one')
  })
})

describe('a command that runs a script must be covered by one', () => {
  it('accepts it when the approval carries the same script', () => {
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: SHOWN.digest,
      current: CURRENT,
    })
    expect(verdict.ok).toBe(true)
  })

  it('refuses an approval that says nothing about the script', () => {
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: undefined,
      current: CURRENT,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
    expect(verdict.reason).toContain('script nobody approved')
  })

  it('refuses a command that was shown without a script and runs one', () => {
    const verdict = judgeScriptBinding({
      shown: ARGV,
      approved: SHOWN.digest,
      current: CURRENT,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
    // **And the reason is this one's own.** A command shown without a script
    // is refused by *this* guard, and the two neighbours — the one that
    // compares the file and the name, and the one that compares the digest
    // — would refuse it too. So the reason is what tells the three apart.
    expect(verdict.reason).toContain('shown without a project script')
  })

  it('refuses a command that was shown bound to another script', () => {
    const verdict = judgeScriptBinding({
      shown: { kind: 'script', file: 'Makefile', name: 'test', digest: SHOWN.digest },
      approved: SHOWN.digest,
      current: CURRENT,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
    expect(verdict.reason).toContain('Makefile#test')
  })

  it('refuses a command that was shown under another name', () => {
    const verdict = judgeScriptBinding({
      shown: { kind: 'script', file: 'package.json', name: 'lint', digest: SHOWN.digest },
      approved: SHOWN.digest,
      current: CURRENT,
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
  })
})

describe('a script that changed is refused, with that reason', () => {
  it('refuses when the approval covers a text the script no longer has', () => {
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: SHOWN.digest,
      current: { ...SHOWN, digest: 'a-different-text' },
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('SCRIPT_CHANGED')
  })

  /**
   * **The approval is the thing that is out of date** (E3-T8).
   *
   * What was shown is what the file says now — but the approval carries
   * another text. So the script did not change after it was shown; the
   * **approval** covers something the file no longer says.
   *
   * **And this is the case that tells the two "changed" guards apart.** The
   * other one — *what was shown is not what the script says now* — has the
   * approval and the file agreeing with each other, so each guard fires on
   * its own and neither can be caught by the other.
   */
  it('refuses an approval that does not cover the text the script says now', () => {
    const verdict = judgeScriptBinding({
      shown: { ...SHOWN, digest: 'the-text-now' },
      approved: 'an-older-text',
      current: { ...SHOWN, digest: 'the-text-now' },
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('SCRIPT_CHANGED')
    expect(verdict.reason).toContain('changed after it was approved')
  })

  it('says which script changed', () => {
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: SHOWN.digest,
      current: { ...SHOWN, digest: 'a-different-text' },
    })
    if (verdict.ok) return
    expect(verdict.reason).toContain('package.json#test')
    expect(verdict.reason).toContain('changed')
  })

  it('refuses when what was shown is not what the script says now', () => {
    // **The person was shown one text, and the file says another** — even
    // when the approval carries the new one.
    const verdict = judgeScriptBinding({
      shown: SHOWN,
      approved: 'a-different-text',
      current: { ...SHOWN, digest: 'a-different-text' },
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('SCRIPT_CHANGED')
    expect(verdict.reason).toContain('after it was shown')
  })
})
