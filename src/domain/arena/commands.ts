import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The player's commands (spec §5 E).
 *
 * Spec §5 E says the command area must *"offer meaningful decisions"* and
 * that *"every option must trigger a real supported workflow or clearly
 * explain why it is unavailable."* So the six commands the spec names are
 * here, and each one is either **available** — with the workflow it triggers
 * named — or **unavailable**, with the reason it cannot be used.
 *
 * ## Why this is a builder and not six buttons in a page
 *
 * A button that does nothing is the failure the spec is pointing at. The
 * honest way to avoid it is to decide in one place, from facts, whether each
 * command can be used — and to make the reason a **fact** too, so the page
 * has to show it rather than hide it.
 *
 * The reasons are specific. *"Unavailable"* is not a reason; *"no run has
 * finished yet, so there is no previous action to look at"* is. A player who
 * is told why a command is dark learns something about the state of the
 * investigation, and a player who is told only *"unavailable"* learns
 * nothing at all.
 *
 * ## The workflow is named, not implied
 *
 * Each available command carries the **workflow** it triggers. The page maps
 * that name to a real call — there is no default and no fallback, so a
 * command that names a workflow the page does not have is a mistake the
 * compiler can see.
 *
 * ## The words come from the vocabulary
 *
 * Every noun a player has to understand is spelled by
 * `src/domain/arena/vocabulary.ts` (`docs/GAME.md` §8 item D) and **not**
 * written here. A word that is copied into a second file is a word that can
 * drift — and the boss's shield drifted: the hunt's own pages and one
 * sentence here used **two different spellings of the same word**, so a
 * player had to guess which one the game meant.
 *
 * Pure: facts in, commands out.
 */

/** Which command this is. */
export type CommandId =
  | 'investigate'
  | 'edge-case'
  | 'inspect-previous'
  | 'verify-suspected'
  | 'skip-lead'
  | 'end-raid'

/**
 * What a command does when it is used.
 *
 * The names are the workflows the project actually has. `investigate` has two
 * of them, because a mission and a campaign investigate differently: a mission
 * asks the planner for a plan, and a campaign buys a probe from the market.
 */
export type CommandWorkflow =
  | 'prepare-plan'
  | 'buy-probe'
  | 'ask-suggestions'
  | 'inspect-previous'
  | 'verify-suspected'
  | 'skip-lead'
  | 'open-report'

/** One command, as the player is shown it. */
export type PlayerCommand = {
  /** Which command this is. */
  id: CommandId
  /** The command's name, in English. */
  labelEn: string
  /** The command's name, in Thai. */
  labelTh: string
  /** What it does, in one line, when it can be done. */
  saysEn: string
  /** What it does, in Thai. */
  saysTh: string
  /** Whether it can be used right now. */
  available: boolean
  /** The workflow it triggers, when it can be used. */
  workflow: CommandWorkflow
  /** Why it cannot be used right now. Absent when it can. */
  reasonEn?: string
  /** The same reason, in Thai. */
  reasonTh?: string
}

/** Which screen the commands are for. */
export type CommandMode =
  /** A mission: the arena door. */
  | 'mission'
  /** A campaign: the hunt. */
  | 'campaign'

/**
 * What is true right now.
 *
 * Every field is a fact the caller already holds, and every one of them can
 * be checked: a run is either in flight or it is not, a plan is either on the
 * table or it is not, and the pool says how many actions are left.
 */
export type CommandFacts = {
  /** A run is happening right now. */
  running: boolean
  /** A plan is on the table, waiting for an approval. */
  prepared: boolean
  /** A run has finished, so there is a history to look at. */
  hasRun: boolean
  /** There is a failed check that may be proved again. */
  hasCard: boolean
  /**
   * There are cards, but **none of them can be proved again**.
   *
   * A card comes from a probe, and a probe's plan is rebuilt from the
   * catalogue when it is proved again. A card whose probe the catalogue no
   * longer sells cannot be proved again — which is a different state from
   * *"no check has failed yet"*, and a player deserves to be told which one
   * they are in.
   */
  cardsUnprovable?: boolean
  /** The Explorer and the Chaos Tester may be asked what to try next. */
  canAskSuggestions: boolean
  /** There is something to investigate. */
  canInvestigate: boolean
  /**
   * The probe the player chose in the market, when they chose one.
   *
   * The hunt's command buys **this** probe — never the first one on sale
   * (M10-T2). Absent means the player has chosen nothing yet, and the
   * command says so rather than buying a probe they did not pick.
   */
  chosenProbeId?: string
  /** The hunt is over — every shield is broken. */
  huntComplete: boolean
  /** How many actions the pool has left. */
  actionsLeft: number
  /** A report exists for the run that has finished. */
  reportReady: boolean
}

