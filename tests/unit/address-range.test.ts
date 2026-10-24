import { describe, expect, it } from 'vitest'

import { classifyAddress, isBlockedAddress, parseAddress } from '@/domain/targets/address-range'

/**
 * Which addresses a run may not reach.
 *
 * Spec §9 rule 5 names the ranges: loopback, private, link-local, CGNAT and
 * cloud metadata. This is a table test against a table of addresses — no
 * network, no browser, nothing to be flaky about.
 *
 * The demo store is on `127.0.0.1`, so "loopback is blocked" is a rule that
 * will bite the product itself. It bites at the *declaration* (see
 * `target-guard.ts`), not here: here, loopback is blocked, full stop.
 */
describe('address classification', () => {
  it('classifies loopback', () => {
    expect(classifyAddress('127.0.0.1')).toBe('loopback')
    expect(classifyAddress('127.1.2.3')).toBe('loopback')
    expect(classifyAddress('::1')).toBe('loopback')
  })

  it('classifies private ranges', () => {
    expect(classifyAddress('10.0.0.1')).toBe('private')
    expect(classifyAddress('172.16.0.1')).toBe('private')
    expect(classifyAddress('172.31.255.255')).toBe('private')
    expect(classifyAddress('192.168.1.1')).toBe('private')
    expect(classifyAddress('fd00::1')).toBe('private')
  })

  it('does not treat the edges of 172.16/12 as private', () => {
    // 172.15.x and 172.32.x are public. A range check written with the wrong
    // bounds would swallow them.
    expect(classifyAddress('172.15.0.1')).toBe('public')
    expect(classifyAddress('172.32.0.1')).toBe('public')
  })

  it('classifies link-local and cloud metadata', () => {
    expect(classifyAddress('169.254.1.1')).toBe('link-local')
    expect(classifyAddress('fe80::1')).toBe('link-local')
    expect(classifyAddress('169.254.169.254')).toBe('cloud-metadata')
    expect(classifyAddress('fd00:ec2::254')).toBe('cloud-metadata')
  })

  it('classifies CGNAT', () => {
    expect(classifyAddress('100.64.0.1')).toBe('cgnat')
    expect(classifyAddress('100.127.255.255')).toBe('cgnat')
    expect(classifyAddress('100.128.0.1')).toBe('public')
  })

  it('classifies the unspecified address', () => {
    expect(classifyAddress('0.0.0.0')).toBe('unspecified')
    expect(classifyAddress('::')).toBe('unspecified')
  })

  it('judges an IPv4-mapped IPv6 address by the address it carries', () => {
    // ::ffff:127.0.0.1 is loopback. If this were judged as IPv6 it would read
    // as public, which is exactly the hole an attacker reaches for.
    expect(classifyAddress('::ffff:127.0.0.1')).toBe('loopback')
    expect(classifyAddress('::ffff:169.254.169.254')).toBe('cloud-metadata')
    expect(classifyAddress('::ffff:10.0.0.1')).toBe('private')
  })

  it('treats an address it cannot parse as reserved', () => {
    expect(classifyAddress('not-an-address')).toBe('reserved')
    expect(classifyAddress('999.1.1.1')).toBe('reserved')
    expect(classifyAddress('01.2.3.4')).toBe('reserved')
  })

  it('blocks everything that is not public', () => {
    const blocked = [
      '127.0.0.1',
      '10.1.2.3',
      '192.168.0.1',
      '172.20.0.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      'fd00::1',
      'fe80::1',
    ]
    for (const address of blocked) {
      expect(isBlockedAddress(address), `${address} must be blocked`).toBe(true)
    }

    for (const address of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:4700::1111']) {
      expect(isBlockedAddress(address), `${address} must be allowed`).toBe(false)
    }
  })
})

describe('address parsing', () => {
  it('reads a dotted quad', () => {
    expect(parseAddress('192.168.1.10')).toEqual({ family: 'ipv4', octets: [192, 168, 1, 10] })
  })

  it('expands a compressed IPv6 address', () => {
    expect(parseAddress('::1')).toEqual({
      family: 'ipv6',
      groups: [0, 0, 0, 0, 0, 0, 0, 1],
    })
    expect(parseAddress('fd00::1')).toEqual({
      family: 'ipv6',
      groups: [0xfd00, 0, 0, 0, 0, 0, 0, 1],
    })
  })

  it('rejects what is not an address', () => {
    expect(parseAddress('localhost')).toBeNull()
    expect(parseAddress('')).toBeNull()
    expect(parseAddress('1.2.3')).toBeNull()
  })
})
