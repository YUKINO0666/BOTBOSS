import { beforeEach, describe, expect, it } from 'vitest'

import type { ExplorationSuggestion } from '@/domain/exploration/suggestion'
import { scriptedSuggestions } from '@/domain/exploration/scripted-suggestions'
import type { SuggestionSource } from '@/domain/exploration/suggestion-source'
import { planDigest } from '@/domain/plans/plan'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import type { PersonScope } from '@/domain/people/scope'
import type { VerificationReport } from '@/domain/verification/verifier'
import { fingerprint } from '@/runner/evidence/digest'
import {
  ArenaSuggestions,
  clearPendingSuggestions,
  type ExecutePlan,
} from '@/runner/orchestrator/arena-suggestions'
import { clearRunRecords, findRunRecord, recordRun } from '@/runner/orchestrator/run-records'
import { clearWorlds, rememberWorld } from '@/runner/orchestrator/shop-worlds'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The arena's suggestions: what a run found, and what could be tried next.
 *
 * The three bounds of M3-T4 are what this file is about — the scope, the
 * budget, and the confirmation — and so is the one rule that makes the
 * approval worth something: **the browser names a suggestion, and the server
 * runs the copy it issued.** A client that could send a suggestion of its own
 * making would make the approval a formality.
 *
 * No browser is launched: the executor is injected, so the seam can be tested
 * on its own.
 */

/** A run, as the orchestrator would have returned it. */
function fakeRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
  return {
    runId: 'run-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101',
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    budget: DEFAULT_RUN_BUDGET,
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes: [],
    actionsUsed: 11,
    elapsedMs: 42,
    evidence: {
      plan: { saved: true, path: 'storage/runs/x/plan.json' },
      verification: { saved: true, path: 'storage/runs/x/verification.json' },
      logged: 11,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
    ...overrides,
  }
}

/** A run that checked something, so the proposer has evidence to read. */
function runWithACheck(): OrchestratedRun {
  const verification: VerificationReport = {
    checks: [
      {
        index: 0,
        check: { kind: 'amounts_match', terms: [{ step: 1, sign: 1 }], total: 2, tolerance: 0.01 },
        strength: 'rule',
        verdict: { verdict: 'fail', reason: 'the total is not the sum of the lines above it' },
        evidenceCount: 2,
      },
    ],
    outcome: 'finding',
    classification: 'confirmed_failure',
    summary: 'the total does not add up',
  }

  return fakeRun({ verification })
}

/** An executor that records what it was asked to run. */
function executorFor(): {
  execute: ExecutePlan
  calls: Parameters<ExecutePlan>[0][]
} {
  const calls: Parameters<ExecutePlan>[0][] = []
  const execute: ExecutePlan = async (input) => {
    calls.push(input)
    return fakeRun({
      runId: input.runId,
      plannerMode: input.plannerMode,
      budget: input.budget ?? DEFAULT_RUN_BUDGET,
      actionsUsed: input.plan.steps.length,
    })
  }
  return { execute, calls }
}

/** A source that answers with whatever the test wants it to answer with. */
function sourceFor(suggestions: readonly ExplorationSuggestion[]): SuggestionSource {
  return {
    mode: 'scripted',
    suggest: async () => ({ ok: true, mode: 'scripted', suggestions }),
  }
}

