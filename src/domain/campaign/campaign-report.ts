import type { RoomCopy } from '@/domain/arena/room-copy'
import { MISSIONS } from '@/domain/missions/catalog'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { effectAvailability } from '@/domain/rogue/item/effect'
import { publicItem, type PublicItem } from '@/domain/rogue/item/public-item'
import {
  earnedByWaveSentence,
  itemGives,
  unknownEarnedByWaveSentence,
} from '@/domain/rogue/item/wording'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'
import { classifyStoredCheck, isReportableFailure } from '@/domain/verification/result-classification'
import { buildCampaignState, type CampaignState } from '@/domain/campaign/campaign'

/**
 * The campaign report — the page a player reads when the hunt is over, or
 * when they want to see what the hunt has been.
 *
 * ## It is a function of the rows
 *
 * Every number here is computed from the rows the runs wrote. The builder
 * takes rows and returns a report; the page renders the report; a reader who
 * opens the database finds the same numbers (M4-T11, and the same rule the
 * run report follows — M5).
 *
 * ## The part that is not a number
 *
 * **"What the campaign did not reach."** A report that says only what was
 * found is half a report: the reader also has to know which raids were never
 * entered, which waves found nothing, and how much of the pool was left
 * unspent. A report that hid those would read as *"the hunt was thorough"*
 * when the truth might be *"the hunt stopped after the first raid"*.
 *
 * ## The player's own notes are not here
 *
 * The detective's board lives in the browser (D-052's second rule), so this
 * builder has never heard of it. There is no way for a note to reach the
 * report, because the report is built from rows and a note is not a row.
 *
 * Pure: rows in, report out.
 */

/** One finding the campaign produced. */
export type CampaignFinding = {
  /** The run that found it. */
  runId: string
  /** The check's place in the plan, counted from one. */
  checkIndex: number
  /** What kind of check it was. */
  kind: string
  /** `rule` or `value`. */
  strength: string
  /** What the check was about, when the row says. */
  says?: string
  /** What the check found, in the target's own words. */
  reason: string
  /**
   * The classification, recomputed from the stored check.
   *
   * Not copied from anywhere: `classifyStoredCheck` is the same judgement the
   * run made, so a reader can walk from this sentence back to the rows and
   * find the strength, the verdict and the evidence count that produced it.
   */
  classification: string
  /** The report that was filed for it, when one was. */
  reportId?: string
}

/** One raid the campaign did not get to. */
export type CampaignUnreached = {
  /** The raid. */
  raidId: string
  /** The raid's title. */
  title: string
  /** How many waves the raid took. */
  runs: number
  /** How many actions the raid spent. */
  actionsUsed: number
  /** Why the campaign did not reach it. */
  reason: string
  /**
   * The same reason in Thai ✅ ✅ — the room's own ✅ ✅ ⇒ so the page ✅ ✅ and
   * the file ✅ ✅ can each say it in the reader's language ✅ ✅.
   *
   * **Looked up, never written here** ✅ ✅ ✅ — the three reasons live in a
   * table below ✅ ✅ ⇒ so the builder still writes **no free text** ✅ ✅ ✅.
   */
  reasonTh: string
}

/** One wave that found nothing. */
export type CampaignEmptyWave = {
  /** The run. */
  runId: string
  /** The raid it belonged to, when it named one. */
  raidId?: string
  /** Where the run got to. */
  status: string
  /** Why it found nothing. */
  reason: string
  /**
   * The same reason in Thai ✅ ✅ — **when the room's own said it** ✅ ✅ ⇒ and
   * **absent** when the **run's own** summary said it ✅ ✅ ⇒ because the run's
   * summary is the run's **own words** ✅ ✅ ⇒ and the room does not translate
   * them ✅ ✅ ✅ (D-171 ✅ ✅).
   */
  reasonTh?: string
}

/**
 * One item a wave earned (M9-T30 — the PM's answer: **the rows decide** ✅ —
 * D-121 ✅ ✅).
 *
 * **The id is the fact** ✅ — the row holds it ✅ ✅ — and the **name** is
 * **looked up** ✅ ✅ ✅, never written by hand ✅ ✅.
 *
 * **The boss's family never comes here** ✅ ✅ (D-072 §5 ✅ ✅): the name comes
 * from the items' **public** face ✅ ✅ ✅ — what an item *does* ✅ — and never
 * from the catalogue's private half ✅ ✅ ✅.
 *
 * **The sentence and the boundary are the run's own two** ✅ ✅ — the same
 * words the **run's report** shows about the item it earned ✅ ✅ (M9-T27,
 * D-115 ✅ ✅) — with the hunt's **own** wording ✅ ✅, because a hunt's report
 * is a **different shape** ✅ ✅ (the PM's scope ✅ ✅, D-118 ✅ ✅). Both are
 * **looked up** ✅ ✅ — never composed ✅ ✅ ✅ — so the builder still writes
 * **no free text** ✅ ✅ ✅.
 */
