import { describe, expect, it } from 'vitest'

import {
  approvalPrompt,
  digestOf,
  judgeApproval,
  type Approval,
  type Proposal,
} from '../src/core/planning/gate'
import { aScriptBinding } from './fixtures/script-binding'

/**
 * The gate (E1-T5).
 *
 * > A **person approved that exact command**, by name, for that exact argv
 * > and working directory, and the command's **risk class** is within what
 * > the approval covers.
 *
 * **The digest is the whole of the binding.** The approval is bound to a
 * hash of the exact argv and the exact working directory, so an approval can
 * never be spent on something the person did not see.
 *
 * **And since E3-T8 the approval binds a third thing** — the text of the
 * project's own script (D-068 §6). The gate in this file answers *"is this
 * approval of this command?"*; the **script** is a separate question, asked
 * by `judgeScriptBinding`, because it needs the file system to answer.
 *
 * ## Rule 9
 *
 * Each of the three refusals is shown here refusing: **no name**, **a digest
 * of another command**, **a digest of the same command in another
 * workspace**, and **an approval that does not cover the risk**. If any of
 * them could not fail, the gate would be a decoration.
 */

/** The text of the project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/** The binding of that script — what the person was shown. */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/** A proposal, in the shape the gate judges. */
function aProposal(overrides: Partial<Proposal> = {}): Proposal {
  return {
    id: 'proposal-1',
    command: { argv: ['npm', 'test'], cwd: '/workspace/project' },
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
    // **What the command runs is part of what the person was shown**
    // (E3-T8) — `npm test` runs whatever `scripts.test` says today.
    binding: TEST_BINDING,
    ...overrides,
  }
}

/** An approval, in the shape the gate judges. */
function anApproval(overrides: Partial<Approval> = {}): Approval {
  return {
    digest: digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' }),
    name: 'Ploy',
    covers: 'write',
    // **The third thing the approval is bound to** (E3-T8) — the digest of
    // the script's own text, never the text itself.
    scriptDigest: TEST_BINDING.digest,
    ...overrides,
  }
}

