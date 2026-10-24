/**
 * The notice a mission shows when its environment is not deployed.
 *
 * ## Why this text lives in the domain layer
 *
 * The notice is the product's answer to a false negative. A mission whose
 * defects are switched off behaves correctly, so a player who finds nothing has
 * found nothing *about the product* — only about an environment that is not
 * ready. Written in the page, that guarantee is a string nobody can test; the
 * catalogue already keeps every other piece of player-facing copy here
 * (objectives, criteria, hints), and this belongs with it.
 *
 * The decision and the copy are separate on purpose. `deploymentNotice()`
 * answers "must the player be told?", and the notice answers "what are they
 * told?". A mission with a deployed environment gets `null` and the page
 * renders nothing at all — the notice must never appear next to a working
 * environment, or it would claim a finding is impossible when it is not.
 */

/** One paragraph of the notice. */
export type NoticeParagraph = {
  /** The paragraph's text, as the player reads it. */
  text: string
  /**
   * A phrase inside `text` to render in bold. It must be a substring of
   * `text`; the page falls back to plain text if it is not, so a mismatch
   * loses the emphasis and never the sentence.
   */
  emphasis?: string
  /** The paragraph is Thai, and is marked up as such for screen readers. */
  lang?: 'th'
}

export type DeploymentNotice = {
  /** The heading of the notice. */
  title: string
  /** The paragraphs, in the order they are rendered. */
  paragraphs: NoticeParagraph[]
}

/**
 * The notice itself.
 *
 * The guarantee — "finding nothing is not a result" — is in the first
 * paragraph, in bold, and again in Thai in the second. A player who reads
 * only the Thai still gets it.
 */
export const NOT_DEPLOYED_NOTICE: DeploymentNotice = {
  title: 'Environment not deployed — this mission cannot produce a finding',
  paragraphs: [
    {
      text:
        "The demo store is running with this mission's defects switched off, so it is behaving correctly. " +
        'Everything you can see here is correct behaviour. Finding nothing is not a result — it only says the ' +
        'environment is not ready, and it must not be written up as a negative finding.',
      emphasis: 'Finding nothing is not a result',
    },
    {
      text:
        'เว็บตัวอย่างกำลังรันด้วยบั๊กของภารกิจนี้ในสถานะปิด จึงทำงานถูกต้องทั้งหมด — การไม่พบบั๊กไม่ใช่ผลการทดสอบ ' +
        'แต่เป็นเพียงสัญญาณว่าสภาพแวดล้อมยังไม่พร้อม และห้ามนำไปสรุปว่าเว็บนี้ไม่มีบั๊ก',
      lang: 'th',
    },
    {
      text:
        'The missions list marks which environments are ready. No hint is given here: a hint would describe a ' +
        'bug this environment has not been given.',
    },
  ],
}

/**
 * The notice for a mission, or `null` when the environment is deployed.
 *
 * @param deployed  whether the mission's environment is deployed
 * @returns the notice, or null
 */
export function deploymentNotice(deployed: boolean): DeploymentNotice | null {
  return deployed ? null : NOT_DEPLOYED_NOTICE
}
