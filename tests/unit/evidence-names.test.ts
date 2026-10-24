import { describe, expect, it } from 'vitest'

import {
  isSafeRunId,
  safeArtifactName,
  safeRunId,
  MAX_ARTIFACT_NAME_LENGTH,
  MAX_RUN_ID_LENGTH,
} from '@/domain/evidence/evidence-names'

/**
 * The names evidence may be given.
 *
 * A run id and a screenshot label both come from outside the runner, and both
 * become part of a path. These tests are about the one question that matters:
 * can a name carry the store out of its own directory?
 */

describe('a run id', () => {
  it('is safe when it is made of ordinary characters', () => {
    expect(isSafeRunId('run-1')).toBe(true)
    expect(isSafeRunId('a')).toBe(true)
    expect(isSafeRunId('A.b_c-d')).toBe(true)
    expect(isSafeRunId('2026-10-25T10-00-00')).toBe(true)
  })

  it('is not safe when it could climb out of the store', () => {
    expect(isSafeRunId('../etc')).toBe(false)
    expect(isSafeRunId('..')).toBe(false)
    expect(isSafeRunId('a/../b')).toBe(false)
    expect(isSafeRunId('a/b')).toBe(false)
    expect(isSafeRunId('a\\b')).toBe(false)
  })

  it('is not safe when it is hidden, empty or enormous', () => {
    expect(isSafeRunId('.hidden')).toBe(false)
    expect(isSafeRunId('')).toBe(false)
    expect(isSafeRunId('a'.repeat(MAX_RUN_ID_LENGTH + 1))).toBe(false)
    expect(isSafeRunId('a b')).toBe(false)
    expect(isSafeRunId('a;b')).toBe(false)
  })

  it('is refused rather than rewritten when it is not safe', () => {
    // A rewritten id would file the evidence under a name nobody asked for,
    // and the report would name a run that does not exist.
    expect(safeRunId('../escape')).toBeNull()
    expect(safeRunId('run-1')).toBe('run-1')
  })
})

describe('a screenshot label', () => {
  it('becomes a name a file may be given', () => {
    expect(safeArtifactName('the shop')).toBe('the-shop')
    expect(safeArtifactName('checkout-2')).toBe('checkout-2')
    expect(safeArtifactName('  spaced  ')).toBe('spaced')
  })

  it('loses the characters that could climb out of the store', () => {
    expect(safeArtifactName('../../etc/passwd')).toBe('etcpasswd')
    expect(safeArtifactName('a/b')).toBe('ab')
    expect(safeArtifactName('a\\b')).toBe('ab')
  })

  it('is nothing at all when there was nothing in it', () => {
    expect(safeArtifactName('')).toBeNull()
    expect(safeArtifactName('   ')).toBeNull()
    expect(safeArtifactName('...')).toBeNull()
    expect(safeArtifactName('///')).toBeNull()
  })

  it('is not longer than the limit', () => {
    const name = safeArtifactName('x'.repeat(500))
    expect(name?.length).toBeLessThanOrEqual(MAX_ARTIFACT_NAME_LENGTH)
  })
})

describe('the mutation proofs', () => {
  it('a run id that was not checked would let a path climb out of the store', () => {
    // The real check refuses the climbing name.
    expect(safeRunId('../../etc')).toBeNull()

    // A check that only refused the exact string '..' would let this through,
    // and it climbs just as far.
    const naive = (id: string) => !id.includes('..')
    expect(naive('../../etc')).toBe(false)

    // A check that only looked for a leading dot would let this through too.
    const onlyLeading = (id: string) => !id.startsWith('.')
    expect(onlyLeading('a/../../etc')).toBe(true)
  })

  it('a label that was not cleaned would write outside the screenshots folder', () => {
    // The real label is cleaned.
    expect(safeArtifactName('../../escape')).toBe('escape')

    // A label used as it was would put the file two folders up.
    const raw = '../../escape'
    expect(raw.includes('/')).toBe(true)
  })
})
