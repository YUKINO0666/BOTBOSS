import { afterEach, describe, expect, it } from 'vitest'

import { GET as progressGET } from '../../src/app/api/runs/progress/route'
import { createScreenshotHandler } from '../../src/app/api/evidence/screenshot/route'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import {
  beginRun,
  campaignScope,
  clearRuns,
  endRun,
  missionScope,
  publishAction,
  publishConsole,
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
function aRunInFlight(): void {
  const scope = missionScope('m1-price-check')
  beginRun(scope, {
    runId: 'run-1',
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
    const scope = missionScope('m1-price-check')
    publishAction(scope, anAction())
    publishConsole(scope, { type: 'warning', text: 'the cart is empty' })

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
    const scope = campaignScope('campaign-1')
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
    const scope = missionScope('m1-price-check')
    publishAction(
      scope,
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
    // Mutation: `endRun` not clearing the scope makes this red — the panel
    // would keep showing a run that has finished.
    aRunInFlight()
    endRun(missionScope('m1-price-check'))

    const response = await progressGET(aReadRequest('/api/runs/progress?mission=m1-price-check'))

    expect(response.status).toBe(404)
  })
})

// --- the picture route ------------------------------------------------------

/** The store, with the bytes it should answer with. */
function aStore(bytes: Buffer | undefined): () => Promise<{ readArtifact: (path: string) => Promise<Buffer | undefined> }> {
  return async () => ({
    readArtifact: async () => bytes,
  })
}

describe('GET /api/evidence/screenshot — who may ask', () => {
  it('refuses a request from another site', async () => {
    // Mutation: the cross-site gate being dropped makes this red.
    const handle = createScreenshotHandler(aStore(Buffer.from('png')))

    const response = await handle(
      aReadRequest('/api/evidence/screenshot?run=run-1&path=runs/run-1/screenshots/a.png', {
        site: 'cross-site',
      }),
    )

    expect(response.status).toBe(403)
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
})

describe('GET /api/evidence/screenshot — what it serves', () => {
  it('refuses a request that does not say which run and which picture', async () => {
    // Mutation: the missing-params gate being dropped makes this red.
    const handle = createScreenshotHandler(aStore(Buffer.from('png')))

    const response = await handle(aReadRequest('/api/evidence/screenshot?run=run-1'))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.reason).toContain('which run and which picture')
  })

  it('refuses a picture that belongs to another run', async () => {
    // Mutation: the run's own directory check being dropped makes this red —
    // a run's evidence is its own.
    const handle = createScreenshotHandler(aStore(Buffer.from('png')))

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
    const handle = createScreenshotHandler(aStore(Buffer.from('png')))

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
    const handle = createScreenshotHandler(aStore(undefined))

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
    const handle = createScreenshotHandler(aStore(png))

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