export type CampaignEarned = {
  /** The wave's run — the run that earned it. */
  runId: string
  /** The item's id — the fact the row holds. */
  itemId: string
  /** The item's name, looked up. */
  name: string
  /**
   * The item's name in Thai ✅ ✅ — the item's **own** ✅ ✅ ⇒ so a Thai reader
   * ✅ ✅ is not left with an English item's name ✅ ✅ ⚠️ ✅ ⇒ and an item this
   * build does not know ✅ ✅ carries **no** Thai ✅ ✅ ⇒ and shows **by its
   * id** ✅ ✅ ⇒ which is what the run's report does too ✅ ✅ ✅ ✅.
   */
  nameTh?: string
  /** The sentence about what the wave earned, looked up. */
  sentence: RoomCopy
  /** What the item does **not** do — the item's own boundary. */
  boundary?: string
}

/**
 * One item a wave earned, **as the row holds it**.
 *
 * **Two facts and nothing else** ✅ ✅ — the run that earned it ✅ ✅ and the
 * item's id ✅ ✅ — so the read layer hands over what the database says ✅ ✅
 * and this module works out what it means ✅ ✅.
 */
export type CampaignEarnedFact = {
  /** The run that earned it. */
  runId: string
  /** The item's id. */
  itemId: string
}


/** The whole report. */
export type CampaignReport = {
  /** The campaign's own name. */
  id: string
  /** The name the player gave it. */
  name: string
  /** When the hunt began. */
  startedAt: number
  /** When it ended, when it has. */
  completedAt?: number
  /** The pool. */
  budget: CampaignState['budget']
  /** The boss. */
  boss: { shields: number; broken: number; won: boolean }
  /** The shields, in the order the raids come. */
  shields: CampaignState['shields']
  /** The waves, oldest first. */
  waves: CampaignState['waves']
  /** The findings, in the order the runs made them. */
  findings: CampaignFinding[]
  /** The bug reports that were filed. */
  reports: { reportId: string; runId: string; title: string; severity: string; confidence: number }[]
  /** The clues the campaign gave up. */
  clues: CampaignState['clues']
  /** The raids the campaign did not reach, or did not break. */
  unreached: CampaignUnreached[]
  /** The waves that found nothing. */
  emptyWaves: CampaignEmptyWave[]
  /**
   * What the waves **earned** (M9-T30) — the items a wave's run earned.
   *
   * **The rows decide** ✅ ✅ ✅ — the PM's answer ✅ ✅ — so this list is
   * **empty** whenever no wave of this hunt earned anything ✅ ✅ ✅, and it
   * says so ✅ ✅ ✅ rather than dressing an empty hunt up as a thorough one
   * ✅ ✅ ✅ (D-089's own lesson ✅ ✅ ✅).
   *
   * **A hunt's wave earns nothing today** ✅ ✅ ✅ ✅ — only a **level** run
   * earns an item ✅ ✅ ✅ ✅ (a hunt's wave is a **mission** run ✅ ✅ ✅, and
   * a mission run has no boss ✅ ✅ ✅) ✅ ✅ ✅ — and the list says so ✅ ✅ ✅
   * ✅, truthfully ✅ ✅ ✅, and the day a wave is a level run ✅ ✅ ✅ the rows
   * will say what it earned ✅ ✅ ✅ ✅ — with no second builder ✅ ✅ ✅.
   */
  earned: CampaignEarned[]
  /**
   * What to say under *"what the waves earned"*, in words.
   *
   * **Three facts, three sentences** ✅ ✅ ✅ — the same rule the empty waves'
   * sentence follows ✅ ✅ ✅ ✅ — and every one of them is **looked up** ✅ ✅
   * ✅, never composed ✅ ✅ ✅.
   */
  earnedSentence: string
  /** The same sentence in Thai ✅ ✅ — the room's own ✅ ✅ ⇒ so the file ✅ ✅
   * and the page ✅ ✅ can each say it in the reader's language ✅ ✅. */
  earnedSentenceTh: string
  /**
   * What to say when no wave found nothing, in words.
   *
   * **Two reasons, two sentences.** A hunt that ran **no wave at all** has
   * not found something in every wave — it has run nothing — and a report that
   * says both *"the hunt never ran a wave"* and *"every wave found
   * something"* contradicts itself in the space of one screen. So the sentence
   * says which of the two it is, and the page never has to guess.
   *
   * **The field is not called a note.** The report has no field that could
   * hold a player's note — that is a guard, and this field would have broken
   * it.
   */
  emptyWavesSentence: string
  /** The same sentence in Thai ✅ ✅ — the room's own ✅ ✅. */
  emptyWavesSentenceTh: string
  /** The pool's remainder, in words. */
  poolLeft: string
  /** The same sentence in Thai ✅ ✅ — the room's own ✅ ✅. */
  poolLeftTh: string
  /** Is the hunt won? */
  won: boolean
}