/**
 * Why the hunt's command cannot buy a probe yet.
 *
 * **One answer, two speakers.** The command area says it when the command
 * is dark, and the market panel says it if the command is pressed anyway —
 * and they say the *same words*, because two answers to one question is one
 * answer too many (D-089's lesson).
 *
 * In English and in Thai, because the command area's reason is a pair.
 */
export const NO_PROBE_CHOSEN = {
  en: `Choose a ${GAME_WORDS.probe.en} in the ${GAME_WORDS.market.en} first — this command buys the ${GAME_WORDS.probe.en} you picked.`,
  th: `เลือก${GAME_WORDS.probe.th}ใน${GAME_WORDS.market.th}ก่อน — คำสั่งนี้ซื้อ${GAME_WORDS.probe.th}ที่คุณเลือก`,
} as const

/**
 * The probe the hunt's command buys.
 *
 * The command buys **the probe the player chose** — never the first one on
 * sale. That was a real defect (`docs/GAME.md` §7.8, item 2): the command
 * read like a general *"investigate this"*, and it always bought
 * `market[0]`, so a player who was looking at the third probe got the first
 * one and never knew it.
 *
 * **Nothing chosen means nothing to buy.** The answer is `undefined`, and the
 * command says why in words instead of buying a probe the player did not
 * pick. A choice that is **no longer on sale** — the hunt moved on to the
 * next raid — is the same answer: the probe is gone, so there is nothing to
 * buy and the player chooses again.
 *
 * Pure: the market and the choice in, one probe out.
 */
export function resolveChosenProbe<T extends { readonly id: string }>(
  market: readonly T[],
  chosenId: string | undefined,
): T | undefined {
  if (chosenId === undefined || chosenId === '') return undefined
  return market.find((lead) => lead.id === chosenId)
}

/**
 * The six commands, in the order the spec lists them.
 *
 * The order is the order the spec gives, and it is a sensible order to read:
 * look into the target, push on it, look back at what happened, prove the
 * suspicion, drop what is on the table, and finish.
 */
export function buildCommands(mode: CommandMode, facts: CommandFacts): PlayerCommand[] {
  return [
    investigate(mode, facts),
    edgeCase(mode, facts),
    inspectPrevious(facts),
    verifySuspected(mode, facts),
    skipLead(facts),
    endRaid(facts),
  ]
}

/**
 * Look into the target.
 *
 * The two screens do it differently, and the command says which: a mission
 * asks the planner for a plan, and a campaign buys a probe from the market —
 * so the campaign's wording says *that*, rather than describing a workflow
 * the hunt does not have.
 *
 * **The hunt buys the probe the player chose** (M10-T2). It used to buy the
 * first one on sale, whatever the player was looking at — a command that
 * looks like *"investigate this"* and always investigates something else.
 * So the campaign's command is dark until a probe is chosen, and it says so.
 */
