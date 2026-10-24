import { describe, expect, it } from 'vitest'

import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import {
  checkResolvedAddresses,
  checkUrlShape,
  type TargetDeclaration,
} from '@/domain/targets/target-guard'
import { DEMO_TARGET, validateTargetUrl } from '@/runner/target/target-url'

/**
 * The navigation guard (spec §9 rule 5).
 *
 * Two halves, and both are tested here:
 *
 * - the **allowlist** half — the run may only touch the target it was given;
 * - the **SSRF** half — every address the host resolves to must be one the
 *   target declared.
 *
 * The hostile table is the point of this file. A guard that is only ever
 * tested with URLs that ought to be allowed has not been tested.
 */
describe('the navigation guard', () => {
  const target: TargetDeclaration = {
    origin: 'http://127.0.0.1:3101',
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }

  it('refuses a table of hostile URLs', () => {
    const hostile = [
      // schemes a browser must not be sent to
      'file:///etc/passwd',
      'file:///home/dsi67040/.claude/settings.json',
      'gopher://127.0.0.1:3101/_search',
      'data:text/html,<script>alert(1)</script>',
      'javascript:fetch("http://127.0.0.1:3101/cart")',
      'ftp://127.0.0.1:3101/',
      'about:blank',
      // other origins on the same machine
      'http://127.0.0.1:3102/cart',
      'http://127.0.0.1:22/',
      'http://127.0.0.2:3101/cart',
      'http://localhost:3101/cart',
      'http://[::1]:3101/cart',
      // the machine itself and its neighbours
      'http://10.0.0.1/',
      'http://192.168.1.1/admin',
      'http://172.16.0.1/',
      // cloud metadata and link-local
      'http://169.254.169.254/latest/meta-data/iam/security-credentials/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://100.100.100.200/latest/meta-data/',
      // the local network by name
      'http://dsi213:3101/cart',
    ]

    for (const url of hostile) {
      const verdict = checkUrlShape(url, target)
      expect(verdict.ok, `${url} must be refused`).toBe(false)
      if (verdict.ok) continue
      expect(verdict.code).toBe('BLOCKED_URL')
      expect(verdict.reason.length).toBeGreaterThan(0)
    }
  })

  it('permits the declared target', () => {
    expect(checkUrlShape('http://127.0.0.1:3101/cart', target).ok).toBe(true)
    expect(checkUrlShape('http://127.0.0.1:3101/product/doi-tang-kolo?x=1', target).ok).toBe(true)
  })

  it('compares the *normalised* origin, not the text that was written', () => {
    // 2130706433 is 127.0.0.1 written as one number. The URL parser reads it
    // as 127.0.0.1, so this URL *is* the declared target and refusing it would
    // be refusing the shop itself. What matters is where a URL actually points,
    // and this one points at the declared place.
    const verdict = checkUrlShape('http://2130706433:3101/cart', target)
    expect(verdict.ok).toBe(true)
    expect(new URL('http://2130706433:3101/cart').origin).toBe(target.origin)
  })

  it('refuses a URL that is not a URL', () => {
    const verdict = checkUrlShape('not a url at all', target)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('not a URL')
  })

  it('refuses a host that resolves to an address the target did not declare', () => {
    // The target is 127.0.0.1. The next address on the same interface is a
    // different target, even though it is also loopback.
    const verdict = checkResolvedAddresses(['127.0.0.2'], target)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.addressClass).toBe('loopback')
    expect(verdict.reason).toContain('not an address the target declared')
  })

  it('refuses a host that resolves to nothing', () => {
    const verdict = checkResolvedAddresses([], target)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('no address')
  })

  it('refuses when the host resolves to the declared address *and* another', () => {
    // One good answer does not make the answer good. A host with two A
    // records is judged on both.
    const verdict = checkResolvedAddresses(['127.0.0.1', '10.0.0.5'], target)
    expect(verdict.ok).toBe(false)
  })

  it('permits exactly the declared address', () => {
    expect(checkResolvedAddresses(['127.0.0.1'], target).ok).toBe(true)
  })
})

describe('the demo target, end to end', () => {
  it('permits the shop the mission points at', async () => {
    const verdict = await validateTargetUrl('http://127.0.0.1:3101/cart')
    expect(verdict.ok).toBe(true)
  })

  it('refuses the reset hook — a run may never reset the shop (D-024)', async () => {
    const verdict = await validateTargetUrl('http://127.0.0.1:3101/__test__/reset')
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('not in the navigation allowlist')
  })

  it('refuses a path that is not on the allowlist', async () => {
    const verdict = await validateTargetUrl('http://127.0.0.1:3101/shop')
    expect(verdict.ok).toBe(false)
  })

  it('refuses the next address on the same interface', async () => {
    const verdict = await validateTargetUrl('http://127.0.0.2:3101/cart')
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    // The origin rule catches this one first: 127.0.0.2 is not the target,
    // whatever it resolves to.
    expect(verdict.reason).toContain('not the declared target')
  })

  it('refuses another port on the same address', async () => {
    const verdict = await validateTargetUrl('http://127.0.0.1:9999/cart')
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('not the declared target')
  })

  it('permits a target that was declared by name', async () => {
    // The name is not the address. `localhost` is allowed here only because
    // the target declared the address it resolves to.
    const named: TargetDeclaration = {
      origin: 'http://localhost:3101',
      addresses: ['127.0.0.1'],
      paths: DEMO_PATH_POLICY,
    }
    const verdict = await validateTargetUrl('http://localhost:3101/cart', named)
    expect(verdict.ok).toBe(true)
  })

  it('refuses a name that resolves to an address the target did not declare', async () => {
    // The origin matches, so the origin rule is silent — the address rule is
    // the only thing standing between a run and the wrong machine.
    const misdeclared: TargetDeclaration = {
      origin: 'http://localhost:3101',
      addresses: ['10.0.0.5'],
      paths: DEMO_PATH_POLICY,
    }
    const verdict = await validateTargetUrl('http://localhost:3101/cart', misdeclared)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('not an address the target declared')
    expect(verdict.addressClass).toBe('loopback')
  })

  it('refuses a name that does not resolve at all — fail closed', async () => {
    // The origin matches, so the origin rule is silent; what is left is the
    // lookup, and a lookup that fails is a refusal, never a pass.
    const unresolvable: TargetDeclaration = {
      origin: 'http://no-such-host.invalid:3101',
      addresses: ['127.0.0.1'],
      paths: DEMO_PATH_POLICY,
    }
    const verdict = await validateTargetUrl('http://no-such-host.invalid:3101/cart', unresolvable)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('could not be resolved')
  })

  it('refuses a redirect endpoint before it can redirect anywhere', async () => {
    // The destination in the query string is the declared target's own URL,
    // so the shape rule is right to say nothing. What stops the run is that
    // `/redirect` is not in the path allowlist — and if a redirect ever did
    // happen, the runner re-checks the new URL with this same guard.
    const verdict = await validateTargetUrl(
      'http://127.0.0.1:3101/redirect?to=http://169.254.169.254/',
    )
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('not in the navigation allowlist')
  })

  it('names the demo target as the store on 3101', () => {
    expect(DEMO_TARGET.origin).toBe('http://127.0.0.1:3101')
    expect(DEMO_TARGET.addresses).toEqual(['127.0.0.1'])
  })
})