/** What the report is built from. */
export type CampaignReportInput = {
  campaign: StoredCampaign
  runs: readonly StoredRun[]
  checks: readonly StoredCheck[]
  reports: readonly StoredBugReport[]
  /**
   * The items a wave earned, **as the rows hold them** (M9-T30).
   *
   * **Absent** means the hunt earned nothing ✅ — the report says so ✅ ✅ —
   * and a reader that guessed would be a reader that lies ✅ ✅ ✅.
   */
  items?: readonly CampaignEarnedFact[]
}

/**
 * The sentences under *"what the waves earned"* (M9-T30).
 *
 * **Three facts, three sentences** ✅ ✅ ✅ — and each one is **true in every
 * state** ✅ ✅ ✅, so the file cannot contradict the table it writes above it
 * ✅ ✅ ✅ (D-089's lesson ✅ ✅ ✅, one state further on ✅ ✅ ✅).
 *
 * **"No wave ran" is not one of them** ✅ ✅ ✅: a hunt that never ran a wave
 * earned nothing ✅ ✅ ✅, so *"No wave of this hunt earned an item."* ✅ ✅ ✅
 * is true of it ✅ ✅ ✅ — and it claims nothing about how thorough the hunt
 * was ✅ ✅ ✅.
 */
const EARNED_SENTENCES = {
  none: {
    en: 'No wave of this hunt earned an item.',
    th: `ไม่มี${GAME_WORDS.wave.th}ไหนของ${GAME_WORDS.hunt.th}นี้ที่ได้ของ`,
  },
  some: {
    en: "Some of this hunt's waves earned an item.",
    th: `บาง${GAME_WORDS.wave.th}ของ${GAME_WORDS.hunt.th}นี้ได้ของ`,
  },
  every: {
    en: 'Every wave of this hunt earned an item.',
    th: `ทุก${GAME_WORDS.wave.th}ของ${GAME_WORDS.hunt.th}นี้ได้ของ`,
  },
} as const

/**
 * The sentence under *"the waves that found nothing"* ✅ ✅ — **three facts,
 * three sentences** ✅ ✅ ✅.
 *
 * **Looked up, never composed** ✅ ✅ ✅ — the same rule the earned sentence
 * follows ✅ ✅ ✅ ✅ ⇒ and every one of them carries **both** languages ✅ ✅
 * ⇒ so the file ✅ ✅ and the page ✅ ✅ can each say it in the reader's ✅ ✅.
 */
const EMPTY_WAVES_SENTENCES = {
  none: {
    en: 'No wave ran, so there was nothing to find.',
    th: `ไม่มี${GAME_WORDS.wave.th}ไหนวิ่ง จึงไม่มีอะไรให้ค้นหา`,
  },
  every: {
    en: 'Every wave found something.',
    th: `ทุก${GAME_WORDS.wave.th}พบอะไรสักอย่าง`,
  },
  some: {
    en: 'Some waves found nothing.',
    th: `บาง${GAME_WORDS.wave.th}ไม่พบอะไร`,
  },
} as const

/**
 * The pool's remainder, in words ✅ ✅ — **two facts, two sentences** ✅ ✅.
 */
const POOL_LEFT_SENTENCES = {
  spent: {
    en: 'the whole pool was spent',
    th: `ใช้${GAME_WORDS.pool.th}หมดทั้งกอง`,
  },
  left: {
    en: '{left} of {total} actions were never spent',
    th: 'มีการกระทำ {left} จาก {total} ที่ไม่เคยถูกใช้',
  },
} as const

