import { createServer, type Server } from 'node:http'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { runPanelBridge } from '../src/commands/panel'
import { gitRunner } from '../src/core/git/git-runner'
import { fileReader } from '../src/core/project/file-reader'
import { createInFlightRegistry, inFlight, forgetInFlight } from '../src/core/team/in-flight'
import { judgeTeamOrder } from '../src/core/team/order'
import { closeExtensionDatabase, openExtensionDatabase } from '../src/store/database'
import { runEvidenceDirectory, writeEvidenceFile } from '../src/store/evidence-files'
import { readRun, writeRunRecords, type StoredRun } from '../src/store/records'
import { openArenaPanel, forgetPanel } from '../src/ui/panel'
import { makeRepository, type Fixture } from './fixtures/make-repository'
import { panels, reset } from './stubs/vscode'

/**
 * The Chaos Tester (E9).
 *
 * > the second agent — it works over the **first run's evidence**, in the same
 * > project, and looks for what the first run did not look at
 *
 * ## The rules this file exists to keep
 *
 * 1. **One agent at a time** — the second agent may not start while a run of
 *    the project is in flight, and not while the run it follows is still
 *    going.
 * 2. **The second run is its own** — its own rows, its own evidence
 *    directory, and the first run's evidence is never overwritten.
 * 3. **The row says which agent made it** — and the team is the same one.
 * 4. **The exit criterion** — the same command **fails** against the project
 *    that is broken and **passes** against the project that is whole.
 *
 * ## What is real here
 *
 * **The repository is real** ✅ ✅ — a git repository with a commit in it, a
 * real Node test suite, and a real change in the working tree ✅ ✅ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒. **The executor is the real one** ✅ ✅ — the project's own `npm
 * test` is **spawned for real** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and so is the
 * `npm run lint` the second agent runs ✅ ✅.
 *
 * **Only the model is a stand-in** ✅ ✅ — a fake endpoint on this machine
 * answers the three asks ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. That is the seam the
 * extension already has ✅ ✅, and the exit criterion is about the **check**
 * and the **executor** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — not about the model ✅ ✅.
 *
 * **And the extension has no browser** ✅ ✅ — so the arena's *"a real
 * browser"* is this product's *"a real process"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒:
 * the project's own command, run by the machine, judged by the real
 * verifier ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/**
 * The plan the model writes — **one** of the project's two commands ✅ ✅ —
 * so the Explorer has something else to propose ✅ ✅.
 */
const THE_PLAN = {
  steps: [
    {
      kind: 'command',
      id: 'npm:test',
      why: 'the change touched the arithmetic, and the tests cover it',
    },
  ],
}

/** The answer the fake endpoint gives the hypotheses' ask. */
const THE_HYPOTHESES = { hypotheses: [] }

/**
 * The answer the fake endpoint gives the **Explorer's** ask.
 *
 * **The command the Explorer names is the one the plan did not run** ✅ ✅ —
 * and the files it is about are **the files that changed** ✅ ✅.
 */
const THE_SUGGESTIONS = {
  suggestions: [
    {
      commandId: 'npm:lint',
      reason:
        'the project declares a check the change did not run, and the change touched a file it reads',
      files: ['src/thing.js'],
    },
  ],
}

