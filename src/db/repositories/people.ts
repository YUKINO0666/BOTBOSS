import type { Db } from '@/db/database'
import {
  LOCAL_PERSON_ID,
  checkName,
  checkPassword,
  hashPassword,
  newPersonId,
  newSalt,
  verifyPassword,
} from '@/domain/people/account'

/**
 * The people of the room (D-071, M8-T1).
 *
 * A person is a **name**, a **password hash**, and an id. The password itself
 * is not here and never was: it is hashed by `src/domain/people/account.ts` and
 * what arrives here is the hash and the salt.
 *
 * ## The `local` person
 *
 * On loopback the arena is one operator's and the machine is the perimeter, so
 * the operator does not sign in — there is a built-in person called `local`
 * that the migration creates. It has **no password** (`password_hash` is the
 * empty string, which no password can ever match) and it is **flagged
 * `is_local`**, so it can never be signed in as and never appears in a list of
 * accounts. The flag is the reason: "the local operator is not sign-in-able" is
 * a property of the row, not a magic string compared somewhere.
 *
 * ## Why the repository is here and not in the domain
 *
 * The domain layer is pure — no database. This is the one place in the
 * application that may talk to SQLite about people, and it is reached through
 * `src/db/database.ts` like every other repository.
 */

/** The built-in operator of a loopback arena. */
export { LOCAL_PERSON_ID }

/** A person, as the arena knows them. Never the password. */
export type Person = {
  id: string
  name: string
  /** The local operator — the machine itself, on loopback. */
  isLocal: boolean
  createdAt: number
}

/** What went wrong with an account, or that nothing did. */
export type CreatePersonResult =
  | { ok: true; person: Person }
  | { ok: false; reason: 'NAME_TAKEN' | 'BAD_NAME' | 'BAD_PASSWORD'; detail: string }

/** The row as SQLite holds it. */
type PersonRow = {
  id: string
  name: string
  password_hash: string
  password_salt: string
  is_local: number
  created_at: number
}

/** A person, by their id. */
export function findPersonById(db: Db, id: string): Person | undefined {
  const row = db.get<PersonRow>('SELECT * FROM people WHERE id = ?', [id])
  return row === undefined ? undefined : toPerson(row)
}

/**
 * A person, by their name.
 *
 * The name is compared **exactly**: the name is stored trimmed, so a trimmed
 * name finds the person and an untrimmed one does not. The caller trims first —
 * `checkName` does it — so that "  Ada " and "Ada " are the same person.
 */
export function findPersonByName(db: Db, name: string): Person | undefined {
  const row = db.get<PersonRow>('SELECT * FROM people WHERE name = ?', [name])
  return row === undefined ? undefined : toPerson(row)
}

/** Every account, the local operator excepted, oldest first. */
export function listPeople(db: Db): Person[] {
  return db
    .all<PersonRow>('SELECT * FROM people WHERE is_local = 0 ORDER BY created_at, name')
    .map(toPerson)
}

/**
 * Create an account.
 *
 * The password is **hashed here and nowhere else**: it arrives, it is hashed,
 * and it is dropped. The hash and the salt are what is stored.
 *
 * The name is unique, and the uniqueness is the **database's** — a UNIQUE
 * constraint — so two people who pick the same name at the same moment cannot
 * both get it, whichever one the application checked first.
 */
export function createPerson(db: Db, rawName: string, password: string): CreatePersonResult {
  const name = checkName(rawName)
  if (!name.ok) return { ok: false, reason: 'BAD_NAME', detail: name.reason }

  const policy = checkPassword(password)
  if (!policy.ok) return { ok: false, reason: 'BAD_PASSWORD', detail: policy.reason }

  const id = newPersonId()
  const salt = newSalt()
  const hash = hashPassword(password, salt)

  try {
    db.run(
      `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [id, name.name, hash, salt, Date.now()],
    )
  } catch (error) {
    // The only failure this insert can have is the UNIQUE constraint on the
    // name. A race that got here lost to another person with the same name,
    // and the database — not this code — decided which one.
    if (isUniqueViolation(error)) {
      return { ok: false, reason: 'NAME_TAKEN', detail: 'that name is already taken' }
    }
    throw error
  }

  return { ok: true, person: { id, name: name.name, isLocal: false, createdAt: Date.now() } }
}

/**
 * Is this the person's password?
 *
 * The local operator has **no password**, so it never matches: the check is
 * refused for it outright, and the empty hash it carries could never be
 * produced by `hashPassword` anyway.
 */
export function checkPersonPassword(db: Db, person: Person, password: string): boolean {
  if (person.isLocal) return false

  const row = db.get<PersonRow>('SELECT * FROM people WHERE id = ?', [person.id])
  if (row === undefined) return false

  return verifyPassword(password, row.password_salt, row.password_hash)
}

/** Did the database refuse because the name was taken? */
function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('UNIQUE constraint failed')
}

/** The row, as the arena knows a person. */
function toPerson(row: PersonRow): Person {
  return {
    id: row.id,
    name: row.name,
    isLocal: row.is_local === 1,
    createdAt: row.created_at,
  }
}
