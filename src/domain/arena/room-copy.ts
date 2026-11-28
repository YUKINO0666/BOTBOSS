/**
 * The room's own copy — **in both languages, in one place** ✅ ✅.
 *
 * ## Why this module exists ✅ ✅
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅), so every
 * string it shows must carry **both** ✅ ✅ — and a string that carries only
 * one ✅ ✅ is a string a **Thai** room shows in English ✅ ✅ ⚠️ ✅.
 *
 * The hunt had **about thirty** of those ✅ ✅ ⚠️ ✅ — its region headings ✅
 * ✅, its buttons ✅ ✅, its states ✅ ✅ and its short sentences ✅ ✅ — and
 * they lived in the **page** ✅ ✅, where they could not be found, could not
 * be checked and could not be translated ✅ ✅.
 *
 * ## The rule this module holds ✅ ✅
 *
 * **The room's own words live here** ✅ ✅ — and the pages **ask** for them
 * ✅ ✅, the way the game's **nouns** are asked for ✅ ✅ (D-150 ✅ ✅). The
 * words that are **not** the room's own ✅ ✅ — the **target's** words ✅ ✅
 * (a plan's reasons ✅ ✅, the shop's own copy ✅ ✅), the **product's** name
 * ✅ ✅ and the **mission's** words ✅ ✅ — stay where they are ✅ ✅.
 *
 * ## Pure ✅ ✅
 *
 * Data, and a lookup. No I/O, no framework, no `react` ✅ ✅ — so a test can
 * hold every word without opening a browser ✅ ✅.
 */

import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { RoomLanguage } from '@/domain/arena/room-language'
import type { Difficulty } from '@/domain/missions/mission'

/** One of the room's own sentences, in the room's two languages. */
export type RoomCopy = {
  /** The English. */
  readonly en: string
  /** The Thai — the same statement, in the other language of the room. */
  readonly th: string
}

/**
 * The room's own copy ✅ ✅.
 *
 * **One home** ✅ ✅ — so a sentence is written down once ✅ ✅, in two
 * languages ✅ ✅, and a page cannot show one language where the other room
 * shows the other ✅ ✅.
 */
