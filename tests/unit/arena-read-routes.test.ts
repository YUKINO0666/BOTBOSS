import { afterEach, describe, expect, it } from 'vitest'

import { GET as progressGET } from '../../src/app/api/runs/progress/route'
import { createProgressHandler } from '../../src/app/api/runs/progress/route'
import {
  createScreenshotHandler,
  type RunOwnership,
} from '../../src/app/api/evidence/screenshot/route'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { LOCAL_PERSON_ID } from '@/domain/people/account'
import type { PersonScope } from '@/domain/people/scope'
import type { CallerIdentifier } from '@/app/_lib/caller'
import {
  beginRun,
  campaignScope,
  clearRuns,
  endRun,
  missionScope,
  objectiveScope,
  publishAction,
  publishConsole,
  screenKey,
} from '@/runner/orchestrator/run-progress'

/**
 * The two read routes M4-T3 added: the live progress and the picture.
 *
 * They are the routes the evidence panel polls and points at, and they are
 * the only two places a browser can see a run that is happening right now.
 * So they are guarded — and the guard is the thing proved here:
 *
 * 1. **The progress route** answers only about a run that is really in
 *    flight, and it never carries the text a plan typed (D-036).
 * 2. **The picture route** serves one picture of one run, and refuses a path
 *    that belongs to another run or is not a picture at all.
 *
 * Each test names the mutation that would turn it red (rule 9).
 */

const ARENA_HOST = '127.0.0.1:3066'

/**
 * A read request, shaped the way the browser's own page makes one.
 *
 * A same-origin `GET` does **not** send an `Origin` header — the fetch
 * specification sends one only for cross-origin and non-simple requests — so
 * the read guard reads `Sec-Fetch-Site` instead. That is the shape the panel's
 * poll actually has.
 */
function aReadRequest(
  path: string,
  options: { site?: string; host?: string; origin?: string; referer?: string } = {},
): Request {
  const headers: Record<string, string> = {
    host: options.host ?? ARENA_HOST,
    'sec-fetch-site': options.site ?? 'same-origin',
  }
  if (options.origin !== undefined) headers.origin = options.origin
  if (options.referer !== undefined) headers.referer = options.referer

  return new Request(`http://localhost${path}`, {
    method: 'GET',
    headers,
  })
}

/**
 * The caller the route sees (D-071).
 *
 * The route asks **who is calling** before it asks anything else, and a test
 * that cannot change the answer cannot prove the refusal — so the caller is
 * injected, and the tests below hand in two different people.
 */
function aCaller(personId: string): CallerIdentifier {
  return () => ({
    id: personId,
    name: `person ${personId}`,
    isLocal: personId === LOCAL_PERSON_ID,
  })
}

/** One action, as the runner reports it. */
function anAction(overrides: Partial<ActionLogEntry> = {}): ActionLogEntry {
  return {
    at: 1_700_000_000_000,
    action: { type: 'navigate', url: 'http://127.0.0.1:3101/cart' },
    outcome: {
      status: 'ok',
      result: {
        type: 'navigate',
        finalUrl: 'http://127.0.0.1:3101/cart',
        hops: ['http://127.0.0.1:3101/cart'],
      },
    },
    ...overrides,
  }
}

/** A run in flight, with two steps and one check. */
function aRunInFlight(personId: string = LOCAL_PERSON_ID, runId = 'run-1'): void {
  const scope = missionScope(personId, 'm1-price-check')
  beginRun(scope, {
    runId,
    missionId: 'm1-price-check',
    startedAt: 1_700_000_000_000,
    steps: [
      { index: 0, action: 'navigate', target: 'http://127.0.0.1:3101/cart', risk: 'read' },
      { index: 1, action: 'read_text', target: '#total', risk: 'read' },
    ],
    checks: [{ index: 0, kind: 'amounts_match', strength: 'rule', says: 'the total is the sum' }],
    maxActions: 30,
  })
}