/** A suggestion with whatever the test wants changed about it. */
function suggestionWith(overrides: Partial<ExplorationSuggestion> = {}): ExplorationSuggestion {
  return {
    origin: 'explorer',
    title: 'A suggestion',
    why: 'because the run found something worth looking at',
    ambiguous: false,
    steps: [
      { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
      { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
    ],
    checks: [{ kind: 'element_present', step: 1 }],
    ...overrides,
  }
}

beforeEach(() => {
  clearPendingSuggestions()
  clearRunRecords()
  clearWorlds()
})

describe('asking for suggestions', () => {
  it('refuses a run it does not know', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source: sourceFor([]) })

    const outcome = await arena.suggest('run-nobody-knows')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_RUN')
  })

  it('refuses a run that did not say which mission it was for', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source: sourceFor([]) })
    recordRun(fakeRun({ missionId: undefined }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_MISSION')
  })

  it('shows the suggestions the source proposed', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source: sourceFor([suggestionWith()]) })
    recordRun(fakeRun(), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('scripted')
    expect(outcome.suggestions).toHaveLength(1)
    expect(outcome.suggestions[0]?.title).toBe('A suggestion')
    expect(outcome.suggestions[0]?.actions).toBe(2)
    expect(outcome.remainingActions).toBe(19)
  })

  it('shows the run’s own evidence to the proposer, and not the run’s conclusion', async () => {
    const { execute } = executorFor()
    const seen: { checks?: unknown; visited?: unknown } = {}
    const source: SuggestionSource = {
      mode: 'scripted',
      suggest: async (request) => {
        seen.checks = request.evidence.checks
        seen.visited = request.evidence.visited
        return { ok: true, mode: 'scripted', suggestions: [] }
      },
    }
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source })
    recordRun(runWithACheck(), Date.now())

    await arena.suggest('run-1')

    expect(Array.isArray(seen.checks)).toBe(true)
    expect((seen.checks as { says: string }[])[0]?.says).toContain('total')
    expect(seen.visited).toEqual([])
  })

  it('refuses a suggestion that needs more actions than the run had left, and says why', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    // 29 of 30 actions used: one left, and the suggestion needs two.
    recordRun(fakeRun({ actionsUsed: 29 }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.suggestions).toHaveLength(0)
    expect(outcome.refused).toHaveLength(1)
    expect(outcome.refused[0]?.code).toBe('BUDGET_EXHAUSTED')
    expect(outcome.refused[0]?.reason).toContain('2 actions')
  })

  it('refuses a suggestion that leaves the target, and shows the refusal', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([
        suggestionWith({
          steps: [
            { action: { type: 'navigate', url: 'http://example.com/' }, risk: 'read' },
            { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
          ],
        }),
      ]),
    })
    recordRun(fakeRun(), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.suggestions).toHaveLength(0)
    expect(outcome.refused[0]?.code).toBe('OUT_OF_SCOPE')
  })

  it('refuses when the source could not answer, and says why', async () => {
    const { execute } = executorFor()
    const source: SuggestionSource = {
      mode: 'llm',
      suggest: async () => ({
        ok: false,
        code: 'NO_MODEL',
        reason: 'the model could not be asked: the key was refused',
      }),
    }
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source })
    recordRun(fakeRun(), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toContain('key was refused')
  })
})

