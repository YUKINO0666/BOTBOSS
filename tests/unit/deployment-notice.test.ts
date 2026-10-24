import { describe, expect, it } from 'vitest'

import {
  NOT_DEPLOYED_NOTICE,
  deploymentNotice,
  type NoticeParagraph,
} from '@/domain/missions/deployment-notice'

/**
 * The false-negative guard, in the form that can still fail today.
 *
 * A mission whose environment is not deployed behaves correctly, so a player
 * who finds nothing has found nothing about the product. The notice is what
 * stops that being written up as a result, so its wording is a guarantee and
 * is checked as one.
 *
 * The e2e spec covers the wiring — the banner appears on a mission that is
 * not deployed — and it can only do that while the catalogue holds such a
 * mission. The catalogue is exhausted (all five missions are deployed), so
 * this unit guard is what keeps the guarantee pinned in the meantime. It is
 * written to fail if the sentence is reworded away or dropped: the guarantee
 * has to survive a copy edit, not merely exist.
 */
describe('the not-deployed notice', () => {
  const allText = (paragraphs: NoticeParagraph[]): string =>
    paragraphs.map((p) => p.text).join(' ')

  it('says nothing at all when the environment is deployed', () => {
    // The notice must never appear next to a working environment: it claims
    // a finding is impossible, which would be false there.
    expect(deploymentNotice(true)).toBeNull()
  })

  it('is shown when the environment is not deployed', () => {
    expect(deploymentNotice(false)).not.toBeNull()
  })

  it('states that finding nothing is not a result', () => {
    const notice = deploymentNotice(false)!
    expect(allText(notice.paragraphs)).toContain('Finding nothing is not a result')
  })

  it('states that a negative finding must not be written up', () => {
    const notice = deploymentNotice(false)!
    expect(allText(notice.paragraphs)).toContain('must not be written up as a negative finding')
  })

  it('says the same thing in Thai, for the player who reads only that', () => {
    const notice = deploymentNotice(false)!
    const thai = notice.paragraphs.filter((p) => p.lang === 'th').map((p) => p.text).join(' ')
    expect(thai).toContain('การไม่พบบั๊กไม่ใช่ผลการทดสอบ')
    expect(thai).toContain('ห้ามนำไปสรุปว่าเว็บนี้ไม่มีบั๊ก')
  })

  it('emphasises a phrase that is actually in its paragraph', () => {
    // The page renders the emphasis by looking it up in the text. A phrase
    // that is not there would lose the bold and nothing else — but it would
    // mean the copy had drifted, which is worth knowing.
    for (const paragraph of NOT_DEPLOYED_NOTICE.paragraphs) {
      if (!paragraph.emphasis) continue
      expect(
        paragraph.text.includes(paragraph.emphasis),
        `emphasis ${JSON.stringify(paragraph.emphasis)} is not in its paragraph`,
      ).toBe(true)
    }
  })

  it('names the guarantee as the emphasised phrase', () => {
    const emphasised = NOT_DEPLOYED_NOTICE.paragraphs
      .map((p) => p.emphasis)
      .filter((e): e is string => Boolean(e))
    expect(emphasised).toContain('Finding nothing is not a result')
  })
})