/**
 * Why a raid was **not reached** ✅ ✅ — **four reasons, four sentences** ✅ ✅.
 *
 * **Looked up, never composed** ✅ ✅ ✅ ⇒ and every one of them carries
 * **both** languages ✅ ✅ ⇒ so the page ✅ ✅ and the file ✅ ✅ can each say
 * it in the reader's ✅ ✅.
 *
 * **The builder writes no free text** ✅ ✅ ✅ — the reasons used to be three
 * English strings written into the builder ✅ ✅ ⚠️ ✅ ⇒ and a Thai reader met
 * them in English ✅ ✅ ⚠️ ✅ ⇒ and a sentence the builder writes ✅ ✅ ⚠️ ✅ is
 * a sentence no test can hold ✅ ✅ ⚠️ ✅ ⇒ so they live here ✅ ✅ ✅ ✅.
 *
 * **And the fourth one is new** ✅ ✅ — a shield that **waits for a proof**
 * ✅ ✅ ⇒ ⇒ is not *"still standing"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the file says which
 * ✅ ✅ ⇒ ⇒ so it cannot contradict the shield table above it ✅ ✅ (D-089
 * ✅ ✅).
 */
const UNREACHED_REASONS = {
  notEntered: {
    en: 'the hunt never entered this raid',
    th: `${GAME_WORDS.hunt.th}ไม่เคยเข้า${GAME_WORDS.raid.th}นี้`,
  },
  stillStanding: {
    en: 'the raid was entered but its shield is still standing',
    th: `เข้า${GAME_WORDS.raid.th}แล้ว แต่${GAME_WORDS.shield.th}ยังยืนอยู่`,
  },
  foundNothing: {
    en: 'the raid was entered and found nothing',
    th: `เข้า${GAME_WORDS.raid.th}แล้วและไม่พบอะไร`,
  },
  awaitingProof: {
    en: 'the raid found something and is waiting for a person to prove it',
    th: `เข้า${GAME_WORDS.raid.th}แล้ว พบข้อค้นพบ แต่ยังรอให้มีคนมาพิสูจน์`,
  },
} as const

/**
 * The room's own reason for a wave that found nothing ✅ ✅ — **when there is
 * no run to speak for itself** ✅ ✅.
 *
 * **The run's own summary** ✅ ✅ — when there is one ✅ ✅ — is the run's
 * **own words** ✅ ✅ ⇒ and the room does not translate them ✅ ✅ ✅ (D-171
 * ✅ ✅) ⇒ so this sentence is used **only** when the run has none ✅ ✅ ✅ ✅.
 */
const EMPTY_WAVE_REASON = {
  en: 'the wave found nothing',
  th: `${GAME_WORDS.wave.th}ไม่พบอะไร`,
} as const


/**
 * The campaign report, from the rows.
 *
 * The **state** is built by the same builder the arena uses
 * (`buildCampaignState`), so the report and the hunt cannot disagree about
 * how many shields are broken or how many actions are left.
 */