function investigate(mode: CommandMode, facts: CommandFacts): PlayerCommand {
  const base = {
    id: 'investigate' as const,
    labelEn: 'Investigate this element',
    labelTh: 'สืบสวนส่วนนี้',
    saysEn:
      mode === 'campaign'
        ? `Buy the ${GAME_WORDS.probe.en} you chose and show you its plan before anything runs.`
        : 'Ask the squad to walk the target and bring back what it finds.',
    saysTh:
      mode === 'campaign'
        ? `ซื้อ${GAME_WORDS.probe.th}ที่คุณเลือก แล้วให้เห็นแผนก่อนที่จะรันจริง`
        : 'ขอให้ทีมสำรวจเป้าหมายแล้วนำสิ่งที่พบกลับมา',
    workflow: (mode === 'campaign' ? 'buy-probe' : 'prepare-plan') as CommandWorkflow,
  }

  if (facts.running) {
    return unavailable(base, 'A run is happening right now — wait for it to finish.', 'กำลังรันอยู่ตอนนี้ — รอให้เสร็จก่อน')
  }
  if (!facts.canInvestigate) {
    if (facts.huntComplete) {
      // **The shield's word comes from the vocabulary** (GAME.md §8 item D).
      // The hunt's own pages and this sentence used two different spellings
      // of the same word, so the boss's armour had two names and the player
      // had to know which one the game meant.
      return unavailable(
        base,
        `Every ${GAME_WORDS.shield.en} is broken, so there is nothing left to investigate.`,
        `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว จึงไม่มีอะไรให้สืบสวนต่อ`,
      )
    }
    if (facts.actionsLeft <= 0) {
      return unavailable(
        base,
        `The ${GAME_WORDS.pool.en} is empty — the hunt has no actions left.`,
        `${GAME_WORDS.pool.th}หมดแล้ว — ไม่มีการกระทำเหลือ`,
      )
    }
    return unavailable(
      base,
      'There is nothing on sale for this raid yet.',
      `ยังไม่มี${GAME_WORDS.probe.th}ใหม่ของ${GAME_WORDS.raid.th}นี้ขาย`,
    )
  }
  // **The hunt buys the probe the player chose** (M10-T2). With nothing
  // chosen there is no honest probe to buy, and the command says so rather
  // than buying the first one on sale behind the player's back.
  if (mode === 'campaign' && facts.chosenProbeId === undefined) {
    return unavailable(base, NO_PROBE_CHOSEN.en, NO_PROBE_CHOSEN.th)
  }
  return available(base)
}

/**
 * Push on it.
 *
 * The Explorer and the Chaos Tester are the **mission door's** two voices, and
 * the hunt does not have them: a hunt's edge cases are the probes the market
 * sells, and every one of them carries its own price and its own reasons. So
 * on the campaign the command says where the workflow lives rather than
 * pretending it is here.
 */
function edgeCase(mode: CommandMode, facts: CommandFacts): PlayerCommand {
  const base = {
    id: 'edge-case' as const,
    labelEn: 'Try an edge case',
    labelTh: 'ลองขอบเขต',
    saysEn: 'Let the Explorer and the Chaos Tester suggest a bounded edge case.',
    saysTh: 'ให้ผู้สำรวจและผู้ทดสอบพลาดพลาดเสนอกรณีขอบเขตที่มีขอบเขต',
    workflow: 'ask-suggestions' as CommandWorkflow,
  }

  if (facts.running) {
    return unavailable(base, 'A run is happening right now — wait for it to finish.', 'กำลังรันอยู่ตอนนี้ — รอให้เสร็จก่อน')
  }
  // **The hunt does not have the Explorer, ever.** That is a fact about the
  // hunt, not about the moment, so it is decided here rather than left to a
  // fact the caller could set wrongly: a command that is available has to
  // trigger a workflow that exists, and this one does not exist here.
  if (mode === 'campaign') {
    return unavailable(
      base,
      `The Explorer and the Chaos Tester speak on the mission door; on the ${GAME_WORDS.hunt.en}, the ${GAME_WORDS.market.en}’s ${GAME_WORDS.probe.en}s are the bounded edge cases.`,
      `ผู้สำรวจและผู้ทดสอบพลาดพลาดพูดที่ประตูภารกิจ — ใน${GAME_WORDS.hunt.th} ${GAME_WORDS.probe.th}ใน${GAME_WORDS.market.th}คือกรณีขอบเขตที่มีขอบเขต`,
    )
  }
  if (!facts.canAskSuggestions) {
    return unavailable(base, 'The Explorer and the Chaos Tester speak after a run has finished.', 'ผู้สำรวจและผู้ทดสอบพลาดพลาดจะพูดหลังจากรันเสร็จ')
  }
  return available(base)
}

/** Look back. */
function inspectPrevious(facts: CommandFacts): PlayerCommand {
  const base = {
    id: 'inspect-previous' as const,
    labelEn: 'Inspect the previous action',
    labelTh: 'ตรวจดูการกระทำก่อนหน้า',
    saysEn: 'Show the last action the browser took, and what came back.',
    saysTh: 'แสดงการกระทำล่าสุดที่เบราว์เซอร์ทำ และผลที่กลับมา',
    workflow: 'inspect-previous' as CommandWorkflow,
  }

  if (!facts.hasRun) {
    return unavailable(base, 'No run has finished yet, so there is no previous action to look at.', 'ยังไม่มีรันที่เสร็จ จึงไม่มีการกระทำก่อนหน้าให้ดู')
  }
  return available(base)
}

