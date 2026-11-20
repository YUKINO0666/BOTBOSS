import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { RunSummaryView } from '@/app/arena/[missionId]/run-panel'
import type { RunSummary } from '@/domain/plans/plan-view'
import {
  describeRetention,
  planRetention,
  RETAINED_RUNS_PER_OWNER,
  type RetentionRun,
} from '@/domain/runs/retention'

/**
 * The bound on what a person keeps (D-143).
 *
 * ## What this file holds
 *
 * The **judgement**, and only the judgement: which of one owner's runs fall
 * beyond the bound, and which stay. It is pure — no database, no clock — so
 * every rule here can be read and argued about on its own.
 *
 * ## The rules, and why each one is here
 *
 * 1. **The newest are kept.** "Newest" is the order the run list already
 *    reads, so the bound keeps exactly what a reader would see at the top of
 *    their own list.
 * 2. **The order does not depend on the caller.** The judgement sorts the
 *    runs itself, so two callers cannot get two different answers from the
 *    same rows.
 * 3. **A tie has a total order.** Two runs that started in the same
 *    millisecond are separated by their id — otherwise the bound would keep a
 *    different one on every call, and the count would drift.
 * 4. **A bound that is not a bound is refused.** A cap below one, or a cap
 *    that is not a whole number, prunes **nothing**: a bound that keeps
 *    nothing is a bound that deletes everything.
 */

/** A run, at a given instant. */
function aRun(id: string, startedAt: number): RetentionRun {
  return { id, startedAt }
}

/** A list of runs, oldest first, one millisecond apart. */
function runs(count: number, prefix = 'run'): RetentionRun[] {
  return Array.from({ length: count }, (_, index) => aRun(`${prefix}-${index}`, 1_000 + index))
}

describe('the bound', () => {
  it('keeps the newest runs and prunes the rest, oldest first', () => {
    // Mutation: the judgement keeping the **oldest** runs makes this red — a
    // bound that keeps the old runs is a bound that deletes the new ones.
    const plan = planRetention(runs(5), 3)

    expect(plan.prune).toEqual(['run-0', 'run-1'])
    expect(plan.kept).toBe(3)
    expect(plan.refusal).toBeUndefined()
  })

  it('does not depend on the order the runs arrive in', () => {
    // Mutation: the judgement trusting the caller's order makes this red —
    // two callers reading the same rows would keep different runs.
    const ordered = runs(5)
    const shuffled = [ordered[3]!, ordered[0]!, ordered[4]!, ordered[1]!, ordered[2]!]

    expect(planRetention(shuffled, 3).prune).toEqual(planRetention(ordered, 3).prune)
  })

  it('separates two runs that started at the same instant by their id', () => {
    // Mutation: the judgement dropping the tie-break makes this red — the
    // order would not be total, and the bound would keep a different run on
    // every call.
    //
    // **The order is `id DESC`** — the same order SQLite gives the run list
    // (`ORDER BY started_at DESC, id DESC`) — so `run-b` is the newer of the
    // two and is the one that is kept.
    const sameInstant = [aRun('run-b', 1_000), aRun('run-a', 1_000)]

    expect(planRetention(sameInstant, 1).prune).toEqual(['run-a'])
    expect(planRetention([...sameInstant].reverse(), 1).prune).toEqual(['run-a'])
  })

  it('refuses a bound that is not a bound, and prunes nothing', () => {
    // Mutation: the judgement accepting a cap of zero makes this red — a
    // bound that keeps nothing deletes everything.
    const zero = planRetention(runs(5), 0)
    expect(zero.prune).toEqual([])
    expect(zero.kept).toBe(5)
    expect(zero.refusal).toBe('the bound must keep at least one run')

    // Mutation: the judgement accepting a fraction makes this red — a bound
    // that is not a whole number of runs is not a number of runs.
    const fraction = planRetention(runs(5), 2.5)
    expect(fraction.prune).toEqual([])
    expect(fraction.refusal).toBe('the bound must keep at least one run')
  })

  it('prunes nothing when the person is under the bound', () => {
    const plan = planRetention(runs(3), 10)

    expect(plan.prune).toEqual([])
    expect(plan.kept).toBe(3)
  })

  it('keeps 200 runs by default', () => {
    // The number the PM chose (D-143), and the one the arena's own docs say.
    expect(RETAINED_RUNS_PER_OWNER).toBe(200)

    const plan = planRetention(runs(250))
    expect(plan.kept).toBe(200)
    expect(plan.prune.length).toBe(50)
  })
})

describe('what the bound says', () => {
  it('says nothing when the bound held and nothing was removed', () => {
    // Mutation: the bound speaking when it has nothing to say makes this
    // red — a line about the bound on every run is a line nobody reads.
    expect(describeRetention({ pruned: 0 })).toBeUndefined()
  })

  it('names the bound and what it removed, in both languages', () => {
    const said = describeRetention({ pruned: 3 })

    expect(said?.en).toContain('200')
    expect(said?.en).toContain('3')
    expect(said?.th).toContain('200')
    expect(said?.th).toContain('3')
  })

  it('says why the bound could not be applied', () => {
    const said = describeRetention({ pruned: 0, reason: 'the database was locked' })

    expect(said?.en).toContain('the database was locked')
    expect(said?.th).toContain('the database was locked')
  })
})

describe('the screen draws the bound', () => {
  it('shows the line, and only when the bound has something to say', () => {
    // Mutation: the screen dropping the line makes this red — a bound that
    // says nothing on the screen is a bound the reader never hears about.
    const withBound = renderToStaticMarkup(
      createElement(RunSummaryView, {
        run: aSummary({ retention: { pruned: 2 } }),
        heading: 'the run',
        linkTestId: 'run-summary-link',
      }),
    )
    expect(withBound).toContain('data-testid="run-retention"')
    expect(withBound).toContain('2 older ones were removed')

    const withoutBound = renderToStaticMarkup(
      createElement(RunSummaryView, {
        run: aSummary({ retention: { pruned: 0 } }),
        heading: 'the run',
        linkTestId: 'run-summary-link',
      }),
    )
    expect(withoutBound).not.toContain('data-testid="run-retention"')
  })
})

/** A run's summary, as the panel draws it. */
function aSummary(over: { retention?: RunSummary['retention'] } = {}): RunSummary {
  return {
    runId: 'run-1',
    plannerMode: 'scripted',
    status: 'completed',
    stopReason: 'plan_complete',
    stopDetail: 'the plan finished',
    actionsUsed: 1,
    maxActions: 30,
    elapsedMs: 100,
    outcome: 'no_finding',
    summary: 'the run finished',
    checks: [],
    steps: [],
    evidence: {
      plan: { saved: true, path: 'runs/run-1/plan.json' },
      verification: { saved: true, path: 'runs/run-1/verification.json' },
      logged: 1,
      refused: 0,
    },
    ...over,
  }
}