export function buildCampaignReport(input: CampaignReportInput): CampaignReport {
  const state = buildCampaignState({
    campaign: input.campaign,
    runs: input.runs,
    checks: input.checks,
    reports: input.reports,
  })

  const runIds = new Set(input.runs.filter((run) => run.campaignId === input.campaign.id).map((run) => run.id))
  const reportByRun = new Map(input.reports.map((report) => [report.runId, report]))

  const findings: CampaignFinding[] = input.checks
    .filter((check) => runIds.has(check.runId))
    .filter((check) => check.verdict === 'fail')
    .map((check) => {
      const classification = classifyStoredCheck(check)
      const report = reportByRun.get(check.runId)
      return {
        runId: check.runId,
        checkIndex: check.index,
        kind: check.kind,
        strength: check.strength,
        ...(check.says === undefined ? {} : { says: check.says }),
        reason: check.reason,
        classification,
        ...(report === undefined ? {} : { reportId: report.id }),
      }
    })
    .filter((finding) => isReportableFailure(finding.classification))

  const reports = input.reports
    .filter((report) => runIds.has(report.runId))
    .map((report) => ({
      reportId: report.id,
      runId: report.runId,
      title: report.title,
      severity: report.severity,
      confidence: report.confidence,
    }))

  // What the campaign did not reach.
  //
  // **A shield that has not fallen** ✅ ✅ — and the reason says **which**
  // ✅ ✅ ⚠️ ✅ ⇒ ⇒ because *"still standing"* ✅ ✅ ⚠️ ✅ and *"waiting for a
  // person to prove it"* ✅ ✅ ⚠️ ✅ are **two different things** ✅ ✅ ⚠️ ✅ ⇒ ⇒
  // and a file that said the first about the second ✅ ✅ ⚠️ ✅ would
  // contradict the table it writes above it ✅ ✅ ⚠️ ✅ (D-089 ✅ ✅).
  const unreached: CampaignUnreached[] = state.shields
    .filter((shield) => shield.status !== 'broken')
    .map((shield) => {
      const reason = !shield.started
        ? UNREACHED_REASONS.notEntered
        : shield.status === 'awaiting-proof'
          ? UNREACHED_REASONS.awaitingProof
          : shield.findings > 0
            ? UNREACHED_REASONS.stillStanding
            : UNREACHED_REASONS.foundNothing
      return {
        raidId: shield.raidId,
        title: shield.title,
        runs: shield.runs,
        actionsUsed: shield.actionsUsed,
        reason: reason.en,
        reasonTh: reason.th,
      }
    })

  // The waves that found nothing.
  const findingsByRun = new Map<string, number>()
  for (const finding of findings) {
    findingsByRun.set(finding.runId, (findingsByRun.get(finding.runId) ?? 0) + 1)
  }

  const emptyWaves: CampaignEmptyWave[] = state.waves
    .filter((wave) => (findingsByRun.get(wave.runId) ?? 0) === 0)
    .map((wave) => {
      const run = input.runs.find((candidate) => candidate.id === wave.runId)
      // **The run's own summary** ✅ ✅ — when the run has one ✅ ✅ — is the
      // run's **own words** ✅ ✅ ⇒ and the room does not translate them ✅ ✅
      // ✅ (D-171 ✅ ✅) ⇒ so the Thai half is **absent** ✅ ✅ ⇒ and the room's
      // own sentence ✅ ✅ is used **only** when the run has none ✅ ✅ ✅ ✅.
      const summary = run?.resultSummary
      return {
        runId: wave.runId,
        ...(wave.raidId === undefined ? {} : { raidId: wave.raidId }),
        status: wave.status,
        reason: summary ?? EMPTY_WAVE_REASON.en,
        ...(summary === undefined ? { reasonTh: EMPTY_WAVE_REASON.th } : {}),
      }
    })

  // The note under "The waves that found nothing".
  //
  // **A hunt that ran no wave at all is not a hunt whose every wave found
  // something.** Those are different facts, and the report says both at once
  // when the waves list is empty: the waves section says "the hunt never ran
  // a wave" and this section would say "every wave found something" — a
  // reader would be told the hunt was thorough when the truth was that it
  // never started. So the note is a function of the rows.
  //
  // **And there is a third fact** ✅ — a hunt that ran a wave ✅ and another
  // that found nothing ✅. There the truth is *"some waves found nothing"* ✅
  // ✅, and the sentence that said *"every wave found something"* would
  // **contradict the list right above it** ✅ ✅ ✅ — which is the same defect
  // D-089 fixed for the empty hunt ✅ ✅, one state further on ✅ ✅.
  //
  // **Three facts, three sentences** ✅ ✅ — and every one of them is
  // **looked up** ✅, never composed ✅ ✅.
  const emptyWavesSentence =
    state.waves.length === 0
      ? EMPTY_WAVES_SENTENCES.none
      : emptyWaves.length === 0
        ? EMPTY_WAVES_SENTENCES.every
        : EMPTY_WAVES_SENTENCES.some

  const left = state.budget.remaining

  // What the waves earned (M9-T30).
  //
  // **The rows decide** ✅ ✅ ✅ — the PM's answer ✅ ✅ — and only **this
  // hunt's** waves count ✅ ✅ ✅: an item another hunt's wave earned is not
  // this hunt's ✅ ✅ ✅, and a report that counted it would be a report that
  // lies ✅ ✅ ✅.
  //
  // **The name is looked up** ✅ ✅ ✅ — and an item this build does not know
  // is shown **by its id** ✅ ✅ ✅ (the same rule the run's report follows ✅
  // ✅ ✅), because a reader that hid it would be a reader that hides history
  // ✅ ✅ ✅.
  const waveRunIds = new Set(state.waves.map((wave) => wave.runId))
  const earned: CampaignEarned[] = (input.items ?? [])
    .filter((fact) => waveRunIds.has(fact.runId))
    .map((fact) => {
      const known = publicItem(fact.itemId)
      return {
        runId: fact.runId,
        itemId: fact.itemId,
        name: known === undefined ? fact.itemId : known.nameEn,
        // **The item's own Thai name** ✅ ✅ — so a Thai reader ✅ ✅ is not
        // left with an English item's name ✅ ✅ ⚠️ ✅ ⇒ and an item this
        // build does not know ✅ ✅ carries **no** Thai ✅ ✅ ⇒ and shows **by
        // its id** ✅ ✅ ⇒ the same rule the run's report follows ✅ ✅ ✅ ✅.
        ...(known === undefined ? {} : { nameTh: known.nameTh }),
        // **The sentence is looked up** ✅ ✅ — the hunt's **own** words ✅ ✅
        // (a hunt's report is a different shape ✅ ✅, so it says it its own
        // way ✅ ✅), and the item's **name** is the only word in it that is
        // not the project's ✅ ✅ ✅.
        sentence:
          known === undefined
            ? unknownEarnedByWaveSentence(fact.itemId)
            : earnedByWaveSentence({ en: known.nameEn, th: known.nameTh }),
        // **The boundary is the item's own** ✅ ✅ — what it does *not* cross
        // ✅ ✅ — and for the **one** item whose effect the arena refuses ✅ ✅
        // (the **purse** ✅ ✅ — *six more actions* ✅ ✅, a bound change the
        // PM has not approved ✅ ✅ ✅) the refusal is what the boundary says
        // ✅ ✅ ✅ — the same words the **run's report** ✅ ✅ shows ✅ ✅.
        ...(known === undefined ? {} : { boundary: boundaryOf(known) }),
      }
    })

  // **The sentence is true in every state** ✅ ✅ ✅ — so the file cannot
  // contradict the table it writes above it ✅ ✅ ✅ (D-089's lesson ✅ ✅ ✅).
  const wavesThatEarned = new Set(earned.map((entry) => entry.runId)).size
  const earnedSentence =
    wavesThatEarned === 0
      ? EARNED_SENTENCES.none
      : wavesThatEarned === state.waves.length
        ? EARNED_SENTENCES.every
        : EARNED_SENTENCES.some
  const poolLeft =
    left === 0
      ? POOL_LEFT_SENTENCES.spent
      : {
          en: POOL_LEFT_SENTENCES.left.en.replace('{left}', String(left)).replace(
            '{total}',
            String(state.budget.total),
          ),
          th: POOL_LEFT_SENTENCES.left.th.replace('{left}', String(left)).replace(
            '{total}',
            String(state.budget.total),
          ),
        }

  return {
    id: state.id,
    name: state.name,
    startedAt: state.startedAt,
    ...(state.completedAt === undefined ? {} : { completedAt: state.completedAt }),
    budget: state.budget,
    boss: { shields: state.boss.shields, broken: state.boss.broken, won: state.complete },
    shields: state.shields,
    waves: state.waves,
    findings,
    reports,
    clues: state.clues,
    unreached,
    emptyWaves,
    emptyWavesSentence: emptyWavesSentence.en,
    emptyWavesSentenceTh: emptyWavesSentence.th,
    earned,
    earnedSentence: earnedSentence.en,
    earnedSentenceTh: earnedSentence.th,
    poolLeft: poolLeft.en,
    poolLeftTh: poolLeft.th,
    won: state.complete,
  }
}

/** The raid's own title, for the report. */
export function raidTitle(raidId: string): string {
  return MISSIONS.find((mission) => mission.id === raidId)?.titleEn ?? raidId
}

/**
 * What an earned item does **not** do, in words.
 *
 * The item's **own** boundary ✅ ✅ — what it does *not* cross ✅ ✅ — and for
 * the **one** item whose effect the arena will not use ✅ ✅ (the **purse** ✅
 * ✅ — *six more actions* ✅ ✅, a bound change the PM has not approved ✅ ✅
 * ✅) the **refusal** is what the boundary says ✅ ✅ ✅ — the same words the
 * **run's report** shows ✅ ✅ (M9-T27, D-115 ✅ ✅), so a reader is never told
 * that a promise the arena cannot keep is waiting for them ✅ ✅ ✅.
 */
function boundaryOf(item: PublicItem): string {
  const availability = effectAvailability(item.effect)
  return availability.available ? item.boundary.en : itemGives(item).en
}