afterEach(() => {
  clearRuns()
})

// --- the progress route -----------------------------------------------------

describe('GET /api/runs/progress — who may ask', () => {
  it('refuses a request from another site', async () => {
    // Mutation: the cross-site gate being dropped makes this red.
    const response = await progressGET(aReadRequest('/api/runs/progress?mission=m1', { site: 'cross-site' }))
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
  })

  it('refuses a request addressed to somewhere that is not this machine', async () => {
    // Mutation: the loopback gate being dropped makes this red.
    const response = await progressGET(
      aReadRequest('/api/runs/progress?mission=m1', { host: '10.0.0.5:3066' }),
    )

    expect(response.status).toBe(403)
  })

  it('refuses a request that carries another page’s origin', async () => {
    // Mutation: the origin being ignored when it is there makes this red — a
    // page on another site may not read the run's evidence.
    const response = await progressGET(
      aReadRequest('/api/runs/progress?mission=m1', { origin: 'http://somewhere-else.example' }),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.ok).toBe(false)
  })

  it('refuses a request that says nothing about where it came from', async () => {
    // Mutation: the last refusal being turned into an allowance makes this
    // red — a request with no `Sec-Fetch-Site`, no `Origin` and no `Referer`
    // is not a page of the arena, and it must not read the run's evidence.
    const response = await progressGET(
      aReadRequest('/api/runs/progress?mission=m1', { site: '' }),
    )

    expect(response.status).toBe(403)
  })

  it('refuses a request that came from another page', async () => {
    // Mutation: the referer not being checked makes this red.
    const response = await progressGET(
      aReadRequest('/api/runs/progress?mission=m1', {
        site: '',
        referer: 'http://somewhere-else.example/page',
      }),
    )

    expect(response.status).toBe(403)
  })
})

describe('GET /api/runs/progress — what it accepts', () => {
  it('refuses a request that does not say which run to look at', async () => {
    // Mutation: the missing-scope gate being dropped makes this red.
    const response = await progressGET(aReadRequest('/api/runs/progress'))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toBe('the request does not say which run to look at')
  })

  it('refuses a request that names both a mission and a campaign', async () => {
    // Mutation: the both-or-neither gate being dropped makes this red.
    const response = await progressGET(
      aReadRequest('/api/runs/progress?mission=m1&campaign=c1'),
    )
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toContain('one or the other')
  })

  it('answers that no run is in flight when none is', async () => {
    // Mutation: the 404 becoming a 200 with an empty panel makes this red —
    // a panel that shows nothing and calls it "nothing happened" is a lie.
    const response = await progressGET(aReadRequest('/api/runs/progress?mission=m1-price-check'))
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.ok).toBe(false)
    expect(body.reason).toContain('no run is in flight')
  })
})

