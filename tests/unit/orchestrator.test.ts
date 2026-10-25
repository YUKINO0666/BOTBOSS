import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { confirmPlan, type PlanRequest, type TestPlan } from '@/domain/plans/plan'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import {
  RunOrchestrator,
  type ContextOpener,
} from '@/runner/orchestrator/run-orchestrator'

/**
 * The orchestrator, without a browser.
 *
 * The browser-backed proof — a mission walked against the real demo — lives in
 * `orchestrator-browser.test.ts`. This file is about the two things that must
 * happen **before** a browser is ever asked for anything:
 *
 * - a plan that was not confirmed does not run, and does not open a browser;
 * - a run that was refused still leaves a record of what it was asked to do,
 *   and that record never carries what the runner would have typed.
 */

/** A browser that must never be opened. */
function refuseBrowser(reason = 'the browser should not have been opened'): ContextOpener {
  return {
    openContext: async (runId) => {
      throw new Error(`${reason} (run "${runId}")`)
    },
  }
}

/** A stand-in digest, so the test does not depend on the crypto. */
const digest = (value: string): string => `digest-${value.length}`

let root = ''

afterEach(async () => {
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function openStore(): Promise<EvidenceStore> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-orchestrator-'))
  return EvidenceStore.open({ root })
}

function planWith(steps: TestPlan['steps']): TestPlan {
  return { missionId: 'm1-price-check', target: DEMO_TARGET, steps, checks: [] }
}

describe('the orchestrator and the gate', () => {
  it('refuses a plan that was never confirmed, without opening a browser', async () => {
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const request: PlanRequest = {
      plan: planWith([{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }]),
    }

    const run = await orchestrator.run({
      runId: 'blocked-1',
      request,
      plannerMode: 'scripted',
    })

    expect(run.status).toBe('blocked')
    expect(run.stop.reason).toBe('blocked')
    expect(run.actionsUsed).toBe(0)
    expect(run.outcomes).toEqual([])
    expect(run.gate).toBeDefined()
    expect(run.gate?.ok).toBe(false)
  })

  it('leaves a record of the plan it refused', async () => {
    // The refusal is evidence too: a reader has to be able to see what was
    // asked for and that nobody confirmed it.
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const run = await orchestrator.run({
      runId: 'blocked-2',
      request: { plan: planWith([{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }]) },
      plannerMode: 'scripted',
    })

    expect(run.evidence.plan.saved).toBe(true)
    const record = await store.readPlan('blocked-2')
    expect(record).toBeDefined()
    expect(record).toContain('m1-price-check')
    expect(record).not.toContain('"confirmation"')
  })

  it('records who confirmed the plan, and when', async () => {
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const plan = planWith([{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }])
    const confirmed = confirmPlan(plan, 'the tester', 1_700_000_000_000, digest)

    const run = await orchestrator.run({
      runId: 'confirmed-1',
      request: { plan, confirmation: confirmed.confirmation },
      plannerMode: 'scripted',
    })

    expect(run.evidence.plan.saved).toBe(true)
    const record = await store.readPlan('confirmed-1')
    expect(record).toContain('the tester')
    expect(record).toContain('1700000000000')
    expect(record).toContain('digest-')
  })

  it('never writes down the text the runner would have typed', async () => {
    // The rule from D-036: what the runner typed is replaced by a length and
    // a digest. The thing a plan types into a login form is a password.
    const store = await openStore()
    const orchestrator = new RunOrchestrator({
      browser: refuseBrowser(),
      evidence: store,
      fingerprint: digest,
    })

    const plan = planWith([
      { action: { type: 'fill', selector: '#password', text: 'hunter2-the-password' }, risk: 'read' },
    ])

    await orchestrator.run({
      runId: 'typed-1',
      request: { plan, confirmation: confirmPlan(plan, 'the tester', 1, digest).confirmation },
      plannerMode: 'scripted',
    })

    const record = await store.readPlan('typed-1')
    expect(record).toBeDefined()
    expect(record).not.toContain('hunter2-the-password')
    expect(record).toContain(`"length": ${'hunter2-the-password'.length}`)
  })

  it('says the run was scripted, so nobody reads it as a model\'s finding', async () => {
    const store = await openStore()
    const orchestrator = new RunOrchestrator({
      browser: refuseBrowser(),
      evidence: store,
      fingerprint: digest,
    })

    const plan = planWith([{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }])
    const run = await orchestrator.run({
      runId: 'scripted-1',
      request: { plan, confirmation: confirmPlan(plan, 'the tester', 1, digest).confirmation },
      plannerMode: 'scripted',
    })

    expect(run.plannerMode).toBe('scripted')
    const record = await store.readPlan('scripted-1')
    expect(record).toContain('"plannerMode": "scripted"')
  })
})

describe('the orchestrator and a browser that will not open', () => {
  it('is an infrastructure failure, not a finding', async () => {
    const store = await openStore()
    const orchestrator = new RunOrchestrator({
      browser: refuseBrowser('the browser is not installed'),
      evidence: store,
      fingerprint: digest,
    })

    const plan = planWith([{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }])
    const run = await orchestrator.run({
      runId: 'no-browser-1',
      request: { plan, confirmation: confirmPlan(plan, 'the tester', 1, digest).confirmation },
      plannerMode: 'scripted',
    })

    expect(run.status).toBe('infra_failure')
    expect(run.stop.reason).toBe('infra_failure')
    expect(run.stop.detail).toContain('the browser is not installed')
    expect(run.outcomes).toEqual([])
  })
})

describe('the orchestrator and a plan that is not a plan', () => {
  // M3-T3: "invalid plans rejected and repaired, never executed raw".
  //
  // The refusal has to happen **before** a browser is opened and before the
  // gate is asked, because neither of them can be the thing that notices a
  // plan nobody wrote: the gate judges meanings, and the executor judges
  // actions one at a time.
  it('refuses a plan with an action nobody wrote, without opening a browser', async () => {
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const plan = {
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      steps: [{ action: { type: 'evaluate', code: 'alert(1)' }, risk: 'read' }],
      checks: [],
    } as unknown as TestPlan

    const run = await orchestrator.run({
      runId: 'invalid-1',
      request: { plan },
      plannerMode: 'scripted',
    })

    expect(run.status).toBe('blocked')
    expect(run.stop.reason).toBe('blocked')
    expect(run.stop.detail).toContain('evaluate')
    expect(run.actionsUsed).toBe(0)
    expect(run.outcomes).toEqual([])
    // The gate was never asked: it judges meanings, and this was not a plan
    // to have a meaning.
    expect(run.gate).toBeUndefined()
  })

  it('refuses a plan with a check of a kind nobody wrote', async () => {
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const plan = {
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      steps: [{ action: { type: 'read_text', selector: 'h1' }, risk: 'read' }],
      checks: [{ kind: 'vibes', step: 0 }],
    } as unknown as TestPlan

    const run = await orchestrator.run({
      runId: 'invalid-2',
      request: { plan },
      plannerMode: 'scripted',
    })

    expect(run.status).toBe('blocked')
    expect(run.stop.detail).toContain('vibes')
  })

  it('refuses a plan that is not whole, because a repair is a change', async () => {
    // A step with no risk class is an omission the planner fills in before
    // the human is shown the plan. The orchestrator does not fill it in: a
    // change after the approval is a different plan from the approved one.
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const plan = {
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      steps: [{ action: { type: 'read_text', selector: 'h1' } }],
      checks: [],
    } as unknown as TestPlan

    const run = await orchestrator.run({
      runId: 'half-1',
      request: { plan },
      plannerMode: 'scripted',
    })

    expect(run.status).toBe('blocked')
    expect(run.stop.detail).toContain('not whole')
    expect(run.stop.detail).toContain('risk class')
  })

  it('leaves a record saying the plan was refused', async () => {
    // D-036's promise covers a refused run too, and a refused plan has a
    // record of its own shape: it was refused, and here is why.
    const store = await openStore()
    const orchestrator = new RunOrchestrator({ browser: refuseBrowser(), evidence: store })

    const plan = {
      missionId: 'm1-price-check',
      target: DEMO_TARGET,
      steps: [{ action: { type: 'evaluate', code: 'alert(1)' }, risk: 'read' }],
      checks: [],
    } as unknown as TestPlan

    await orchestrator.run({
      runId: 'invalid-3',
      request: { plan },
      plannerMode: 'scripted',
    })

    const record = await store.readPlan('invalid-3')
    expect(record).toBeDefined()
    expect(record).toContain('"refused": true')
    expect(record).toContain('evaluate')
    expect(record).toContain('"plannerMode": "scripted"')
    // The plan that was refused is not written down as a plan — it was not
    // one.
    expect(record).not.toContain('"steps"')
  })
})
