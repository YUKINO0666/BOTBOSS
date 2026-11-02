import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { fileReader } from '../src/core/project/file-reader'

/**
 * The real file reader (E1-T3's other end).
 *
 * > the detector asks for names it knows (`package.json`, `pytest.ini`, …) and
 * > joins them to the root, so nothing should ever point elsewhere — but
 * > "should never" is not "cannot"
 *
 * **This is the guard that turns a promise into a fact.** The detector reads
 * through a seam, so a test may hand it any path it likes; the real reader is
 * the one that goes to the disk, and **it is the one that has to refuse**.
 *
 * ## Rule 9
 *
 * The refusals are the interesting half, and each one has a case that must
 * fail: **a file outside the root is not read**, and a path that **climbs out**
 * of the root is not read either.
 */

let root: string
let outside: string

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-file-reader-'))
  outside = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-outside-'))
  await writeFile(path.join(root, 'package.json'), '{"name":"sample"}\n', 'utf8')
  await writeFile(path.join(outside, 'secret.txt'), 'not yours\n', 'utf8')
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

describe('the reader reads what is inside the root', () => {
  it('reads a file in the root', async () => {
    const read = fileReader(root)
    const text = await read(path.join(root, 'package.json'))
    expect(text).toContain('"name":"sample"')
  })

  it('answers null for a file that is not there', async () => {
    const read = fileReader(root)
    expect(await read(path.join(root, 'nothing-here.json'))).toBeNull()
  })
})

describe('the reader refuses what is outside the root', () => {
  it('does not read a file outside the root', async () => {
    const read = fileReader(root)
    expect(await read(path.join(outside, 'secret.txt'))).toBeNull()
  })

  it('does not read a file the path climbs out to', async () => {
    const read = fileReader(root)
    expect(await read(path.join(root, '..', path.basename(outside), 'secret.txt'))).toBeNull()
  })

  it('does not read the tooling credential, even by accident', async () => {
    const read = fileReader(root)
    const credential = path.resolve(root, '..', '..', '..', '.claude', 'settings.json')
    expect(await read(credential)).toBeNull()
  })
})
