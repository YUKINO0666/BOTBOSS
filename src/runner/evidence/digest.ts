import { createHash } from 'node:crypto'

/**
 * Digests of things the runner must never write down.
 *
 * A digest is enough to tell two values apart and not enough to use one: a
 * plan that typed the same password twice produces the same digest, and the
 * password itself never reaches the disk (spec §9 rule 6).
 *
 * It lives here rather than beside the browser code because three modules
 * need it — the context's isolation snapshot, the executor's cookie reading,
 * and the evidence store — and one copy is one thing to keep honest.
 *
 * Server-only, like everything in `src/runner/`.
 */

/**
 * A short, non-reversible digest of a value.
 *
 * Sixteen hex characters of SHA-256: 64 bits, which is far more than enough
 * to tell two session ids apart and far too little to brute-force a password.
 */
export function fingerprint(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 16)
}

/** The same digest, for bytes rather than for a string. */
export function fingerprintBytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 16)
}
