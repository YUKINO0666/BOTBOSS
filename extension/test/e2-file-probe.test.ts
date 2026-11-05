import { lstat, mkdir, mkdtemp, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { digestOf } from '../src/store/evidence-files'
import { fileProbe } from '../src/store/file-probe'

/**
 * The extension's own probe (E2-T2).
 *
 * > How a path is measured — the **real** one, on the disk.
 *
 * ## The rules this file exists to keep
 *
 * 1. **A file is its own bytes** — the size and the digest of what is there.
 * 2. **A directory is what is inside it** — the sorted list of its contents'
 *    paths and sizes — so its digest changes when its contents change and
 *    **not** when the directory is merely touched.
 * 3. **A link is never followed** — not inside a directory, and **not at the
 *    top either**. A project may hold a link pointing outside itself, and a
 *    probe that followed it would read a file the project never contained.
 * 4. **A path that is not there answers `null`** — so evidence that does not
 *    exist never reaches the report.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a file read as something else, a directory whose
 * digest does not move, a link opened, and a missing path answered with
 * something.
 *
 * **Rule 3 is here because the guard was half-written.** The walk below the
 * top of the probe already refused to open a link — but the top itself was
 * measured with `stat`, and `stat` **follows** a link. So a project holding a
 * link named `coverage` pointing at a file outside itself would have had that
 * file read by the extension and its digest put in the report. The test below
 * is what found it.
 */

/** A temporary directory for one test. */
let directory: string

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-extension-probe-'))
})

afterEach(async () => {
  await rm(directory, { recursive: true, force: true })
})

describe('a file is its own bytes', () => {
  it('answers the size and the digest of what is in it', async () => {
    const file = path.join(directory, 'a.txt')
    await writeFile(file, 'hello')

    const probed = await fileProbe(file)

    expect(probed?.kind).toBe('file')
    expect(probed?.bytes).toBe(5)
    expect(probed?.digest).toBe(digestOf(Buffer.from('hello', 'utf8')))
  })

  it('answers the digest of an empty file as well', async () => {
    const file = path.join(directory, 'empty.txt')
    await writeFile(file, '')

    const probed = await fileProbe(file)

    expect(probed?.bytes).toBe(0)
    expect(probed?.digest).toBe(digestOf(Buffer.from('', 'utf8')))
  })
})

describe('a directory is what is inside it', () => {
  it('answers the sum of the sizes of its contents', async () => {
    const inside = path.join(directory, 'coverage')
    await mkdir(inside)
    await writeFile(path.join(inside, 'a.txt'), '12345')
    await writeFile(path.join(inside, 'b.txt'), '678')

    const probed = await fileProbe(inside)

    expect(probed?.kind).toBe('directory')
    expect(probed?.bytes).toBe(8)
  })

  it('changes its digest when its contents change', async () => {
    const inside = path.join(directory, 'coverage')
    await mkdir(inside)
    await writeFile(path.join(inside, 'a.txt'), '12345')

    const before = await fileProbe(inside)
    await writeFile(path.join(inside, 'a.txt'), '1234567890')
    const after = await fileProbe(inside)

    expect(before?.digest).not.toBe(after?.digest)
  })

  it('does not change its digest when the directory is merely touched', async () => {
    const inside = path.join(directory, 'coverage')
    await mkdir(inside)
    await writeFile(path.join(inside, 'a.txt'), '12345')

    const before = await fileProbe(inside)
    // **Touching a directory changes its timestamp and nothing else.**
    const now = new Date()
    await writeFile(path.join(inside, 'a.txt'), '12345')
    await utimes(inside, now, now)
    const after = await fileProbe(inside)

    expect(after?.digest).toBe(before?.digest)
  })
})

describe('a link is never followed', () => {
  it('answers null for a link at the top of the probe', async () => {
    const outside = path.join(directory, 'outside.txt')
    await writeFile(outside, 'a secret')
    const link = path.join(directory, 'coverage')
    await symlink(outside, link)

    const probed = await fileProbe(link)

    // **Nothing behind the link was read** — and nothing about it is in the
    // answer, so no digest of a file outside the project can reach a report.
    expect(probed).toBeNull()
  })

  it('does not open a link inside a directory either', async () => {
    const outside = path.join(directory, 'outside.txt')
    await writeFile(outside, 'a'.repeat(100))
    const inside = path.join(directory, 'coverage')
    await mkdir(inside)
    await symlink(outside, path.join(inside, 'link'))

    const probed = await fileProbe(inside)

    // **The link contributed its own size** — the length of the path it
    // points at — and not the hundred bytes behind it. A copy of the same
    // content would have weighed a hundred bytes.
    const link = await lstat(path.join(inside, 'link'))
    expect(probed?.bytes).toBe(link.size)
    expect(probed?.bytes).not.toBe(100)
  })

  it('does not read the file behind a link in a directory of its own', async () => {
    const outside = path.join(directory, 'outside.txt')
    await writeFile(outside, 'a secret')
    const inside = path.join(directory, 'coverage')
    await mkdir(inside)
    await symlink(outside, path.join(inside, 'link'))

    const probed = await fileProbe(inside)

    expect(probed?.digest).not.toBe(digestOf(Buffer.from('a secret', 'utf8')))
  })
})

describe('a path that is not there answers null', () => {
  it('answers null for a file that does not exist', async () => {
    const probed = await fileProbe(path.join(directory, 'nope.txt'))
    expect(probed).toBeNull()
  })

  it('answers null for a directory that does not exist', async () => {
    const probed = await fileProbe(path.join(directory, 'nope'))
    expect(probed).toBeNull()
  })
})
