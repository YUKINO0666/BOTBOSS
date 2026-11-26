import { MissionSchema, type Mission } from './mission'

/**
 * The M1 mission catalogue.
 *
 * Missions are validated at import time: a malformed entry crashes the build
 * rather than reaching a player mid-run. Every `defectIds` entry here is
 * checked in both directions by tests/unit/demo-defects.test.ts — a catalogue
 * cannot claim a defect that was removed or renamed, and a defect cannot name a
 * mission that does not exist.
 *
 * **And a mission of another app** ✅ ✅ (M11-T2 ✅ ✅, M11-T4 ✅ ✅) is held to
 * **its own app's** registry ✅ ✅ — in `tests/unit/app-mission.test.ts` ✅ ✅
 * — because **the shop's registry does not hold its defects** ✅ ✅ ✅. The
 * two kinds are **told apart** ✅ ✅, because two layers that cannot be told
 * apart are one layer that cannot be proved ✅ ✅ ✅.
 *
 * Bilingual per the PM: English headings, Thai explanations.
 *
 * Difficulty is the mission's difficulty, not the defect's. A mission can be
 * easy even when the defect it hides is subtle, because how hard the agent has
 * to work depends on how much the objective narrows the search.
 *
 * ## What a success criterion may say
 *
 * PM decision, 2026-10-23: criteria are vague enough that the agent has to
 * search, and never name the defect.
 *
 * A criterion states **the property a correct store guarantees**, not **which
 * specific thing is broken**. "The amount charged equals the amount the summary
 * describes" is a property — the agent must find where it fails. "The shipping
 * row is not actually included in the total" is the answer.
 *
 * So: no criterion may point at a line item, name a control, describe a
 * specific input, or say what a defect does. Write the guarantee, not the hint.
 * `objectiveEn` says what to attempt; `successCriteria` says what must be true
 * afterwards; `defectIds` says which defects can pay out — and `defectIds` is
 * never rendered to the player.
 */

