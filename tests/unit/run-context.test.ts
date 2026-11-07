import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'
import type { Browser, BrowserContext, BrowserContextOptions } from 'playwright'

import { RUN_CONTEXT_POLICY } from '@/domain/runs/isolation'
import { IsolationError, RunBrowser } from '@/runner/browser/run-context'

/**
 * The runner's half of run isolation, with a fake browser in place of a real
 * one.
 *
 * A fake is the right instrument here because these are decisions about *how
 * the context is asked for*: the browser does not get a vote. The real
 * browser, against a real site, is in `run-context-isolation.test.ts`.
 */

/** A browser context, faked. */
type FakeContext = {
  cookies: { name: string; value: string; domain: string }[]
  origins: { origin: string; localStorage: { name: string; value: string }[] }[]
  pages: number
  serviceWorkers: number
  closed: boolean
}

/**
 * A fake context, with the two methods the runner reads.
 *
 * @param overrides what the fake should pretend to hold
 */
function makeFakeContext(overrides: Partial<FakeContext> = {}) {
  const fake: FakeContext = {
    cookies: [],
    origins: [],
    pages: 0,
    serviceWorkers: 0,
    closed: false,
    ...overrides,
  }

  const context = {
    ...fake,
    storageState: async () => ({
      cookies: fake.cookies,
      origins: fake.origins,
    }),
    serviceWorkers: () => Array.from({ length: fake.serviceWorkers }, (_, index) => ({ url: `sw-${index}` })),
    pages: () => Array.from({ length: fake.pages }, () => ({})),
    // The world's cookie is put into the context after it is created
    // (D-079). The fake behaves the way the browser does: the cookie lands
    // on the host of the url it was given.
    addCookies: async (cookies: { name: string; value: string; url?: string }[]) => {
      for (const cookie of cookies) {
        fake.cookies.push({
          name: cookie.name,
          value: cookie.value,
          domain: new URL(cookie.url ?? 'http://127.0.0.1/').hostname,
        })
      }
    },
    close: async () => {
      fake.closed = true
    },
  }

  return { context, state: fake }
}

/**
 * A fake browser that records the options each context was created with.
 *
 * @param makeContext what each new context should be
 */
function makeFakeBrowser(makeContext: () => ReturnType<typeof makeFakeContext> = () => makeFakeContext()) {
  const recorded: BrowserContextOptions[] = []
  const states: FakeContext[] = []

  const browser = {
    newContext: async (options: BrowserContextOptions) => {
      recorded.push(options)
      const { context, state } = makeContext()
      states.push(state)
      return context as unknown as BrowserContext
    },
  }

  return { browser: browser as unknown as Browser, recorded, states }
}

describe('a run\'s browser context', () => {
  it('is created with the isolation policy', async () => {
    const { browser, recorded } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    await runBrowser.openContext('run-1')

    expect(recorded.length).toBe(1)

    const options = recorded[0] as BrowserContextOptions
    expect(options.serviceWorkers).toBe('block')
    expect(options.permissions).toEqual([])
    expect(options.extraHTTPHeaders).toEqual({})
    expect(options.storageState).toBeUndefined()
    expect(options.proxy).toBeUndefined()
  })

  it('is refused before the browser is asked when the policy would leak', () => {
    const { browser, recorded } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser, {
      ...RUN_CONTEXT_POLICY,
      serviceWorkers: 'allow',
    })

    return runBrowser.openContext('run-1').then(
      () => {
        throw new Error('the run was allowed a context with a leaky policy')
      },
      (error: unknown) => {
        expect(error).toBeInstanceOf(IsolationError)
        expect(recorded.length).toBe(0)
      },
    )
  })

  it('is one per run', async () => {
    const { browser } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    await runBrowser.openContext('run-1')

    await expect(runBrowser.openContext('run-1')).rejects.toThrow(/already holds a browser context/)
    expect(runBrowser.liveRunIds).toEqual(['run-1'])
  })

  it('is closed and refused when it comes back holding something', async () => {
    const { browser, states } = makeFakeBrowser(() =>
      makeFakeContext({
        cookies: [{ name: 'session', value: 'inherited', domain: '127.0.0.1' }],
      }),
    )
    const runBrowser = new RunBrowser(browser)

    await expect(runBrowser.openContext('run-1')).rejects.toBeInstanceOf(IsolationError)
    expect(states[0]?.closed).toBe(true)
    expect(runBrowser.liveRunIds).toEqual([])
  })

  it('frees its run when it is closed', async () => {
    const { browser } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    const first = await runBrowser.openContext('run-1')
    await first.close()

    expect(runBrowser.liveRunIds).toEqual([])
    await expect(runBrowser.openContext('run-1')).resolves.toBeDefined()
  })

  it('closes every context it opened', async () => {
    const { browser, states } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    await runBrowser.openContext('run-1')
    await runBrowser.openContext('run-2')
    await runBrowser.closeAll()

    expect(states.every((state) => state.closed)).toBe(true)
    expect(runBrowser.liveRunIds).toEqual([])
  })
})