describe('GET /api/runs/progress — what it answers', () => {
  it('answers with the run, its actions and its console messages', async () => {
    // Mutation: the publication not being read makes this red — the panel
    // would show nothing while the browser works.
    aRunInFlight()
    publishAction('run-1', anAction())
    publishConsole('run-1', { type: 'warning', text: 'the cart is empty' })

    const response = await progressGET(aReadRequest('/api/runs/progress?mission=m1-price-check'))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.ok).toBe(true)
    expect(body.runId).toBe('run-1')
    expect(body.phase).toBe('running')
    expect(body.maxActions).toBe(30)
    expect(body.steps).toHaveLength(2)
    expect(body.checks).toHaveLength(1)
    expect(body.actions).toHaveLength(1)
    expect(body.actions[0]).toMatchObject({ index: 1, type: 'navigate', status: 'ok' })
    expect(body.console).toEqual([{ type: 'warning', text: 'the cart is empty' }])
  })

  it('answers with the run of the hunt, and not of the mission', async () => {
    // Mutation: the scope being ignored makes this red — the two screens
    // would show each other's run.
    const scope = campaignScope(LOCAL_PERSON_ID, 'campaign-1')
    beginRun(scope, {
      runId: 'run-campaign',
      missionId: 'm1-price-check',
      startedAt: 1_700_000_000_000,
      steps: [],
      checks: [],
      maxActions: 7,
    })

    const response = await progressGET(aReadRequest('/api/runs/progress?campaign=campaign-1'))
    const body = await response.json()

    expect(body.runId).toBe('run-campaign')
  })

  it('answers with the run on the objective\'s own screen (M11-T1)', async () => {
    // Mutation: the objective's scope being ignored makes this red — the
    // door's screen would show a mission's run.
    beginRun(objectiveScope(LOCAL_PERSON_ID), {
      runId: 'run-objective',
      missionId: 'objective:abcdef',
      startedAt: 1_700_000_000_000,
      steps: [],
      checks: [],
      maxActions: 30,
    })

    const response = await progressGET(aReadRequest('/api/runs/progress?objective=own'))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.runId).toBe('run-objective')
  })

  it('keeps two people\u2019s objective doors apart (M11-T1)', async () => {
    // Mutation: the person being dropped from the scope makes this red —
    // two people in the room would share one screen.
    expect(screenKey(objectiveScope('ada'))).not.toBe(screenKey(objectiveScope('grace')))
  })

  it('never carries the text a plan typed', async () => {
    // Mutation: the fill's text being carried makes this red — the panel is
    // a public page and the thing a plan types may be a password (D-036).
    //
    // The fixture carries the text in **both** places it could be: as the
    // `typed` shape the runner writes (a length and a digest) and as a raw
    // `value`, which is the shape a runner that had not redacted it would
    // publish. The first version of this test published only the redacted
    // shape, and then asserted that the secret was absent — which nothing
    // could make fail, because the secret was nowhere in the fixture. A check
    // that cannot fail is not a check, so the raw value is here now, and the
    // panel must not show it.
    aRunInFlight()
    publishAction(
      'run-1',
      anAction({
        action: {
          type: 'fill',
          selector: '#password',
          value: 'hunter2',
          typed: { length: 12, fingerprint: 'abc123' },
        },
        outcome: { status: 'ok', result: { type: 'fill', selector: '#password' } },
      }),
    )

    const response = await progressGET(aReadRequest('/api/runs/progress?mission=m1-price-check'))
    const text = await response.text()

    expect(text).toContain('#password')
    expect(text).not.toContain('hunter2')
  })

  it('stops answering when the run is over', async () => {
    // Mutation: `endRun` not clearing the run makes this red — the panel
    // would keep showing a run that has finished.
    aRunInFlight()
    endRun('run-1')

    const response = await progressGET(aReadRequest('/api/runs/progress?mission=m1-price-check'))

    expect(response.status).toBe(404)
  })

})

describe('GET /api/runs/progress — whose screen (M8-T5)', () => {
  it('refuses a request that belongs to nobody', async () => {
    // Mutation: the door being dropped makes this red — in the room a request
    // with no session belongs to nobody, and nobody reads a run.
    const handle = createProgressHandler(() => null)

    const response = await handle(
      aReadRequest('/api/runs/progress?mission=m1-price-check'),
    )
    const body = await response.json()

    expect(response.status).toBe(401)
    expect(body.reason).toContain('sign in first')
  })

  it('does not answer about another person\'s run', async () => {
    // Mutation: the person being left out of the screen scope makes this red
    // — the panel of one person would show the other person's steps, checks
    // and console messages.
    aRunInFlight(LOCAL_PERSON_ID, 'run-1')
    const handle = createProgressHandler(aCaller('person-b'))

    const response = await handle(
      aReadRequest('/api/runs/progress?mission=m1-price-check'),
    )
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.ok).toBe(false)
  })

  it('answers about the run on the caller\'s own screen', async () => {
    // Mutation: the screen being keyed by the mission alone makes this red —
    // two people may have the same mission open at the same time, and the
    // scope that named only the mission would be one screen shared by
    // everybody.
    aRunInFlight('person-b', 'run-b')
    const handle = createProgressHandler(aCaller('person-b'))

    const response = await handle(
      aReadRequest('/api/runs/progress?mission=m1-price-check'),
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.runId).toBe('run-b')
    expect(body.steps).toHaveLength(2)
  })

  it('keeps the two people\' screens apart', async () => {
    // Mutation: the two screens sharing one key makes this red — the second
    // person's run would take the first person's screen, and the first
    // person's panel would show the second person's run.
    aRunInFlight('person-a', 'run-a')
    aRunInFlight('person-b', 'run-b')

    const a = await createProgressHandler(aCaller('person-a'))(
      aReadRequest('/api/runs/progress?mission=m1-price-check'),
    )
    const b = await createProgressHandler(aCaller('person-b'))(
      aReadRequest('/api/runs/progress?mission=m1-price-check'),
    )

    expect((await a.json()).runId).toBe('run-a')
    expect((await b.json()).runId).toBe('run-b')
  })
})

