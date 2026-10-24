/**
 * What kind of address is this, and may a run reach it?
 *
 * Spec §9 rule 5: navigation stays inside a validated allowlist — resolve
 * DNS and check every resolved address against loopback / private /
 * link-local / CGNAT / cloud-metadata ranges, and re-validate after every
 * redirect. Fail closed.
 *
 * This module is the address half of that rule, and it is pure: it classifies
 * an address someone hands it and nothing else. The DNS lookup that produces
 * the addresses lives in `src/runner/` — the domain layer does no I/O — so
 * this file can be tested against a table of addresses with no network at all.
 *
 * The demo store runs on `127.0.0.1`, which is loopback and therefore
 * *blocked by the general rule*. The exception is not in here: it is a
 * declaration about one specific target, made by the caller, and it is
 * checked in `target-guard.ts`. A rule that said "loopback is fine" would
 * hand every run the whole machine.
 */

/** How an address is classified. `public` is the only class a run may reach. */
export type AddressClass =
  | 'public'
  | 'loopback'
  | 'private'
  | 'link-local'
  | 'cgnat'
  | 'cloud-metadata'
  | 'unspecified'
  | 'reserved'

/** Parse a dotted-quad IPv4 address into four octets, or null. */
function parseIpv4(address: string): number[] | null {
  const parts = address.split('.')
  if (parts.length !== 4) return null

  const octets: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const value = Number(part)
    if (value > 255) return null
    // Reject "01" — some resolvers read it as octal, which is a way to write
    // one address and mean another.
    if (part.length > 1 && part.startsWith('0')) return null
    octets.push(value)
  }
  return octets
}

/**
 * Parse an IPv6 address into eight 16-bit groups, or null.
 *
 * Handles the forms a resolver actually returns: full, `::`-compressed, and
 * IPv4-mapped (`::ffff:127.0.0.1`).
 */
function parseIpv6(address: string): number[] | null {
  const zone = address.indexOf('%')
  if (zone !== -1) address = address.slice(0, zone)

  let text = address

  // An embedded IPv4 tail becomes two groups.
  const lastColon = text.lastIndexOf(':')
  if (lastColon !== -1 && text.slice(lastColon + 1).includes('.')) {
    const v4 = parseIpv4(text.slice(lastColon + 1))
    if (v4 === null) return null
    const tail = [(v4[0]! << 8) | v4[1]!, (v4[2]! << 8) | v4[3]!]
    text = text.slice(0, lastColon + 1) + tail.map((group) => group.toString(16)).join(':')
  }

  const halves = text.split('::')
  if (halves.length > 2) return null

  const toGroups = (part: string): number[] | null => {
    if (part === '') return []
    const groups: number[] = []
    for (const group of part.split(':')) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null
      groups.push(parseInt(group, 16))
    }
    return groups
  }

  const left = toGroups(halves[0] ?? '')
  const right = toGroups(halves[1] ?? '')
  if (left === null || right === null) return null

  const filler = 8 - left.length - right.length
  if (halves.length === 1) {
    return left.length === 8 ? left : null
  }
  if (filler < 0) return null

  return [...left, ...new Array<number>(filler).fill(0), ...right]
}

/** Parse an address of either family into a comparable form. */
export type ParsedAddress =
  | { family: 'ipv4'; octets: number[] }
  | { family: 'ipv6'; groups: number[] }

/** Parse an address, or null when it is neither IPv4 nor IPv6. */
export function parseAddress(address: string): ParsedAddress | null {
  const v4 = parseIpv4(address)
  if (v4 !== null) return { family: 'ipv4', octets: v4 }

  const v6 = parseIpv6(address)
  if (v6 !== null) return { family: 'ipv6', groups: v6 }

  return null
}

/** The cloud metadata addresses worth naming individually. */
const CLOUD_METADATA = new Set(['169.254.169.254', 'fd00:ec2::254', '100.100.100.200'])

/** Classify an address. An address that cannot be parsed is `reserved`. */
export function classifyAddress(address: string): AddressClass {
  const parsed = parseAddress(address)
  if (parsed === null) return 'reserved'

  if (CLOUD_METADATA.has(address)) return 'cloud-metadata'

  if (parsed.family === 'ipv4') {
    const [a, b, c, d] = parsed.octets as [number, number, number, number]

    if (a === 127) return 'loopback'
    if (a === 10) return 'private'
    if (a === 172 && b >= 16 && b <= 31) return 'private'
    if (a === 192 && b === 168) return 'private'
    if (a === 169 && b === 254) return 'link-local'
    if (a === 100 && b >= 64 && b <= 127) return 'cgnat'
    if (a === 0) return 'unspecified'
    if (a >= 224 && a <= 239) return 'reserved'
    if (a >= 240) return 'reserved'
    if (c === 0 && d === 0 && a === 192) return 'reserved'

    return 'public'
  }

  const groups = parsed.groups
  const first = groups[0]!

  if (groups.every((g) => g === 0)) return 'unspecified'
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return 'loopback'

  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible forms are judged by the
  // IPv4 address they carry, so ::ffff:127.0.0.1 is loopback, not public.
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    const embedded = `${groups[6]! >> 8}.${groups[6]! & 0xff}.${groups[7]! >> 8}.${groups[7]! & 0xff}`
    return classifyAddress(embedded)
  }

  if ((first & 0xfe00) === 0xfc00) return 'private' // fc00::/7
  if ((first & 0xffc0) === 0xfe80) return 'link-local' // fe80::/10
  if ((first & 0xff00) === 0xff00) return 'reserved' // ff00::/8

  return 'public'
}

/**
 * May a run reach this address?
 *
 * `public` and nothing else. The demo store's loopback address is reached
 * because a target *declared* that address — not because loopback is allowed.
 */
export function isBlockedAddress(address: string): boolean {
  return classifyAddress(address) !== 'public'
}
