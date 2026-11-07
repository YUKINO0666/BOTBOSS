import { describe, expect, it, vi } from 'vitest'

import { HOST, PORT, isNextServerCommand, withHostname, withPort } from '../../tools/run.mjs'

/**
 * The arena must bind the loopback interface, not every interface.
 *
 * The demo store has always bound 127.0.0.1 (D-017). The arena used to bind
 * 0.0.0.0, which on a shared network meant a second machine could open the
 * app — and open the store's reset route with it (D-024). The bind address is
 * therefore decided in one place, `tools/run.mjs`, rather than in each command
 * that happens to start the server.
 *
 * These checks exist so that removing that decision breaks a test rather than
 * quietly widening the app's reach (D-023). The e2e suite proves the running
 * server is unreachable off-loopback; this file proves the argument that makes
 * it so is still being passed.
 */
describe('the arena bind address', () => {
  it.skipIf(Boolean(process.env.BOT_BOSS_HOST))('is loopback by default', () => {
    expect(HOST).toBe('127.0.0.1')
  })

  it('is added to a production server', () => {
    expect(withHostname(['next', 'start', '-p', '3000'])).toEqual([
      'next',
      'start',
      '-p',
      '3000',
      '--hostname',
      '127.0.0.1',
    ])
  })

  it('is added to a development server', () => {
    expect(withHostname(['next', 'dev', '-p', '3000'])).toContain('--hostname')
  })

  it('is added when the binary is called by its path', () => {
    // This is how the e2e suite starts the server.
    const args = withHostname(['node_modules/.bin/next', 'start', '-p', '3010'])
    expect(args).toContain('--hostname')
    expect(args[args.indexOf('--hostname') + 1]).toBe('127.0.0.1')
  })

  it('is not added to a build, which has no such option', () => {
    // `next build --hostname` is an error, not a bind.
    expect(withHostname(['next', 'build'])).toEqual(['next', 'build'])
  })

  it('is not added to the demo store', () => {
    // The store binds itself, to 127.0.0.1 (D-017).
    expect(withHostname(['node', 'demo/server.mjs'])).toEqual(['node', 'demo/server.mjs'])
  })

  it('does not override a hostname the caller chose', () => {
    // The example address used to be `0.0.0.0`, which D-071 §5 now forbids
    // outright: the arena binds *one named address*, never all of them. The
    // behaviour being asserted here is unchanged — the wrapper does not
    // override an explicit choice — and the wildcard is refused in
    // `tests/unit/m8-room-refusals.test.ts`, which is a stronger statement
    // than this one was.
    expect(withHostname(['next', 'start', '--hostname', '10.4.53.25'])).toEqual([
      'next',
      'start',
      '--hostname',
      '10.4.53.25',
    ])
    expect(withHostname(['next', 'start', '-H', '10.4.53.25'])).toEqual([
      'next',
      'start',
      '-H',
      '10.4.53.25',
    ])
    expect(withHostname(['next', 'start', '--hostname=10.4.53.25'])).toEqual([
      'next',
      'start',
      '--hostname=10.4.53.25',
    ])
  })

  it('honours a deliberate override', () => {
    expect(withHostname(['next', 'start'], '10.4.53.25')).toEqual([
      'next',
      'start',
      '--hostname',
      '10.4.53.25',
    ])
  })

  it('is added to the command line the wrapper actually builds', () => {
    // The wrapper calls `spawn(argv[0], argv.slice(1))`, so the binary is the
    // *first* element of the array it hands over. The first version of this
    // helper looked for the binary among the *arguments* — one place off — and
    // nothing noticed, because the unit test passed a shape the wrapper never
    // built. The e2e guard caught it: the arena answered on the machine's
    // routable address, which is exactly what D-025 forbids.
    const argv = ['node_modules/.bin/next', 'start', '-p', '3010']

    expect(withHostname(argv)).toEqual([...argv, '--hostname', '127.0.0.1'])
  })

  it('recognises a server command by its subcommand', () => {
    expect(isNextServerCommand(['next', 'start'])).toBe(true)
    expect(isNextServerCommand(['next', 'dev'])).toBe(true)
    expect(isNextServerCommand(['next', 'build'])).toBe(false)
    expect(isNextServerCommand(['npm', 'start'])).toBe(false)
  })
})

/**
 * The arena's port.
 *
 * The port was hard-coded to 3000 in the npm scripts, which is fine until
 * this machine is shared: on 2026-10-26 another user's Next.js dev server was
 * holding 0.0.0.0:3000 and the arena refused to start with `EADDRINUSE`. The
 * port is now decided in the same place as the bind address, and
 * `BOT_BOSS_PORT` moves it. The default itself moved to **3066** on
 * 2026-10-27 — a port nobody in the lab holds — so the arena starts without
 * being told where to go.
 *
 * These checks exist so that removing that decision breaks a test rather than
 * quietly pinning the arena to a port it may not be able to have (D-023).
 */
describe('the arena port', () => {
  it.skipIf(Boolean(process.env.BOT_BOSS_PORT))('is 3066 by default', () => {
    expect(PORT).toBe('3066')
  })

  it('is added to a production server', () => {
    expect(withPort(['next', 'start'])).toEqual(['next', 'start', '-p', '3066'])
  })

  it('is added to a development server', () => {
    expect(withPort(['next', 'dev'])).toContain('-p')
  })

  it('is not added to a build, which has no such option', () => {
    // `next build -p` is an error, not a port.
    expect(withPort(['next', 'build'])).toEqual(['next', 'build'])
  })

  it('is not added to the demo store', () => {
    // The store binds itself, to 127.0.0.1:3101 (D-017).
    expect(withPort(['node', 'demo/server.mjs'])).toEqual(['node', 'demo/server.mjs'])
  })

  it('does not override a port the caller chose', () => {
    // This is how the e2e suite starts the server: it has its own port and
    // must keep it.
    expect(withPort(['next', 'start', '-p', '3010'])).toEqual(['next', 'start', '-p', '3010'])
    expect(withPort(['next', 'start', '--port', '3010'])).toEqual(['next', 'start', '--port', '3010'])
    expect(withPort(['next', 'start', '--port=3010'])).toEqual(['next', 'start', '--port=3010'])
  })

  it('honours a deliberate override', () => {
    expect(withPort(['next', 'start'], '3001')).toEqual(['next', 'start', '-p', '3001'])
  })

  it('is added to the command line the wrapper actually builds', () => {
    // The wrapper calls `spawn(argv[0], argv.slice(1))`, so the binary is the
    // *first* element of the array it hands over.
    const argv = ['node_modules/.bin/next', 'start']

    expect(withPort(argv)).toEqual([...argv, '-p', '3066'])
  })

  it('is read from the environment', async () => {
    // The module reads the environment when it is loaded, so the environment
    // has to be set before it is imported again. A `PORT` that ignored
    // `BOT_BOSS_PORT` would leave the arena pinned to 3066 — the very thing
    // this knob exists to stop.
    const previous = process.env.BOT_BOSS_PORT
    vi.resetModules()
    process.env.BOT_BOSS_PORT = '3102'
    try {
      const reloaded = await import('../../tools/run.mjs')
      expect(reloaded.PORT).toBe('3102')
    } finally {
      if (previous === undefined) delete process.env.BOT_BOSS_PORT
      else process.env.BOT_BOSS_PORT = previous
      vi.resetModules()
    }
  })
})