// --- the picture route ------------------------------------------------------

/** The store, with the bytes it should answer with. */
function aStore(bytes: Buffer | undefined): () => Promise<{ readArtifact: (path: string) => Promise<Buffer | undefined> }> {
  return async () => ({
    readArtifact: async () => bytes,
  })
}

/**
 * The ownership the route asks (M8-T5).
 *
 * The real one is the live registry and then the rows, and it needs the
 * arena's own database. So the tests hand in their own — and the ones that
 * matter most hand in an ownership that says **no**.
 */
function anOwnership(answer: (runId: string, scope: PersonScope) => boolean): RunOwnership {
  return { owns: async (runId, scope) => answer(runId, scope) }
}

/** A picture route that serves the caller's own pictures. */
function aPictureRoute(
  bytes: Buffer | undefined,
  caller: CallerIdentifier = aCaller(LOCAL_PERSON_ID),
  ownership: RunOwnership = anOwnership(() => true),
): (request: Request) => Promise<Response> {
  return createScreenshotHandler(aStore(bytes), caller, ownership)
}

describe('GET /api/evidence/screenshot — who may ask', () => {
  it('refuses a request from another site', async () => {
    // Mutation: the cross-site gate being dropped makes this red.
    const handle = aPictureRoute(Buffer.from('png'))

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png', {
        site: 'cross-site',
      }),
    )

    expect(response.status).toBe(403)
  })

  it('refuses a request that belongs to nobody', async () => {
    // Mutation: the door being dropped makes this red — in the room a request
    // with no session belongs to nobody, and nobody sees a run's picture.
    const handle = aPictureRoute(Buffer.from('png'), () => null)

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )
    // The body is read as **text**, not as JSON: a route that served the
    // picture instead of refusing it would answer with PNG bytes, and
    // `response.json()` would throw a SyntaxError — which reads like a
    // broken test rather than a broken guard, and hides which guard failed.
    const text = await response.text()

    expect(response.status).toBe(401)
    expect(text).toContain('sign in first')
  })

  it('never opens the store for a request it refuses', async () => {
    // Mutation: the store being opened before the guard makes this red — a
    // cross-site request would have the store's root opened on the disk.
    let opened = false
    const handle = createScreenshotHandler(async () => {
      opened = true
      return { readArtifact: async () => undefined }
    })

    await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png', {
        site: 'cross-site',
      }),
    )

    expect(opened).toBe(false)
  })

  it('never opens the store for a run that is not the caller\'s', async () => {
    // Mutation: the store being opened before the ownership check makes this
    // red — another person's run would have the store's root opened on the
    // disk even though the picture is refused.
    let opened = false
    const handle = createScreenshotHandler(
      async () => {
        opened = true
        return { readArtifact: async () => Buffer.from('png') }
      },
      aCaller('person-b'),
      anOwnership(() => false),
    )

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )

    expect(response.status).toBe(403)
    expect(opened).toBe(false)
  })
})