/** Prove the suspicion. */
function verifySuspected(mode: CommandMode, facts: CommandFacts): PlayerCommand {
  const base = {
    id: 'verify-suspected' as const,
    labelEn: 'Verify the suspected bug',
    labelTh: 'ยืนยันบั๊กที่สงสัย',
    saysEn: `Run the same ${GAME_WORDS.probe.en} again from a clean shop, and compare the two verdicts.`,
    saysTh: `รัน${GAME_WORDS.probe.th}เดิมอีกครั้งจากร้านที่สะอาด แล้วเทียบผลสองครั้ง`,
    workflow: 'verify-suspected' as CommandWorkflow,
  }

  if (facts.running) {
    return unavailable(base, 'A run is happening right now — wait for it to finish.', 'กำลังรันอยู่ตอนนี้ — รอให้เสร็จก่อน')
  }
  if (!facts.hasCard) {
    if (mode === 'campaign' && facts.cardsUnprovable === true) {
      return unavailable(
        base,
        `Every ${GAME_WORDS.card.en} came from a ${GAME_WORDS.probe.en} the ${GAME_WORDS.market.en} does not sell any more, so none of them can be proved again.`,
        `ทุก${GAME_WORDS.card.th}มาจาก${GAME_WORDS.probe.th}ที่${GAME_WORDS.market.th}ไม่ขายอีกแล้ว จึงไม่มีใบใดพิสูจน์ซ้ำได้`,
      )
    }
    return unavailable(base, 'No check has failed yet, so there is no suspected bug to prove.', 'ยังไม่มีการตรวจสอบใดที่ล้มเหลว จึงไม่มีบั๊กที่สงสัยให้ยืนยัน')
  }
  return available(base)
}

/** Drop what is on the table. */
function skipLead(facts: CommandFacts): PlayerCommand {
  const base = {
    id: 'skip-lead' as const,
    labelEn: `Skip this ${GAME_WORDS.probe.en}`,
    labelTh: `ข้าม${GAME_WORDS.probe.th}นี้`,
    saysEn: 'Throw the plan on the table away without running it.',
    saysTh: 'ทิ้งแผนที่อยู่บนโต๊ะโดยไม่ต้องรัน',
    workflow: 'skip-lead' as CommandWorkflow,
  }

  if (!facts.prepared) {
    return unavailable(base, 'There is no plan on the table to skip.', 'ไม่มีแผนอยู่บนโต๊ะให้ข้าม')
  }
  return available(base)
}

/** Finish. */
function endRaid(facts: CommandFacts): PlayerCommand {
  const base = {
    id: 'end-raid' as const,
    labelEn: 'End the raid and generate the report',
    labelTh: `จบ${GAME_WORDS.raid.th}และสร้างรายงาน`,
    saysEn: 'Read the report the arena wrote from the records of what happened.',
    saysTh: 'อ่านรายงานที่สนามเขียนจากบันทึกของสิ่งที่เกิดขึ้น',
    workflow: 'open-report' as CommandWorkflow,
  }

  if (facts.running) {
    return unavailable(base, 'A run is happening right now — wait for it to finish.', 'กำลังรันอยู่ตอนนี้ — รอให้เสร็จก่อน')
  }
  if (!facts.reportReady) {
    return unavailable(base, 'Nothing has run yet, so there is no report to end with.', 'ยังไม่มีอะไรถูกรัน จึงไม่มีรายงานให้จบด้วย')
  }
  return available(base)
}

/** A command that can be used. */
function available(base: Omit<PlayerCommand, 'available' | 'reasonEn' | 'reasonTh'>): PlayerCommand {
  return { ...base, available: true }
}

/** A command that cannot be used, and why. */
function unavailable(
  base: Omit<PlayerCommand, 'available' | 'reasonEn' | 'reasonTh'>,
  reasonEn: string,
  reasonTh: string,
): PlayerCommand {
  return { ...base, available: false, reasonEn, reasonTh }
}