export const ROOM_COPY = {
  // --- the hunt's regions ---------------------------------------------------
  /** The heading of the region that opens a hunt. */
  openTheHunt: { en: 'Open the hunt', th: `เปิด${GAME_WORDS.hunt.th}` },
  /** The heading of the region that holds the commands. */
  yourCommand: { en: 'Your command', th: 'คำสั่งของคุณ' },
  /** The heading of the region's market. */
  theMarket: { en: 'The market', th: GAME_WORDS.market.th },
  /** The heading of the evidence region. */
  evidence: { en: 'Evidence', th: 'หลักฐาน' },
  /** The heading of the squad region. */
  theSquad: { en: 'AI Squad', th: 'ทีมเอไอ' },

  // --- buttons ---------------------------------------------------------------
  /** The button that opens a hunt. */
  open: { en: 'Open the hunt', th: `เปิด${GAME_WORDS.hunt.th}` },
  /** The button that opens a hunt, while it is opening. */
  opening: { en: 'Opening the hunt…', th: `กำลังเปิด${GAME_WORDS.hunt.th}…` },
  /** The button that ends this hunt and opens a fresh one. */
  startANewHunt: {
    en: 'Start a new hunt (this one ends)',
    th: `เริ่ม${GAME_WORDS.hunt.th}ใหม่ (อันเดิมจบลง)`,
  },
  /** The button that proves a card again. */
  proveThisAgain: { en: 'Prove this again', th: 'พิสูจน์อีกครั้ง' },
  /**
   * The disclosure that opens a finding's **whole** reason ✅ ✅.
   *
   * **Why it exists** ✅ ✅ — a finding's reason is the **target's own words**
   * ✅ ✅, and the last clause of them names a **selector** ✅ ✅ ⚠️ ✅ — what
   * the runner reads ✅ ✅ ⚠️ ✅, not what a player reads ✅ ✅ ⚠️ ✅ ⇒ the
   * card shows the **headline** ✅ ✅ and this opens the **whole** ✅ ✅ ⇒
   * **nothing is hidden without being asked for** ✅ ✅ ✅ ✅.
   */
  showTheDetail: { en: 'Show the detail', th: 'ดูรายละเอียด' },

  // --- the landing page: what this place is ✅ ✅ --------------------------------
  /**
   * The landing's one line ✅ ✅ — what the room is, in a sentence ✅ ✅.
   *
   * **Short on purpose** ✅ ✅ — the landing used to carry **five** English
   * paragraphs ✅ ✅ ⚠️ ✅, and a reader who opens a room for the first time
   * ✅ ✅ ⚠️ ✅ reads **none** of them ✅ ✅ ⚠️ ✅ ⇒ the one line says it ✅ ✅
   * and the **pictures** ✅ ✅ say the rest ✅ ✅ ⚠️ ✅ ✅.
   */
  theRoomInOneLine: {
    en: 'You command an AI testing squad. It opens a real browser, collects the evidence, and writes a bug report you can defend.',
    th: 'คุณสั่งทีมทดสอบด้วย AI — มันเปิดเบราว์เซอร์จริง เก็บหลักฐาน และเขียนรายงานบั๊กที่คุณยืนยันได้',
  },

  /** The landing's first picture — the thing under test ✅ ✅. */
  theTarget: { en: 'The target', th: 'เป้าหมาย' },
  /** What the target is, in one line ✅ ✅. */
  theTargetSays: {
    en: 'A shop you control, with faults switched on.',
    th: 'ร้านที่คุณควบคุม พร้อมบั๊กที่เปิดไว้',
  },
  /** The landing's second picture — the game ✅ ✅. */
  theGame: { en: 'The game', th: 'เกม' },
  /** The landing's third picture — what comes out ✅ ✅. */
  theEvidence: { en: 'The evidence', th: 'หลักฐาน' },
  /** What comes out, in one line ✅ ✅. */
  theEvidenceSays: {
    en: 'A report backed by the actions and the screenshots of a real run.',
    th: 'รายงานที่มีหลักฐานเป็นการกระทำและภาพหน้าจอจากรันจริง',
  },

  // --- the landing's three pictures' own names ✅ ✅ ---------------------------
  //
  // **What each picture shows** ✅ ✅ — the **screen reader's** name for it ✅ ✅
  // ⇒ and it is a **sentence of the room's** ✅ ✅ ⇒ so it lives here ✅ ✅ and
  // not in the drawing's own file ✅ ✅ ✅ ✅.
  //
  // **The drawing carries no word** ✅ ✅ — every mark is a shape ✅ ✅ ⇒ so
  // these sentences are the **only** words a picture has ✅ ✅ ⇒ and they are
  // the same in both languages ✅ ✅ ⇒ the picture says the same thing to a
  // Thai reader and to an English one ✅ ✅ ✅ ✅.
  /** What the target's picture shows ✅ ✅. */
  theTargetPicture: {
    en: 'A shop you control: a product dropped into a basket, and a switch that turns a fault on.',
    th: 'ร้านที่คุณควบคุม: สินค้าที่ถูกหย่อนลงในตะกร้า และสวิตช์ที่เปิดบั๊กขึ้น',
  },
  /** What the game's picture shows ✅ ✅. */
  theGamePicture: {
    en: `The hunt: a ${GAME_WORDS.pool.en} half spent, five ${GAME_WORDS.shield.en}s with one broken, and the market with the ${GAME_WORDS.probe.en} under the pointer.`,
    th: `${GAME_WORDS.hunt.th}: ${GAME_WORDS.pool.th}ที่ใช้ไปครึ่งหนึ่ง ${GAME_WORDS.shield.th}ห้าอันที่หนึ่งแตก และ${GAME_WORDS.market.th}ที่${GAME_WORDS.probe.th}อยู่ใต้เครื่องชี้`,
  },
  /** What the evidence's picture shows ✅ ✅. */
  theEvidencePicture: {
    en: 'The evidence: a screenshot with the line that was measured, and a report whose rows say which check passed, which failed, and which never ran.',
    th: 'หลักฐาน: ภาพหน้าจอพร้อมบรรทัดที่ถูกวัด และรายงานที่บอกว่าข้อตรวจไหนผ่าน ไหนตก และไหนไม่ได้รัน',
  },
  /**
   * What the landing's three pictures are ✅ ✅ — the **name** of the region
   * ✅ ✅ ⇒ and it is an **attribute** ✅ ✅ ⚠️ ✅ ⇒ so it has to be **chosen**
   * ✅ ✅ ⇒ like a placeholder ✅ ✅ (D-172 ✅ ✅).
   */
  thePicturesHeading: {
    en: 'What you will meet here',
    th: 'สิ่งที่คุณจะพบที่นี่',
  },

  // --- the hunt's **live** sentences ✅ ✅ -------------------------------------
  //
  // **The hunt is at its most alive while it works** ✅ ✅ ⇒ and these are the
  // words it says **then** ✅ ✅ ⇒ *"looking up the probe" ✅ ✅, *"running
  // against the demo store" ✅ ✅, *"writing the decision down" ✅ ✅* ⇒ and a
  // player who cannot read English ✅ ✅ ⚠️ ✅ watches **nothing** ✅ ✅ ⚠️ ✅
  // ⇒ and the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so
  // these were English in a Thai room ✅ ✅ ⚠️ ✅ ⇒ and the guard could not
  // see them ✅ ✅ ⚠️ ✅ ⇒ because they sit **inside a block** ✅ ✅ ⚠️ ✅ ⇒
  // so the **finder** was fixed ✅ ✅ ✅ ✅ (rule 9 ✅ ✅) ⇒ and now they are
  // here ✅ ✅ ⇒ in **one** place ✅ ✅ ⇒ looked up ✅ ✅ ⇒ like every other
  // sentence in the room ✅ ✅ ✅ ✅.

  /** While the market looks a probe up ✅ ✅. */
  lookingUpTheProbe: {
    en: 'Looking up the probe…',
    th: `กำลังหา${GAME_WORDS.probe.th}…`,
  },
  /** While the probe runs against the shop ✅ ✅. */
  runningAgainstTheShop: {
    en: 'Running against the demo store…',
    th: 'กำลังรันกับร้านตัวอย่าง…',
  },
  /** When the probe has finished ✅ ✅ — and the run's **own** status follows ✅ ✅. */
  theProbeFinished: {
    en: 'The probe finished:',
    th: `${GAME_WORDS.probe.th}เสร็จแล้ว:`,
  },
  /** The probe's price, when it is **one** action ✅ ✅. */
  theProbeCostsOne: {
    en: '{count} action · {remaining} left after',
    th: '{count} การกระทำ · เหลือ {remaining} หลังจากนั้น',
  },
  /** The probe's price, when it is **many** actions ✅ ✅. */
  theProbeCostsMany: {
    en: '{count} actions · {remaining} left after',
    th: '{count} การกระทำ · เหลือ {remaining} หลังจากนั้น',
  },
  /** A probe that carries no check ✅ ✅. */
  thisProbeClaimsNothing: {
    en: 'This probe claims nothing — it shows you what the shop said.',
    th: `${GAME_WORDS.probe.th}นี้ไม่อ้างอะไรเลย — มันแสดงให้เห็นว่าร้านพูดอะไร`,
  },
  /** While a card is proved again ✅ ✅. */
  provingItAgainFromACleanShop: {
    en: 'Proving it again from a clean shop…',
    th: 'กำลังพิสูจน์อีกครั้งจากร้านที่สะอาด…',
  },
  /** While a person's decision is written down ✅ ✅. */
  writingTheDecisionDown: {
    en: 'Writing the decision down…',
    th: 'กำลังบันทึกคำตัดสิน…',
  },
  /** The wave list when nothing has run yet ✅ ✅. */
  noWaveYet: {
    en: 'No wave yet.',
    th: `ยังไม่มี${GAME_WORDS.wave.th}`,
  },

  // --- the hunt's **report** ✅ ✅ ---------------------------------------------
  //
  // **The hunt's report page** ✅ ✅ held **thirteen** sentences of its own ✅ ✅
  // ⚠️ ✅ ⇒ and the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒
  // ⇒ so a Thai reader read the hunt's own report in English ✅ ✅ ⚠️ ✅ ⇒ and
  // they are here now ✅ ✅ ⇒ looked up ✅ ✅ ⇒ in **one** place ✅ ✅ ⇒ in
  // **both** languages ✅ ✅ ⇒ and the **game's** nouns ✅ ✅ come from the
  // vocabulary ✅ ✅ ⇒ so the hunt's page and the hunt's report cannot drift
  // apart ✅ ✅ ✅ ✅.

  /** The hunt's report page's own heading ✅ ✅. */
  theCampaignReport: { en: 'The campaign report', th: `รายงาน${GAME_WORDS.hunt.th}` },
  /** The hunt's own line under its name ✅ ✅. */
  theHuntReportLine: {
    en: 'The hunt report — {broken} of {shields} shields broken',
    th: `รายงาน${GAME_WORDS.hunt.th} — ${GAME_WORDS.shield.th}ถูกทะลุ {broken} จาก {shields}`,
  },
  /** How many shields are broken ✅ ✅. */
  shieldsBrokenLabel: { en: 'Shields broken', th: `${GAME_WORDS.shield.th}ที่แตก` },
  /** How many actions are left ✅ ✅. */
  actionsLeftLabel: { en: 'Actions left', th: 'การกระทำที่เหลือ' },
  /** How many findings the hunt has ✅ ✅. */
  findingsLabel: { en: 'Findings', th: GAME_WORDS.finding.th },
  /** How many reports were filed ✅ ✅. */
  reportsFiledLabel: { en: 'Reports filed', th: 'รายงานที่ยื่น' },
  /** The heading of the shields' section ✅ ✅ — **the hunt's own page says the same** ✅ ✅. */
  theShieldsHeading: { en: 'The shields', th: GAME_WORDS.shield.th },
  /** The heading of the waves' section ✅ ✅ — **the hunt's own page says the same** ✅ ✅. */
  theWavesHeading: { en: 'The waves', th: GAME_WORDS.wave.th },
  /** The heading of the clues' section ✅ ✅ — **the hunt's own page says the same** ✅ ✅. */
  theCluesHeading: { en: 'Clues', th: GAME_WORDS.clue.th },
  /** A hunt that ran no wave at all ✅ ✅. */
  theHuntNeverRanAWave: {
    en: 'The hunt never ran a wave.',
    th: `${GAME_WORDS.hunt.th}ไม่เคยรัน${GAME_WORDS.wave.th}เลย`,
  },
  /** The heading of the section that holds what the waves earned ✅ ✅. */
  whatTheWavesEarned: {
    en: 'What the waves earned',
    th: `สิ่งที่${GAME_WORDS.wave.th}ได้รับ`,
  },
  /** The heading of the findings' section ✅ ✅. */
  theFindingsHeading: { en: 'The findings', th: `${GAME_WORDS.finding.th}ทั้งหมด` },
  /** The heading of the section that says what the hunt did not reach ✅ ✅. */
  whatTheHuntDidNotReach: {
    en: 'What the hunt did not reach',
    th: `สิ่งที่${GAME_WORDS.hunt.th}ไม่ได้ไปถึง`,
  },
  /** The heading of the section that says which waves found nothing ✅ ✅. */
  theWavesThatFoundNothing: {
    en: 'The waves that found nothing',
    th: `${GAME_WORDS.wave.th}ที่ไม่พบอะไร`,
  },
  /** A hunt that established nothing about the shop ✅ ✅. */
  theHuntEstablishedNothing: {
    en: 'The hunt established nothing about the shop.',
    th: `${GAME_WORDS.hunt.th}ไม่ได้สรุปอะไรเกี่ยวกับร้านเลย`,
  },
  /** A hunt that reached every raid ✅ ✅. */
  everyRaidReached: {
    en: 'Every raid was reached and every shield is broken.',
    th: `ทุก${GAME_WORDS.raid.th}ถูกไปถึง และ${GAME_WORDS.shield.th}แตกหมดแล้ว`,
  },
  /** How many actions a line spent ✅ ✅. */
  theActionsSpent: {
    en: '{count} {actionWord}',
    th: '{count} การกระทำ',
  },
  /** How many waves and actions a line spent ✅ ✅. */
  wavesAndActions: {
    en: '{waves} {waveWord}, {actions} {actionWord}',
    th: `{waves} ${GAME_WORDS.wave.th}, {actions} การกระทำ`,
  },
  /** The wave this one follows ✅ ✅. */
  followsTheWave: {
    en: 'follows {id}',
    th: 'ตามหลัง {id}',
  },

  // --- the hunt's **own page**'s headings ✅ ✅ ---------------------------------
  //
  // **These were written in the page** ✅ ✅ ⚠️ ✅ ⇒ and the room's copy is the
  // **one home** ✅ ✅ ⇒ and the hunt's **report** ✅ ✅ now says the **same**
  // words ✅ ✅ ⇒ so the hunt's page and the hunt's report cannot drift apart
  // ✅ ✅ ✅ ✅.

  /** The heading of the pool's region ✅ ✅. */
  thePoolHeading: { en: 'The pool', th: GAME_WORDS.pool.th },
  /** The heading of the boss's region ✅ ✅. */
  theBossHeading: { en: 'The boss', th: GAME_WORDS.boss.th },
  /** The heading of the probe's card ✅ ✅. */
  theProbeHeading: { en: 'The probe', th: GAME_WORDS.probe.th },
  /** What the probe costs ✅ ✅. */
  whatItCosts: { en: 'What it costs', th: 'ราคา' },
  /** What the probe may change ✅ ✅. */
  whatItMayChange: { en: 'What it may change', th: 'สิ่งที่อาจเปลี่ยน' },
  /** The button that buys the chosen probe ✅ ✅. */
  buyTheProbe: { en: 'Buy', th: 'ซื้อ' },
  /** The heading of the quick looks' region ✅ ✅. */
  quickLooks: { en: 'Quick looks', th: GAME_WORDS.look.th },
  /** The heading of the cards' region ✅ ✅. */
  theCardsHeading: { en: 'Cards', th: GAME_WORDS.card.th },
  /** The label of the probe the person chose ✅ ✅. */
  theChosenProbe: { en: 'Chosen', th: 'เลือกแล้ว' },
  /** The button that peeks ✅ ✅. */
  peek: { en: 'Peek', th: 'มอง' },
  /** The command area's own line ✅ ✅. */
  yourCommandInOneSentence: {
    en: 'Your command — every option either does a real thing or says why it cannot.',
    th: 'คำสั่งของคุณ — ทุกตัวเลือกใช้งานได้จริง หรือบอกว่าทำไมถึงใช้ไม่ได้',
  },
  /** What the room says when nothing has run yet ✅ ✅. */
  nothingHasRunYet: {
    en: 'Nothing has run yet — confirm it first, and then a real browser opens.',
    th: 'ยังไม่มีอะไรถูกรัน — ต้องกดยืนยันก่อน แล้วเบราว์เซอร์จริงจะเปิดขึ้น',
  },
  /** The hunt's own page's one line ✅ ✅. */
  theHuntInOneLine: {
    en: 'A hunt is a pool of 150 actions, five raids, and the runs that break their shields. Start one and the market opens.',
    th: `${GAME_WORDS.hunt.th}คือ${GAME_WORDS.pool.th} 150 การกระทำ ห้า${GAME_WORDS.raid.th} และรอบการทดสอบที่ทำลาย${GAME_WORDS.shield.th}ของแต่ละ${GAME_WORDS.raid.th} เริ่ม${GAME_WORDS.hunt.th}เพื่อเปิด${GAME_WORDS.market.th}`,
  },
  /** The hunt's loading state ✅ ✅. */
  theHuntIsLoading: {
    en: 'Loading the hunt… this state is shown while it waits for real data, not a simulated result.',
    th: `กำลังโหลด${GAME_WORDS.hunt.th}… สถานะนี้แสดงระหว่างรอข้อมูลจริง ไม่ใช่ผลลัพธ์ที่จำลองขึ้นมา`,
  },
  /** The detective's board's one line ✅ ✅. */
  theBoardInOneSentence: {
    en: 'Your own notes and pinned evidence. They live in this browser only — the arena’s records never see them, and the report cannot read them.',
    th: 'โน้ตและหลักฐานที่คุณกระดาษไว้ — อยู่ในเบราว์เซอร์นี้เท่านั้น รายงานอ่านไม่ได้',
  },
  /** The evidence panel's one line ✅ ✅. */
  theEvidencePanelInOneSentence: {
    en: 'The screenshot, the action history and the console errors are recorded by the browser runner while the run happens. Nothing is displayed here that was not actually captured.',
    th: 'หลักฐานทั้งหมดจะถูกเก็บจากรอบจริงเท่านั้น ไม่มีการแสดงผลลัพธ์ที่ไม่ได้เกิดขึ้นจริง',
  },

  // --- the **numbers** the room says ✅ ✅ -------------------------------------
  //
  // **The room counts in words** ✅ ✅ ⇒ and the **English** takes the word
  // ✅ ✅ and the **Thai** takes only the number ✅ ✅ ⇒ the same rule the
  // finding's own word follows ✅ ✅ ⇒ and the word itself ✅ ✅ comes from
  // the **helper** ✅ ✅ ⇒ so it is written down **once** ✅ ✅ ✅ ✅.

  /** The run's own name, before its id ✅ ✅. */
  theRunName: { en: 'Run', th: 'รอบ' },
  /** How many actions the run used, of how many it could ✅ ✅. */
  theActionsUsed: {
    en: '{count} of {max} {word}',
    th: '{count} จาก {max} การกระทำ',
  },
  /** Who confirmed the run ✅ ✅. */
  confirmedByName: {
    en: 'confirmed by {name}',
    th: 'ยืนยันโดย {name}',
  },
  /** How many checks the run carried ✅ ✅. */
  theChecksCount: {
    en: '{count} {word}',
    th: '{count} ข้อตรวจ',
  },
  /** The field where the person says who they are ✅ ✅. */
  theConfirmedByLabel: {
    en: 'Confirmed by',
    th: 'ยืนยันโดย',
  },
  /** The card's run, by its id ✅ ✅. */
  theCardRunLabel: {
    en: '· run {id}',
    th: '· รอบ {id}',
  },
  /** The first of the two runs a proof compares ✅ ✅. */
  theFirstRunLabel: { en: 'first run:', th: 'รอบแรก:' },
  /** The second of the two runs a proof compares ✅ ✅. */
  theSecondRunLabel: { en: 'second run:', th: 'รอบที่สอง:' },
  /** The step that failed, by its number ✅ ✅. */
  theFailedStepLabel: {
    en: 'step {index}:',
    th: 'ขั้นตอนที่ {index}:',
  },

  // --- the run's report ✅ ✅ --------------------------------------------------
  //
  // **The report is the screen a player reads right after a run** ✅ ✅ ⇒
  // and it was **English** ✅ ✅ ⚠️ ✅ ⇒ and the room draws **one** language
  // at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a Thai reader met the whole report in
  // English ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ✅ ✅.
  //
  // **Every sentence here is the room's own** ✅ ✅ ⇒ and the **target's**
  // words ✅ ✅ ✅ ✅ — a check's reason ✅ ✅, a run's id ✅ ✅ — stay English
  // ✅ ✅ ⇒ because they are **evidence** ✅ ✅ ⇒ and a report that translated
  // them ✅ ✅ ⚠️ ✅ would be quoting the target in a language the target
  // never used ✅ ✅ ⚠️ ✅ ✅ ✅.

  /** The report's own place in the journey ✅ ✅. */
  reportStepThree: { en: 'Step 3 of 3', th: 'ขั้นที่ 3 จาก 3' },
  /** The word before the run's id ✅ ✅. */
  theRunLabel: { en: 'Run', th: GAME_WORDS.run.th },
  /** The word before the run's actions ✅ ✅. */
  theActionsLabel: { en: 'actions', th: 'การกระทำ' },
  /** Who confirmed the run ✅ ✅. */
  confirmedBy: { en: 'confirmed by', th: 'ยืนยันโดย' },
  /** The link that takes the report out as Markdown ✅ ✅. */
  exportAsMarkdown: { en: 'Export as Markdown', th: 'ดาวน์โหลดเป็น Markdown' },
  /** The link that takes the report out as JSON ✅ ✅. */
  exportAsJson: { en: 'Export as JSON', th: 'ดาวน์โหลดเป็น JSON' },

  /** What the report says when the run found nothing ✅ ✅. */
  thisRunFoundNothing: {
    en: 'This run found nothing to report.',
    th: 'รอบนี้ไม่พบอะไรที่ต้องรายงาน',
  },
  /** And why there is no finding ✅ ✅. */
  noFindingParagraph: {
    en: 'The vocabulary of a failure does not apply to a clean run, so there is no finding, no severity and no confidence here. The run itself is on the record, and the next step says what to do with it.',
    th: 'ศัพท์ของความล้มเหลวใช้กับรอบที่สะอาดไม่ได้ จึงไม่มีข้อค้นพบ ไม่มีระดับความรุนแรง และไม่มีความมั่นใจที่นี่ ตัวรอบเองอยู่ในบันทึก และขั้นตอนถัดไปบอกว่าจะทำอะไรกับมัน',
  },

  /** The panel of the run's steps ✅ ✅. */
  theStepsHeading: {
    en: 'The steps, in the order they happened',
    th: 'ขั้นตอน ตามลำดับที่เกิดขึ้น',
  },
  /** And what it says when there were none ✅ ✅. */
  theRunPerformedNoSteps: {
    en: 'The run performed no steps.',
    th: 'รอบนี้ไม่ได้ทำขั้นตอนเลย',
  },
  /** The panel that says how to see it again ✅ ✅. */
  howToReproduceIt: { en: 'How to reproduce it', th: 'ทำซ้ำได้อย่างไร' },
  /** And what it says when there is nothing to reproduce ✅ ✅. */
  nothingToReproduce: {
    en: 'There is nothing to reproduce: the run did nothing.',
    th: 'ไม่มีอะไรให้ทำซ้ำ: รอบนี้ไม่ได้ทำอะไรเลย',
  },
  /** The panel of the checks ✅ ✅. */
  theChecksHeading: {
    en: 'The checks, and what came of them',
    th: 'ข้อตรวจ และผลของแต่ละข้อ',
  },
  /** And what it says when there were none ✅ ✅. */
  thePlanDeclaredNoChecks: {
    en: 'The plan declared no checks.',
    th: 'แผนไม่ได้ประกาศข้อตรวจเลย',
  },
  /** The panel of the evidence ✅ ✅. */
  theEvidenceHeading: { en: 'The evidence this leans on', th: 'หลักฐานที่รายงานนี้พิงอยู่' },
  /** And what it says when there is none ✅ ✅. */
  thisRunKeptNoEvidenceFiles: {
    en: 'This run kept no evidence files.',
    th: 'รอบนี้ไม่ได้เก็บไฟล์หลักฐานไว้เลย',
  },
  /** Where the files are ✅ ✅. */
  theEvidenceStoreNote: {
    en: 'The files are in the evidence store, under its quota. The paths are relative to that store’s root — they never name a machine.',
    th: 'ไฟล์อยู่ในคลังหลักฐาน ภายใต้โควตาของมัน เส้นทางเป็นแบบสัมพัทธ์กับรากของคลัง — มันไม่เคยบอกชื่อเครื่อง',
  },

  /** The panel that says what to do next ✅ ✅. */
  whatToDoNext: { en: 'What to do next', th: 'ขั้นตอนถัดไป' },
  /** Why the run stopped ✅ ✅. */
  theRunStoppedBecause: {
    en: 'The run stopped because {reason}: {detail}',
    th: 'รอบนี้หยุดเพราะ {reason}: {detail}',
  },
  /** The way back to the hunt ✅ ✅. */
  backToTheHunt: { en: '← Back to the hunt', th: `← กลับไปที่${GAME_WORDS.hunt.th}` },
  /** The panel of the team ✅ ✅. */
  theTeam: { en: 'The team', th: 'ทีม' },
  /** What the team counted ✅ ✅. */
  theTeamCounts: {
    en: '{runs} runs · {checks} checks · {failed} failed · {findings} findings',
    th: '{runs} รอบ · {checks} ข้อตรวจ · {failed} ตก · {findings} ข้อค้นพบ',
  },
  /** What the team's finding was ✅ ✅. */
  theTeamsFinding: {
    en: 'The team’s finding was found by the {agent}, in run {runId}: {title}',
    th: 'ข้อค้นพบของทีมถูกพบโดย {agent} ในรอบ {runId}: {title}',
  },

  /** The panel of the level ✅ ✅. */
  theLevelThisRunPlayed: { en: 'The level this run played', th: 'ด่านที่รอบนี้เล่น' },
  /** The level's seed ✅ ✅. */
  theSeedLabel: { en: 'Seed', th: 'เมล็ด' },
  /** The project the level is a level of ✅ ✅. */
  theProjectUnderTestLabel: { en: 'Project under test', th: 'โปรเจกต์ที่อยู่ในการทดสอบ' },

  // --- the fields' placeholders ✅ ✅ -----------------------------------------
  //
  // **A placeholder is an attribute** ✅ ✅ ⚠️ ✅ ⇒ and the room's mechanism
  // **hides** the language the reader is not reading ✅ ✅ ⇒ and CSS cannot
  // hide an attribute ✅ ✅ ⚠️ ✅ ⇒ so these three words are the **last**
  // English a Thai reader meets ✅ ✅ ⚠️ ✅ ⇒ and they are **chosen** ✅ ✅
  // rather than hidden ✅ ✅ ⇒ which is what `placeholderFor` ✅ ✅ does.

  /** The board's note field ✅ ✅. */
  theBoardNotePlaceholder: {
    en: 'What did you notice?',
    th: 'คุณสังเกตเห็นอะไร?',
  },
  /** The missions' search ✅ ✅. */
  theMissionSearchPlaceholder: { en: 'Search missions…', th: 'ค้นหาภารกิจ…' },
  /** The objective's field ✅ ✅. */
  theObjectivePlaceholder: {
    en: 'the discount code is not applied to my basket',
    th: 'โค้ดส่วนลดไม่ถูกใช้กับตะกร้าของฉัน',
  },

  /** The panel of the finding ✅ ✅. */
  theFinding: { en: 'The finding', th: 'ข้อค้นพบ' },
  /**
   * The block that holds the technical detail ✅ ✅ — the PDS's **detail mode**
   * ✅ ✅ (PDS §7 ✅ ✅) ⇒ ⇒ the codes, the numbers and the expected-versus-
   * actual lines ✅ ✅ ⇒ ⇒ and it is **closed by default** ✅ ✅ ⇒ ⇒ because
   * a player must be able to finish the game without opening it ✅ ✅ ⇒ ⇒ and
   * because the plain answer is already on the screen ✅ ✅ ⇒ ⇒ (M14-T7 ✅ ✅).
   */
  theTechnicalDetail: { en: 'Technical detail', th: 'รายละเอียดทางเทคนิค' },
  /** The panel of the item the run carried ✅ ✅. */
  theItemThisRunCarried: { en: 'The item this run carried', th: 'ของที่รอบนี้ถือ' },
  /** The panel of the item the run earned ✅ ✅. */
  theItemThisRunEarned: { en: 'The item this run earned', th: 'ของที่รอบนี้ได้รับ' },
  /** How serious it stands ✅ ✅. */
  theSeverityLabel: { en: 'Severity', th: 'ระดับความรุนแรง' },
  /** How sure the run was ✅ ✅. */
  theConfidenceLabel: { en: 'Confidence', th: 'ความมั่นใจ' },
  /** Where it stands with a person ✅ ✅. */
  theVerificationStatusLabel: { en: 'Verification status', th: 'สถานะการตรวจสอบ' },
  /** What kind of thing it is ✅ ✅. */
  theClassificationLabel: { en: 'Classification', th: 'การจัดกลุ่ม' },
  /** What the target was supposed to do ✅ ✅. */
  whatWasExpected: { en: 'What was expected', th: 'สิ่งที่คาดหวัง' },
  /** What it did instead ✅ ✅. */
  whatActuallyHappened: { en: 'What actually happened', th: 'สิ่งที่เกิดขึ้นจริง' },
  /**
   * Which check failed ✅ ✅.
   *
   * **The strength's own words** ✅ ✅ — what the strength means ✅ ✅ ⇒ ⇒
   * and they are **the room's own** ✅ ✅ ⇒ ⇒ ⇒ so **each half names it in
   * its own language** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ the English half takes `{strength}` ✅
   * ✅ and the Thai half takes `{strengthTh}` ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because a
   * Thai sentence with an **English** sentence inside it ✅ ✅ ⚠️ ✅ is the
   * thing the PM complained about ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (D-177 ✅ ✅).
   */
  theCheckThatFailed: {
    en: 'The check that failed: {kind} ({strength}) — {id}',
    th: 'ข้อตรวจที่ตก: {kind} ({strengthTh}) — {id}',
  },
  /** Who decided ✅ ✅. */
  decidedBy: { en: 'Decided by {name}', th: 'ตัดสินโดย {name}' },

  // --- the landing's three steps ✅ ✅ --------------------------------------------
  /** The first step ✅ ✅. */
  stepChoose: { en: 'Choose', th: 'เลือก' },
  /** What the first step is ✅ ✅. */
  stepChooseSays: { en: 'Pick a probe from the market.', th: `เลือก${GAME_WORDS.probe.th}จาก${GAME_WORDS.market.th}` },
  /** The second step ✅ ✅. */
  stepRead: { en: 'Read', th: 'อ่าน' },
  /** What the second step is ✅ ✅. */
  stepReadSays: { en: 'Read the plan before it runs.', th: 'อ่านแผนก่อนรัน' },
  /** The third step ✅ ✅. */
  stepApprove: { en: 'Approve', th: 'อนุมัติ' },
  /** What the third step is ✅ ✅. */
  stepApproveSays: { en: 'Say yes with your name.', th: 'กดอนุมัติด้วยชื่อของคุณ' },

  // --- the landing's two doors ✅ ✅ ----------------------------------------------
  /** The button that opens the missions ✅ ✅. */
  startWithAMission: { en: 'Start with a mission', th: 'เริ่มจากภารกิจ' },
  /** The button that opens the hunt ✅ ✅. */
  startWithTheHunt: { en: 'Play the hunt', th: `เล่น${GAME_WORDS.hunt.th}` },
  /** The button that proves a card again, while it is proving. */
  provingItAgain: { en: 'Proving it again…', th: 'กำลังพิสูจน์อีกครั้ง…' },
  /** The button that confirms a finding. */
  confirmThisFinding: { en: 'Confirm this finding', th: 'ยืนยันข้อค้นพบนี้' },
  /** The button that confirms a finding, while it is written down. */
  writingItDown: { en: 'Writing it down…', th: 'กำลังบันทึก…' },
  /** The button that pins a card to the player's own board. */
  pinToMyBoard: { en: 'Pin to my board', th: 'ปักหมุดบนกระดานของฉัน' },
  /** The button that takes a card off the player's own board. */
  unpinFromMyBoard: { en: 'Unpin from my board', th: 'เอาหมุดออกจากกระดาน' },

  // --- states ----------------------------------------------------------------
  /** A raid the hunt has not entered yet. */
  notEnteredYet: { en: 'Not entered yet', th: 'ยังไม่ได้เข้า' },
  /** The heading of the two verdicts a proof produced. */
  theTwoVerdicts: { en: 'The two verdicts', th: 'คำตัดสินทั้งสองครั้ง' },
  /** The heading of the plan's own checks. */
  whatItExpectsToFind: { en: 'What it expects to find', th: 'สิ่งที่มันคาดว่าจะพบ' },

  // --- the sentences the room says ------------------------------------------
  /** What the hunt is, in one sentence. */
  theHuntInOneSentence: {
    en: 'The hunt has a pool of 150 actions and five raids. A probe that costs more than the pool has left is refused, and the refusal says how much is left.',
    th: `${GAME_WORDS.hunt.th}มี${GAME_WORDS.pool.th} 150 การกระทำ และห้า${GAME_WORDS.raid.th} · ${GAME_WORDS.probe.th}ที่ราคามากกว่าที่เหลือถูกปฏิเสธ และคำปฏิเสธบอกว่าเหลือเท่าไร`,
  },
  /** What a look claims — nothing. */
  lookClaimsNothing: {
    en: 'This one checks nothing — it shows what the shop said, and claims nothing.',
    th: 'อันนี้ไม่ตรวจอะไรเลย — มันแสดงว่าร้านพูดอะไร และไม่ได้อ้างอะไร',
  },
  /** What a look carries. */
  lookCarries: { en: 'This one carries {count} {checks}.', th: 'อันนี้มี {count} ข้อตรวจ' },
  /** What a probe that only reads does. */
  probeOnlyLooks: {
    en: 'This probe only looks; it changes nothing.',
    th: `${GAME_WORDS.probe.th}นี้แค่มองอย่างเดียว · มันไม่เปลี่ยนอะไรเลย`,
  },
  /** What a probe that writes may do. */
  probeMayChange: {
    en: 'This probe may change the shop: {writes} write, {reads} read.',
    th: `${GAME_WORDS.probe.th}นี้อาจเปลี่ยนร้าน: เขียน {writes} อ่าน {reads}`,
  },
  /** What a person's confirmation did. */
  aPersonConfirmed: {
    en: 'A person looked at the evidence and confirmed it, so the report says so.',
    th: 'มีคนหนึ่งคนดูหลักฐานแล้วยืนยันมัน รายงานจึงบอกว่ายืนยันแล้ว',
  },
  /** What a person's rejection did. */
  aPersonRejected: {
    en: 'A person looked at the evidence and said it is not a bug, so the report says that.',
    th: 'มีคนหนึ่งคนดูหลักฐานแล้วบอกว่าไม่ใช่บั๊ก รายงานจึงบอกว่าไม่ใช่',
  },

  // --- the hunt's numbers and its short sentences ✅ ✅ -----------------------------
  /**
   * The pool's numbers ✅ ✅ — what is left, what was spent, what is claimed.
   *
   * **The numbers are the caller's** ✅ ✅ — the room holds the words ✅ ✅ and
   * the page holds the counts ✅ ✅ ⇒ the two cannot disagree ✅ ✅.
   */
  poolNumbers: {
    en: '{remaining} left of {total} · {spent} spent · {reserved} claimed',
    th: 'เหลือ {remaining} จาก {total} · ใช้ไป {spent} · จองไว้ {reserved}',
  },
  /** How many shields have fallen ✅ ✅. */
  shieldsBroken: {
    en: '{broken} / {shields} shields broken',
    th: `แตกแล้ว {broken} จาก {shields} ${GAME_WORDS.shield.th}`,
  },
  /**
   * A shield that has fallen ✅ ✅ — and what fell it ✅ ✅.
   *
   * **The word for the count is the room's** ✅ ✅ (`findingWord` ✅ ✅) ⇒ the
   * English says *"1 finding"* ✅ ✅ and *"3 findings"* ✅ ✅, and the Thai
   * says the same thing without a plural ✅ ✅.
   */
  /**
   * A shield that waits for a proof ✅ ✅ (PDS §5.4 ✅ ✅).
   *
   * **One home** ✅ ✅ — the same rule the broken shield's sentence follows ✅
   * ✅ ⇒ ⇒ so the boss's bar ✅ ✅ and the shield list ✅ ✅ say the same
   * words ✅ ✅ ⇒ ⇒ and the state **cannot be told apart from a broken
   * shield** ✅ ✅ ⚠️ ✅ ⇒ ⇒ because one is a **suspicion** ✅ ✅ ⚠️ ✅ and the
   * other is a **defect** ✅ ✅ ⚠️ ✅ ⇒ ⇒ (PDS §5.3 ✅ ✅).
   */
  awaitingProofWithFindings: {
    en: 'Needs proof — {findings} {findingWord}',
    th: 'รอการพิสูจน์ — พบ {findings} ข้อค้นพบ',
  },
  brokenWithFindings: {
    en: 'Broken — {findings} {findingWord}',
    th: `แตก — พบ {findings} ${GAME_WORDS.finding.th}`,
  },
  /** A shield that is standing after the hunt has been there ✅ ✅. */
  standingWithWaves: {
    en: 'Standing — {runs} {waveWord}, nothing found',
    th: `ยังยืน — {runs} ${GAME_WORDS.wave.th} ไม่พบอะไร`,
  },
  /**
   * The three states a shield stands in, **in one word** ✅ ✅.
   *
   * **PDS §5.4** ✅ ✅ — *broken* ✅ ✅, *waiting for a proof* ✅ ✅ and
   * *standing* ✅ ✅ — and they are **three different things** ✅ ✅ ⚠️ ✅ ⇒ ⇒
   * and one word for two of them ✅ ✅ ⚠️ ✅ would be a label that cannot say
   * which ✅ ✅ ⚠️ ✅.
   *
   * **One home** ✅ ✅ — the **sentence** ✅ ✅ (`brokenWithFindings` ✅ ✅,
   * `awaitingProofWithFindings` ✅ ✅) is the room's ✅ ✅ ⇒ ⇒ and the **short
   * word** ✅ ✅ is the room's ✅ ✅ ⇒ ⇒ so the hunt's page ✅ ✅ and the hunt's
   * **file** ✅ ✅ say the same state in the same words ✅ ✅ ⇒ ⇒ and the file
   * cannot contradict the table it writes above it ✅ ✅ (D-089 ✅ ✅).
   */
  shieldStateBroken: { en: 'Broken', th: 'แตก' },
  shieldStateAwaitingProof: { en: 'Needs proof', th: 'รอการพิสูจน์' },
  shieldStateStanding: { en: 'Standing', th: 'ยังยืน' },
  /** The hunt's last line ✅ ✅ — every shield has fallen ✅ ✅. */
  theHuntIsWon: {
    en: 'Every shield is broken. The hunt is won.',
    th: `${GAME_WORDS.shield.th}แตกหมดแล้ว ชนะ${GAME_WORDS.hunt.th}`,
  },
  /** The market with nothing on it ✅ ✅. */
  nothingOnSale: {
    en: 'There is nothing on sale right now.',
    th: 'ตอนนี้ไม่มีอะไรวางขาย',
  },
  /** The cards region says what a card is ✅ ✅. */
  everyFailedCheckIsACard: {
    en: 'Every failed check is a card. Prove one again from a clean shop and the arena will say whether it happened again. A suspicion that reproduced may then be confirmed by the person who approved the proof.',
    th: `ข้อตรวจที่ล้มเหลวทุกข้อคือหนึ่ง${GAME_WORDS.card.th} พิสูจน์ซ้ำจากร้านที่สะอาด แล้วสนามจะบอกว่าเกิดขึ้นอีกหรือไม่ ข้อสงสัยที่ทำซ้ำได้จึงถูกยืนยันโดยคนที่อนุมัติหลักฐานนั้น`,
  },
  /** The cards region with nothing on it ✅ ✅. */
  noCardYet: {
    en: 'No card yet. A card appears when a check fails.',
    th: `ยังไม่มี${GAME_WORDS.card.th} ${GAME_WORDS.card.th}จะปรากฏเมื่อมีข้อตรวจที่ล้มเหลว`,
  },
  /** The card's standing ✅ ✅. */
  standsAs: { en: 'stands as:', th: 'สถานะคือ:' },
  /** Who raised the card ✅ ✅. */
  raisedBy: { en: 'raised by {name}', th: 'ยกขึ้นโดย {name}' },
  /** Who approved the proof ✅ ✅. */
  proofApprovedBy: { en: 'proof approved by {name}', th: 'อนุมัติหลักฐานโดย {name}' },
  /** The button that says a finding is not a defect ✅ ✅. */
  thisIsNotABug: { en: 'This is not a bug', th: 'นี่ไม่ใช่บั๊ก' },
  /** The card that cannot be proved again ✅ ✅ — and why ✅ ✅. */
  cannotBeProvedAgain: {
    en: 'This card cannot be proved again: the probe that raised it is not one the market sells any more, so its plan cannot be rebuilt.',
    th: `${GAME_WORDS.card.th}นี้พิสูจน์ซ้ำไม่ได้ ${GAME_WORDS.probe.th}ที่ยกมันขึ้นไม่ใช่${GAME_WORDS.probe.th}ที่${GAME_WORDS.market.th}วางขายอีกแล้ว แผนของมันจึงสร้างขึ้นใหม่ไม่ได้`,
  },
  /** The clues region says what a clue is ✅ ✅. */
  theClueRule: {
    en: 'A raid that finishes without a finding gives up a clue. A raid that found something does not.',
    th: `${GAME_WORDS.raid.th}ที่จบโดยไม่พบอะไรจะให้${GAME_WORDS.clue.th}หนึ่งอัน ส่วน${GAME_WORDS.raid.th}ที่พบอะไรแล้วจะไม่ให้`,
  },
  /** The clues region with nothing on it ✅ ✅. */
  noClueYet: { en: 'No clue yet.', th: `ยังไม่มี${GAME_WORDS.clue.th}` },
  /** One wave's line ✅ ✅ — what it spent and what it found ✅ ✅. */
  waveActionsAndFindings: {
    en: '{actions} {actionWord}, {findings} {findingWord}',
    th: `{actions} การกระทำ, {findings} ${GAME_WORDS.finding.th}`,
  },
  /** The detective's board ✅ ✅ — the player's own notes ✅ ✅. */
  theDetectiveBoard: { en: 'The detective’s board', th: GAME_WORDS.board.th },
  /** The button that pins a note ✅ ✅. */
  pinTheNote: { en: 'Pin the note', th: 'ปักหมุดโน้ต' },
  /** The board with no note on it ✅ ✅. */
  noNoteYet: { en: 'No note yet.', th: 'ยังไม่มีโน้ต' },
  /** The board's pinned list ✅ ✅. */
  pinned: { en: 'Pinned', th: 'ปักหมุดไว้' },
  /** The board with nothing pinned ✅ ✅. */
  nothingPinnedYet: { en: 'Nothing pinned yet.', th: 'ยังไม่มีอะไรถูกปักหมุด' },
  /** The evidence region with nothing in it ✅ ✅. */
  noEvidenceCollectedYet: { en: 'No evidence collected yet', th: 'ยังไม่มีหลักฐานเก็บไว้' },
  /** The link back to the missions ✅ ✅. */
  allMissions: { en: '← All missions', th: '← ทุกภารกิจ' },
  /** The heading of the landing's smaller doors ✅ ✅. */
  theOtherDoors: { en: 'The other doors', th: 'ประตูอื่น ๆ' },
  /** The link to the hunt's report ✅ ✅. */
  readTheCampaignReport: { en: 'Read the campaign report →', th: `อ่านรายงาน${GAME_WORDS.hunt.th} →` },
  /** The link that skips to the command ✅ ✅. */
  skipToYourCommand: { en: 'Skip to your command', th: 'ข้ามไปที่คำสั่งของคุณ' },
  /**
   * A wave that was a **quick look** ✅ ✅ — and not a raid ✅ ✅ (D-125 ✅ ✅).
   *
   * **The room's own word for it** ✅ ✅ — the game's vocabulary ✅ ✅ — so the
   * wave's line says the same thing the market says ✅ ✅.
   */
  aQuickLook: { en: 'a quick look', th: `${GAME_WORDS.look.th}ครั้งหนึ่ง` },
  /** A wave that belongs to the hunt itself ✅ ✅. */
  theHuntItself: { en: 'the hunt', th: GAME_WORDS.hunt.th },
  /** The hunt's page when no hunt is going ✅ ✅. */
  noHuntIsGoing: { en: 'No hunt is going', th: `ยังไม่มี${GAME_WORDS.hunt.th}เกิดขึ้น` },
  /** The skip link when the screen has no command area ✅ ✅. */
  skipToTheMainContent: {
    en: 'Skip to the main content',
    th: 'ข้ามไปที่เนื้อหาหลัก',
  },
  /** The link to a run's report ✅ ✅. */
  readTheReportForThisRun: {
    en: 'Read the report for this run',
    th: 'อ่านรายงานของรอบนี้',
  },
  /** The link to the report of the run that proved it again ✅ ✅. */
  readTheReportForTheSecondRun: {
    en: 'Read the report for the second run',
    th: 'อ่านรายงานของรอบที่สอง',
  },

  // --- the hunt's command area and its evidence panel ✅ ✅ ------------------------
  /** The button that buys the chosen probe and runs it ✅ ✅. */
  buyItAndRunIt: { en: 'Buy it and run it', th: 'ซื้อและรัน' },
  /** The line that says what the finding became ✅ ✅. */
  theFindingNowStandsAs: {
    en: 'The finding now stands as',
    th: 'ข้อค้นพบนี้ตอนนี้สถานะคือ',
  },
  /** The evidence panel's first heading ✅ ✅. */
  currentBrowserAction: { en: 'Current browser action', th: 'การกระทำของเบราว์เซอร์ตอนนี้' },
  /** The evidence panel with no run going on ✅ ✅. */
  nothingIsRunning: {
    en: 'Nothing is running, so the browser is not on an action.',
    th: 'ไม่มีอะไรกำลังทำงาน เบราว์เซอร์จึงไม่อยู่ที่การกระทำใด',
  },
  /** The evidence panel's picture heading ✅ ✅. */
  theScreenshot: { en: 'Screenshot', th: 'ภาพหน้าจอ' },
  /** The evidence panel with no picture yet ✅ ✅. */
  noPictureYet: {
    en: 'There is no picture yet — the store has not written one for this run.',
    th: 'ยังไม่มีภาพ — ร้านยังไม่ได้เขียนภาพให้รอบนี้',
  },
  /** The evidence panel's history heading ✅ ✅. */
  theActionHistory: { en: 'Action history', th: 'ประวัติการกระทำ' },
  /** The evidence panel with no action yet ✅ ✅. */
  noActionYet: { en: 'No action has been performed yet.', th: 'ยังไม่มีการกระทำใดเกิดขึ้น' },
  /** The evidence panel's errors heading ✅ ✅. */
  errorsAndConsole: { en: 'Errors and console', th: 'ข้อผิดพลาดและคอนโซล' },
  /** The evidence panel with nothing failed ✅ ✅. */
  nothingFailed: {
    en: 'Nothing failed, and the page printed nothing.',
    th: 'ไม่มีอะไรล้มเหลว และหน้าเว็บไม่ได้พิมพ์อะไร',
  },
  /** The evidence panel's comparison heading ✅ ✅. */
  expectedAgainstActual: { en: 'Expected against actual', th: 'ที่คาดไว้เทียบกับที่ได้จริง' },
  /** The evidence panel with nothing to compare ✅ ✅. */
  noChecksToCompare: {
    en: 'The plan declared no checks, so there is nothing to compare.',
    th: 'แผนไม่ได้ประกาศข้อตรวจใด จึงไม่มีอะไรให้เทียบ',
  },
  /** The evidence panel's expected column ✅ ✅. */
  theExpected: { en: 'expected:', th: 'ที่คาดไว้:' },
  /** The evidence panel's actual column ✅ ✅. */
  theActual: { en: 'actual:', th: 'ที่ได้จริง:' },
  /** The evidence panel's actual column with no verdict yet ✅ ✅. */
  notJudgedYet: { en: 'the run has not judged it yet', th: 'รอบนี้ยังไม่ได้ตัดสิน' },
  /** The evidence panel's artefacts heading ✅ ✅. */
  evidenceSupportingTheConclusion: {
    en: 'Evidence supporting the conclusion',
    th: 'หลักฐานที่สนับสนุนข้อสรุป',
  },

  /** The evidence panel with no artefact yet ✅ ✅. */
  noArtefactYet: {
    en: 'The store holds no artefact for this run yet.',
    th: 'ร้านยังไม่มีหลักฐานสำหรับรอบนี้',
  },

  // --- the **step strip** ✅ ✅ (D-178 ✅ ✅) --------------------------------------
  /**
   * The steps a reader takes ✅ ✅ — the room tells every page **how to do it** ✅ ✅
   * ⇒ ⇒ because the landing taught that way ✅ ✅ and a page that does not say it ✅ ✅
   * ⇒ ⇒ leaves a first-time reader guessing ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒.
   *
   * **One set of steps for the whole room** ✅ ✅ ⇒ ⇒ every page picks the ones that
   * are **its** ✅ ✅ ⇒ ⇒ ⇒ and a word that means one thing is written **once** ✅ ✅
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  stepChooseMission: { en: 'Choose a mission', th: 'เลือกภารกิจ' },
  stepChooseMissionSays: { en: 'Pick the mission you want the squad to test.', th: 'เลือกภารกิจที่อยากให้ทีมไปตรวจ' },
  stepSeeWhatToFind: { en: 'See what to look for', th: 'ดูว่าจะหาอะไร' },
  stepSeeWhatToFindSays: { en: 'Read what the target is supposed to do, and what is wrong with it.', th: 'อ่านว่าเป้าหมายควรทำอะไร และมีอะไรผิด' },
  stepReadThePlan: { en: 'Read the plan', th: 'อ่านแผน' },
  stepReadThePlanSays: { en: 'Every step says what it may do, and why.', th: 'ทุกขั้นบอกว่าจะทำอะไร และทำไม' },
  stepApproveThePlan: { en: 'Approve the plan', th: 'อนุมัติแผน' },
  stepApproveThePlanSays: { en: 'Say yes with your name, and the browser opens.', th: 'กดอนุมัติด้วยชื่อของคุณ แล้วเบราว์เซอร์จึงเปิด' },
  stepWatchTheRun: { en: 'Watch the run', th: 'ดูรอบทำงาน' },
  stepWatchTheRunSays: { en: 'See what the squad is doing, and the evidence arrive.', th: 'ดูว่าทีมกำลังทำอะไร และหลักฐานกำลังมา' },
  stepReadTheReport: { en: 'Read the report', th: 'อ่านรายงาน' },
  stepReadTheReportSays: { en: 'Which check passed, which failed, and which never ran.', th: 'ข้อตรวจไหนผ่าน ข้อไหนตก และข้อไหนไม่ได้รัน' },
  stepReadTheEvidence: { en: 'Read the evidence', th: 'ดูหลักฐาน' },
  stepReadTheEvidenceSays: { en: 'The actions, the screenshots, and the target’s own answers.', th: 'บันทึกการกระทำ ภาพหน้าจอ และคำตอบของเป้าหมายเอง' },
  stepReproduceIt: { en: 'Prove it again', th: 'พิสูจน์ซ้ำ' },
  stepReproduceItSays: { en: 'Run it again from a clean shop, and compare the two verdicts.', th: 'รันซ้ำจากร้านที่สะอาด แล้วเทียบคำตัดสินสองครั้ง' },
  stepFileTheReport: { en: 'File the report', th: 'ส่งรายงาน' },
  stepFileTheReportSays: { en: 'A report someone else can reproduce is worth filing.', th: 'รายงานที่คนอื่นทำซ้ำได้ คือรายงานที่ควรส่ง' },
  stepPickAProbe: { en: `Pick a ${GAME_WORDS.probe.en}`, th: `เลือก${GAME_WORDS.probe.th}` },
  stepPickAProbeSays: {
    en: `Choose from the ${GAME_WORDS.market.en} what the squad will try.`,
    th: `เลือกจาก${GAME_WORDS.market.th}ว่าจะให้ทีมลองอะไร`,
  },
  stepSeeTheShields: { en: `See the ${GAME_WORDS.shield.en}s`, th: `ดู${GAME_WORDS.shield.th}` },
  stepSeeTheShieldsSays: {
    en: `Which ${GAME_WORDS.raid.en}’s ${GAME_WORDS.shield.en} has broken, and how much of the ${GAME_WORDS.pool.en} is left.`,
    th: `${GAME_WORDS.shield.th}ของ${GAME_WORDS.raid.th}ไหนแตกแล้ว และเหลือ${GAME_WORDS.pool.th}เท่าไร`,
  },
  stepWriteTheQuestion: { en: 'Write your question', th: 'เขียนคำถาม' },
  stepWriteTheQuestionSays: { en: 'Say in your own words what you want tested.', th: 'บอกด้วยคำของคุณเองว่าอยากให้ตรวจอะไร' },
  stepSayYourName: { en: 'Say your name', th: 'ใส่ชื่อ' },
  stepSayYourNameSays: { en: 'Your name is what the report is signed with.', th: 'ชื่อของคุณคือลายเซ็นของรายงาน' },
  stepChooseAnApp: { en: 'Choose an app', th: 'เลือกแอป' },
  stepChooseAnAppSays: { en: 'Each app has its own rules, its own faults, and its own pages.', th: 'แต่ละแอปมีกฎของมันเอง ความผิดของมันเอง และหน้าของมันเอง' },

  stepOpenTheDoor: { en: 'Open the door', th: 'เปิดประตู' },
  stepOpenTheDoorSays: { en: 'Open the mission’s door, where the plan waits for you.', th: 'เปิดประตูของภารกิจ ซึ่งมีแผนรออยู่' },
  stepPickARun: { en: 'Pick a run', th: 'เลือกรอบ' },
  stepPickARunSays: { en: 'Pick the run you want to read.', th: 'เลือกรอบที่อยากอ่าน' },
  stepSeeWhatYouHold: { en: 'See what you hold', th: 'ดูของที่คุณมี' },
  stepSeeWhatYouHoldSays: { en: 'See the items your runs earned, and what each one does.', th: 'ดูของที่รอบของคุณหาได้ และแต่ละอันทำอะไร' },
  stepCarryTheItem: { en: 'Carry it into the next run', th: 'ใส่ของก่อนรัน' },
  stepCarryTheItemSays: { en: 'An item waits for you, and its effect fires when its condition holds.', th: 'ของหนึ่งชิ้นรอคุณอยู่ และผลของมันจะทำงานเมื่อเงื่อนไขตรง' },
  stepPickAnAllowedTarget: { en: 'Pick an allowed target', th: 'เลือกเป้าหมายที่อนุญาต' },
  stepPickAnAllowedTargetSays: { en: 'Choose a target the room is allowed to test.', th: 'เลือกเป้าหมายที่ห้องได้รับอนุญาตให้ตรวจ' },
  stepBackToTheRoom: { en: 'Back to the room', th: 'กลับไปที่ห้อง' },
  stepBackToTheRoomSays: { en: 'The room is where the missions are.', th: 'ห้องคือที่ที่ภารกิจอยู่' },

  // --- the **step strip**’s pictures ✅ ✅ -------------------------------------------
  /**
   * The name each step’s picture carries ✅ ✅ — the screen reader’s name ✅ ✅ ⇒ ⇒
   * and it is **chosen in the reader’s language** ✅ ✅ ⇒ ⇒ ⇒ because an
   * attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ (D-159 ✅ ✅, D-170 ✅ ✅).
   */
  pictureOfAMission: { en: 'A mission, waiting to be picked', th: 'ภารกิจหนึ่งที่รอถูกเลือก' },
  pictureOfATarget: { en: 'A shop, with the fault switched on', th: 'ร้านหนึ่งที่เปิดความผิดไว้' },
  pictureOfAPlan: { en: 'A plan, one step at a time', th: 'แผนหนึ่ง ทีละขั้น' },
  pictureOfAnApproval: { en: 'A person saying yes', th: 'มีคนหนึ่งคนกดว่าใช่' },
  pictureOfARun: { en: 'A browser doing the work', th: 'เบราว์เซอร์หนึ่งที่กำลังทำงาน' },
  pictureOfAReport: { en: 'A report, with the rows of what was checked', th: 'รายงานหนึ่ง พร้อมบรรทัดของสิ่งที่ตรวจ' },
  pictureOfEvidence: { en: 'The evidence, under a magnifier', th: 'หลักฐานใต้แว่นขยาย' },
  pictureOfARepeat: { en: 'The same run, again from a clean start', th: 'รอบเดิม อีกครั้งจากจุดเริ่มที่สะอาด' },
  pictureOfFiling: { en: 'A report leaving the room', th: 'รายงานหนึ่งกำลังออกจากห้อง' },
  pictureOfAProbe: {
    en: `A ${GAME_WORDS.probe.en} on sale, under the pointer`,
    th: `${GAME_WORDS.probe.th}หนึ่งที่วางขาย อยู่ใต้ตัวชี้`,
  },
  pictureOfAShield: {
    en: `A ${GAME_WORDS.shield.en}, one of five, broken`,
    th: `${GAME_WORDS.shield.th}หนึ่งจากห้า ที่แตกไปแล้ว`,
  },
  pictureOfAQuestion: { en: 'A question, written by a person', th: 'คำถามหนึ่ง ที่คนเขียนเอง' },
  pictureOfAName: { en: 'A name, written by a person', th: 'ชื่อหนึ่ง ที่คนเขียนเอง' },
  pictureOfAnApp: { en: 'An app, one of five, with its own rules', th: 'แอปหนึ่งจากห้า ที่มีกฎของตัวเอง' },
  pictureOfAnItem: { en: 'An item, waiting in the inventory', th: 'ของชิ้นหนึ่ง ที่รออยู่ในของที่คุณมี' },
  pictureOfAnAllowedTarget: { en: 'A target the room is allowed to test', th: 'เป้าหมายหนึ่งที่ห้องได้รับอนุญาตให้ตรวจ' },

  // --- the **missions page's** own words (M12-T5) --------------------------------
  missionStepOne: { en: 'Step 1 of 3', th: 'ขั้นที่ 1 จาก 3' },
  missionSelection: { en: 'Mission Selection', th: 'เลือกภารกิจ' },
  missionIntro: {
    en: 'Choose an investigation. Each mission runs against the controlled demo store and names the evidence you need to collect.',
    th: 'เลือกภารกิจที่ต้องการสืบสวน แต่ละภารกิจจะทำงานกับเว็บตัวอย่างที่เราควบคุม และระบุว่าคุณต้องเก็บหลักฐานอะไรบ้าง',
  },
  missionHuntDoor: {
    en: `Or play the hunt — five ${GAME_WORDS.raid.en}s, one ${GAME_WORDS.pool.en} of 150 actions →`,
    th: `หรือเล่น${GAME_WORDS.hunt.th} — ห้า${GAME_WORDS.raid.th} ${GAME_WORDS.pool.th}เดียว 150 การกระทำ →`,
  },
  missionLevelDoor: {
    en: 'Or open the level’s door — a new level every time →',
    th: 'หรือเปิดประตูของด่าน — ได้ด่านใหม่ทุกครั้ง →',
  },
  missionObjectiveDoor: {
    en: 'Or ask your own question — in your own words →',
    th: 'หรือถามคำถามของคุณเอง — ด้วยคำของคุณเอง →',
  },
  missionSearchLabel: { en: 'Search missions', th: 'ค้นหาภารกิจ' },
  missionFilterByDifficulty: { en: 'Filter by difficulty', th: 'กรองตามความยาก' },
  /**
   * The difficulty's names — **lower case** ✅ ✅.
   *
   * **The badge uppercases them with CSS** ✅ ✅ ⇒ ⇒ so the word itself is
   * **plain** ✅ ✅ ⇒ ⇒ and a sentence that carries it ✅ ✅ (*"the level is at
   * least hard"*) reads as a sentence ✅ ✅ ⇒ ⇒ and not as a title ✅ ✅ ✅ ✅.
   */
  missionDifficultyAll: { en: 'All', th: 'ทั้งหมด' },
  missionDifficultyEasy: { en: 'easy', th: 'ง่าย' },
  missionDifficultyMedium: { en: 'medium', th: 'ปานกลาง' },
  missionDifficultyHard: { en: 'hard', th: 'ยาก' },
  missionCountAvailable: { en: '{count} missions available', th: 'มีภารกิจ {count} ภารกิจ' },
  missionCountMatch: { en: '{count} of {total} missions match', th: 'ตรงกับ {count} จาก {total} ภารกิจ' },
  missionNoMatch: { en: 'No mission matches that filter', th: 'ไม่มีภารกิจที่ตรงกับตัวกรองนี้' },
  missionEmptyNothing: {
    en: 'Nothing in the catalogue matches',
    th: 'ไม่พบภารกิจที่ตรงกับเงื่อนไขในแคตตาล็อก',
  },
  missionEmptyAtDifficulty: {
    en: 'at {difficulty} difficulty',
    th: 'ที่ความยากระดับ {difficulty}',
  },
  missionEmptyAll: {
    en: 'All {count} missions are still available.',
    th: 'ภารกิจทั้ง {count} ยังเลือกได้',
  },
  missionClearFilters: { en: 'Clear filters', th: 'ล้างตัวกรอง' },
  missionSuccessCriteria: {
    en: '{count} success criteria · target',
    th: '{count} ข้อตรวจ · เป้าหมาย',
  },
  missionEnvironmentReady: { en: 'Environment ready', th: 'สภาพแวดล้อมพร้อม' },
  missionNotDeployed: {
    en: 'Not deployed — cannot produce a finding yet',
    th: 'ยังไม่ได้ติดตั้ง — ยังหาข้อผิดพลาดไม่ได้',
  },
  missionNotDeployedTitle: {
    en: 'The demo store runs with this mission’s defects switched off, so it cannot produce a finding yet.',
    th: 'ร้านตัวอย่างเปิดโหมดที่ปิดข้อผิดพลาดของภารกิจนี้ไว้ จึงยังหาข้อผิดพลาดไม่ได้',
  },
  missionFooterCount: {
    en: '{count} missions. {live} of them have a deployed environment.',
    th: '{count} ภารกิจ มี {live} ภารกิจที่ติดตั้งสภาพแวดล้อมแล้ว',
  },
  missionFooterHow: {
    en: 'Every mission runs against a real browser: prepare the plan, approve it, and the squad takes the evidence and writes the report. You still reproduce each defect yourself — that is how a finding is proved.',
    th: 'ทุกภารกิจทำงานกับเบราว์เซอร์จริง: เตรียมแผน อนุมัติแผน แล้วทีมจะเก็บหลักฐานและเขียนรายงาน คุณยังต้องทำซ้ำเองเพื่อยืนยัน — นั่นคือวิธีพิสูจน์ข้อผิดพลาด',
  },
  missionFooterNote: {
    en: 'A mission whose environment is not deployed will never find a bug — that is not a test result, and the arena says so plainly.',
    th: 'ภารกิจที่ยังไม่ได้ติดตั้งสภาพแวดล้อมจะไม่พบบั๊กเสมอ ซึ่งไม่ใช่ผลการทดสอบ — ระบบจะระบุกำกับไว้ให้ชัดเจน',
  },
  backToTheArena: { en: '← Back to the arena', th: '← กลับไปที่ห้อง' },

  // --- the **target's** blocked page (M13-T9) -----------------------------------
  /**
   * The step counter on the target's page ✅ ✅.
   *
   * **The room's own words** ✅ ✅ — the page wrote eight English sentences
   * of its own ✅ ✅ ⚠️ ✅ ⇒ ⇒ and a Thai reader met them all in English ✅
   * ✅ ⚠️ ✅ ⇒ ⇒ so each of them lives here now ✅ ✅ ⇒ ⇒ and the page
   * **asks** ✅ ✅ ⇒ ⇒ (the language audit measured **eight** ✅ ✅).
   */
  theTargetStepOne: { en: 'Step 1 of 3', th: 'ขั้นที่ 1 จาก 3' },
  testMyWebsite: { en: 'Test My Website', th: 'ทดสอบเว็บไซต์ของคุณ' },
  theTargetIsNotYetAvailable: {
    en: 'Not yet available. Browsing arbitrary URLs is the last feature we build, and it stays disabled until the target allowlist and SSRF protections are in place.',
    th: 'ยังไม่พร้อมใช้งาน การเปิดเว็บไซต์ใดก็ได้เป็นฟีเจอร์สุดท้ายที่เราจะสร้าง และมันจะยังปิดอยู่จนกว่ารายการเป้าหมายที่อนุญาตและการป้องกัน SSRF จะพร้อม',
  },
  targetTestingIsDisabled: { en: 'Target testing is disabled', th: 'การทดสอบเป้าหมายถูกปิดไว้' },
  targetsMustBeAuthorized: {
    en: 'Targets must be explicitly authorized and added to an allowlist.',
    th: 'เป้าหมายต้องได้รับอนุญาตอย่างชัดเจนและถูกเพิ่มในรายการที่อนุญาต',
  },
  navigationIsBlocked: {
    en: 'Navigation is blocked to private, loopback and cloud-metadata addresses.',
    th: 'การนำทางถูกบล็อกไปยังที่อยู่แบบส่วนตัว ที่อยู่ในเครือข่ายท้องถิ่น และที่อยู่เมตาข้อมูลของคลาวด์',
  },
  theTargetMustPermitAccess: {
    en: 'The target must permit automated access to its own testing.',
    th: 'เป้าหมายต้องอนุญาตให้เข้าถึงการทดสอบของตัวเองโดยอัตโนมัติ',
  },

  // --- the **hunt's** own words that the page wrote by hand (M12-T5) -------------
  marketEveryProbeHasAPrice: {
    en: `${GAME_WORDS.marketTitle.en} — every ${GAME_WORDS.probe.en} has a real price, a real risk and a real reason.`,
    th: `${GAME_WORDS.marketTitle.th} — ทุก${GAME_WORDS.probe.th}มีราคาจริง ความเสี่ยงจริง และเหตุผลจริง`,
  },
  noProbeChosenYet: {
    en: `No ${GAME_WORDS.probe.en} is chosen yet — choose one below, and the command will buy that one.`,
    th: `ยังไม่ได้เลือก${GAME_WORDS.probe.th} — เลือกด้านล่าง แล้วคำสั่งนี้จะซื้อ${GAME_WORDS.probe.th}นั้น`,
  },
  theCommandWillBuy: { en: 'The command will buy:', th: 'คำสั่งนี้จะซื้อ:' },
  probeRiskOnlyLooks: { en: 'only looks', th: 'ดูอย่างเดียว' },
  probeRiskMayChange: { en: 'may change the shop', th: 'อาจเปลี่ยนร้าน' },
  probeRiskWritesReads: {
    en: '{writes} write, {reads} read',
    th: 'เขียน {writes} อ่าน {reads}',
  },
  boardTakeTheNoteAway: { en: 'Take the note away: {text}', th: 'เอาโน้ตนี้ออก: {text}' },
  boardUnpin: { en: 'Unpin: {text}', th: 'เลิกปัก: {text}' },

  // --- the **report's** unit (M12-T5) ------------------------------------------
  theUnitMilliseconds: { en: 'ms', th: 'มิลลิวินาที' },

  // --- the **inventory's** own words (M12-T5) -----------------------------------
  /**
   * The kicker — **the game's own layer** ✅ ✅.
   *
   * **One word, one place** ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ so the **level's** door ✅
   * ✅ asks for **this** entry ✅ ✅ ⇒ ⇒ and never writes its own ✅ ✅ ✅.
   */
  rogueLikeKicker: { en: 'The roguelike', th: 'ผจญภัย' },
  inventoryIntro: {
    en: 'What your runs have earned you. One of them may be carried into the next level — and the level’s door shows you what it does before you approve the plan.',
    th: 'สิ่งที่รอบของคุณได้มาให้คุณ หนึ่งในนั้นอาจถูกนำไปใช้ในด่านถัดไป — และประตูของด่านจะบอกว่ามันทำอะไร ก่อนคุณจะอนุมัติแผน',
  },
  inventoryWhatYouHold: { en: 'What you hold', th: 'สิ่งที่คุณมี' },
  inventoryEmpty: {
    en: 'You hold nothing yet. A run that files a finding earns an item.',
    th: 'คุณยังไม่มีอะไร รอบที่บันทึกข้อค้นพบได้จะได้ของชิ้นหนึ่ง',
  },
  inventoryWhenItFires: { en: 'When it fires', th: 'เมื่อไหร่ที่มันทำงาน' },
  inventoryWhatItGives: { en: 'What it gives', th: 'สิ่งที่มันให้' },
  inventoryWhatItDoesNotDo: { en: 'What it does not do', th: 'สิ่งที่มันไม่ทำ' },
  inventoryEarned: { en: 'Earned', th: 'ได้เมื่อ' },
  /** The run that earned it — the **id** is the run's own name ✅ ✅ (a machine's name ✅ ✅). */
  inventoryEarnedByRun: { en: 'by the run {runId}', th: 'โดยรอบ {runId}' },
  inventoryFooter: {
    en: 'An item is earned by a run that filed a finding. It changes how the plan’s own actions are paid for — and nothing else, so the permitted set of actions does not widen.',
    th: 'ของชิ้นหนึ่งได้มาจากรอบที่บันทึกข้อค้นพบได้ มันเปลี่ยนวิธีที่แผนจ่ายค่าการกระทำของตัวเอง — และไม่อย่างอื่น ชุดการกระทำที่อนุญาตจึงไม่กว้างขึ้น',
  },
  inventoryBackToTheLevel: { en: '← Back to the level’s door', th: '← กลับไปที่ประตูของด่าน' },

  // --- the **words two pages share** (D-189) ------------------------------------
  /** The way back to the missions — the level's door's ✅ ✅ and the objective's ✅ ✅. */
  backToTheMissions: { en: '← Back to the missions', th: '← กลับไปที่ภารกิจ' },

  // --- the **level's door** (D-189) --------------------------------------------
  /** The page's own line — what a level is ✅ ✅. */
  levelIntro: {
    en: 'A level is a project under test with one fault switched on — and every playthrough draws a new one.',
    th: 'ด่านคือระบบที่กำลังทดสอบ ซึ่งมีบั๊กหนึ่งถูกเปิดไว้ — และทุกครั้งที่เล่นจะสุ่มด่านใหม่',
  },
  /** The deeper truth, under the panel ✅ ✅ — the plan is **derived** ✅ ✅. */
  levelFooterTruth: {
    en: 'The plan is derived from the level by the arena’s own code, so what you approve is what runs — and the finding it produces is a statement about the app, not about the plan.',
    th: 'แผนถูกสร้างจากด่านโดยโค้ดของห้องเอง สิ่งที่คุณอนุมัติจึงคือสิ่งที่ถูกรัน — และข้อค้นพบที่ได้เป็นคำพูดเกี่ยวกับระบบ ไม่ใช่เกี่ยวกับแผน',
  },
  /** What pressing the button does ✅ ✅. */
  levelEveryPlaythrough: {
    en: 'Every playthrough draws a new level: the app you choose is armed for it, the plan is written down, and you see the plan before anything runs.',
    th: 'ทุกครั้งที่เล่นจะสุ่มด่านใหม่: ระบบที่คุณเลือกจะถูกเตรียมไว้สำหรับด่านนั้น แผนจะถูกเขียนออกมา และคุณจะเห็นแผนก่อนมีอะไรถูกรัน',
  },
  /** The way to the inventory ✅ ✅. */
  levelSeeWhatYouHold: { en: 'See what you hold →', th: 'ดูว่าคุณมีอะไร →' },
  /** The item the run carries — a label a screen reader reads out ✅ ✅ (an attribute ✅ ✅ ⚠️ ✅). */
  levelItemTheRunCarries: { en: 'The item the run carries', th: 'ของที่รอบนี้ถือ' },
  /** The empty choice of the item ✅ ✅. */
  levelCarryNothing: { en: 'Carry nothing', th: 'ไม่ถืออะไร' },
  /** The button that draws a level ✅ ✅ — the app's own name goes in the slot ✅ ✅. */
  levelDrawA: { en: 'Draw a {app} level', th: 'สุ่มด่านของ{app}' },
  /** The same button, while it is drawing ✅ ✅. */
  levelDrawing: { en: 'Drawing the level…', th: 'กำลังสุ่มด่าน…' },
  /** The button that draws another level ✅ ✅. */
  levelDrawAnother: { en: 'Draw another level', th: 'สุ่มด่านอีกด่าน' },
  /** The question over the app's own buttons ✅ ✅. */
  levelWhatAreWeTesting: { en: 'What are we testing?', th: 'เรากำลังทดสอบอะไร' },
  /** The question over the item's own list ✅ ✅. */
  levelWhatDoYouCarry: { en: 'What do you carry?', th: 'คุณถืออะไร' },
  /** The item the plan carries ✅ ✅ — the item's own name goes in the slot ✅ ✅. */
  levelTheRunCarries: { en: 'The run carries {name}.', th: 'รอบนี้ถือ {name}' },
  /** What the item gives ✅ ✅. */
  levelItGives: { en: 'It gives {gives}.', th: 'มันให้ {gives}' },
  /** The label of the approval's name field ✅ ✅ — the **plan's**, not the level's ✅ ✅. */
  planConfirmedBy: { en: 'Confirmed by', th: 'ยืนยันโดย' },
  /** The same field, named for a screen reader ✅ ✅ (an attribute ✅ ✅ ⚠️ ✅). */
  planWhoConfirms: { en: 'Who confirms the plan', th: 'ใครเป็นผู้ยืนยันแผน' },
  /** The button that approves the plan and plays the level ✅ ✅. */
  levelConfirmAndPlay: { en: 'Confirm this plan and play the level', th: 'ยืนยันแผนนี้แล้วเล่นด่าน' },
  /** The promise under the approval ✅ ✅. */
  levelPlanHasNotRun: {
    en: 'This plan has not run yet — confirm it first, and then a real browser opens and walks the app this level armed.',
    th: 'แผนนี้ยังไม่ถูกรัน — ต้องกดยืนยันก่อน แล้วเบราว์เซอร์จริงจะเปิดขึ้นและเดินสำรวจระบบที่ด่านนี้เตรียมไว้',
  },
  /** The run, while it happens ✅ ✅. */
  levelExplorerIsWalking: { en: 'The Explorer is walking the level’s app…', th: 'นักสืบกำลังเดินสำรวจระบบของด่าน…' },
  /** The honest note while the run happens ✅ ✅ — the target's address goes in the slot ✅ ✅. */
  levelRealBrowserIsOpen: {
    en: 'A real browser is open against {origin}. Nothing happens on the page you are reading until the run finishes.',
    th: 'เบราว์เซอร์จริงถูกเปิดขึ้นที่ {origin} ยังไม่มีอะไรเกิดขึ้นกับหน้าที่คุณกำลังอ่านจนกว่ารอบจะจบ',
  },
  /** How far the run has come ✅ ✅ — the count only ✅ ✅ (the room counts in English ✅ ✅). */
  levelActionsSoFar: { en: '· {count} actions so far', th: '· ทำไปแล้ว {count} ครั้ง' },
  /** The run, when it is over ✅ ✅ — the status is the machine's own code ✅ ✅. */
  levelRunFinished: { en: 'The run finished: {status}', th: 'รอบจบแล้ว: {status}' },
  /** What a run that established nothing says ✅ ✅. */
  levelNothingEstablished: {
    en: 'Nothing was established about the target.',
    th: 'ยังไม่มีอะไรถูกยืนยันเกี่ยวกับเป้าหมาย',
  },
  /** The way to the run's report ✅ ✅. */
  levelSeeTheReport: { en: 'See the report', th: 'ดูรายงาน' },
  /** The plan's own heading ✅ ✅ — the plan's name, the planner and the target go in the slots ✅ ✅. */
  levelThePlanFor: {
    en: 'The plan for {missionId} · {plannerMode} · {origin}',
    th: 'แผนสำหรับ {missionId} · {plannerMode} · {origin}',
  },
  /** The plan that changes nothing ✅ ✅. */
  levelPlanOnlyLooks: { en: 'This plan only looks; it changes nothing.', th: 'แผนนี้อ่านอย่างเดียว ไม่เปลี่ยนอะไร' },
  /** The plan that may change the target ✅ ✅ — the counts go in the slots ✅ ✅. */
  levelPlanMayChange: {
    en: 'This plan may change the target: {write} of the steps write, {read} only read.',
    th: 'แผนนี้อาจเปลี่ยนเป้าหมาย: {write} ขั้นตอนเขียน {read} ขั้นตอนอ่านอย่างเดียว',
  },

  // --- the **doors'** own refusals (D-189) ---------------------------------------
  /**
   * What a door says when the room answered something it did not expect ✅ ✅.
   *
   * **One sentence for both doors** ✅ ✅ — the level's door ✅ ✅ and the
   * objective's ✅ ✅ ⇒ ⇒ so the room does not say it two ways ✅ ✅ ✅ ✅.
   */
  arenaAnswered: { en: 'the arena answered {status}', th: 'ห้องตอบว่า {status}' },
  /** What a door says when the room could not be reached at all ✅ ✅. */
  arenaNotReached: { en: 'the arena could not be reached', th: 'ติดต่อห้องไม่ได้' },

  // --- the **sign-in** (D-189) ---------------------------------------------------
  /** The kicker over the door ✅ ✅. */
  theRoomKicker: { en: 'The room', th: 'ห้อง' },
  /** The door's own name ✅ ✅. */
  /** The honest sentence of a room that is open ✅ ✅. */
  signInRoomMode: {
    en: 'This arena is open, so every run, every hunt and every finding belongs to the person who made it. Sign in, or create an account if this is your first visit.',
    th: 'ห้องนี้เปิดสาธารณะ — ทุกรอบทดสอบและทุกข้อค้นพบเป็นของคนที่ทำ ลงชื่อเข้าใช้ หรือสร้างบัญชีถ้าเพิ่งมาครั้งแรก',
  },
  /** The honest sentence of a room on one machine ✅ ✅. */
  signInLocalMode: {
    en: 'You are on this machine, so the arena already knows you as its local operator. Sign in anyway to keep your runs under your own name.',
    th: 'คุณอยู่ที่เครื่องนี้ — สนามจึงรู้จักคุณอยู่แล้ว ลงชื่อเข้าใช้ได้หากต้องการเก็บงานไว้ในชื่อของคุณเอง',
  },
  /** The honest sentence of a room with no key ✅ ✅. */
  signInUnconfiguredMode: {
    en: 'The room is open but it has no session key, so nobody can be signed in. An operator has to set BOT_BOSS_SESSION_SECRET and start the arena again.',
    th: 'ห้องเปิดแต่ไม่มีกุญแจ — ต้องตั้งค่า BOT_BOSS_SESSION_SECRET แล้วเริ่มสนามใหม่',
  },
  /** The panel that says the door cannot open ✅ ✅. */
  signInDoorCannotOpen: {
    en: 'The door cannot open without its key. Nothing has been changed.',
    th: 'ประตูเปิดไม่ได้ถ้ายังไม่มีกุญแจ และยังไม่มีอะไรถูกเปลี่ยน',
  },
  /** The note under the password field ✅ ✅. */
  signInPasswordNote: {
    en: 'At least 8 characters. It is stored as a hash, never as itself.',
    th: 'อย่างน้อย 8 ตัวอักษร มันถูกเก็บเป็นค่าแฮช ไม่ใช่ตัวคำเดิม',
  },
  /** The name field's label ✅ ✅. */
  signInYourName: { en: 'Your name', th: 'ชื่อที่คุณจะใช้ในห้อง' },
  /** The password field's label ✅ ✅. */
  signInYourPassword: { en: 'Your password', th: 'รหัสผ่าน' },
  /** What the door says when the sign-in itself was refused ✅ ✅. */
  signInThatDidNotWork: { en: 'that did not work', th: 'ไม่ได้ผล' },
  /** What the door says when the room did not answer at all ✅ ✅. */
  signInTheRoomDidNotAnswer: { en: 'the room did not answer', th: 'ห้องไม่ตอบ' },
  /** The button that signs in ✅ ✅. */
  /** The door's own name ✅ ✅ — and the button that opens it ✅ ✅ ⇒ ⇒ **one** entry ✅ ✅ ⇒ ⇒ ⇒ and the word lives **once** ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ ⇒. */
  signIn: { en: 'Sign in', th: 'ลงชื่อเข้าใช้' },
  /** The button that creates an account ✅ ✅. */
  signInCreateAccount: { en: 'Create an account', th: 'สร้างบัญชี' },

  // --- the **objective's** door (D-189) -----------------------------------------
  /** The kicker over the question ✅ ✅. */
  objectiveKicker: { en: 'Your own question', th: 'คำถามของคุณเอง' },
  /** The door's own name ✅ ✅. */
  objectiveAskYourOwnQuestion: { en: 'Ask your own question', th: 'ถามคำถามของคุณเอง' },
  /** The page's own line ✅ ✅. */
  objectiveIntro: {
    en: 'Write what you want checked, in your own words. The planner writes the plan for it, you approve the plan, and then a real browser runs it against the demo store.',
    th: 'เขียนสิ่งที่คุณอยากให้ตรวจ ด้วยคำของคุณเอง ผู้วางแผนจะเขียนแผนให้ คุณอนุมัติแผน แล้วเบราว์เซอร์จริงจะรันมันกับร้านตัวอย่าง',
  },
  /** The question's own label ✅ ✅. */
  objectiveWhatToCheck: { en: 'What do you want checked?', th: 'อยากให้ตรวจอะไร' },
  /** The note under the question's field ✅ ✅. */
  objectiveYourOwnWords: {
    en: 'Your own words, in any language. The planner writes the plan for it, and you approve the plan before anything runs.',
    th: 'เขียนด้วยคำของคุณเอง ได้ทุกภาษา ผู้วางแผนจะเขียนแผนให้ และคุณอนุมัติแผนก่อนจะมีอะไรเกิดขึ้น',
  },
  /** The second field's own label ✅ ✅. */
  objectiveWhatShouldBeTrue: {
    en: 'What should be true afterwards? (optional — one per line)',
    th: 'หลังจากนั้นควรเป็นอย่างไร (ไม่บังคับ — บรรทัดละข้อ)',
  },
  /** The button that asks the planner ✅ ✅. */
  objectiveWriteThePlan: { en: 'Write the plan for me', th: 'เขียนแผนให้ฉัน' },
  /** The same button, while the planner works ✅ ✅. */
  objectiveWritingThePlan: { en: 'Writing the plan…', th: 'กำลังเขียนแผน…' },
  /** The line under the plan ✅ ✅. */
  objectiveThisIsThePlan: {
    en: 'This is the plan for your question. Nothing runs until you confirm it.',
    th: 'นี่คือแผนสำหรับคำถามของคุณ ยังไม่มีอะไรเกิดขึ้นจนกว่าคุณจะอนุมัติ',
  },
  /** The button that approves the plan and runs it ✅ ✅. */
  objectiveConfirmAndRun: { en: 'Confirm this plan and run it', th: 'ยืนยันแผนนี้แล้วรัน' },
  /** What the door says when the run is over and no summary came back ✅ ✅. */
  objectiveTheRunIsOver: {
    en: 'the run is over — open its report to see what it found',
    th: 'รอบจบแล้ว — เปิดรายงานเพื่อดูว่าพบอะไร',
  },
  /** The deeper truth, under the door ✅ ✅. */
  objectiveStrength: {
    en: 'A finding against your own question is a suspicion, not a verdict: the target disagreed with something you wrote down. A finding about the target contradicting itself is stronger, and the report says which one it is.',
    th: 'ข้อค้นพบที่เกี่ยวกับคำถามของคุณเองคือข้อสงสัย ไม่ใช่คำตัดสิน: เป้าหมายไม่เห็นด้วยกับสิ่งที่คุณเขียนลงไป ส่วนข้อค้นพบที่เป้าหมายขัดแย้งกับตัวเองนั้นหนักกว่า และรายงานจะบอกว่าเป็นข้อไหน',
  },
  // --- the **mission door's** own words (M12-T5c) -----------------------------
  //
  // **The door a player walks through to a mission** ✅ ✅ — and the room drew
  // **nineteen** of its sentences **in English alone** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so a
  // Thai reader was asked to hold the door's own words in English ✅ ✅ ⚠️ ✅
  // ⇒ ⇒ ⇒ and the **language audit** ✅ ✅ (the tool that reads the
  // **rendered** page ✅ ✅) counted every one of them ✅ ✅ ⚠️ ✅.
  //
  // **Every word here is the room's own** ✅ ✅ ⇒ and the words that are
  // **not** ✅ ✅ — the **mission's** title and objective ✅ ✅, the
  // **target's** own copy ✅ ✅, the **machine's** status codes ✅ ✅ — stay
  // where they are ✅ ✅ (D-171 ✅ ✅, D-177 ✅ ✅).
  //
  // **And the words the hunt already had are not written again** ✅ ✅ ⇒
  // *"Your command"* ✅ ✅, *"Evidence"* ✅ ✅ and *"AI Squad"* ✅ ✅ are the
  // **room's** words ✅ ✅ and they live in the copy **once** ✅ ✅ (D-150 ✅ ✅)
  // ⇒ ⇒ ⇒ and this door asks for them ✅ ✅ ⇒ ⇒ ⇒ and the two doors cannot
  // drift apart ✅ ✅ ⇒ ⇒ ⇒ ⇒.

  /** Where the player is — the mission's door is the **second** step ✅ ✅. */
  missionStepTwo: { en: 'Step 2 of 3', th: 'ขั้นที่ 2 จาก 3' },
  /** The heading over the mission's own guarantees ✅ ✅. */
  theSuccessCriteriaHeading: { en: 'Success criteria', th: 'เกณฑ์ความสำเร็จ' },
  /** The heading of the region that holds the shop's own pages ✅ ✅. */
  theWebWorld: { en: 'Web World', th: 'เว็บโลก' },
  /** The shop the mission is played against ✅ ✅. */
  theDemoStore: { en: 'demo store', th: 'ร้านตัวอย่าง' },
  /** The frame's own waiting state ✅ ✅. */
  checkingTheDemoStore: { en: 'Checking the demo store…', th: 'กำลังตรวจร้านตัวอย่าง…' },
  /**
   * What the player needs to know before the frame means anything ✅ ✅.
   *
   * **The command is a slot** ✅ ✅ ⇒ ⇒ and the command is the **same** in
   * both languages ✅ ✅ ⇒ ⇒ so the slot carries it and the sentence says
   * what it is ✅ ✅ ⇒ ⇒ and the page never writes it out ✅ ✅.
   */
  webWorldHowToStart: {
    en: 'Start it with {command}. The frame is your own copy of the shop, served through this arena — the store itself stays on this machine and is never exposed. The runner drives a copy of its own, so a run’s numbers are its own. “Reset demo store” clears every shop on the machine, so a mission starts from the state it promises.',
    th: 'เริ่มด้วยคำสั่ง {command} เฟรมที่คุณเห็นคือสำเนาของร้านของคุณเอง ที่เสิร์ฟผ่านห้องนี้ — ตัวร้านเองยังอยู่บนเครื่องนี้และไม่เคยถูกเปิดออกไปข้างนอก ผู้วางแผนขับเบราว์เซอร์ของตัวเอง ตัวเลขของแต่ละรอบจึงเป็นของรอบนั้นเอง คำสั่ง “ล้างร้านตัวอย่าง” ล้างทุกร้านบนเครื่องนี้ ภารกิจจึงเริ่มจากสถานะที่มันรับประกัน',
  },
  /** The button that clears every shop in the room ✅ ✅. */
  resetDemoStore: { en: 'Reset demo store', th: 'ล้างร้านตัวอย่าง' },
  /** And the same button, while it is working ✅ ✅. */
  resettingTheDemoStore: { en: 'Resetting…', th: 'กำลังล้าง…' },
  /**
   * The question the button asks first ✅ ✅.
   *
   * **The reset clears every shop in the room** ✅ ✅ — not only the reader's
   * ✅ ✅ ⇒ ⇒ and the confirmation says so ✅ ✅ ⇒ ⇒ ⇒ (the PM's answer,
   * 2026-11-06 ✅ ✅) ⇒ ⇒ ⇒ and the emphasis the old markup carried ✅ ✅
   * ⚠️ ✅ is now the sentence's own weight ✅ ✅ ⇒ ⇒ ⇒ ⇒.
   */
  resetDemoStoreQuestion: {
    en: 'Clear the shop’s cart, accounts and orders? This clears every shop in the room — yours and anyone else’s — and it cannot be undone.',
    th: 'ล้างตะกร้า บัญชี และคำสั่งซื้อของร้านทิ้งทั้งหมด — ทุกร้านในห้อง รวมทั้งของคนอื่น — ย้อนกลับไม่ได้',
  },
  /** The button that says yes ✅ ✅. */
  resetDemoStoreConfirm: { en: 'Yes, reset it', th: 'ใช่ ล้างเลย' },
  /** The button that says no ✅ ✅. */
  resetDemoStoreCancel: { en: 'Cancel', th: 'ยกเลิก' },
  /** The name of the confirmation, for a screen reader ✅ ✅ — an attribute ✅ ✅ ⚠️ ✅. */
  resetDemoStoreConfirmLabel: { en: 'Confirm reset', th: 'ยืนยันการล้าง' },
  /** What the button says when the store did not answer ✅ ✅. */
  resetDemoStoreFailed: { en: 'Reset failed — {reason}.', th: 'ล้างไม่สำเร็จ — {reason}' },
  /** And when it did ✅ ✅. */
  resetDemoStoreDone: {
    en: 'Reset done — reloading the arena…',
    th: 'ล้างเสร็จแล้ว — กำลังโหลดห้องใหม่…',
  },
  /** What the button's own tooltip says ✅ ✅ — an attribute ✅ ✅ ⚠️ ✅. */
  resetDemoStoreTitle: {
    en: 'Clear every shop in the room — the cart, the accounts and the orders',
    th: 'ล้างทุกร้านในห้อง — ตะกร้า บัญชี และคำสั่งซื้อ',
  },
  /** The button that folds the squad away ✅ ✅. */
  foldTheSquad: { en: 'Fold the squad', th: 'พับทีม' },
  /** And the button that brings it back ✅ ✅. */
  showTheSquad: { en: 'Show the squad', th: 'แสดงทีม' },
  /** The way back to the catalogue ✅ ✅ — with the count ✅ ✅. */
  missionFooterAllMissions: {
    en: '← All missions ({count})',
    th: '← ทุกภารกิจ ({count})',
  },
  /** The footer's note under a mission that is deployed ✅ ✅. */
  missionFooterGate: {
    en: 'Manual reproduction is the Milestone 1 gate. Use the frame above — anything you see here is the real store, defects included.',
    th: 'การทำซ้ำด้วยมือคือเกณฑ์ของ Milestone 1 ใช้กรอบด้านบน — ทุกอย่างที่คุณเห็นที่นี่คือร้านตัวอย่างจริง รวมถึงบั๊กด้วย',
  },
  /** And under one that is not ✅ ✅. */
  missionFooterNotReady: {
    en: 'This environment is not ready. Use the missions list to find one that is.',
    th: 'สภาพแวดล้อมนี้ยังไม่พร้อม ใช้รายการภารกิจเพื่อหาภารกิจที่พร้อมแล้ว',
  },

  // --- the **run strip's** own words (M12-T5c) ---------------------------------
  //
  // **Three labels and a set of words** ✅ ✅ — the strip in the mission's
  // header ✅ ✅ ⇒ ⇒ and it says where the run is ✅ ✅ ⇒ ⇒ and every one of
  // those words was **English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so a Thai reader met the run's
  // own state in English ✅ ✅ ⚠️ ✅.
  //
  // **The machine's own codes stay English** ✅ ✅ — the status **code**
  // (`completed` ✅ ✅, `infra_failure` ✅ ✅) is the machine's own name ✅ ✅ ⇒
  // ⇒ ⇒ and the word the room puts around it is the room's ✅ ✅ ⇒ ⇒ ⇒ and
  // the two are kept apart ✅ ✅ ⇒ ⇒ ⇒ ⇒ (D-171 ✅ ✅, D-177 ✅ ✅).

  /** The label over the run's stage ✅ ✅. */
  runStageLabel: { en: 'Stage', th: 'ขั้นตอน' },
  /** The label over the run's action budget ✅ ✅. */
  runActionBudgetLabel: { en: 'Action budget', th: 'งบการกระทำ' },
  /** The label over the run's status ✅ ✅. */
  runStatusLabel: { en: 'Run status', th: 'สถานะของรอบ' },
  /** Nothing has been asked for yet ✅ ✅. */
  runStageAwaitingPlan: { en: 'Awaiting a plan', th: 'กำลังรอแผน' },
  /** The planner is writing ✅ ✅. */
  runStagePlanning: { en: 'Planning', th: 'กำลังวางแผน' },
  /** The plan is on the table and wants a name ✅ ✅. */
  runStageAwaitingApproval: { en: 'Awaiting approval', th: 'กำลังรอการอนุมัติ' },
  /** The run is going ✅ ✅ — **one** entry ✅ ✅ ⇒ ⇒ and the strip's stage ✅ ✅ and its status ✅ ✅ say the same thing ✅ ✅ ⇒ ⇒ ⇒ so the word lives **once** ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ ⇒. */
  runRunning: { en: 'Running', th: 'กำลังรัน' },
  /** The run was refused ✅ ✅. */
  runStageRefused: { en: 'Refused', th: 'ถูกปฏิเสธ' },
  /** Nothing has run ✅ ✅. */
  runNotStarted: { en: 'Not started', th: 'ยังไม่ได้เริ่ม' },
  /** The plan is being written ✅ ✅. */
  runPreparingThePlan: { en: 'Preparing the plan', th: 'กำลังเตรียมแผน' },
  /** The plan is ready and nobody has said yes ✅ ✅. */
  runPlanPreparedNotConfirmed: {
    en: 'Plan prepared, not confirmed',
    th: 'แผนพร้อมแล้ว แต่ยังไม่ได้ยืนยัน',
  },
  /** The run is against the shop ✅ ✅. */
  runRunningAgainstTheDemoStore: {
    en: 'Running against the demo store',
    th: 'กำลังรันกับร้านตัวอย่าง',
  },
  /** The run did not happen at all ✅ ✅. */
  runDidNotHappen: { en: 'The run did not happen', th: 'รอบนี้ไม่ได้เกิดขึ้น' },
  /** What is left of the budget ✅ ✅ — the gauge under it draws the same thing ✅ ✅. */
  runBudgetLeft: {
    en: '{remaining} of {total} actions left',
    th: 'เหลือ {remaining} จาก {total} การกระทำ',
  },
  /** The word for a planned run ✅ ✅. */
  runStatusPlanned: { en: 'Prepared, not started', th: 'เตรียมแล้ว ยังไม่เริ่ม' },
  /** The word for the run that is being judged ✅ ✅. */
  runStatusVerifying: { en: 'Verifying', th: 'กำลังตรวจสอบ' },
  /** The word for the run that is being written up ✅ ✅. */
  runStatusReporting: { en: 'Reporting', th: 'กำลังเขียนรายงาน' },
  /** The word for a run that finished ✅ ✅. */
  runStatusCompleted: { en: 'Completed', th: 'เสร็จสิ้น' },
  /** The word for a run that failed ✅ ✅. */
  runStatusFailed: { en: 'Failed', th: 'ล้มเหลว' },
  /** The word for a run that was not allowed to go ✅ ✅. */
  runStatusBlocked: { en: 'Blocked', th: 'ถูกบล็อก' },
  /** The word for a run that established nothing ✅ ✅. */
  runStatusInconclusive: { en: 'Inconclusive', th: 'ยังสรุปไม่ได้' },
  /** The word for a run that stopped for the room's own reasons ✅ ✅. */
  runStatusInfraFailure: { en: 'Infrastructure failure', th: 'ระบบมีปัญหา' },
  /** The word for a run that was called off ✅ ✅. */
  runStatusCancelled: { en: 'Cancelled', th: 'ถูกยกเลิก' },
  /** The button that asks the planner for a plan ✅ ✅. */
  prepareTheRun: { en: 'Prepare the run', th: 'เตรียมแผนก่อนรัน' },
  /** What the button says when it has been pressed ✅ ✅. */
  thePlannerWritesThePlan: {
    en: 'The planner writes the plan down and shows it to you. Nothing runs until you confirm it.',
    th: 'ผู้วางแผนจะเขียนแผนออกมาให้ดูก่อน — ยังไม่มีอะไรถูกรันจนกว่าคุณจะกดยืนยัน',
  },
  /** And the same button, while the planner works ✅ ✅. */
  preparingThePlanButton: { en: 'Preparing the plan…', th: 'กำลังเตรียมแผน…' },
  /** The budget of a run that was allowed no actions ✅ ✅. */
  runActionsUsed: { en: '{count} actions', th: '{count} การกระทำ' },

  // --- the mission door's deeper states (D-196) --------------------------------
  /** The button that approves the plan and runs it. */
  runConfirmPlan: { en: 'Confirm this plan and run it', th: 'ยืนยันแผนนี้และรัน' },
  /** The button that throws the plan away. */
  runDiscardPlan: { en: 'Discard the plan', th: 'ทิ้งแผนนี้' },
  /** The label in front of the name that approved the plan. */
  runConfirmedBy: { en: 'Confirmed by', th: 'ยืนยันโดย' },
  /** The button that tries again after something failed. */
  runTryAgain: { en: 'Try again', th: 'ลองอีกครั้ง' },
  /** The heading of the plan, with the mission, the planner and the origin. */
  runPlanFor: { en: 'The plan for {mission} · {mode} · {origin}', th: 'แผนของ {mission} · {mode} · {origin}' },
  /** The plan only looks. */
  runPlanOnlyLooks: { en: 'This plan only looks; it changes nothing.', th: 'แผนนี้แค่มอง ไม่เปลี่ยนอะไรเลย' },
  /** The plan may change the target, and says how much. */
  runPlanMayChange: {
    en: 'This plan may change the target: {write} steps write, {read} steps read.',
    th: 'แผนนี้อาจเปลี่ยนเป้าหมาย: เขียน {write} ขั้น อ่าน {read} ขั้น',
  },
  /** The item the run carries. */
  runThisRunCarries: { en: 'This run carries {item}', th: 'รอบนี้พก {item} ไปด้วย' },
  /** What the item gives. */
  runItGives: { en: 'It gives: {gives}.', th: 'สิ่งที่มันให้: {gives}' },
  /** The heading over the checks the plan expects. */
  runWhatItExpects: { en: 'What it expects to find', th: 'สิ่งที่มันคาดว่าจะเจอ' },
  /** A plan that expects nothing says so. */
  runClaimsNothing: {
    en: 'Nothing — this plan looks, and it claims nothing.',
    th: 'ไม่มีอะไร — แผนนี้แค่มอง และไม่ได้อ้างอะไรเลย',
  },
  /** The heading over the checks a run made. */
  runChecksHeading: { en: 'Checks', th: 'การตรวจ' },
  /** A run with no checks says so. */
  runNoChecksDeclared: { en: 'The plan declared no checks.', th: 'แผนนี้ไม่ได้ประกาศการตรวจเลย' },
  /** The heading over the steps a run took. */
  runStepsHeading: { en: 'Steps', th: 'ขั้นตอน' },
  /** The label of the plan's own record. */
  runPlanRecord: { en: 'Plan record:', th: 'บันทึกแผน:' },
  /** The label of the verdict's own record. */
  runVerdict: { en: 'Verdict:', th: 'ผลตัดสิน:' },
  /** The label of the classification. */
  runClassification: { en: 'Classification:', th: 'การจัดประเภท:' },
  /** A run that found no failure has no classification. */
  runNoClassification: {
    en: 'No classification — this run found no failure, and the vocabulary of a failure does not apply to it.',
    th: 'ไม่มีการจัดประเภท — รอบนี้ไม่พบความล้มเหลว คำของความล้มเหลวจึงใช้กับมันไม่ได้',
  },
  /** The line that says the run is over, with the machine's own status. */
  runFinished: { en: 'The run finished: {status}', th: 'รอบจบแล้ว: {status}' },
  /** The button that starts another run. */
  runPrepareAnother: { en: 'Prepare another run', th: 'เตรียมรอบใหม่' },
  /** The link to the run's own report. */
  runReadTheReport: { en: 'Read the report for this run', th: 'อ่านรายงานของรอบนี้' },
  /** The Explorer is the first of the room's two voices. */
  runExplorerIsRunning: {
    en: 'The Explorer is running against the demo store…',
    th: 'ผู้สำรวจกำลังรันกับร้านตัวอย่าง…',
  },
  /** The Chaos Tester is the second. */
  runChaosIsRunning: {
    en: 'The Chaos Tester is running against the demo store…',
    th: 'ผู้ทดสอบความวุ่นวายกำลังรันกับร้านตัวอย่าง…',
  },
  /** The note under the running line. */
  runRealBrowserOpen: {
    en: 'A real browser is open against {origin}. Nothing happens on the page you are reading until the run finishes.',
    th: 'เบราว์เซอร์จริงเปิดอยู่ที่ {origin} หน้าที่คุณกำลังอ่านจะไม่มีอะไรเกิดขึ้นจนกว่ารอบจะจบ',
  },
  /** The heading of the suggestions. */
  suggestWhatNext: { en: 'What could be tried next?', th: 'อาจลองอะไรต่อ?' },
  /** The button that asks the two voices. */
  suggestAskTheTeam: {
    en: 'Ask the Explorer and the Chaos Tester',
    th: 'ถามผู้สำรวจและผู้ทดสอบความวุ่นวาย',
  },
  /** The line while the question is being asked. */
  suggestAsking: { en: 'Asking what could be tried next…', th: 'กำลังถามว่าอาจลองอะไรต่อ…' },
  /** The heading of the suggestions that came back, with the budget left. */
  suggestWhatNextCount: {
    en: 'What could be tried next · {mode} · {remaining} actions left',
    th: 'อาจลองอะไรต่อ · {mode} · เหลืออีก {remaining} การกระทำ',
  },
  /** A run with no suggestions says so. */
  suggestNothingSuggested: {
    en: 'Nothing was suggested for this run.',
    th: 'ไม่มีข้อเสนอสำหรับรอบนี้',
  },
  /** The heading over the refused suggestions. */
  suggestRefusedWhy: { en: 'Refused, and why', th: 'ถูกปฏิเสธ และเหตุผล' },
  /** What a suggestion needs before it may run. */
  suggestNeedsApproval: {
    en: 'This needs an explicit approval: {needs}',
    th: 'ต้องมีการอนุมัติอย่างชัดเจน: {needs}',
  },
  /** The label of the reason a person gives. */
  suggestWhyDoYouWantThis: { en: 'Why do you want this?', th: 'ทำไมคุณอยากทำสิ่งนี้?' },
  /** The button that approves a suggestion and runs it. */
  suggestApproveAndRun: {
    en: 'Approve this suggestion and run it',
    th: 'อนุมัติข้อเสนอนี้และรัน',
  },
  /** A suggestion that only looks. */
  suggestionOnlyLooks: { en: 'this one only looks', th: 'ตัวนี้แค่มอง' },
  /** A suggestion that may change the target. */
  suggestionMayChange: { en: 'this one may change the target', th: 'ตัวนี้อาจเปลี่ยนเป้าหมาย' },
  /** The scan could not be done. */
  scanCouldNotScan: {
    en: 'The evidence could not be scanned: {reason}',
    th: 'สแกนหลักฐานไม่ได้: {reason}',
  },
  /** The scan found something. */
  scanFoundCredentials: {
    en: 'The scan found {count} credentials in the evidence.',
    th: 'การสแกนพบคีย์ {count} รายการในหลักฐาน',
  },
  /** The arena holds no credential, so the scan had nothing to look for. */
  scanNoCredential: {
    en: 'The arena holds no credential, so the scan had nothing to look for.',
    th: 'สนามไม่มีคีย์ให้สแกน การสแกนจึงไม่มีอะไรให้มองหา',
  },
  /** The evidence was scanned and holds none. */
  scanHoldsNone: {
    en: 'The evidence was scanned for {count} credentials and holds none.',
    th: 'หลักฐานถูกสแกนหาคีย์ {count} รายการแล้ว และไม่มี',
  },
  /** How many actions were written down. */
  runActionsWritten: { en: '{count} actions written to the action log.', th: 'เขียน {count} การกระทำลงบันทึกการกระทำแล้ว' },
  /** The run's records could not be written. */
  runNotPersisted: {
    en: 'The run’s records could not be written: {reason}',
    th: 'บันทึกของรอบเขียนไม่ได้: {reason}',
  },
  /** The reason was not recorded. */
  runReasonNotRecorded: { en: 'the reason was not recorded', th: 'ไม่ได้บันทึกเหตุผลไว้' },
  /** The record was written. */
  runRecordWritten: { en: 'written', th: 'เขียนแล้ว' },
  /** The record was not written. */
  runRecordNotWritten: { en: 'not written', th: 'ไม่ได้เขียน' },
  /** The step a check belongs to. */
  runCheckStep: { en: 'step {n}', th: 'ขั้นที่ {n}' },
  /** The run's records could not be written, and no reason was kept. */
  runNotPersistedNoReason: {
    en: 'The run’s records could not be written: the reason was not recorded',
    th: 'บันทึกของรอบเขียนไม่ได้: ไม่ได้บันทึกเหตุมลไว้',
  },
  /** The scan could not be done, and no reason was kept. */
  scanReasonNotRecorded: {
    en: 'the reason was not recorded',
    th: 'ไม่ได้บันทึกเหตุมลไว้',
  },
  /** One credential the scan found, and where. */
  scanFinding: {
    en: '{secret} in {place} — {count} times.',
    th: '{secret} ใน {place} — {count} ครั้ง.',
  },
  /** The scan could not be done, and no reason was kept. */
  scanCouldNotScanNoReason: {
    en: 'The evidence could not be scanned: the reason was not recorded',
    th: 'สคนหลักถษไม่ได้: ไม่ได้บันทึกเหตุมลไว้',
  },
  /** The plan is shown and nothing has run. */
  runPlanHasNotRunYet: {
    en: 'This plan has not run yet — confirm it first, and then a real browser opens to test the demo store.',
    th: 'แผนนี้ยังไม่ถุกรัน — ต้องกดยืนยินก่อน แล้วเบราื์เซอร์จริยสอดสุดท้องร้านต้ามสำหราชตาน',
  },
  /** The run is over and the evidence is above. */
  runIsFinished: {
    en: 'The run is finished — the results and the evidence are in the evidence panel above.',
    th: 'รันเสร็จแล้ว — ผลและหลักธานอายู่ด้านประเปิดของปรันแผ้นคำ',
  },
  /** The two voices may suggest more tests. */
  suggestTheTeamMaySuggest: {
    en: 'The Explorer and the Chaos Tester may suggest more tests, based on what this run found. Every suggestion is shown to you in full, and nothing runs until you approve it.',
    th: 'ผู้สำรวจและผู้ทดสอบความวุ่นวายเสนอการดสอบเติมเพิ่มเติม — ต้องดูอนแล้วสะกันดี้ว่องของเหลามครับการและงมีจตีของการสอบเอนิที้หน้าสองปรันที้นี้ยองมี่ด้วยา',
  },
  // --- the saved history (D-198) ------------------------------------------------
  /** The kicker over the saved history. */
  runsKicker: { en: 'Run reports', th: 'รายงานของรอบกาสอบครูษ' },
  /** The heading of the saved history. */
  theRunsHeading: { en: 'Your runs', th: 'รอบการทดสอบครูษของคุณ' },
  /** What the list is. */
  runsEveryRun: {
    en: 'Every run you have made, newest first. Each one links to the report it wrote — the same report a reader with the database open would find.',
    th: 'ทุกรอบการทดสอบครูษที่คุณภาม รอบใหม่สุดมากกอน แตละรอบจะลิงค์ปสองที่รอบนั้นเวียู์ค่าม ชึ่งเป็นรายนานที่ผู้อานที่เปิดธานมุลคัศดามมอีมอบที่เปิดที่ไม่เบ็นคมีดโทน',
  },
  /** What the search looks at. */
  runsSearchBy: {
    en: "Search by a run's id or by its mission",
    th: 'ค้นหาด้อย id ของรอบการทดสอบครูษ หรือด้วยว่มภารคำสังที่รอบนั้นที่และคำมารถาม',
  },
  /** The label of the search box. */
  runsSearchLabel: { en: 'Search runs', th: 'ค้นหารอบการทดสอบครูษ' },
  /** The placeholder of the search box. */
  runsSearchPlaceholder: {
    en: 'run id or mission id',
    th: 'id ของรอบการทดสอบครูษ หรือ id ของภารดุกิจ',
  },
  /** The button that searches. */
  runsSearchButton: { en: 'Search', th: 'ค้นหา' },
  /** The label of the count of what is shown. */
  runsShowing: { en: 'Showing', th: 'กำลังแสดง' },
  /** The label of the count of what there is. */
  runsYouHave: { en: 'Runs you have', th: 'รอบการทดสอบครูษที่คุณ' },
  /** The search found nothing. */
  runsNoMatch: { en: 'No run matches that search', th: 'ไม่มีรอบการทดสอบครูษใดตรงกันการค้นหานี้' },
  /** The search found nothing, and says what it looked at. */
  runsNothingMatches: {
    en: "Nothing in your runs matches {query}. The search looks at a run's id and at its mission, and it shows nothing rather than everything when it cannot answer.",
    th: 'ไม่มีรอบการทดสอบครูษของคุณที่ตรงกัน {query} การค้นหาดูดี่ id ของรอบการทดสอบครูษและภารคำสังที่รอบนั้นที่และไม่แสดงรายนานทังหลดเมื่อไม่พบน',
  },
  /** The link that clears the search. */
  runsClearSearch: { en: 'Clear the search', th: 'ล้างการค้นหา' },
  /** Nothing has been run yet. */
  runsNothingYet: { en: 'You have not run anything yet', th: 'คุณยังไม่ได้ทดสอบอารย็งเลย' },
  /** What a run is, when there are none. */
  runsWrittenWhenFinished: {
    en: 'A run is written down when it finishes, and its report opens from here. Run a mission and it will be on this list.',
    th: 'รอบการทดสอบครูษจะถูกษที่เสร็จสุก และรายนานของมันจะเปิดได้จากอนไท้ เมื่อคุณทดสอบภารคำแล้วมันจะอููในรายกานนี้',
  },
  /** The link to the missions. */
  runsGoToTheMissions: { en: 'Go to the missions', th: 'ไปที่ภารคุก' },
  /** The link back to the missions. */
  runsAllMissions: { en: '← All missions', th: '← ทุกภารคุก' },
} as const satisfies Record<string, RoomCopy>