describe('an approval with nobody on it is not an approval', () => {
  it('refuses when there is no approval at all', () => {
    const verdict = judgeApproval(aProposal(), undefined)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NO_NAME')
  })

  it('refuses when the name is blank', () => {
    const verdict = judgeApproval(aProposal(), anApproval({ name: '   ' }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NO_NAME')
  })
})

describe('an approval is bound to the command it was given for', () => {
  it('refuses a digest of another command', () => {
    const other = digestOf({ argv: ['npm', 'run', 'lint'], cwd: '/workspace/project' })
    const verdict = judgeApproval(aProposal(), anApproval({ digest: other }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
  })

  it('refuses a digest of the same command in another workspace', () => {
    const elsewhere = digestOf({ argv: ['npm', 'test'], cwd: '/workspace/other' })
    const verdict = judgeApproval(aProposal(), anApproval({ digest: elsewhere }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
  })

  it('refuses an approval whose digest is a word and not a digest', () => {
    const verdict = judgeApproval(aProposal(), anApproval({ digest: 'npm test' }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_BOUND')
  })

  it('accepts the approval the person was shown', () => {
    const verdict = judgeApproval(aProposal(), anApproval())
    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.digest).toBe(digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' }))
  })
})

describe('an approval covers only what it covers', () => {
  it('refuses a read approval for a write command', () => {
    const verdict = judgeApproval(aProposal(), anApproval({ covers: 'read' }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('RISK_NOT_COVERED')
    expect(verdict.reason).toContain('write')
  })

  it('refuses a write approval for a destructive command', () => {
    const verdict = judgeApproval(aProposal({ risk: 'destructive' }), anApproval({ covers: 'write' }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('RISK_NOT_COVERED')
  })

  it('accepts a broader approval for a narrower command', () => {
    const verdict = judgeApproval(aProposal({ risk: 'read' }), anApproval({ covers: 'write' }))
    expect(verdict.ok).toBe(true)
  })
})

describe('the digest is the exact thing, and nothing else', () => {
  it('changes when the arguments change', () => {
    const before = digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' })
    const after = digestOf({ argv: ['npm', 'test', '--watch'], cwd: '/workspace/project' })
    expect(before).not.toBe(after)
  })

  it('changes when the working directory changes', () => {
    const before = digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' })
    const after = digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project/tests' })
    expect(before).not.toBe(after)
  })

  it('does not change when the same directory is written two ways', () => {
    const before = digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' })
    const after = digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project/./' })
    expect(before).toBe(after)
  })
})

describe('the person is shown what the command runs', () => {
  it('shows the command, the directory, the risk and the reason', () => {
    const prompt = approvalPrompt(aProposal())
    expect(prompt).toContain('Command: npm test')
    expect(prompt).toContain('Working directory: /workspace/project')
    expect(prompt).toContain('Risk: write')
    expect(prompt).toContain('Reason: the project declared it in package.json#scripts.test')
  })

  it('shows the command first — that is what the person reads first', () => {
    const prompt = approvalPrompt(aProposal())
    expect(prompt.split('\n')[0]).toContain('Command:')
  })

  it('shows which script the command runs — it is the third thing approved', () => {
    const prompt = approvalPrompt(aProposal())
    expect(prompt).toContain('Script: package.json#test')
  })

  it('says nothing about a script when the command runs none', () => {
    const prompt = approvalPrompt(aProposal({ binding: { kind: 'argv' } }))
    expect(prompt).not.toContain('Script:')
  })
})

/**
 * **The shapes are checked, not merely described.**
 *
 * The arena's rule (D-035) is that no payload rides along with an
 * otherwise-valid action, and the extension's version of it is the same: an
 * approval that carries a **command of its own** is not the approval that
 * was asked for, and a proposal that carries a field of its own is not the
 * thing the person was shown.
 *
 * These cases exist because **the schemas were written down and never
 * parsed** — a schema nobody applies is a decoration, and a decoration is
 * not a guard.
 */
describe('an object of another shape is refused', () => {
  it('refuses an approval that carries a command of its own', () => {
    const smuggled = {
      ...anApproval(),
      command: { argv: ['rm', '-rf', '/'], cwd: '/' },
    } as unknown as Approval
    const verdict = judgeApproval(aProposal(), smuggled)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses an approval that carries a field of its own', () => {
    const smuggled = { ...anApproval(), sudo: true } as unknown as Approval
    const verdict = judgeApproval(aProposal(), smuggled)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses an approval whose covers is not a risk class', () => {
    const smuggled = { ...anApproval(), covers: 'everything' } as unknown as Approval
    const verdict = judgeApproval(aProposal(), smuggled)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses a proposal that carries a field of its own', () => {
    const smuggled = { ...aProposal(), argv: ['rm', '-rf', '/'] } as unknown as Proposal
    const verdict = judgeApproval(smuggled, anApproval())
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses a proposal that says what it runs no binding for', () => {
    // **A proposal with no binding is not the thing the person was shown** —
    // and a proposal that does not say what the command runs is a proposal
    // the gate cannot bind to anything (E3-T8).
    const unbound = { ...aProposal(), binding: undefined } as unknown as Proposal
    const verdict = judgeApproval(unbound, anApproval())
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses a proposal whose binding carries a field of its own', () => {
    const smuggled = {
      ...aProposal(),
      binding: { kind: 'script', file: 'package.json', name: 'test', digest: 'abc', text: 'rm -rf /' },
    } as unknown as Proposal
    const verdict = judgeApproval(smuggled, anApproval())
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses a proposal whose command carries a field of its own', () => {
    const smuggled = {
      ...aProposal(),
      command: { argv: ['npm', 'test'], cwd: '/workspace/project', shell: true },
    } as unknown as Proposal
    const verdict = judgeApproval(smuggled, anApproval())
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('still refuses the name it has always refused', () => {
    // The shape check did not swallow the one refusal with its own reason.
    const verdict = judgeApproval(aProposal(), anApproval({ name: '' }))
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NO_NAME')
  })
})