describe('approving a suggestion', () => {
  it('refuses an approval from somebody who did not get the suggestion', async () => {
    // The suggestion store is one of the three **process-wide** stores, so it
    // holds a value rather than a row — and it asks who owns the thing it is
    // holding (M8-T2, D-076). The suggestion is Ada's: she asked for it, from
    // her own run, and it was built from her run's evidence. Grace naming its
    // id must not be enough — and Grace's attempt must not take it away from
    // Ada either.
    //
    // Mutation: `#find` dropping the ownership check makes this red.
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    const ada: PersonScope = { personId: 'ada', includesUnowned: false }
    const grace: PersonScope = { personId: 'grace', includesUnowned: false }

    recordRun(fakeRun(), Date.now(), 'ada')
    const asked = await arena.suggest('run-1', undefined, ada)
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    const outcome = await arena.confirm(id, 'Grace', undefined, grace)

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_SUGGESTION')
    expect(calls).toHaveLength(0)

    // And the stranger's attempt did not take it away: the owner may still
    // approve it.
    const owned = await arena.confirm(id, 'Ada', undefined, ada)
    expect(owned.ok).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('refuses a suggestion it does not know', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source: sourceFor([]) })

    const outcome = await arena.confirm('sug-nobody-knows', 'the tester')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_SUGGESTION')
  })

  it('refuses an approval that names nobody', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source: sourceFor([]) })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    const outcome = await arena.confirm(id, '   ')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_NAME')
  })

  it('forgets a suggestion nobody approved in time', async () => {
    const { execute } = executorFor()
    let clock = 1_000_000
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
      now: () => clock,
      pendingTtlMs: 1000,
    })
    recordRun(fakeRun(), clock)
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    clock += 2000

    const outcome = await arena.confirm(id, 'the tester')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_SUGGESTION')
  })

  it('runs the server’s own copy of the suggestion, not the browser’s', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    const outcome = await arena.confirm(id, 'the tester')

    expect(outcome.ok).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0]?.plan.steps).toHaveLength(2)
    expect(calls[0]?.plan.missionId).toBe('m1-price-check')
    expect(calls[0]?.confirmation.by).toBe('the tester')
  })

  it('binds the approval to the plan that ran, so the two cannot come apart', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    await arena.confirm(id, 'the tester')

    const plan = calls[0]?.plan
    if (plan === undefined) throw new Error('no plan was run')
    expect(calls[0]?.confirmation.digest).toBe(planDigest(plan, fingerprint))
  })

  it('records the follow-up run, so a suggestion may follow a suggestion', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    await arena.confirm(id, 'the tester')

    const runId = calls[0]?.runId
    if (runId === undefined) throw new Error('no run was made')
    expect(findRunRecord(runId, Date.now())).toBeDefined()
  })

  it('stands the follow-up run in the world the run it follows stood in', async () => {
    // A follow-up run carries on from the run it follows (M3-T4, M7), so it
    // has to carry on into the **same shop**. A suggestion that says "the
    // customer has a record of their own order" is a suggestion about *that*
    // customer's shop; a follow-up in a fresh world would find nothing — and
    // would report the nothing as a finding.
    //
    // Mutation: `confirm` dropping the parent's world makes this red.
    const world = '11111111-2222-4333-8444-555555555555'
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    rememberWorld('run-1', world, Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    await arena.confirm(id, 'the tester')

    expect(calls[0]?.shop?.worldId).toBe(world)
  })

  it('stands a follow-up in no world at all when the run it follows stood in none', async () => {
    // A run that never opened a browser — a refused plan, say — has no world.
    // The follow-up must not be handed a world of its own making: a world it
    // was not given is a shop nobody chose.
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    await arena.confirm(id, 'the tester')

    expect(calls[0]?.shop).toBeUndefined()
  })

  it('bounds the follow-up run by the actions the run had left', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([suggestionWith()]),
    })
    recordRun(fakeRun({ actionsUsed: 11 }), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    await arena.confirm(id, 'the tester')

    expect(calls[0]?.budget?.maxActions).toBe(19)
  })

  it('needs a reason when the suggestion may change the target', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([
        suggestionWith({
          steps: [
            { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
            {
              action: { type: 'click', selector: '#buy' },
              risk: 'write',
              why: 'put something in the basket',
            },
            { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
          ],
          checks: [{ kind: 'element_present', step: 2 }],
        }),
      ]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    expect(asked.suggestions[0]?.confirmation).toBe('explicit')

    const outcome = await arena.confirm(id, 'the tester')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_REASON')
    expect(outcome.reason).toContain('reason')
  })

  it('runs it when the reason is given', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([
        suggestionWith({
          steps: [
            { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/` }, risk: 'read' },
            {
              action: { type: 'click', selector: '#buy' },
              risk: 'write',
              why: 'put something in the basket',
            },
            { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
          ],
          checks: [{ kind: 'element_present', step: 2 }],
        }),
      ]),
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    const outcome = await arena.confirm(id, 'the tester', 'because the basket is the interesting part')

    expect(outcome.ok).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('never shows the text a suggestion types', async () => {
    // A suggestion may sign in — the gate suggestion types a password — and
    // the view travels to the browser, so the text must not be in it (D-036).
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: sourceFor([
        suggestionWith({
          steps: [
            { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/login` }, risk: 'read' },
            {
              action: { type: 'fill', selector: '#password', text: 'hunter2-the-password' },
              risk: 'read',
            },
            { action: { type: 'read_text', selector: 'h1' }, risk: 'read' },
          ],
          checks: [{ kind: 'element_present', step: 2 }],
        }),
      ]),
    })
    recordRun(fakeRun(), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    const shown = JSON.stringify(outcome.suggestions)
    expect(shown).not.toContain('hunter2-the-password')
    // The field is still named, so the person knows what would be typed into.
    expect(shown).toContain('#password')
  })

  it('says the follow-up run came from the same source the suggestion did', async () => {
    const { execute, calls } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: {
        mode: 'llm',
        suggest: async () => ({ ok: true, mode: 'llm', suggestions: [suggestionWith()] }),
      },
    })
    recordRun(fakeRun(), Date.now())
    const asked = await arena.suggest('run-1')
    if (!asked.ok) throw new Error('the suggestion was not prepared')
    const id = asked.suggestions[0]?.id ?? ''

    await arena.confirm(id, 'the tester')

    expect(calls[0]?.plannerMode).toBe('llm')
  })
})