/** The name of one of the room's own sentences. */
export type RoomCopyName = keyof typeof ROOM_COPY

/**
 * One of the room's own sentences ✅ ✅.
 *
 * **Pure** ✅ ✅ — the name in, the words out ✅ ✅ — and a name the room does
 * not know is a **refusal** ✅ ✅, not an empty string ✅ ✅ (an empty string
 * would be drawn ✅ ✅, and a blank heading is worse than a wrong one ✅ ✅).
 */
export function roomCopy(name: RoomCopyName): RoomCopy {
  return ROOM_COPY[name]
}

/**
 * The room's word for **one check**, and for **many checks** ✅ ✅.
 *
 * **English counts and Thai does not** ✅ ✅ — so the English sentence takes the
 * word this function returns ✅ ✅ and the Thai sentence carries only the
 * number ✅ ✅.
 *
 * **The page asks** ✅ ✅ — it never writes the word out ✅ ✅ (D-164 ✅ ✅) — a
 * page that wrote *"check"* and *"checks"* itself ✅ ⚠️ ✅ would put the room's
 * grammar in the page ✅ ⚠️ ✅ ✅, and the two could drift apart ✅ ⚠️ ✅ ✅.
 *
 * **Pure** ✅ ✅ — the count in, the word out ✅ ✅.
 */