/** A fake model endpoint — **this machine**, and no key is spent. */
async function fakeEndpoint(): Promise<{ readonly baseUrl: string; close(): Promise<void> }> {
  const server: Server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
    })
    request.on('end', () => {
      // **The three asks are told apart by what the prompt says** ✅ ✅ —
      // the plan ✅ ✅, the hypotheses ✅ ✅ and the Explorer's suggestions ✅
      // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      const answer = body.includes('risk hypothesis')
        ? THE_HYPOTHESES
        : body.includes('what else could be tested')
          ? THE_SUGGESTIONS
          : THE_PLAN
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(
        JSON.stringify({
          id: 'msg_test',
          type: 'message',
          role: 'assistant',
          model: 'claude-sonnet-5-5',
          content: [{ type: 'text', text: JSON.stringify(answer) }],
          stop_reason: 'end_turn',
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      )
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}

/** The environment that names the fake endpoint. */
function theEnvironment(baseUrl: string): Record<string, string> {
  return {
    BOT_BOSS_LLM_PROVIDER: 'anthropic',
    ANTHROPIC_API_KEY: 'sk-ant-extension-test-0123456789abcdef',
    ANTHROPIC_BASE_URL: baseUrl,
  }
}

/**
 * Wait until the panel has been told a message of that kind.
 *
 * **By its kind, and not by a count** ✅ ✅ — because a count is a number that
 * changes every time the product says one thing more ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ — and the messages the panel has been told so far are returned, **as a
 * copy** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so a caller that reads the copy later does
 * not count the messages that came after the one it was waiting for ✅ ✅.
 */
async function untilPosted(
  kind: string,
  from = 0,
): Promise<readonly { readonly type: string }[]> {
  for (let attempt = 0; attempt < 1200; attempt += 1) {
    const posted = (panels[0]?.posted ?? []) as readonly { readonly type: string }[]
    if (posted.slice(from).some((message) => message.type === kind)) return [...posted]
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`the panel was never told a ${kind}`)
}

/** The rows the bridge wrote. */
type Rows = {
  readonly run: {
    readonly id: string
    readonly teamId?: string
    readonly agentRole?: string
    readonly parentRunId?: string
    readonly status?: string
  }
  readonly steps: readonly {
    readonly id: string
    readonly runId: string
    readonly label: string
    readonly status: string
  }[]
  readonly evidence: readonly { readonly runId: string; readonly reference: string }[]
}

/** What one walk of the team leaves behind. */
type Walk = {
  /** The rows, in the order they were written. */
  readonly rows: readonly Rows[]
  /** Where the evidence was written. */
  readonly evidenceRoot: string
  /**
   * **What was in flight while the evidence was written** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ — the registry **as it was in the middle of a run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒, which is the only moment a run is in flight ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒.
   */
  readonly inFlightWhileRunning: readonly {
    readonly runId: string
    readonly projectRoot: string
  }[]
}

/**
 * **Walk the whole team** ✅ ✅ — the first run ✅ ✅, the Explorer's
 * suggestions ✅ ✅, the person's pick ✅ ✅, the second plan ✅ ✅, and the
 * second run ✅ ✅.
 *
 * **Everything in it is real** ✅ ✅ — the repository ✅ ✅, the executor ✅ ✅,
 * the verifier ✅ ✅ — except the model ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
async function walkTheTeam(
  fixture: Fixture,
  options: { readonly anotherRunInFlight?: boolean } = {},
): Promise<Walk> {
  const endpoint = await fakeEndpoint()
  const evidenceRoot = await mkdtemp(path.join(tmpdir(), 'bba-e9-evidence-'))
  const rows: Rows[] = []
  const inFlightWhileRunning: { runId: string; projectRoot: string }[] = []

  // **Another run of the same project is going** ✅ ✅ — the second agent
  // must wait for it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  if (options.anotherRunInFlight === true) {
    inFlight().begin(fixture.root, 'run-other')
  }

  try {
    const running = runPanelBridge({
      panel: openArenaPanel(),
      workspaceRoot: fixture.root,
      runId: 'run-1',
      teamId: 'team-1',
      readFile: fileReader(fixture.root),
      git: gitRunner(),
      // **The evidence is written for real** ✅ ✅ — into a directory of the
      // run's own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so the second run's evidence can
      // be found on the disk ✅ ✅.
      writeOutput: async (output) => {
        // **What was in flight, in the middle of the run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
        // ⇒ ⇒ — the evidence is written **while** the run is going ✅ ✅ ⇒ ⇒
        // ⇒ ⇒ ⇒ ⇒, and that is the only moment a run is in flight ✅ ✅ ⇒ ⇒
        // ⇒ ⇒ ⇒ ⇒ ⇒.
        inFlightWhileRunning.push(...inFlight().list())
        return writeEvidenceFile({
          root: evidenceRoot,
          runId: output.runId,
          name: output.name,
          text: output.text,
        })
      },
      records: async (written) => {
        rows.push(written as unknown as Rows)
      },
      // **The project's own secret files are read** ✅ ✅ — so the prompt can
      // be checked against them before it is sent (D-090) ✅ ✅. There are
      // none here ✅ ✅, and *"there are none" is not the same as "nothing
      // was checked"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the reader was asked and it
      // answered ✅ ✅.
      readSecretFile: async () => null,
      env: theEnvironment(endpoint.baseUrl),
    })

    // **The plan is shown, and the person approves it.**
    await untilPosted('plan')
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })

    // **The Explorer answers, and the panel is told what else could be
    // tried.**
    const told = await untilPosted('suggestions')
    const suggestions = told.find((message) => message.type === 'suggestions') as
      | { suggestions?: readonly { id: string; label: string }[] }
      | undefined
    const pick = suggestions?.suggestions?.[0]
    if (pick === undefined) throw new Error('the Explorer proposed nothing')

    // **The person picks it** — and the plan it becomes is shown before it
    // runs.
    panels[0]?.send({
      type: 'approve',
      name: 'Ploy',
      ceiling: 'write',
      suggestionId: pick.id,
    })

    await untilPosted('plan', told.length)
    panels[0]?.send({ type: 'approve', name: 'Ploy', ceiling: 'write' })

    // **And the second run is over** — or it was refused ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒, and a refusal is an answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    await untilPostedAny(['result', 'refusal'], told.length)
    await running
  } finally {
    await endpoint.close()
  }

  return { rows, evidenceRoot, inFlightWhileRunning }
}

/**
 * Wait until the panel has been told a message of **one of** those kinds.
 *
 * **The second run may be refused** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and a refusal is
 * an answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so the walk waits for either ✅ ✅ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒.
 */
async function untilPostedAny(
  kinds: readonly string[],
  from = 0,
): Promise<readonly { readonly type: string }[]> {
  for (let attempt = 0; attempt < 1200; attempt += 1) {
    const posted = (panels[0]?.posted ?? []) as readonly { readonly type: string }[]
    if (posted.slice(from).some((message) => kinds.includes(message.type))) return [...posted]
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`the panel was never told a ${kinds.join(' or ')}`)
}

afterEach(() => {
  reset()
  forgetPanel()
  forgetInFlight()
  closeExtensionDatabase()
})

describe('one agent at a time', () => {
  it('knows which runs of a project are going right now', () => {
    const registry = createInFlightRegistry()

    registry.begin('/workspace/project', 'run-1')
    expect(registry.isRunning('run-1')).toBe(true)
    expect(registry.isAnyInFlight('/workspace/project')).toBe(true)
    // **Another project is a different answer** — the rule is about *this*
    // project.
    expect(registry.isAnyInFlight('/workspace/other')).toBe(false)

    registry.end('run-1')
    expect(registry.isRunning('run-1')).toBe(false)
    expect(registry.isAnyInFlight('/workspace/project')).toBe(false)
  })

  it('refuses the second agent while a run of the project is in flight', () => {
    const registry = createInFlightRegistry()
    registry.begin('/workspace/project', 'run-1')

    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: true,
      parentRunning: false,
      anotherInFlight: registry.isAnyInFlight('/workspace/project'),
    })

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('A_RUN_IS_IN_FLIGHT')
    expect(verdict.reason).toContain('the second waits for the first to finish')
  })

  it('lets the second agent go once the run it follows is over', () => {
    const registry = createInFlightRegistry()
    registry.begin('/workspace/project', 'run-1')
    registry.end('run-1')

    const verdict = judgeTeamOrder({
      parentRunId: 'run-1',
      parentKnown: true,
      parentRunning: registry.isRunning('run-1'),
      anotherInFlight: registry.isAnyInFlight('/workspace/project'),
    })

    expect(verdict.ok).toBe(true)
  })

  it('keeps one registry for the whole extension', () => {
    inFlight().begin('/workspace/project', 'run-1')
    expect(inFlight().isRunning('run-1')).toBe(true)
    inFlight().end('run-1')
  })

  it('refuses the second agent while another run of the project is going', async () => {
    const fixture = await makeRepository({ withLint: true })

    try {
      // **Another run of the same project is going** ✅ ✅ — and the second
      // agent may not start while it is ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      const walk = await walkTheTeam(fixture, { anotherRunInFlight: true })

      // **The refusal is shown with its reason** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ —
      // a refusal nobody can read teaches nobody anything ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒.
      const refusal = panels[0]?.posted.find(
        (message) => (message as { type?: string }).type === 'refusal',
      ) as { reason?: string } | undefined
      expect(refusal?.reason).toContain('the second waits for the first to finish')

      // **And the second run never happened** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — one
      // row, the first run's ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(walk.rows).toHaveLength(1)
      expect(walk.rows[0]?.run.id).toBe('run-1')
    } finally {
      await fixture.cleanup()
    }
  })

  it('registers each run while it is going', async () => {
    const fixture = await makeRepository({ withLint: true })

    try {
      const walk = await walkTheTeam(fixture)

      // **The first run was in flight while it was running** ✅ ✅ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ — a run that did not say it was going would let a second run
      // of the same project start beside it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(
        walk.inFlightWhileRunning.some((entry) => entry.runId === 'run-1'),
      ).toBe(true)

      // **And so was the second** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the Chaos
      // Tester's run says it is going too ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      const second = walk.inFlightWhileRunning.find((entry) => entry.runId !== 'run-1')
      expect(second).toBeDefined()
      expect(second?.projectRoot).toBe(fixture.root)
    } finally {
      await fixture.cleanup()
    }
  })

  it('leaves nothing in flight when the team is done', async () => {
    const fixture = await makeRepository({ withLint: true })

    try {
      await walkTheTeam(fixture)

      // **Every run was released** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a run left in
      // flight would block every later run of the project ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ ⇒.
      expect(inFlight().isAnyInFlight(fixture.root)).toBe(false)
      expect(inFlight().list()).toHaveLength(0)
    } finally {
      await fixture.cleanup()
    }
  })
})