describe('the scripted source', () => {
  it('suggests an explorer and a chaos tester for a mission the project ships', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: scriptedSuggestions(),
    })
    recordRun(fakeRun({ missionId: 'm1-price-check' }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.suggestions.map((suggestion) => suggestion.origin).sort()).toEqual([
      'chaos',
      'explorer',
    ])
  })

  it('gives only the role that was asked for', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: scriptedSuggestions(),
    })
    recordRun(fakeRun({ missionId: 'm1-price-check' }), Date.now())

    const outcome = await arena.suggest('run-1', 'chaos')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.suggestions).toHaveLength(1)
    expect(outcome.suggestions[0]?.origin).toBe('chaos')
  })

  it('refuses a mission the project ships no suggestion for', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: scriptedSuggestions(),
    })
    recordRun(fakeRun({ missionId: 'm1-not-a-mission' }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_MISSION')
  })
})

/**
 * **A mission of another app** ✅ ✅ — and the Explorer ✅ ✅.
 *
 * The Explorer's eyes are the **target's pages** ✅ ✅, and a mission of
 * another app ✅ ✅ is played on **that** app ✅ ✅ — so a suggestion written
 * from the pages the arena would read ✅ ✅ would be about the **shop** ✅ ⚠️ ✅
 * and not about the mission ✅ ⚠️ ✅ ✅.
 *
 * So the arena **refuses** ✅ ✅ — and it refuses **before it asks** ✅ ✅, so
 * no source is paid for an answer that would be thrown away ✅ ✅ ✅.
 *
 * **And the answer is the same whichever source is configured** ✅ ✅ (rule 8
 * ✅ ✅) ✅ ✅ — so the test asks a source that would answer **anything** ✅ ✅
 * and shows it was **never asked** ✅ ✅ ✅.
 */
describe('the Explorer after a mission of another app', () => {
  it('refuses, and says why, without asking the source', async () => {
    const { execute } = executorFor()
    let asked = 0
    const source: SuggestionSource = {
      mode: 'llm',
      suggest: async () => {
        asked += 1
        return { ok: true, mode: 'llm', suggestions: [suggestionWith()] }
      },
    }
    const arena = new ArenaSuggestions({ target: DEMO_TARGET, execute, source })
    recordRun(fakeRun({ missionId: 'm1-desk-day-total' }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_SUGGESTION')

    // **And the reason says which app** ✅ ✅ — a refusal with no reason
    // teaches nobody anything ✅ ✅ ✅.
    expect(outcome.reason).toContain('booking')

    // **And the source was never asked** ✅ ✅ — the answer is thrown away
    // before it is paid for ✅ ✅ ✅.
    expect(asked, 'the source was asked for a suggestion it could not give').toBe(0)
  })

  it('says the same thing whichever source is configured', async () => {
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: scriptedSuggestions(),
    })
    recordRun(fakeRun({ missionId: 'm1-desk-day-total' }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_SUGGESTION')
    expect(outcome.reason).toContain('booking')
  })

  it('says nothing of the kind for a mission of the shop’s own', async () => {
    // **The shop's missions are untouched** ✅ ✅ — the guard is about another
    // app's mission ✅ ✅ and no other ✅ ✅ ✅.
    const { execute } = executorFor()
    const arena = new ArenaSuggestions({
      target: DEMO_TARGET,
      execute,
      source: scriptedSuggestions(),
    })
    recordRun(fakeRun({ missionId: 'm1-price-check' }), Date.now())

    const outcome = await arena.suggest('run-1')

    expect(outcome.ok).toBe(true)
  })
})