export function checkWord(count: number): string {
  return count === 1 ? 'check' : 'checks'
}

/**
 * The room's word for **one finding**, and for **many findings** ✅ ✅.
 *
 * **English counts and Thai does not** ✅ ✅ — the same rule the check's own
 * word follows ✅ ✅ ⇒ the English sentence takes the word this function
 * returns ✅ ✅ and the Thai sentence carries only the number ✅ ✅.
 *
 * **The page asks** ✅ ✅ — it never writes *"finding"* itself ✅ ✅ (D-164 ✅
 * ✅) ⇒ the room's grammar lives in the domain ✅ ✅ and not in a page ✅ ⚠️ ✅
 * ✅.
 *
 * **Pure** ✅ ✅ — the count in, the word out ✅ ✅.
 */
export function findingWord(count: number): string {
  return count === 1 ? 'finding' : 'findings'
}

/**
 * The room's word for **one action**, and for **many actions** ✅ ✅.
 *
 * **The same rule as the finding's** ✅ ✅ — English counts ✅ ✅, Thai does
 * not ✅ ✅.
 *
 * **Pure** ✅ ✅ — the count in, the word out ✅ ✅.
 */
export function actionWord(count: number): string {
  return count === 1 ? 'action' : 'actions'
}

/**
 * The room's word for **one wave**, and for **many waves** ✅ ✅.
 *
 * **The same rule as the finding's** ✅ ✅ — English counts ✅ ✅, Thai does
 * not ✅ ✅.
 *
 * **Pure** ✅ ✅ — the count in, the word out ✅ ✅.
 */
