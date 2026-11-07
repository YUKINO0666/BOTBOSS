import { describe, expect, it } from 'vitest'

import {
  HOST,
  REFUSED_BIND_HOSTS,
  effectiveBindHost,
  isRoom,
  refusedBindHostReason,
  refusedRoomReason,
} from '../../tools/run.mjs'

/**
 * The two refusals the wrapper makes before it starts the arena (D-071 §5).
 *
 * **D-025 said the arena binds `127.0.0.1`, not `0.0.0.0`.** D-071 amended it:
 * the bind address is now a *setting*, so the room can be opened on **one
 * named address** — but never on **all** of them. A configuration that asks
 * for the wildcard is **refused, loudly**, rather than quietly obeyed.
 *
 * And a **room without a secret refuses to start**: a room whose sessions are
 * signed with a key anybody can guess is not a room.
 *
 * These checks exist so that removing either refusal breaks a test rather
 * than quietly widening the room's reach (D-023, rule 9).
 */
describe('the bind address the wrapper refuses', () => {
  it('refuses every wildcard', () => {
    expect(REFUSED_BIND_HOSTS).toContain('0.0.0.0')
    expect(REFUSED_BIND_HOSTS).toContain('::')

    for (const host of REFUSED_BIND_HOSTS) {
      expect(refusedBindHostReason(host), host).not.toBeNull()
      expect(refusedBindHostReason(host), host).toMatch(/one named address/)
    }
  })

  it('refuses an empty address', () => {
    expect(refusedBindHostReason('')).toMatch(/empty/)
    expect(refusedBindHostReason('   ')).toMatch(/empty/)
  })

  it('accepts a named address', () => {
    expect(refusedBindHostReason('127.0.0.1')).toBeNull()
    expect(refusedBindHostReason('10.0.0.7')).toBeNull()
    expect(refusedBindHostReason('::1')).toBeNull()
    expect(refusedBindHostReason('arena.example.com')).toBeNull()
  })

  it('finds the address the caller typed on the command line', () => {
    // The refusal has to hold whichever way the address was given — an
    // environment variable is not a loophole and a flag is not either.
    expect(effectiveBindHost(['next', 'start'], '127.0.0.1')).toBe('127.0.0.1')
    expect(effectiveBindHost(['next', 'start', '--hostname', '10.0.0.7'])).toBe('10.0.0.7')
    expect(effectiveBindHost(['next', 'start', '-H', '10.0.0.7'])).toBe('10.0.0.7')
    expect(effectiveBindHost(['next', 'start', '--hostname=10.0.0.7'])).toBe('10.0.0.7')
  })

  it('refuses the wildcard however it was given', () => {
    // From the environment …
    expect(refusedBindHostReason(effectiveBindHost(['next', 'start'], '0.0.0.0'))).not.toBeNull()

    // … and from the command line, in all three spellings.
    for (const argv of [
      ['next', 'start', '--hostname', '0.0.0.0'],
      ['next', 'start', '-H', '0.0.0.0'],
      ['next', 'start', '--hostname=0.0.0.0'],
      ['next', 'dev', '--hostname', '::'],
    ]) {
      const host = effectiveBindHost(argv)
      expect(refusedBindHostReason(host), argv.join(' ')).not.toBeNull()
    }
  })
})

describe('the room the wrapper refuses to open', () => {
  it('is a room only when the environment says so', () => {
    expect(isRoom({})).toBe(false)
    expect(isRoom({ BOT_BOSS_ROOM: '0' })).toBe(false)
    expect(isRoom({ BOT_BOSS_ROOM: 'yes' })).toBe(false)
    expect(isRoom({ BOT_BOSS_ROOM: '1' })).toBe(true)
  })

  it('refuses to start a room with no key', () => {
    expect(refusedRoomReason({ BOT_BOSS_ROOM: '1' })).toMatch(/BOT_BOSS_SESSION_SECRET/)
    expect(refusedRoomReason({ BOT_BOSS_ROOM: '1', BOT_BOSS_SESSION_SECRET: '  ' })).toMatch(
      /BOT_BOSS_SESSION_SECRET/,
    )
  })

  it('starts a room that has a key', () => {
    expect(refusedRoomReason({ BOT_BOSS_ROOM: '1', BOT_BOSS_SESSION_SECRET: 'the key' })).toBeNull()
  })

  it('does not ask for a key on loopback', () => {
    // On loopback the machine is the perimeter, and the key is generated at
    // boot. A room is the only thing that needs one from outside.
    expect(refusedRoomReason({})).toBeNull()
    expect(refusedRoomReason({ BOT_BOSS_ROOM: '0' })).toBeNull()
  })
})

describe('the address the arena binds by default', () => {
  it('is loopback', () => {
    // The environment may have moved it; when it has not, it is loopback.
    if (process.env.BOT_BOSS_BIND_HOST === undefined && process.env.BOT_BOSS_HOST === undefined) {
      expect(HOST).toBe('127.0.0.1')
    }
  })
})