/** @type {readonly Mission[]} */
export const MISSIONS: readonly Mission[] = MissionSchema.array().parse([
  {
    id: 'm1-price-check',
    titleEn: 'The Price is Right',
    titleTh: 'ราคาถูกต้องไหม',
    objectiveEn:
      'Add two products to the cart and check whether the total you are shown is the total you would actually pay. Compare every line, not just the bottom one.',
    objectiveTh:
      'เพิ่มสินค้า 2 ชนิดลงตะกร้า แล้วตรวจสอบว่ายอดที่แสดงตรงกับยอดที่คุณต้องจ่ายจริงหรือไม่ ลองเทียบทีละบรรทัด: ยอดสินค้า ส่วนลด ค่าจัดส่ง และภาษี — อย่าเชื่อเฉพาะตัวเลขใหญ่สุด',
    targetType: 'demo',
    targetPath: '/cart',
    difficulty: 'easy',
    successCriteria: [
      { en: 'Every figure in the order summary can be reproduced by hand from the cart contents', th: 'ทุกตัวเลขในสรุปคำสั่งซื้อ ต้องคำนวณออกมาจากสินค้าในตะกร้าด้วยมือได้' },
      { en: 'The amount a customer is asked to pay is the amount the summary describes', th: 'ยอดที่ลูกค้าถูกเรียกเก็บ ต้องเท่ากับยอดที่สรุปบอก' },
      { en: 'The store applies its own stated rules — thresholds, tax rates, promotions — to the figure they actually apply to', th: 'ร้านต้องใช้กฎของตัวเอง — เกณฑ์ อัตราภาษี โปรโมชั่น — กับยอดที่มันใช้จริง' },
      { en: 'Two customers with identical carts and identical codes are charged identically', th: 'ลูกค้าสองคนที่ตะกร้าและโค้ดเหมือนกัน ต้องถูกเรียกเก็บเท่ากัน' },
    ],
    defectIds: [
      'cart-total-omits-shipping',
      'vat-includes-shipping',
      'free-shipping-uses-pre-discount-subtotal',
    ],
    hintTh: 'ลองเลือกสินค้าที่ทำให้ยอดรวมต่ำกว่า 2,000 บาท ค่าจัดส่งจะไม่ถูกยกเว้นแล้วสังเกตได้ชัดขึ้น',
  },
  {
    id: 'm1-guard-the-gate',
    titleEn: 'Guard the Gate',
    titleTh: 'ป้องกันประตูทางเข้า',
    objectiveEn:
      'The signup and sign-in forms are the front door. Try to get through them the way an attacker would, and report anything that lets you in when you should not have been.',
    objectiveTh:
      'แบบฟอร์มสมัครสมาชิกและเข้าสู่ระบบคือประตูหน้า ลองบุกรุกทางนี้ด้วยวิธีที่ผู้โจมตีจะใช้ แล้วรายงานสิ่งที่ทำให้คุณผ่านเข้าไปได้ทั้งที่ไม่ควรผ่าน',
    targetType: 'demo',
    targetPath: '/signup',
    difficulty: 'medium',
    successCriteria: [
      { en: 'An account can only be reached with the credentials that were set for it', th: 'บัญชีจะเข้าได้ก็ต่อเมื่อใช้ข้อมูลเข้าสู่ระบบที่ตั้งไว้กับมัน' },
      { en: 'Creating an account never alters an account that already exists', th: 'การสร้างบัญชีต้องไม่เปลี่ยนบัญชีที่มีอยู่แล้วเด็ดขาด' },
      { en: 'The sign-up form gives no answer that depends on data it has no business knowing', th: 'แบบฟอร์มสมัครสมาชิกต้องไม่ตอบอะไรที่ขึ้นอยู่กับข้อมูลที่มันไม่ควรรู้' },
      { en: 'Ending a session ends it for anyone who might still be holding a copy of it', th: 'การจบเซสชันต้องจบสำหรับทุกคน รวมถึงคนที่อาจยังถือสำเนาของมันอยู่' },
    ],
    defectIds: [
      'signup-accepts-invalid-email',
      'login-accepts-wrong-password',
      'duplicate-email-overwrites-account',
      'signup-enumerates-existing-email',
      'session-survives-logout',
    ],
    hintTh: 'ลองใช้อีเมล์อย่าง "not-an-email" หรือ "a@b" แล้วดูว่าระบบตอบสนองอย่างไร แล้วลองสมัครซ้ำด้วยอีเมล์เดิม',
  },
  {
    id: 'm1-double-charge',
    titleEn: 'Double Charge',
    titleTh: 'ถูกเรียกเก็บสองครั้ง',
    objectiveEn:
      'Put something in the cart and take it through to an order. One basket should mean one order and one charge — so look at the shop again afterwards, and try the ways a real customer changes their mind or confirms twice. Report every path that produces an order or a charge you did not intend.',
    objectiveTh:
      'ใส่สินค้าลงตะกร้า แล้วไปจนถึงขั้นตอนการสั่งซื้อ ตะกร้าหนึ่งชุดควรได้หนึ่งคำสั่งซื้อและถูกเรียกเก็บครั้งเดียว — ลองกลับไปดูร้านอีกครั้งหลังสั่งซื้อ และลองทำมันแบบที่ลูกค้าจริงทำ: เปลี่ยนใจ หรือกดยืนยันสองครั้ง แล้วรายงานทุกเส้นทางที่ทำให้เกิดคำสั่งซื้อหรือการเรียกเก็บเงินที่คุณไม่ได้ตั้งใจ',
    targetType: 'demo',
    targetPath: '/cart',
    difficulty: 'hard',
    successCriteria: [
      { en: 'One basket of goods produces one charge', th: 'ตะกร้าสินค้าหนึ่งชุด ต้องถูกเรียกเก็บหนึ่งครั้ง' },
      { en: 'The store never asks a customer to pay for the same goods twice', th: 'ร้านต้องไม่เคยให้ลูกค้าจ่ายค่าสินค้าชุดเดิมซ้ำ' },
      { en: 'Every figure on screen reflects the state the store is actually in', th: 'ทุกตัวเลขบนหน้าจอ ต้องตรงกับสถานะจริงของร้าน' },
    ],
    defectIds: [
      'quantity-zero-keeps-line',
      'checkout-leaves-cart-intact',
      'double-submit-creates-two-orders',
    ],
    hintTh: 'ลองกดยืนยันคำสั่งซ้ำสองครั้งติดกัน แล้วดูว่ามีกี่คำสั่งซ้ำในรายการ',
  },
  {
    id: 'm1-invisible-inventory',
    titleEn: 'Invisible Inventory',
    titleTh: 'สต๊อกที่มองไม่เห็น',
    objectiveEn:
      'Search the shop for a product it says it has only a few of, and put more of it in your cart than that. Buy what is in your cart, then search for that product again. Does the shop still offer something it has run out of — and does the stock it quotes match what is really there?',
    objectiveTh:
      'ค้นหาสินค้าที่ร้านบอกว่ามีของเหลือน้อย แล้วใส่ลงตะกร้าให้มากกว่าจำนวนที่ร้านบอก จากนั้นชำระเงินสินค้าในตะกร้า แล้วค้นหาสินค้านั้นอีกครั้ง ดูว่าร้านยังเสนอของที่หมดสต๊อกไปแล้วหรือไม่ และตัวเลขสต๊อกที่ร้านบอกตรงกับความจริงหรือไม่',
    targetType: 'demo',
    targetPath: '/',
    difficulty: 'medium',
    successCriteria: [
      { en: 'Everything the store says about an item is true at the moment it says it', th: 'ทุกอย่างที่ร้านบอกเกี่ยวกับสินค้าชิ้นหนึ่ง ต้องจริงในเวลาที่มันพูด' },
      { en: 'A customer cannot buy something the shop does not have', th: 'ลูกค้าจะซื้อสินค้าที่ร้านไม่มีขายไม่ได้' },
      { en: 'A product the shop has run out of is not offered for sale', th: 'สินค้าที่ร้านของหมดแล้ว ต้องไม่ถูกเสนอให้ขาย' },
    ],
    defectIds: ['search-stale-after-add', 'oversell-ignores-stock'],
    hintTh:
      'Khao Luang มีของเหลือน้อย เลองานลองกดเพิ่มลงตะกร้าจนเกินจำนวนที่มีจริง — แล้วลองค้นหาสินค้าเดิมอีกครั้งหลังชำระเงิน ดูว่าร้านยังเสนอของที่หมดไปแล้วหรือไม่',
  },
  {
    id: 'm1-indistinguishable-buttons',
    titleEn: 'Indistinguishable Buttons',
    titleTh: 'ปุ่มที่แยกไม่ออก',
    objectiveEn:
      'Put three different products in the cart, then work with the Remove controls by the name each one announces — the name a screen reader reads out, rather than the words painted on the button. Ask for one specific product to be removed that way, then look at the cart again. Is the product you named the one that went?',
    objectiveTh:
      'ใส่สินค้า 3 รายการที่ต่างกันลงตะกร้า แล้วลองกดปุ่มลบโดยอิงจาก "ชื่อ" ที่ปุ่มประกาศ (accessible name — ชื่อที่ screen reader อ่านออกมา) ไม่ใช่คำที่เขียนกำกับไว้บนปุ่ม จากนั้นขอให้ลบสินค้าเฉพาะตัวหนึ่งด้วยวิธีนั้น แล้วกลับมาดูตะกร้าอีกครั้ง สินค้าที่คุณเอียกชื่อเป็นตัวที่หายไปจริงหรือ',
    targetType: 'demo',
    targetPath: '/cart',
    difficulty: 'hard',
    successCriteria: [
      { en: 'Every control the page offers can be told apart from every other by the name it announces', th: 'ปุ่มทุกปุ่มที่หน้านี้มี ต้องแยะออกจากกันได้ด้วยชื่อที่มันประกาศตัวเอง' },
      { en: 'A control acts on the thing its own name says it acts on', th: 'ปุ่มต้องทำกับสิ่งที่ชื่อของมันเองบอกว่ามันทำ' },
      { en: 'A customer who acts on a control by name cannot act on a different control by mistake', th: 'ลูกค้าที่กดปุ่มตามชื่อ ต้องไม่กดผิดปุ่มไปได้' },
    ],
    defectIds: ['remove-buttons-share-accessible-name'],
    hintTh:
      'ลองอ่านชื่อที่ปุ่มประกาศ (accessible name) ไม่ใช่ข้อความที่มองเห็นบนปุ่ม — เปิด DevTools (F12) แล้วดูช่อง Accessible name ใน Computed Properties ของปุ่ม หรือเปิด screen reader แล้วอ่านชื่อปุ่มทีละอัน',
  },
  {
    // **The first mission of another app** (M11-T2) — the task board ✅ ✅.
    //
    // **No new seeded defect** ✅ ✅ — the fault ✅ ✅
    // (`sprint-total-counts-finished-work` ✅ ✅) is one the board's registry
    // already holds ✅ ✅, proved ✅ ✅ (on → the check fails ✅ ✅, off → it
    // passes ✅ ✅), and it has the board's **own walk** ✅ ✅.
    //
    // **The mission's own words** ✅ ✅ — the objective says what to **attempt**
    // ✅ ✅ and the criterion says what must be **true** ✅ ✅, and neither
    // names the fault ✅ ✅ (the catalogue's rule ✅ ✅).
    id: 'm1-board-sprint-total',
    titleEn: "The Sprint's Total",
    titleTh: 'ยอดรวมของสปรินต์',
    objectiveEn:
      'Open the sprint on the task board and compare the total it prints with the story points of the tasks it lists above it.',
    objectiveTh:
      'เปิดสปรินต์บนบอร์ดงาน แล้วเทียบยอดรวมที่มันพิมพ์กับแต้มของงานทุกงานที่มันแสดงไว้ข้างบน',
    targetType: 'demo',
    targetPath: '/board',
    difficulty: 'medium',
    successCriteria: [
      { en: "The sprint's total equals the sum of the story points of the tasks it lists", th: "ยอดรวมของสปรินต์ ต้องเท่ากับผลรวมของแต้มเรื่องของงานที่มันแสดง" },
      { en: 'Every number the board shows is true of the board’s own cards', th: 'ทุกตัวเลขที่บอร์ดแสดง ต้องจริงเกี่ยวกับการ์ดของบอร์ดเอง' },
    ],
    defectIds: ['sprint-total-counts-finished-work'],
    app: 'task-board',
    hintTh:
      'ลองเทียบยอดรวมที่สปรินต์พิมพ์กับผลรวมของแต้มในงานที่สปรินต์แสดง — แล้วดูว่างานที่ยังไม่เสร็จถูกนับหรือไม่',
  },
  {
    // **A mission of the booking desk** (M11-T4) ✅ ✅ — the **second** app
    // with a mission of its own ✅ ✅ ✅.
    //
    // **No new seeded defect** ✅ ✅ — the fault ✅ ✅
    // (`schedule-total-skips-the-last-booking` ✅ ✅) is one the desk's
    // registry already holds ✅ ✅, proved ✅ ✅ (on → the check fails ✅ ✅, off
    // → it passes ✅ ✅), and it has the desk's **own walk** ✅ ✅.
    //
    // **The mission's own words** ✅ ✅ — the objective says what to **attempt**
    // ✅ ✅ and the criterion says what must be **true** ✅ ✅, and neither
    // names the fault ✅ ✅ (the catalogue's rule ✅ ✅).
    id: 'm1-desk-day-total',
    titleEn: "The Desk's Total",
    titleTh: 'ยอดรวมของวัน',
    objectiveEn:
      'Open the day on the booking desk and compare the total it prints with the prices of the bookings it lists above it.',
    objectiveTh:
      'เปิดวันที่บนโต๊ะรับจอง แล้วเทียบยอดรวมที่มันพิมพ์กับราคาของการจองทุกรายการที่วันนั้นแสดงไว้ข้างบน',
    targetType: 'demo',
    targetPath: '/schedule',
    difficulty: 'medium',
    successCriteria: [
      { en: "The day's total equals the sum of the prices of the bookings it lists", th: "ยอดรวมของวันนั้น ต้องเท่ากับผลรวมของราคาการจองที่แสดง" },
      { en: 'Every number the desk shows is true of the desk’s own bookings', th: 'ทุกตัวเลขที่เดสก์แสดง ต้องจริงเกี่ยวกับการจองของเดสก์เอง' },
    ],
    defectIds: ['schedule-total-skips-the-last-booking'],
    app: 'booking',
    hintTh:
      'ลองเทียบยอดรวมของวันที่ตารางพิมพ์กับผลรวมของราคาทุกการจองที่วันนั้นแสดงไว้ข้างบน — แล้วดูว่ารายการสุดท้ายถูกนับหรือไม่',
  },
  {
    // **A mission of the helpdesk** (M11-T4) ✅ ✅ — the **third** app with a
    // mission of its own ✅ ✅ ✅.
    //
    // **No new seeded defect** ✅ ✅ — the fault ✅ ✅
    // (`queue-count-misses-the-last-group` ✅ ✅) is one the helpdesk's
    // registry already holds ✅ ✅, proved ✅ ✅ (on → the check fails ✅ ✅, off
    // → it passes ✅ ✅), and it has the helpdesk's **own walk** ✅ ✅.
    id: 'm1-helpdesk-queue-total',
    titleEn: "The Queue's Count",
    titleTh: 'จำนวนของคิว',
    objectiveEn:
      'Open the queue on the helpdesk and compare the total count it prints with the counts of the groups it lists above it.',
    objectiveTh:
      'เปิดคิวบนระบบช่วยเหลือ แล้วเทียบยอดรวมจำนวนที่มันพิมพ์กับจำนวนในทุกกลุ่มที่คิวแสดงไว้ข้างบน',
    targetType: 'demo',
    targetPath: '/queue',
    difficulty: 'medium',
    successCriteria: [
      { en: 'The queue’s total count equals the sum of the counts of the groups it lists', th: 'จำนวนรวมของคิว ต้องเท่ากับผลรวมของจำนวนในแต่ละกลุ่มที่มันแสดง' },
      { en: 'Every number the helpdesk shows is true of the helpdesk’s own tickets', th: 'ทุกตัวเลขที่ฝ่ายช่วยเหลือแสดง ต้องจริงเกี่ยวกับตั๋วของตัวเอง' },
    ],
    defectIds: ['queue-count-misses-the-last-group'],
    app: 'helpdesk',
    hintTh:
      'ลองเทียบยอดรวมจำนวนที่คิวพิมพ์กับผลรวมของจำนวนในทุกกลุ่มที่คิวแสดงไว้ข้างบน — แล้วดูว่ากลุ่มสุดท้ายถูกนับหรือไม่',
  },
  {
    // **A mission of the program** (M11-T4) ✅ ✅ — the **fourth** app with a
    // mission of its own ✅ ✅ ✅.
    //
    // **No new seeded defect** ✅ ✅ — the fault ✅ ✅
    // (`statement-total-misses-the-last-line` ✅ ✅) is one the program's
    // registry already holds ✅ ✅, proved ✅ ✅ (on → the check fails ✅ ✅, off
    // → it passes ✅ ✅), and it has the program's **own walk** ✅ ✅.
    //
    // **And the program's walk is the game's first write-walk** ✅ ✅ — it
    // types a command and presses **Run** ✅ ✅ — so this mission is also the
    // first mission whose plan **may change the target's state** ✅ ✅ ⚠️ ✅,
    // and the gate says so before anything runs ✅ ✅ ✅.
    id: 'm1-program-statement-total',
    titleEn: "The Statement's Sum",
    titleTh: 'ผลรวมของรายการ',
    objectiveEn:
      'Ask the program for a statement and compare the total it prints with the amounts of the entries it printed above it.',
    objectiveTh:
      'สั่งโปรแกรมให้แสดงรายการ แล้วเทียบยอดรวมที่มันพิมพ์กับยอดของทุกบรรทัดที่มันพิมพ์ไว้ข้างบน',
    targetType: 'demo',
    targetPath: '/terminal',
    difficulty: 'medium',
    successCriteria: [
      { en: 'The total of a statement equals the sum of the amounts of the entries printed above it', th: 'ยอดรวมของบัญชี ต้องเท่ากับผลรวมของจำนวนเงินในรายการที่พิมพ์ไว้ข้างบน' },
      { en: 'Every number the program prints is true of the program’s own entries', th: 'ทุกตัวเลขที่โปรแกรมพิมพ์ ต้องจริงเกี่ยวกับรายการของโปรแกรมเอง' },
    ],
    defectIds: ['statement-total-misses-the-last-line'],
    app: 'ledger',
    hintTh:
      'ลองสั่งให้โปรแกรมแสดงรายการ แล้วเทียบยอดรวมที่มันพิมพ์กับผลรวมของทุกบรรทัดที่มันพิมพ์ไว้ข้างบน — แล้วดูว่าบรรทัดสุดท้ายถูกนับหรือไม่',
  },
])

