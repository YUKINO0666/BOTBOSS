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
    th: `${GAME_WORDS.hunt.th}มี${GAME_WORDS.pool.th} 150 การกระทำ และห้า raid · ${GAME_WORDS.probe.th}ที่ราคามากกว่าที่เหลือถูกปฏิเสธ และคำปฏิเสธบอกว่าเหลือเท่าไร`,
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
 * A sentence of the room's own copy **with a number in it** ✅ ✅.
 *
 * **The number is the caller's** ✅ ✅ — the room's copy holds the words ✅ ✅
 * and the page holds the count ✅ ✅, so the two cannot disagree ✅ ✅.
 *
 * **Pure** ✅ ✅ — the words in, the sentence out ✅ ✅.
 */
export function roomCopyWith(
  name: RoomCopyName,
  values: Readonly<Record<string, string | number>>,
): RoomCopy {
  const words = ROOM_COPY[name]
  const fill = (text: string): string =>
    text.replace(/\{(\w+)\}/g, (whole, key: string) => {
      const value = values[key]
      return value === undefined ? whole : String(value)
    })
  return { en: fill(words.en), th: fill(words.th) }
}
