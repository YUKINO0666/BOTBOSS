import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'

/**
 * An account: a name, a password, and what the password became.
 *
 * ## Why this is in the domain layer
 *
 * It is **pure arithmetic** — no database, no network, no request. The salt and
 * the hash are computed from the password and nothing else, so the whole thing
 * is testable without anything else running, and it can be reasoned about on its
 * own: *what does this code do with a password, and where does the password go?*
 *
 * The answer has to be short: **the password is hashed, and only the hash is
 * kept.** It is never stored, never logged, never written to the evidence, and
 * never shown again (D-071 §2).
 *
 * ## Why `scrypt`
 *
 * `node:crypto` ships it, so it costs **no new dependency** — and the
 * project's rule is that a dependency is added only with the PM's approval.
 * It is a **memory-hard** function: an attacker who wants to try passwords
 * faster has to buy memory, which is what makes a stolen hash table expensive.
 *
 * The parameters are **pinned** (`N`, `r`, `p`, the key length) rather than
 * left to the default, so that a future change to the defaults cannot silently
 * change what an existing hash means. The parameters travel with the hash —
 * not the version of the library that made it.
 */

/**
 * The id of the **local operator** — the machine itself, on loopback.
 *
 * It is a domain fact and not a repository detail, because the migration that
 * creates the row and the resolver that falls back to it must agree on it: a
 * unit test holds them to the same string.
 */
export const LOCAL_PERSON_ID = 'local'

/** The local operator's name. */
export const LOCAL_PERSON_NAME = 'local'

/** The name of the person. */
export const NAME_MIN_LENGTH = 1
export const NAME_MAX_LENGTH = 40

/** The password. */
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 200

/**
 * The scrypt parameters.
 *
 * `N = 2^14` with `r = 8` and `p = 1` is the "interactive" profile: about 16 MB
 * and a tenth of a second per hash on this machine. That is deliberate — a
 * login is a rare event and a slow one is a good thing.
 */
const SCRYPT = { N: 16384, r: 8, p: 1 } as const

/** The length of the derived key, in bytes. */
const KEY_LENGTH = 64

/** The length of the salt, in bytes. */
const SALT_BYTES = 16

/**
 * scrypt needs about `128 * N * r` bytes of memory. Node's default ceiling is
 * 32 MB, which is enough — but it is set explicitly, because a ceiling that
 * is a default is a ceiling a future version can move.
 */
const SCRYPT_MAXMEM = 64 * 1024 * 1024

/** A fresh person id. */
export function newPersonId(): string {
  return randomUUID()
}

/** A fresh salt. Sixteen random bytes, as hex. */
export function newSalt(): string {
  return randomBytes(SALT_BYTES).toString('hex')
}

/**
 * Derive the stored hash from a password and its salt.
 *
 * The salt is not a secret — it is stored next to the hash — but it is what
 * stops two people with the same password from having the same hash, and what
 * stops one person's hash from being attacked with a precomputed table.
 */
export function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, KEY_LENGTH, { ...SCRYPT, maxmem: SCRYPT_MAXMEM }).toString('hex')
}

/**
 * Is this password the one the stored hash was made from?
 *
 * The comparison is **constant-time**: `timingSafeEqual` does not stop at the
 * first difference, so the time it takes does not say how much of the hash was
 * guessed right. The lengths are compared first because `timingSafeEqual`
 * refuses buffers of different sizes — and a length is not a secret (the hash
 * length is fixed and public).
 */
export function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string,
): boolean {
  const expected = Buffer.from(expectedHash, 'hex')
  if (expected.length !== KEY_LENGTH) return false

  const actual = Buffer.from(hashPassword(password, salt), 'hex')
  if (actual.length !== expected.length) return false

  return timingSafeEqual(actual, expected)
}

/** What is wrong with a name, or that nothing is. */
export type NameCheck = { ok: true; name: string } | { ok: false; reason: string }

/**
 * Check a name, and give back the name as it will be stored.
 *
 * The name is **trimmed** and the trimmed form is what is stored, so "  Ada "
 * and "Ada" are the same person and there is only ever one of them.
 *
 * Control characters are refused: the name is shown to other people in the
 * room, and a name that carries a newline can pretend to be two names.
 */
export function checkName(raw: string): NameCheck {
  const name = raw.trim()

  if (name.length < NAME_MIN_LENGTH) {
    return { ok: false, reason: 'the name cannot be empty' }
  }
  if (name.length > NAME_MAX_LENGTH) {
    return { ok: false, reason: `the name cannot be longer than ${NAME_MAX_LENGTH} characters` }
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    return { ok: false, reason: 'the name cannot hold control characters' }
  }

  return { ok: true, name }
}

/** What is wrong with a password, or that nothing is. */
export type PasswordCheck = { ok: true } | { ok: false; reason: string }

/**
 * The password's policy.
 *
 * The floor is **eight characters**. The ceiling is **two hundred** — a
 * password is hashed with scrypt, which takes the *whole* password as its
 * input, and an unbounded password is a denial of service anyone can send for
 * free.
 *
 * There is deliberately **no rule about what a password must contain**. A
 * policy that demands a symbol and a digit pushes people towards `Password1!`,
 * which is worse than a long phrase; the length is the rule that carries the
 * weight.
 */
export function checkPassword(password: string): PasswordCheck {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, reason: `the password cannot be shorter than ${PASSWORD_MIN_LENGTH} characters` }
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, reason: `the password cannot be longer than ${PASSWORD_MAX_LENGTH} characters` }
  }
  return { ok: true }
}
