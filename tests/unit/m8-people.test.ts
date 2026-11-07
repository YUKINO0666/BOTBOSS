import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import {
  LOCAL_PERSON_ID,
  checkPersonPassword,
  createPerson,
  findPersonById,
  findPersonByName,
  listPeople,
} from '@/db/repositories/people'
import { hashPassword } from '@/domain/people/account'

/**
 * The people of the room (M8-T1).
 *
 * The repository is where a password becomes a hash and stops being a
 * password. So the tests here watch two things above all: **the password is
 * never in the row**, and **the local operator is not an account anybody can
 * sign in as**.
 */

let root = ''
let db: Db

afterEach(async () => {
  db?.close()
  db = undefined as unknown as Db
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-people-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

describe('the people of the room', () => {
  it('creates the local operator, and the operator is not an account', async () => {
    const database = await aDatabase()

    const operator = findPersonById(database, LOCAL_PERSON_ID)
    expect(operator).toBeDefined()
    expect(operator?.isLocal).toBe(true)
    expect(operator?.name).toBe('local')

    // The operator has no password, and it is **flagged** — "the local
    // operator is not sign-in-able" is a property of the row, not a magic
    // string compared somewhere.
    expect(checkPersonPassword(database, operator!, 'anything')).toBe(false)
    expect(checkPersonPassword(database, operator!, '')).toBe(false)

    // And it never appears in a list of accounts.
    expect(listPeople(database)).toEqual([])

  })

  it('stores the hash and never the password', async () => {
    const database = await aDatabase()

    const created = createPerson(database, 'Ada', 'the correct horse')
    expect(created.ok).toBe(true)

    const row = database.get<{ password_hash: string; password_salt: string }>(
      'SELECT password_hash, password_salt FROM people WHERE name = ?',
      ['Ada'],
    )
    expect(row?.password_hash).not.toBe('the correct horse')
    expect(row?.password_hash).not.toContain('the correct horse')
    expect(row?.password_salt.length).toBeGreaterThan(0)

  })

  it('gives the same password two people two hashes', async () => {
    const database = await aDatabase()

    createPerson(database, 'Ada', 'the same password')
    createPerson(database, 'Grace', 'the same password')

    const hashes = database
      .all<{ password_hash: string }>('SELECT password_hash FROM people WHERE is_local = 0')
      .map((row) => row.password_hash)

    expect(hashes).toHaveLength(2)
    expect(hashes[0]).not.toBe(hashes[1])

  })

  it('accepts the right password and refuses every other', async () => {
    const database = await aDatabase()

    const created = createPerson(database, 'Ada', 'the correct horse')
    expect(created.ok).toBe(true)
    const ada = findPersonByName(database, 'Ada')!

    expect(checkPersonPassword(database, ada, 'the correct horse')).toBe(true)
    expect(checkPersonPassword(database, ada, 'the correct horsf')).toBe(false)
    expect(checkPersonPassword(database, ada, '')).toBe(false)

  })

  it('refuses a name that is already taken', async () => {
    const database = await aDatabase()

    expect(createPerson(database, 'Ada', 'the correct horse').ok).toBe(true)

    const second = createPerson(database, 'Ada', 'a different password')
    expect(second).toEqual({
      ok: false,
      reason: 'NAME_TAKEN',
      detail: 'that name is already taken',
    })
    expect(listPeople(database)).toHaveLength(1)

  })

  it('trims the name, so there is only ever one of a person', async () => {
    const database = await aDatabase()

    expect(createPerson(database, '  Ada  ', 'the correct horse').ok).toBe(true)
    expect(createPerson(database, 'Ada', 'another password').ok).toBe(false)

    // And the trimmed form is what is stored, so the trimmed form finds them.
    expect(findPersonByName(database, 'Ada')?.name).toBe('Ada')

  })

  it('refuses a name that is not a name and a password that is not a password', async () => {
    const database = await aDatabase()

    const badName = createPerson(database, '   ', 'the correct horse')
    expect(badName.ok).toBe(false)
    if (!badName.ok) expect(badName.reason).toBe('BAD_NAME')

    const badPassword = createPerson(database, 'Ada', 'short')
    expect(badPassword.ok).toBe(false)
    if (!badPassword.ok) expect(badPassword.reason).toBe('BAD_PASSWORD')

    expect(listPeople(database)).toEqual([])

  })

  it('lists the accounts, the local operator excepted', async () => {
    const database = await aDatabase()

    createPerson(database, 'Ada', 'the correct horse')
    createPerson(database, 'Grace', 'another password')

    expect(listPeople(database).map((person) => person.name)).toEqual(['Ada', 'Grace'])

  })

  it('finds a person by their id, and does not find one that is not there', async () => {
    const database = await aDatabase()

    const created = createPerson(database, 'Ada', 'the correct horse')
    expect(created.ok).toBe(true)
    const id = created.ok ? created.person.id : ''

    expect(findPersonById(database, id)?.name).toBe('Ada')
    expect(findPersonById(database, 'nobody')).toBeUndefined()

  })

  it('gives every person their own id', async () => {
    const database = await aDatabase()

    const first = createPerson(database, 'Ada', 'the correct horse')
    const second = createPerson(database, 'Grace', 'another password')

    expect(first.ok && second.ok).toBe(true)
    if (first.ok && second.ok) expect(first.person.id).not.toBe(second.person.id)

  })

  it('makes a hash that the domain makes the same way', async () => {
    // The repository and the domain must agree on what a hash is — the
    // repository stores what `hashPassword` produced, and the domain
    // verifies with the same function.
    const database = await aDatabase()
    const created = createPerson(database, 'Ada', 'the correct horse')
    expect(created.ok).toBe(true)

    const row = database.get<{ password_hash: string; password_salt: string }>(
      'SELECT password_hash, password_salt FROM people WHERE name = ?',
      ['Ada'],
    )
    expect(row?.password_hash).toBe(hashPassword('the correct horse', row?.password_salt ?? ''))

  })
})
