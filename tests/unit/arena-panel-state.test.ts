import { describe, expect, it } from 'vitest'

import {
  buildEvidenceView,
  actionsFromEntries,
  actionsFromLog,
  consoleFromLog,
  screenshotFromEntries,
  screenshotFromLog,
} from '@/domain/arena/evidence-view'
import { buildSquadState, SQUAD_ROLES } from '@/domain/arena/squad-state'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import type { RunSummary } from '@/domain/plans/plan-view'

/**
 * The two panels, and what they are allowed to say (M4-T1, M4-T3).
 *
 * The squad cards and the evidence panel are pure builders: facts in, words
 * out. They were written for the arena's pages and proved only by the e2e —
 * which means a guard in them could not be broken on purpose and watched go
 * red (rule 9). These tests are that watch.
 *
 * Every test names the mutation that would turn it red.
 */

/** The squad's cards, in the order the spec lists them. */
function cards(phase: Parameters<typeof buildSquadState>[0]['phase'], rest: Partial<Parameters<typeof buildSquadState>[0]> = {}) {
  return buildSquadState({ phase, ...rest })
}

/** One card's words, by role — the English half. */
function wordsOf(members: ReturnType<typeof buildSquadState>, key: string): string {
  const member = members.find((candidate) => candidate.key === key)
  expect(member, `there is no card for "${key}"`).toBeDefined()
  return member?.words ?? ''
}

/** The status of one card, by role. */
function statusOf(members: ReturnType<typeof buildSquadState>, key: string): string {
  const member = members.find((candidate) => candidate.key === key)
  expect(member, `there is no card for "${key}"`).toBeDefined()
  return member?.status ?? ''
}

// --- the squad ---------------------------------------------------------------

