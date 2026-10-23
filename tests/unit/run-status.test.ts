import { describe, expect, it } from 'vitest'

import {
  allowedTransitions,
  canTransition,
  isTerminal,
  transition,
  RUN_STATUSES,
  type RunStatus,
} from '@/domain/runs/run-status'

describe('run lifecycle', () => {
  it('walks the happy path from planning to completion', () => {
    const path = ['planned', 'running', 'verifying', 'reporting', 'completed'] as const
    let status: RunStatus = path[0]
    for (const next of path.slice(1)) {
      expect(canTransition(status, next)).toBe(true)
      status = transition(status, next)
    }
    expect(status).toBe('completed')
  })

  it('refuses illegal transitions instead of silently accepting them', () => {
    expect(() => transition('planned', 'completed')).toThrow(/Illegal run transition/)
    expect(canTransition('completed', 'running')).toBe(false)
    expect(canTransition('reporting', 'running')).toBe(false)
  })

  it('treats every terminal status as final', () => {
    for (const status of RUN_STATUSES.filter((s) => isTerminal(s))) {
      expect(allowedTransitions(status)).toHaveLength(0)
    }
    expect(isTerminal('running')).toBe(false)
    expect(isTerminal('infra_failure')).toBe(true)
  })

  it('can record an infrastructure failure from any active stage', () => {
    // A crashed browser must be recordable without faking a completed run.
    for (const from of ['planned', 'running', 'verifying', 'reporting'] as const) {
      expect(canTransition(from, 'infra_failure') || canTransition(from, 'blocked')).toBe(true)
    }
  })

  it('never lets a completed run go back to running', () => {
    expect(transition('running', 'verifying')).toBe('verifying')
    expect(canTransition('reporting', 'running')).toBe(false)
  })
})