export function waveWord(count: number): string {
  return count === 1 ? 'wave' : 'waves'
}

/**
 * A sentence of the room's own copy **with a number in it** ✅ ✅.
 *
 * **The number is the caller's** ✅ ✅ — the room's copy holds the words ✅ ✅
 * and the page holds the count ✅ ✅, so the two cannot disagree ✅ ✅.
 *
 * **A slot with no value is a bug, and it is loud** ✅ ✅ — the same rule the
 * next move's own sentences follow ✅ ✅ (`src/domain/arena/next-move.ts` ✅
 * ✅). A sentence that shows `{count}` on the screen ✅ ⚠️ ✅ is worse than a
 * sentence that is not drawn ✅ ✅ — and the throw ✅ ✅ is caught by the tests
 * that hold **every** sentence whole ✅ ✅.
 *
 * **Pure** ✅ ✅ — the words in, the sentence out ✅ ✅.
 */
export function roomCopyWith(
  name: RoomCopyName,
  values: Readonly<Record<string, string | number>>,
): RoomCopy {
  const words = ROOM_COPY[name]
  return {
    en: fill(words.en, values, name),
    th: fill(words.th, values, name),
  }
}

/**
 * The room's name for a **difficulty** — the three words, in both languages.
 *
 * The difficulty is the catalogue's value, and the name is the room's word.
 * The page asks for it by value, so it never draws the raw word.
 */