describe('the squad cards', () => {
  it('are the four roles the spec names, in the spec’s order', () => {
    // Mutation: a role being dropped from the list makes this red — the panel
    // would show three agents where the spec names four.
    const members = cards('idle')
    expect(members.map((member) => member.key)).toEqual(['planner', 'explorer', 'chaos', 'verifier'])
    expect(SQUAD_ROLES.map((role) => role.role)).toEqual([
      'Planner',
      'Explorer',
      'Chaos Tester',
      'Verifier',
    ])
  })

  it('say what each role does, in both languages', () => {
    // Mutation: a duty being dropped makes this red — a card that does not say
    // what it is for is a card with nothing on it.
    for (const member of cards('idle')) {
      expect(member.duty.length).toBeGreaterThan(10)
      expect(member.dutyTh.length).toBeGreaterThan(10)
      expect(member.roleTh.length).toBeGreaterThan(2)
    }
  })

  it('say nothing is happening when nothing is happening', () => {
    // Mutation: the idle words being changed makes this red — a card that
    // claims activity when there is none invents it.
    const members = cards('idle')
    for (const member of members) {
      expect(member.status).toBe('idle')
    }
    expect(wordsOf(members, 'planner')).toBe('Idle — waiting for a confirmed plan')
    expect(wordsOf(members, 'explorer')).toBe('Idle — no approved plan to walk yet')
    expect(wordsOf(members, 'verifier')).toBe('Idle — nothing to check yet')
  })

  it('never claim a result while the run has not happened', () => {
    // Mutation: an outcome word appearing in an idle card makes this red.
    //
    // The vocabulary of §6 stage 5 is a vocabulary of **failures**, so these
    // are the words a card must not carry before anything has been judged.
    // ("a confirmed plan" is not one of them — that is about the player's
    // approval of a plan, not about a finding.)
    for (const member of cards('idle')) {
      const words = member.words.toLowerCase()
      expect(words).not.toContain('confirmed_failure')
      expect(words).not.toContain('suspected_defect')
      expect(words).not.toContain('failed')
      expect(words).not.toContain('defect')
    }
  })

  it('say the plan is waiting for the player once it is written', () => {
    // Mutation: the planner's status staying idle while a plan waits makes
    // this red — the card would not show that anything happened.
    const members = cards('prepared', { planSteps: 7 })
    expect(statusOf(members, 'planner')).toBe('done')
    expect(wordsOf(members, 'planner')).toContain('waiting for your approval')
    expect(wordsOf(members, 'planner')).toContain('7 steps')
    // …and the other cards are still idle: nothing has been walked yet.
    expect(statusOf(members, 'explorer')).toBe('idle')
    expect(statusOf(members, 'verifier')).toBe('idle')
  })

  it('say what the browser is doing while the run is going', () => {
    // Mutation: the running words being changed makes this red.
    const members = cards('running', { planSteps: 7 })
    expect(statusOf(members, 'explorer')).toBe('working')
    expect(wordsOf(members, 'explorer')).toBe('Walking the plan against the demo store')
    expect(statusOf(members, 'verifier')).toBe('working')
    expect(wordsOf(members, 'verifier')).toBe('Waiting for the run to finish')
  })

  it('carry the run’s own numbers once it is over', () => {
    // Mutation: the counts being dropped from the words makes this red — a
    // card that says "done" without a number proves nothing.
    const members = cards('done', {
      planSteps: 7,
      actionsUsed: 7,
      checks: [{ verdict: 'fail' }, { verdict: 'pass' }],
      classification: 'confirmed_failure',
    })
    expect(wordsOf(members, 'explorer')).toBe('Performed 7 actions in the browser')
    expect(wordsOf(members, 'verifier')).toContain('Judged 2 checks — 1 failed')
    expect(wordsOf(members, 'verifier')).toContain('confirmed_failure')
  })

  it('say a plan with no checks had nothing to judge', () => {
    // Mutation: the no-checks case falling into the "none failed" sentence
    // makes this red — that would claim a judgement that never happened.
    const members = cards('done', { actionsUsed: 3 })
    expect(wordsOf(members, 'verifier')).toBe(
      'The plan declared no checks, so there was nothing to judge',
    )
  })

  it('count in the singular when there is one', () => {
    // Mutation: the pluralisation being dropped makes this red.
    const members = cards('done', {
      planSteps: 1,
      actionsUsed: 1,
      checks: [{ verdict: 'pass' }],
    })
    expect(wordsOf(members, 'planner')).toContain('1 step')
    expect(wordsOf(members, 'planner')).not.toContain('1 steps')
    expect(wordsOf(members, 'explorer')).toBe('Performed 1 action in the browser')
    expect(wordsOf(members, 'verifier')).toContain('Judged 1 check — none of them failed')
  })

  it('count in the singular when one check of one failed', () => {
    // Mutation: the pluralisation in the "N failed" sentence being dropped
    // makes this red — the sentence that names a failure is the one a player
    // reads, and "1 checks" is not a number the card can say.
    const members = cards('done', {
      planSteps: 1,
      actionsUsed: 1,
      checks: [{ verdict: 'fail' }],
      classification: 'confirmed_failure',
    })
    expect(wordsOf(members, 'verifier')).toContain('Judged 1 check — 1 failed')
    expect(wordsOf(members, 'verifier')).not.toContain('1 checks')
  })

  it('report the suggestions the Explorer and the Chaos Tester offered', () => {
    // Mutation: the suggestion counts being dropped makes this red.
    const members = cards('done', { suggestions: { explorer: 1, chaos: 2 } })
    expect(statusOf(members, 'chaos')).toBe('done')
    expect(wordsOf(members, 'chaos')).toBe('Offered 1 exploration and 2 edge cases')
  })

  it('say nothing about suggestions when none were offered', () => {
    // Mutation: the chaos card claiming it offered something makes this red.
    const members = cards('done', { suggestions: { explorer: 0, chaos: 0 } })
    expect(wordsOf(members, 'chaos')).toBe(
      'Idle — the Explorer and the Chaos Tester speak after a run',
    )
    expect(statusOf(members, 'chaos')).toBe('idle')
  })

  it('say what was refused, and refuse every card', () => {
    // Mutation: the failure words being dropped makes this red — a card that
    // says nothing about why the run stopped is a card that hides it.
    const members = cards('failed', {
      failureReason: { en: 'the demo store did not answer', th: 'ร้านตัวอย่างไม่ตอบ' },
    })
    for (const member of members) {
      expect(member.status).toBe('refused')
      expect(member.words).toContain('the demo store did not answer')
    }
  })

  it('say the refusal in the room’s other language too', () => {
    // **The card speaks both languages** ✅ ✅ — and the reason it quotes ✅ ✅
    // comes with both ✅ ✅, so a Thai room reads a Thai reason ✅ ✅ and not an
    // English one inside a Thai sentence ✅ ✅ ⚠️ ✅ ✅.
    //
    // Mutation: the Thai half losing the reason makes this red.
    const members = cards('failed', {
      failureReason: { en: 'the demo store did not answer', th: 'ร้านตัวอย่างไม่ตอบ' },
    })
    for (const member of members) {
      expect(member.wordsTh).not.toBe('')
      expect(member.wordsTh).toContain('ร้านตัวอย่างไม่ตอบ')
      expect(member.wordsTh).not.toBe(member.words)
    }
  })
})

// --- the evidence panel ------------------------------------------------------

/** A plan, as the panel is given it. */
function aPlan() {
  return {
    steps: [
      { index: 0, action: 'navigate', target: 'http://127.0.0.1:3101/cart', risk: 'read' as const },
      { index: 1, action: 'click', target: '#buy', risk: 'write' as const },
      { index: 2, action: 'read_text', target: '#total', risk: 'read' as const },
    ],
    checks: [
      { index: 0, kind: 'amounts_match' as const, strength: 'rule' as const, says: 'the total is the sum' },
    ],
  }
}

