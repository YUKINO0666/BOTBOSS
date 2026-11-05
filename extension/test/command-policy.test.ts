import { describe, expect, it } from 'vitest'

import {
  ALLOWED_SHAPES,
  isInside,
  judgeCommand,
  riskAtLeast,
  strongerRisk,
  type Command,
  type PermittedCommand,
} from '../src/core/planning/command-policy'

/**
 * The command policy (E1-T4).
 *
 * > The extension may execute a command only if **all** of these hold:
 * > 1. allowlisted by shape · 2. bound to the discovered project ·
 * > 3. approved by a person · 4. within the risk the approval covers
 *
 * This module answers the **first two**. The third and fourth are the
 * gate's, and the order between them is the order of the list: **a command
 * that is not allowlisted never reaches the person**, because there is
 * nothing to approve.
 *
 * ## Rule 9
 *
 * Each check is a guard, and each guard is shown here failing: a command the
 * project did not declare, a command whose shape the extension does not know,
 * a destructive command, a working directory outside the workspace, and an
 * argument that points out of it. **A guard with no failing case is not a
 * guard**, so every one of them has a case that must refuse.
 */

/** The workspace every test in this file happens in. */
const WORKSPACE = '/workspace/project'

/** A command the project declared. */
function declared(
  argv: readonly string[],
  overrides: Partial<PermittedCommand> = {},
): PermittedCommand {
  return {
    id: 'declared',
    command: { argv: [...argv], cwd: WORKSPACE },
    risk: 'write',
    kind: 'test',
    source: 'package.json#scripts.test',
    // **The binding is not this module's business.** The policy matches the
    // argv and nothing else — **the binding is derived from the argv**, at
    // the spawn, by the executor (`../execution/executor.ts`). So a fixture
    // may say anything here; it changes nothing about what the policy does.
    binding: { kind: 'argv' },
    ...overrides,
  }
}

/** Judge one command against one declared list. */
function judge(argv: readonly string[], permitted: readonly PermittedCommand[]) {
  return judgeCommand({
    command: { argv: [...argv], cwd: WORKSPACE },
    workspaceRoot: WORKSPACE,
    permitted,
  })
}