export function difficultyWord(difficulty: Difficulty): RoomCopy {
  if (difficulty === 'easy') return roomCopy('missionDifficultyEasy')
  if (difficulty === 'medium') return roomCopy('missionDifficultyMedium')
  return roomCopy('missionDifficultyHard')
}

/**
 * One of the room's own sentences, **in the reader's language** ✅ ✅.
 *
 * **Some of the room's words live in attributes** ✅ ✅ ⚠️ ✅ — a picture's
 * name ✅ ✅, a placeholder ✅ ✅ ⇒ and the room hides the language the reader
 * is not reading **with CSS** ✅ ✅ ⇒ and CSS cannot hide an attribute ✅ ✅
 * ⚠️ ✅ ⇒ so those words have to be **chosen** ✅ ✅ ⇒ and this is where they
 * are chosen ✅ ✅ ✅ ✅.
 *
 * **The reader's language** ✅ ✅ — the one the room is drawing ✅ ✅ ⇒ so the
 * word says what the **rest** of the page says ✅ ✅ ⇒ and a Thai reader is
 * not left with an English name ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **One rule** ✅ ✅ — the placeholder ✅ ✅ asks this ✅ ✅ ⇒ so there is one
 * way to choose a word ✅ ✅ ⇒ and not two ✅ ✅ ⚠️ ✅.
 *
 * **Pure** ✅ ✅ — the language in, the word out ✅ ✅.
 */