/** A run, as the panel is given it once it is over. */
function aRun(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    runId: 'run-1',
    plannerMode: 'scripted',
    status: 'completed',
    stopReason: 'finished',
    stopDetail: 'the plan finished',
    actionsUsed: 2,
    maxActions: 30,
    elapsedMs: 1200,
    outcome: 'finding',
    summary: 'one thing was found',
    checks: [
      {
        index: 0,
        kind: 'amounts_match',
        strength: 'rule',
        says: 'the total is the sum',
        verdict: 'fail',
        reason: 'the total was 50 and the lines came to 100',
        evidenceCount: 2,
      },
    ],
    steps: [
      { index: 0, action: 'navigate', target: 'http://127.0.0.1:3101/cart', status: 'ok' },
      { index: 1, action: 'click', target: '#buy', status: 'failed', reason: 'the button was not there' },
    ],
    evidence: {
      plan: { saved: true, path: 'runs/run-1/plan.json' },
      verification: { saved: true, path: 'runs/run-1/verification.json' },
      logged: 2,
      refused: 0,
      items: [
        { kind: 'screenshot', path: 'runs/run-1/screenshots/cart.png' },
        { kind: 'log', path: 'runs/run-1/console.log' },
      ],
    },
    ...overrides,
  } as RunSummary
}

describe('the evidence panel', () => {
  it('shows the browser’s next step while the run is going', () => {
    // Mutation: the current action being the plan's first step, or nothing at
    // all, makes this red — the panel would show the wrong action.
    const view = buildEvidenceView({
      phase: 'running',
      plan: aPlan(),
      live: {
        runId: 'run-1',
        actions: [{ index: 1, type: 'navigate', target: 'http://127.0.0.1:3101/cart', status: 'ok' }],
        console: [],
      },
    })

    expect(view.current).toEqual({
      index: 2,
      type: 'click',
      target: '#buy',
      status: 'running',
    })
  })

  it('does not guess what comes next when the plan says nothing', () => {
    // Mutation: a made-up current action makes this red — a panel that shows
    // an action that never happened is a panel of fiction (rule 7).
    const view = buildEvidenceView({
      phase: 'running',
      plan: { steps: [], checks: [] },
      live: { runId: 'run-1', actions: [], console: [] },
    })

    expect(view.current).toBeUndefined()
  })

  it('shows the last action once the run is over', () => {
    // Mutation: the current action being dropped after the run makes this red.
    const view = buildEvidenceView({ phase: 'done', run: aRun() })

    expect(view.current).toEqual({
      index: 2,
      type: 'click',
      target: '#buy',
      status: 'failed',
      reason: 'the button was not there',
    })
  })

  it('counts the actions from one', () => {
    // Mutation: the counting starting at zero makes this red — the panel's
    // numbers would not be the run's.
    const view = buildEvidenceView({ phase: 'done', run: aRun() })

    expect(view.history.map((action) => action.index)).toEqual([1, 2])
    expect(view.history.map((action) => action.status)).toEqual(['ok', 'failed'])
  })

  it('lists the failures, and only the failures', () => {
    // Mutation: the errors list carrying the actions that worked makes this red.
    const view = buildEvidenceView({ phase: 'done', run: aRun() })

    expect(view.errors).toEqual([{ index: 2, reason: 'the button was not there' }])
  })

  it('shows what the plan expected and what came of it', () => {
    // Mutation: the expected list being dropped makes this red — the panel
    // would show a result with nothing to compare it against.
    const view = buildEvidenceView({ phase: 'done', plan: aPlan(), run: aRun() })

    expect(view.expected).toEqual([
      { index: 1, says: 'the total is the sum', strength: 'rule' },
    ])
    expect(view.actual).toEqual([
      {
        index: 1,
        verdict: 'fail',
        reason: 'the total was 50 and the lines came to 100',
      },
    ])
  })

  it('points at the artefacts the store holds', () => {
    // Mutation: the artefacts being dropped makes this red.
    const view = buildEvidenceView({ phase: 'done', run: aRun() })

    expect(view.artefacts).toEqual([
      { kind: 'screenshot', path: 'runs/run-1/screenshots/cart.png' },
      { kind: 'log', path: 'runs/run-1/console.log' },
    ])
    expect(view.screenshot).toBe('runs/run-1/screenshots/cart.png')
  })

  it('shows no picture when the store holds none', () => {
    // Mutation: a picture being invented makes this red — evidence that does
    // not exist is never shown as evidence (rule 7).
    const view = buildEvidenceView({
      phase: 'done',
      run: aRun({ evidence: { plan: { saved: false }, verification: { saved: false }, logged: 0, refused: 1 } } as Partial<RunSummary>),
    })

    expect(view.screenshot).toBeUndefined()
  })

  it('never shows the text a plan typed', () => {
    // Mutation: the typed text being carried into the panel makes this red —
    // the panel is a public page and the text may be a password (D-036).
    const view = buildEvidenceView({
      phase: 'running',
      plan: aPlan(),
      live: {
        runId: 'run-1',
        actions: [
          {
            index: 1,
            type: 'fill',
            target: '#password',
            status: 'ok',
          },
        ],
        console: [],
      },
    })

    expect(JSON.stringify(view)).not.toContain('hunter2')
    expect(view.history[0]?.target).toBe('#password')
  })

  it('never shows a bare value, even when there is nothing else to show', () => {
    // Mutation: the `value` branch coming back into `targetOf` makes this red.
    //
    // Every action the runner writes that carries a value also carries a
    // selector, so the selector is what the panel shows and the value is
    // never reached. But a line that carries a value and **nothing else** is a
    // line the panel cannot vouch for — the value may be the text a plan
    // typed, and the panel is a public page (D-036). So the panel shows no
    // target at all rather than showing a secret.
    const entries: ActionLogEntry[] = [
      {
        at: 1,
        action: { type: 'fill', value: 'hunter2' },
        outcome: { status: 'ok', result: { type: 'fill' } },
      },
    ] as unknown as ActionLogEntry[]

    const actions = actionsFromEntries(entries)

    expect(actions).toHaveLength(1)
    expect(actions[0]?.target).toBeUndefined()
    expect(JSON.stringify(actions)).not.toContain('hunter2')
  })

  it('shows a needle as its shape, and never as itself', () => {
    // Mutation: the needle's own text being shown makes this red — the needle
    // a scan looks for may *be* the credential (M3-T7).
    //
    // The action is a `read_source` with a needle and **no** url, which is the
    // shape the runner writes: the needle is the only thing that action names.
    // The panel must show the needle's **shape** — how long it was — and
    // never the needle itself.
    const entries: ActionLogEntry[] = [
      {
        at: 1,
        action: {
          type: 'read_source',
          contains: { length: 12, fingerprint: 'abc123' },
        },
        outcome: {
          status: 'ok',
          result: { type: 'read_source', length: 4, truncated: false, text: { length: 4, fingerprint: 'def456' } },
        },
      },
    ] as unknown as ActionLogEntry[]

    const actions = actionsFromEntries(entries)
    expect(actions).toHaveLength(1)
    expect(actions[0]?.target).toBe('a needle of 12 characters')
    // And the digest is not the needle either.
    expect(actions[0]?.target).not.toContain('abc123')
  })
})

