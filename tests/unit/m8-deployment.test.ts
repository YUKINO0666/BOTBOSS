import { DEFAULT_BRAND_ACCENT, DEFAULT_BRAND_NAME_EN, MAX_BRAND_NAME_CHARS } from '@/domain/arena/brand'
import { afterEach, describe, expect, it } from 'vitest'

import {
  DEFAULT_BIND_HOST,
  DEFAULT_SESSION_TTL_HOURS,
  DeploymentError,
  deployment,
  isSecureRequest,
  readDeployment,
  resetDeployment,
} from '@/runner/http/deployment'

/**
 * Where the arena is running, and who may come in (M8-T1).
 *
 * The deployment is **chosen once, from the environment** — never guessed at
 * runtime — so the rules that decide it are pure functions of an environment
 * and can be tested without starting a server. That matters most for the
 * **refusals**: a room that opens without a key, and a bind address that says
 * "all of them" instead of naming one, both have to be refused loudly rather
 * than quietly obeyed (D-071 §5).
 */

afterEach(() => {
  resetDeployment()
})

describe('the deployment', () => {
  it('is the machine when nothing says otherwise', () => {
    const config = readDeployment({})

    expect(config.mode).toBe('local')
    expect(config.bindHost).toBe(DEFAULT_BIND_HOST)
    expect(config.origin).toBeNull()
    expect(config.ttlMs).toBe(DEFAULT_SESSION_TTL_HOURS * 60 * 60 * 1000)
  })

  it('is a room when the room is opened', () => {
    const config = readDeployment({
      BOT_BOSS_ROOM: '1',
      BOT_BOSS_SESSION_SECRET: 'the key',
      BOT_BOSS_PUBLIC_ORIGIN: 'https://arena.example.com',
    })

    expect(config.mode).toBe('room')
    expect(config.origin).toBe('https://arena.example.com')
    expect(config.secret).toBe('the key')
  })

  it('carries the room’s own name and accent (M11-T3)', () => {
    const config = readDeployment({
      BOT_BOSS_ARENA_NAME: 'LAB ARENA',
      BOT_BOSS_ARENA_ACCENT: 'amber',
    })

    expect(config.brand.nameEn).toBe('LAB ARENA')
    expect(config.brand.accent).toBe('amber')
  })

  it('wears the product’s own name when the deployment names none', () => {
    const config = readDeployment({})

    expect(config.brand.nameEn).toBe('BOT BOSS ARENA')
    expect(config.brand.accent).toBe(DEFAULT_BRAND_ACCENT)
    expect(DEFAULT_BRAND_NAME_EN).toBe('BOT BOSS ARENA')
  })

  it('refuses to start on an accent the room does not wear', () => {
    // **The same rule as the bind address** ✅ — a configuration the room
    // cannot honour is a configuration the room must not start with ✅ ✅.
    expect(() => readDeployment({ BOT_BOSS_ARENA_ACCENT: '#ff0000' })).toThrow(DeploymentError)
    expect(() => readDeployment({ BOT_BOSS_ARENA_ACCENT: '#ff0000' })).toThrow(/accent/i)
  })

  it('refuses to start on a name it cannot use', () => {
    expect(() =>
      readDeployment({ BOT_BOSS_ARENA_NAME: 'x'.repeat(MAX_BRAND_NAME_CHARS + 1) }),
    ).toThrow(DeploymentError)
  })

  it('refuses a room without a key', () => {
    // A room whose sessions are signed with a guessable key is not a room —
    // it is a form that anyone can fill in.
    expect(() => readDeployment({ BOT_BOSS_ROOM: '1' })).toThrow(DeploymentError)
    expect(() => readDeployment({ BOT_BOSS_ROOM: '1' })).toThrow(/BOT_BOSS_SESSION_SECRET/)
    expect(() => readDeployment({ BOT_BOSS_ROOM: '1', BOT_BOSS_SESSION_SECRET: '  ' })).toThrow(
      /BOT_BOSS_SESSION_SECRET/,
    )
  })

  it('generates a key of its own on loopback', () => {
    // The key lives in this process's memory and dies with it. On loopback,
    // where the machine is the perimeter, that costs nothing.
    const first = readDeployment({})
    const second = readDeployment({})

    expect(first.secret.length).toBeGreaterThan(0)
    expect(first.secret).not.toBe(second.secret)
  })

  it('refuses to bind every address at once', () => {
    // D-025 said the arena binds 127.0.0.1 because the machine is shared.
    // D-071 amended it into a setting — but never the wildcard.
    for (const host of ['0.0.0.0', '::', '[::]']) {
      expect(() => readDeployment({ BOT_BOSS_BIND_HOST: host }), host).toThrow(DeploymentError)
      expect(() => readDeployment({ BOT_BOSS_BIND_HOST: host }), host).toThrow(
        /one named address/,
      )
    }
  })

  it('refuses an empty bind address', () => {
    expect(() => readDeployment({ BOT_BOSS_BIND_HOST: '   ' })).toThrow(/cannot be empty/)
  })

  it('names the address it binds', () => {
    const config = readDeployment({ BOT_BOSS_BIND_HOST: '10.0.0.7' })

    expect(config.bindHost).toBe('10.0.0.7')
  })

  it('refuses an origin that is not an URL', () => {
    expect(() => readDeployment({ BOT_BOSS_PUBLIC_ORIGIN: 'arena.example.com' })).toThrow(
      /not a URL/,
    )
    expect(() => readDeployment({ BOT_BOSS_PUBLIC_ORIGIN: 'ftp://arena.example.com' })).toThrow(
      /http or https/,
    )
  })

  it('refuses a lifetime that is not a number of hours', () => {
    expect(() => readDeployment({ BOT_BOSS_SESSION_TTL_HOURS: 'soon' })).toThrow(
      /not a number of hours/,
    )
    expect(() => readDeployment({ BOT_BOSS_SESSION_TTL_HOURS: '-1' })).toThrow(
      /not a number of hours/,
    )
  })

  it('reads the lifetime it is given', () => {
    expect(readDeployment({ BOT_BOSS_SESSION_TTL_HOURS: '2' }).ttlMs).toBe(2 * 60 * 60 * 1000)
  })

  it('keeps the same key for the whole process', () => {
    // A key that changed between two requests would sign a cookie one way and
    // read it another.
    const first = deployment()
    const second = deployment()

    expect(second).toBe(first)
  })
})

describe('the transport', () => {
  it('is secure when the request says so', () => {
    const config = readDeployment({})
    const request = new Request('http://127.0.0.1/', {
      headers: { 'x-forwarded-proto': 'https' },
    })

    expect(isSecureRequest(request, config)).toBe(true)
  })

  it('is secure when the origin of the room is https', () => {
    // A TLS-terminating proxy in front of the arena is the normal shape of a
    // public deployment, and the request the arena sees is plain HTTP.
    const config = readDeployment({
      BOT_BOSS_ROOM: '1',
      BOT_BOSS_SESSION_SECRET: 'the key',
      BOT_BOSS_PUBLIC_ORIGIN: 'https://arena.example.com',
    })
    const request = new Request('http://127.0.0.1/')

    expect(isSecureRequest(request, config)).toBe(true)
  })

  it('is not secure on a plain loopback request', () => {
    const config = readDeployment({})
    const request = new Request('http://127.0.0.1/')

    expect(isSecureRequest(request, config)).toBe(false)
  })
})