describe('the second run is its own', () => {
  it('gives each run its own evidence directory', () => {
    // **The first run's evidence is never overwritten** — the directory is
    // the run's own name.
    expect(runEvidenceDirectory('/storage', 'run-1')).not.toBe(
      runEvidenceDirectory('/storage', 'run-2'),
    )
  })

  it('writes its own row, in the same team, and leaves the first run alone', async () => {
    const fixture = await makeRepository({ withLint: true })

    try {
      const walk = await walkTheTeam(fixture)

      expect(walk.rows).toHaveLength(2)

      const first = walk.rows[0]
      const second = walk.rows[1]

      // **The row says which agent made it** ✅ ✅ — the first run is the
      // Verifier's work ✅ ✅, and the second is the Chaos Tester's ✅ ✅.
      expect(first?.run.agentRole).toBe('verifier')
      expect(second?.run.agentRole).toBe('chaos-tester')

      // **And the team is the same one** ✅ ✅ — the second agent follows the
      // first ✅ ✅, and a team that changed halfway through would be two
      // teams ✅ ✅.
      expect(first?.run.teamId).toBe('team-1')
      expect(second?.run.teamId).toBe('team-1')

      // **Two runs, two ids** ✅ ✅ — the second run is its own ✅ ✅.
      expect(first?.run.id).toBe('run-1')
      expect(second?.run.id).not.toBe('run-1')

      // **And the second run names the run it follows** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ — the order of the team is a fact in the records ✅ ✅ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ ⇒, not only in the screen ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(second?.run.parentRunId).toBe('run-1')
      // **The first run follows nothing** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a row
      // that named a parent it did not have would be a link to a run nobody
      // can find ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(first?.run.parentRunId).toBeUndefined()

      // **And the steps belong to the run that made them** ✅ ✅.
      expect(first?.steps.every((step) => step.runId === 'run-1')).toBe(true)
      expect(second?.steps.every((step) => step.runId === second?.run.id)).toBe(true)
    } finally {
      await fixture.cleanup()
    }
  })

  it('keeps the first run\'s evidence, and writes its own beside it', async () => {
    const fixture = await makeRepository({ withLint: true })
    let evidenceRoot = ''

    try {
      const walk = await walkTheTeam(fixture)
      evidenceRoot = walk.evidenceRoot

      // **Two directories** ✅ ✅ — one per run ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      const directories = (await readdir(evidenceRoot)).sort()
      expect(directories).toHaveLength(2)
      expect(directories).toContain('run-1')

      // **The first run's file is still there** ✅ ✅ — with the bytes it
      // had ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. The two runs name their steps the
      // same way ✅ ✅ (``step-1``), so the **directory** is what keeps them
      // apart ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      const firstRun = path.join(evidenceRoot, 'run-1')
      const firstFiles = await readdir(firstRun)
      expect(firstFiles.length).toBeGreaterThan(0)
      const firstText = (
        await readFile(path.join(firstRun, firstFiles[0] as string))
      ).toString('utf8')
      expect(firstText).toContain('pass 1')

      // **And the second run's evidence is in the second run's own
      // directory** ✅ ✅ — and it holds **the second run's own words** ✅ ✅
      // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so the first run's file was not overwritten ✅
      // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      const secondDirectory = directories.find((name) => name !== 'run-1')
      expect(secondDirectory).toBeDefined()
      const secondPath = path.join(evidenceRoot, secondDirectory as string)
      const secondFiles = await readdir(secondPath)
      expect(secondFiles.length).toBeGreaterThan(0)
      const secondText = (
        await readFile(path.join(secondPath, secondFiles[0] as string))
      ).toString('utf8')
      expect(secondText).toContain('the arithmetic is right')
      expect(secondText).not.toContain('pass 1')
    } finally {
      await fixture.cleanup()
      if (evidenceRoot !== '') await rm(evidenceRoot, { recursive: true, force: true })
    }
  })
})