describe('the world\'s cookie (D-079)', () => {
  /** A world's name: a uuid, because a name a client can choose is a name a client can collide on. */
  const WORLD = '11111111-2222-4333-8444-555555555555'

  it('is put into the context, and it is the only thing in it', async () => {
    const { browser, states } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    await runBrowser.openContext('run-1', {
      name: 'world',
      value: WORLD,
      origin: 'http://127.0.0.1:3101',
    })

    expect(states[0]?.cookies).toHaveLength(1)
    expect(states[0]?.cookies[0]?.name).toBe('world')
    expect(states[0]?.cookies[0]?.value).toBe(WORLD)
    expect(states[0]?.cookies[0]?.domain).toBe('127.0.0.1')
  })

  it('is put in after the emptiness check, and not before', () => {
    // The order is the whole design: the context is created **empty** and
    // checked to be empty, and only then is the world's cookie put into it.
    // Were the order the other way round, every seeded run would be refused
    // for holding a cookie — so a run that opens at all is the proof.
    const { browser } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    return runBrowser
      .openContext('run-1', { name: 'world', value: WORLD, origin: 'http://127.0.0.1:3101' })
      .then(() => {
        expect(runBrowser.liveRunIds).toEqual(['run-1'])
      })
  })

  it('is refused when it did not land', async () => {
    // A browser that quietly refused the cookie would leave the run standing
    // in a shop nobody chose — the store would name a new one for it, and the
    // run would find nothing and report the nothing as a finding.
    const states: FakeContext[] = []
    const runBrowser = new RunBrowser({
      newContext: async () => {
        const { context, state } = makeFakeContext()
        states.push(state)
        // A context that takes the cookie and does not keep it.
        const silent = { ...context, addCookies: async () => {} }
        return silent as unknown as BrowserContext
      },
    } as unknown as Browser)

    await expect(
      runBrowser.openContext('run-1', {
        name: 'world',
        value: WORLD,
        origin: 'http://127.0.0.1:3101',
      }),
    ).rejects.toBeInstanceOf(IsolationError)
    expect(states[0]?.closed).toBe(true)
    expect(runBrowser.liveRunIds).toEqual([])
  })

  it('is refused when the context holds a cookie as well', async () => {
    const { browser } = makeFakeBrowser(() =>
      makeFakeContext({
        cookies: [{ name: 'session', value: 'inherited', domain: '127.0.0.1' }],
      }),
    )
    const runBrowser = new RunBrowser(browser)

    // The context already held something, so it is refused before the seed is
    // even applied — and the seed never turns a dirty context into a clean
    // one.
    await expect(
      runBrowser.openContext('run-1', {
        name: 'world',
        value: WORLD,
        origin: 'http://127.0.0.1:3101',
      }),
    ).rejects.toBeInstanceOf(IsolationError)
  })

  it('is scoped to the target, so no other host can read it', async () => {
    const { browser, states } = makeFakeBrowser()
    const runBrowser = new RunBrowser(browser)

    await runBrowser.openContext('run-1', {
      name: 'world',
      value: WORLD,
      origin: 'http://127.0.0.1:3101',
    })

    expect(states[0]?.cookies[0]?.domain).toBe('127.0.0.1')
  })
})

describe('the runner', () => {
  it('never opens a persistent profile directory', () => {
    // A persistent profile is a directory on disk, and a directory on disk is
    // shared state: the second run that opens it finds the first run's
    // cookies. The rule is enforced by not calling the API — so this test
    // reads the source and says so.
    const sources = readAllSources(join(process.cwd(), 'src', 'runner'))

    expect(sources.length).toBeGreaterThan(0)
    for (const { path, text } of sources) {
      expect(text, `${path} must not open a persistent profile`).not.toMatch(
        /launchPersistentContext|userDataDir/,
      )
    }
  })

  it('would notice a persistent profile if one were opened', () => {
    // The guard above is a pattern over the runner's source, so the pattern
    // itself has to be shown to match. The sample is a string in memory — no
    // file is written and no profile is ever opened.
    const leaky = "const context = await chromium.launchPersistentContext('/tmp/profile')"

    expect(leaky).toMatch(/launchPersistentContext|userDataDir/)
  })
})

/**
 * Every TypeScript file under a directory.
 *
 * @param directory the directory to walk
 */
function readAllSources(directory: string): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = []

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      found.push(...readAllSources(path))
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      found.push({ path, text: readFileSync(path, 'utf8') })
    }
  }

  return found
}