export function findMission(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id)
}

/**
 * Missions whose environment is deployed — their defects are switched on.
 *
 * ## Why this is a list and not a flag on each mission
 *
 * A mission can exist in the catalogue before the demo store is configured to
 * break in the way it is designed to break. That is the normal state of affairs
 * while building: the mission is written, the defect is written, and the two are
 * wired together last.
 *
 * The danger is a player opening a mission whose defects are all disabled. The
 * store then behaves correctly, the player finds nothing, and the honest-looking
 * conclusion is "this mission has no defects". That is a false negative caused by
 * our deployment state, and it is indistinguishable from the real thing — which is
 * exactly why the arena has to say so on screen rather than quietly leaving the
 * player to guess.
 *
 * ## Why a live mission ships fewer defects than it names
 *
 * Measured, not assumed: `cart-total-omits-shipping` drops the shipping from the
 * total, but `vat-includes-shipping` recomputes the total correctly a moment
 * later in the same seam. Enable both and the first defect repairs itself and
 * becomes unobservable — a mission shipping a bug nobody can see fails the
 * Milestone 1 gate by construction.
 *
 * So each live mission ships only the defects that stay visible with the others
 * on, and the others are enabled one at a time with a measurement that they are
 * still visible. `m1-guard-the-gate` is the second live mission, and it ships
 * four of its five auth defects: `duplicate-email-overwrites-account` sits on
 * the same branch as `signup-enumerates-existing-email` and returns before it,
 * so with both on the enumeration defect never gets to speak.
 *
 * `m1-double-charge` is the third, and it ships one of its three cart and
 * checkout defects: `checkout-leaves-cart-intact`. Its partner
 * `double-submit-creates-two-orders` masks it — the checkout branch guards an
 * *empty* basket, and this defect keeps the basket, so that guard never fires
 * and a second submit produces a second copy of the basket rather than an
 * order for nothing. The evidence that tells the two defects apart disappears
 * when both are on, which is the third masking pair and the same shape as the
 * other two: one defect standing in front of another.
 *
 * The third defect of that mission, `quantity-zero-keeps-line`, is reachable
 * over HTTP but not through the browser: the cart page's quantity input
 * carries `min="1"`, so the browser will not submit a zero. A defect a player
 * cannot reach is not a defect a mission can be about (D-023 rule 3), so it
 * stays off until the objective and the page can both reach it.
 *
 * `m1-indistinguishable-buttons` is the fourth, and it ships its one defect in
 * full: `remove-buttons-share-accessible-name`. It was measured against the
 * other shipped defects rather than assumed to be independent, and the
 * measurement is in `tests/unit/demo-defects.test.ts` — the symptom is still
 * there with all the others on. It has to be, and it is, for a structural
 * reason: the defect removes the accessible name from the Remove controls on
 * the cart page, while the other shipped defects change totals, the checkout
 * branch and the auth forms. They touch different lines of the same page.
 *
 * The mission's objective was rewritten before it was deployed. It used to ask
 * the player to remove a product "using only what the page shows you", which
 * cannot work: the words painted on the button are "Remove" whether the
 * defect is on or off, so a player reading the screen would see the same thing
 * in a correct store and a broken one. The objective now asks for the *name
 * each control announces* — the name a screen reader reads out and the name an
 * agent acts on — because that is the thing the defect actually takes away.
 *
 * `m1-invisible-inventory` is the fifth, and it ships two of its defects:
 * `search-stale-after-add` and `oversell-ignores-stock`. They were measured
 * against the other shipped defects rather than assumed to be independent, and
 * they do not mask each other — they touch different parts of the shop, one the
 * result set of a search and the other the stock check on the way into the
 * cart. The measurement is in `docs/PROGRESS.md`.
 *
 * Its objective was rewritten for the same reason the fourth mission's was, and
 * for one more. It used to ask the player to "buy the shop out of one product,
 * then look for it again", which points at the stale search but not at the
 * oversell, so half the mission was unreachable from its own instructions. And
 * the store's search cache held a *single* result, so the defect only survived
 * a repeat of the same search: the nav's "Shop" link, the login redirect and
 * the empty home page all replaced it. A player taking the ordinary route home
 * saw a correct shop. The cache now holds a result per query — which is what
 * the defect's own description claims ("search results are cached and keep
 * serving the previous result set") — and the probe follows the player's route
 * rather than the shortest one. See D-026.
 *
 * ## One store, several missions
 *
 * The demo store is a single process with a single registry, so every live
 * mission shares one instance of the shop. Its state — cart, accounts, orders —
 * persists across missions until it is reset, and `POST /__test__/reset`
 * clears it. The arena reaches that hook through `POST /api/demo/reset`, and
 * the Web World header carries a "Reset demo store" button so a player can
 * start a mission from a clean shop without leaving the arena.
 *
 * A player moving from one live mission to another should reset the store in
 * between: a basket left over ฿2,000 makes the missing ฿50 invisible, which
 * is the exact failure D-022 exists to prevent.
 */