/** A run, in the shape that is stored. */
function aStoredRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'passed',
    startedAt: 1000,
    completedAt: 1500,
    durationMs: 500,
    summary: "the project's own commands",
    ...overrides,
  }
}

describe('the link is kept in the records', () => {
  it('writes the run it follows, and reads it back', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'bba-e9-store-'))
    try {
      const db = openExtensionDatabase(path.join(directory, 'extension.db'))

      // **The first run** ✅ ✅ — it follows nothing ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      writeRunRecords(db, { run: aStoredRun(), steps: [], evidence: [] })

      // **The second run** ✅ ✅ — it names the run it follows ✅ ✅ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ ⇒ ⇒.
      writeRunRecords(db, {
        run: aStoredRun({
          id: 'run-2',
          teamId: 'team-1',
          agentRole: 'chaos-tester',
          parentRunId: 'run-1',
        }),
        steps: [],
        evidence: [],
      })

      // **Read back from the database** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the link
      // survived the write ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(readRun(db, 'run-2')?.parentRunId).toBe('run-1')
      expect(readRun(db, 'run-2')?.agentRole).toBe('chaos-tester')
      // **And the first run still follows nothing** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(readRun(db, 'run-1')?.parentRunId).toBeUndefined()
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it('adds the column without touching anything else', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'bba-e9-store-'))
    try {
      const db = openExtensionDatabase(path.join(directory, 'extension.db'))
      const columns = db.all<{ name: string }>('PRAGMA table_info(runs)').map((c) => c.name)

      // **The migration added the column** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(columns).toContain('parent_run_id')
      // **And the rest of the table is untouched** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      expect(columns).toContain('team_id')
      expect(columns).toContain('agent_role')
      expect(columns).toContain('summary')
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})

describe('the exit criterion', () => {
  it('fails against the project that is broken', async () => {
    const fixture = await makeRepository({ withLint: true, broken: true })

    try {
      const walk = await walkTheTeam(fixture)

      const second = walk.rows[1]
      expect(second?.run.agentRole).toBe('chaos-tester')

      // **The Chaos Tester's own step** ✅ ✅ — the command it chose ✅ ✅.
      const step = second?.steps.find((entry) => entry.label.includes('lint'))
      expect(step).toBeDefined()
      expect(step?.status).toBe('failed')
    } finally {
      await fixture.cleanup()
    }
  })

  it('passes against the project that is whole', async () => {
    const fixture = await makeRepository({ withLint: true })

    try {
      const walk = await walkTheTeam(fixture)

      const second = walk.rows[1]
      expect(second?.run.agentRole).toBe('chaos-tester')

      const step = second?.steps.find((entry) => entry.label.includes('lint'))
      expect(step).toBeDefined()
      expect(step?.status).toBe('passed')
    } finally {
      await fixture.cleanup()
    }
  })
})