describe('GET /api/evidence/screenshot — whose run it is (M8-T5)', () => {
  it('refuses a picture of another person\'s run', async () => {
    // Mutation: the ownership check being dropped makes this red — in the
    // room two people run at the same time, and a picture of one person's
    // run is that person's evidence.
    const handle = aPictureRoute(
      Buffer.from('png'),
      aCaller('person-b'),
      anOwnership(() => false),
    )

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )
    // Read as text, for the same reason as the door above: a route that
    // served the picture would answer with PNG bytes, and the failure has to
    // be the assertion, not a parse error.
    const text = await response.text()

    expect(response.status).toBe(403)
    expect(text).toContain('not the run of the caller')
  })

  it('asks the ownership about the run the request named', async () => {
    // Mutation: the ownership being asked about a different run makes this
    // red — the check would be about the wrong run, and a picture of another
    // person's run would pass it.
    const asked: string[] = []
    const handle = aPictureRoute(
      Buffer.from('png'),
      aCaller('person-b'),
      anOwnership((runId) => {
        asked.push(runId)
        return true
      }),
    )

    await handle(
      aReadRequest('/api/evidence/screenshot?run=run-7&path=runs/run-7/screenshots/a.png'),
    )

    expect(asked).toEqual(['run-7'])
  })

  it('asks the ownership with the scope of the caller', async () => {
    // Mutation: the ownership being asked with a scope of its own making
    // makes this red — the route would ask "does anybody own this run?"
    // instead of "does this person own this run?", and the answer would be
    // the same for everybody.
    const scopes: PersonScope[] = []
    const handle = aPictureRoute(
      Buffer.from('png'),
      aCaller('person-b'),
      anOwnership((_runId, scope) => {
        scopes.push(scope)
        return true
      }),
    )

    await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )

    expect(scopes).toHaveLength(1)
    expect(scopes[0]?.personId).toBe('person-b')
    expect(scopes[0]?.includesUnowned).toBe(false)
  })

  it('serves the caller\'s own picture', async () => {
    // Mutation: the ownership being asked with the wrong answer making this
    // red — the owner of a run must be able to see it.
    const handle = aPictureRoute(
      Buffer.from('png'),
      aCaller('person-b'),
      anOwnership((_runId, scope) => scope.personId === 'person-b'),
    )

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )

    expect(response.status).toBe(200)
  })
})

describe('GET /api/evidence/screenshot — what it serves', () => {
  it('refuses a request that does not say which run and which picture', async () => {
    // Mutation: the missing-params gate being dropped makes this red.
    const handle = aPictureRoute(Buffer.from('png'))

    const response = await handle(aReadRequest('/api/evidence/screenshot?run=run-1'))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toContain('which run and which picture')
  })

  it('refuses a picture that belongs to another run', async () => {
    // Mutation: the run's own directory check being dropped makes this red —
    // a run's evidence is its own.
    const handle = aPictureRoute(Buffer.from('png'))

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-2/screenshots/a.png'),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.reason).toContain('does not belong to that run')
  })

  it('refuses a file of the run that is not a picture', async () => {
    // Mutation: the screenshots-directory check being dropped makes this red
    // — the route serves pictures, not the run's action log.
    const handle = aPictureRoute(Buffer.from('png'))

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/actions.jsonl'),
    )
    const body = await response.json()

    expect(response.status).toBe(403)
    expect(body.reason).toContain('not a picture of the run')
  })

  it('answers that a picture that is not there is not evidence', async () => {
    // Mutation: a missing picture being served as an empty image makes this
    // red — the panel would show a broken picture (rule 7).
    const handle = aPictureRoute(undefined)

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.reason).toContain('not in the store')
  })

  it('serves the picture of the run, as a picture', async () => {
    // Mutation: the bytes being dropped or mistyped makes this red.
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47])
    const handle = aPictureRoute(png)

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png'),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(png))
  })
})