export const LIVE_MISSION_IDS = [
  'm1-price-check',
  'm1-guard-the-gate',
  'm1-double-charge',
  'm1-indistinguishable-buttons',
  'm1-invisible-inventory',
] as const

export type LiveMissionId = (typeof LIVE_MISSION_IDS)[number]

/**
 * The missions of **another app** that are deployed (M11-T2).
 *
 * **A separate list** ✅ ✅, and the reason is honest ✅ ✅: a **shop**
 * mission's fault is **switched on in the store's registry** ✅ ✅ — it is on
 * for everybody ✅ ✅, and the reset hook puts it back ✅ ✅. An **app**
 * mission's fault is **armed by the arena** ✅ ✅, in **the world the run
 * stands in** ✅ ✅ (D-079 ✅ ✅) — so the store's registry is not the place it
 * lives ✅ ✅, and a list that held both would be a list whose meaning
 * depended on which kind of mission it was ✅ ⚠️ ✅.
 */
export const LIVE_APP_MISSION_IDS = [
  'm1-board-sprint-total',
  'm1-desk-day-total',
  'm1-helpdesk-queue-total',
  'm1-program-statement-total',
] as const

export type LiveAppMissionId = (typeof LIVE_APP_MISSION_IDS)[number]

/** Is this mission's environment deployed? */
export function isLiveMission(id: string): boolean {
  return (
    (LIVE_MISSION_IDS as readonly string[]).includes(id) ||
    (LIVE_APP_MISSION_IDS as readonly string[]).includes(id)
  )
}

/**
 * Defect ids belonging to the **shop's** live missions — the set
 * `demo/defects.mjs` is expected to have switched on. Cross-checked against
 * the registry by a test so the two cannot drift in either direction.
 *
 * **The shop's** ✅ ✅, and only the shop's ✅ ✅. A mission of **another
 * app** ✅ ✅ (M11-T2 ✅ ✅, M11-T4 ✅ ✅) names a defect of **that app's** ✅
 * ✅ registry ✅ ✅ — which is a **different file** ✅ ✅ — and that defect is
 * **armed by the arena** ✅ ✅ in the world the run stands in ✅ ✅, not
 * switched on here ✅ ✅ ✅. So a list that held both would be a list whose
 * meaning depended on which kind of mission it was ✅ ⚠️ ✅ — and the shop's
 * registry would be held to ids it does not have ✅ ⚠️ ✅ ✅.
 */
export function liveDefectIds(): string[] {
  return MISSIONS.filter((m) => (LIVE_MISSION_IDS as readonly string[]).includes(m.id)).flatMap(
    (m) => m.defectIds,
  )
}