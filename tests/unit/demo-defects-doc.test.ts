import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { renderDefectsDoc } from '../../tools/generate-defects-doc.mjs'

/**
 * The answer key must describe the bugs the demo actually has.
 *
 * `demo/defects.md` is generated from `demo/defects.mjs`. Written by hand it
 * would drift the first time a defect was renamed, and a stale answer key is
 * worse than none: it would document bugs that no longer exist and omit ones
 * that do. Comparing the committed file against a fresh render turns that drift
 * into a build failure instead of a quiet lie.
 */
describe('demo/defects.md', () => {
  it('is up to date with the registry', () => {
    const committed = readFileSync(new URL('../../demo/defects.md', import.meta.url), 'utf8')
    expect(committed).toBe(renderDefectsDoc())
  })

  it('is not shipped to the arena', () => {
    // The answer key lives in demo/ precisely so that nothing in src/ can reach
    // it. If that ever changes the file stops being a fixture and starts being
    // something the product serves.
    expect(renderDoc()).toContain('not served to the arena')
    expect(renderDoc()).not.toContain('The PM approved')
  })

  /**
   * @returns {string}
   */
  function renderDoc(): string {
    return renderDefectsDoc()
  }
})