describe('a command the project did not declare is refused', () => {
  it('refuses a command nobody wrote down', () => {
    const verdict = judge(['npm', 'run', 'deploy'], [declared(['npm', 'test'])])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_DECLARED')
  })

  it('refuses a declared command that would run somewhere else', () => {
    const verdict = judgeCommand({
      command: { argv: ['npm', 'test'], cwd: '/somewhere/else' },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    // The more specific refusal wins: the project did declare it, but it
    // would run outside the workspace.
    expect(verdict.code).toBe('OUTSIDE_WORKSPACE')
  })

  it('refuses a declared command with one argument changed', () => {
    const verdict = judge(['npm', 'test', '--coverage'], [declared(['npm', 'test'])])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_DECLARED')
  })
})

describe('a command whose shape the extension does not know is refused', () => {
  it('refuses a shape that is not on the list', () => {
    const verdict = judge(['my-own-runner', 'test'], [declared(['my-own-runner', 'test'])])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('UNKNOWN_SHAPE')
  })

  it('names a destructive shape as destructive, not merely unknown', () => {
    const verdict = judge(['git', 'push'], [declared(['git', 'push'])])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
    expect(verdict.reason).toContain('destructive')
  })

  it('refuses npm publish even when the project declared it', () => {
    const verdict = judge(['npm', 'publish'], [declared(['npm', 'publish'])])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
  })
})

describe('the command stays inside the workspace', () => {
  it('refuses a working directory outside the workspace', () => {
    const verdict = judgeCommand({
      command: { argv: ['npm', 'test'], cwd: '/etc' },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('OUTSIDE_WORKSPACE')
  })

  it('refuses an argument that points outside the workspace', () => {
    const permitted = [declared(['vitest', 'run', '--config', '/etc/passwd'])]
    const verdict = judge(['vitest', 'run', '--config', '/etc/passwd'], permitted)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ARGUMENT_OUTSIDE_WORKSPACE')
    expect(verdict.reason).toContain('/etc/passwd')
  })

  it('refuses an argument that climbs out of the workspace', () => {
    const permitted = [declared(['vitest', 'run', '../secrets'])]
    const verdict = judge(['vitest', 'run', '../secrets'], permitted)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ARGUMENT_OUTSIDE_WORKSPACE')
  })

  it('refuses a path hidden behind a flag\'s equals sign', () => {
    const permitted = [declared(['vitest', 'run', '--config=/etc/passwd'])]
    const verdict = judge(['vitest', 'run', '--config=/etc/passwd'], permitted)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ARGUMENT_OUTSIDE_WORKSPACE')
  })

  it('does not mistake a bare flag for a path', () => {
    const permitted = [declared(['vitest', 'run', '--watch'])]
    const verdict = judge(['vitest', 'run', '--watch'], permitted)
    expect(verdict.ok).toBe(true)
  })

  it('accepts a path inside the workspace', () => {
    const permitted = [declared(['vitest', 'run', '--config', 'vitest.config.ts'])]
    const verdict = judge(['vitest', 'run', '--config', 'vitest.config.ts'], permitted)
    expect(verdict.ok).toBe(true)
  })
})

describe('the risk class is the stronger of the two', () => {
  it('keeps the write of a test command', () => {
    const verdict = judge(['npm', 'test'], [declared(['npm', 'test'])])
    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.risk).toBe('write')
  })

  it('keeps a write the project declared over a read the shape allows', () => {
    const verdict = judge(['tsc', '--noEmit'], [
      declared(['tsc', '--noEmit'], { risk: 'write' }),
    ])
    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.risk).toBe('write')
  })

  it('keeps a read the project declared under a write shape', () => {
    const verdict = judge(['npm', 'run', 'typecheck'], [
      declared(['npm', 'run', 'typecheck'], { risk: 'read' }),
    ])
    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    // `npm run` may run anything, so the shape's floor is the honest one.
    expect(verdict.risk).toBe('write')
  })

  it('orders the classes: read is weaker than write, write than destructive', () => {
    expect(riskAtLeast('write', 'read')).toBe(true)
    expect(riskAtLeast('read', 'write')).toBe(false)
    expect(riskAtLeast('destructive', 'write')).toBe(true)
    expect(strongerRisk('read', 'write')).toBe('write')
    expect(strongerRisk('destructive', 'write')).toBe('destructive')
  })
})

describe('a command of another shape is refused', () => {
  it('refuses a command that carries a field of its own', () => {
    // The command is the extension's own shape, so a field the shape does
    // not have is a command nobody designed — and the schema says so.
    const verdict = judgeCommand({
      command: { argv: ['npm', 'test'], cwd: WORKSPACE, shell: true } as unknown as Command,
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })

  it('refuses a command with no arguments at all', () => {
    const verdict = judgeCommand({
      command: { argv: [], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MALFORMED')
  })
})

describe('the allowlist is a list, not a promise', () => {
  it('holds only shapes that look at the project', () => {
    for (const shape of ALLOWED_SHAPES) {
      expect(
        /^(npm|pnpm|yarn|vitest|jest|playwright|pytest|cargo|go|make|tsc|eslint|typecheck)/.test(
          shape.id,
        ),
        `${shape.id} is not a runner the extension knows`,
      ).toBe(true)
    }
  })

  it('has no shape that removes something', () => {
    for (const shape of ALLOWED_SHAPES) {
      expect(shape.id).not.toContain('rm')
      expect(shape.id).not.toContain('push')
      expect(shape.id).not.toContain('publish')
      expect(shape.id).not.toContain('clean')
      expect(shape.id).not.toContain('prune')
    }
  })

  it('knows that isInside is not fooled by a shared prefix', () => {
    expect(isInside('/workspace/project', '/workspace/project/src/a.js')).toBe(true)
    expect(isInside('/workspace/project', '/workspace/project-other/a.js')).toBe(false)
    expect(isInside('/workspace/project', '/workspace/project')).toBe(true)
  })
})