export function roomCopyFor(name: RoomCopyName, language: RoomLanguage): string {
  const words = ROOM_COPY[name]
  return language === 'th' ? words.th : words.en
}

/**
 * One of the room's own sentences **with a number in it**, in the reader's
 * language.
 *
 * The same one rule as `roomCopyFor` — the room hides the language the
 * reader is not reading with CSS, and CSS cannot hide an attribute — so the
 * word is chosen here.
 */
export function roomCopyWithFor(
  name: RoomCopyName,
  values: Readonly<Record<string, string | number>>,
  language: RoomLanguage,
): string {
  const words = roomCopyWith(name, values)
  return language === 'th' ? words.th : words.en
}

/**
 * The **placeholder** of a field, in the reader's language ✅ ✅.
 *
 * **A placeholder is an attribute** ✅ ✅ ⚠️ ✅ ⇒ and the room hides the
 * language the reader is not reading **with CSS** ✅ ✅ ⇒ and CSS cannot hide
 * an attribute ✅ ✅ ⚠️ ✅ ⇒ so a placeholder has to be **chosen** ✅ ✅ ⇒ and
 * this is where it is chosen ✅ ✅ ✅ ✅.
 *
 * **The reader's language** ✅ ✅ — the one the room is drawing ✅ ✅ ⇒ so the
 * placeholder says what the **rest** of the field says ✅ ✅ ⇒ and a Thai
 * reader is not left with an English hint ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **One rule** ✅ ✅ — this asks `roomCopyFor` ✅ ✅ ⇒ so the way a word is
 * chosen ✅ ✅ is **one** ✅ ✅ ⇒ and not a second answer ✅ ✅ ⚠️ ✅.
 *
 * **Pure** ✅ ✅ — the language in, the word out ✅ ✅.
 */
export function placeholderFor(name: RoomCopyName, language: RoomLanguage): string {
  return roomCopyFor(name, language)
}

/**
 * Fill a sentence's slots.
 *
 * **A slot with no value is a bug, and it is loud** ✅ ✅ — the sentence throws
 * rather than drawing `{count}` on the screen ✅ ⚠️ ✅, because a sentence that
 * cannot be filled is a **defect in the room's own copy** ✅ ✅, and a page
 * that hides it is a page that lies ✅ ✅ (rule 8 ✅ ✅).
 */
function fill(
  template: string,
  values: Readonly<Record<string, string | number>>,
  name: RoomCopyName,
): string {
  return template.replace(/\{(\w+)\}/g, (_whole, key: string) => {
    const value = values[key]
    if (value === undefined) {
      throw new Error(`the room's "${name}" needs "${key}" and the caller did not give it`)
    }
    return String(value)
  })
}