describe('the panel’s reading of the run’s own log', () => {
  it('skips a line it cannot read, rather than inventing an action', () => {
    // Mutation: an unreadable line becoming an action makes this red.
    const actions = actionsFromLog([
      'not json at all',
      JSON.stringify({
        action: { type: 'navigate', url: 'http://127.0.0.1:3101/cart' },
        outcome: { status: 'ok', result: { type: 'navigate' } },
      }),
    ])

    expect(actions).toHaveLength(1)
    expect(actions[0]).toEqual({
      index: 1,
      type: 'navigate',
      target: 'http://127.0.0.1:3101/cart',
      status: 'ok',
    })
  })

  it('reads the console messages, and only the ones that are messages', () => {
    // Mutation: a junk line becoming a console message makes this red.
    const messages = consoleFromLog([
      '',
      'not json',
      JSON.stringify({ type: 'error', text: 'the cart is empty' }),
      JSON.stringify({ type: 'error' }),
    ])

    expect(messages).toEqual([{ type: 'error', text: 'the cart is empty' }])
  })

  it('shows the last picture, and not one the store refused', () => {
    // Mutation: a refused screenshot being shown makes this red (rule 7).
    const entries = [
      {
        at: 1,
        action: { type: 'screenshot' },
        outcome: { status: 'ok', result: { type: 'screenshot', savedAs: 'runs/run-1/a.png' } },
      },
      {
        at: 2,
        action: { type: 'screenshot' },
        outcome: { status: 'failed', reason: 'the store refused the picture' },
      },
      {
        at: 3,
        action: { type: 'screenshot' },
        outcome: { status: 'ok', result: { type: 'screenshot', savedAs: 'runs/run-1/b.png' } },
      },
    ] as unknown as ActionLogEntry[]

    expect(screenshotFromEntries(entries)).toBe('runs/run-1/b.png')
    expect(screenshotFromLog([JSON.stringify(entries[0])])).toBe('runs/run-1/a.png')
  })
})
