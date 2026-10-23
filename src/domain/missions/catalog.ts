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
      'Every figure in the order summary can be reproduced by hand from the cart contents',
      'The amount a customer is asked to pay is the amount the summary describes',
      'The store applies its own stated rules — thresholds, tax rates, promotions — to the figure they actually apply to',
      'Two customers with identical carts and identical codes are charged identically',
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
      'An account can only be reached with the credentials that were set for it',
      'Creating an account never alters an account that already exists',
      'The sign-up form gives no answer that depends on data it has no business knowing',
      'Ending a session ends it for anyone who might still be holding a copy of it',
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
      'Put something in the cart, then try to be charged for it exactly once. Find any path that produces an order you did not intend.',
    objectiveTh:
      'ใส่สินค้าลงตะกร้า แล้วพยายามให้ถูกเรียกเก็บเงินแค่ครั้งเดียว หาเส้นทางที่จะทำให้เกิดคำสั่งซ้ำโดยที่คุณไม่ได้ตั้งใจ',
    targetType: 'demo',
    targetPath: '/cart',
    difficulty: 'hard',
    successCriteria: [
      'One basket of goods produces one charge',
      'The store never asks a customer to pay for the same goods twice',
      'Every figure on screen reflects the state the store is actually in',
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
      'Buy the shop out of one product, then look for it again. Does everything that shows stock agree with how much stock is left?',
    objectiveTh:
      'ซื้อสินค้าหมดสต๊อกหนึ่งรายการ แล้วลองค้นหาสินค้านั้นอีกครั้ง ดูว่าทุกอย่างที่แสดงจำนวนสต๊อกตรงกับจำนวนสต๊อกที่เหลือจริงหรือไม่',
    targetType: 'demo',
    targetPath: '/',
    difficulty: 'medium',
    successCriteria: [
      'Everything the store says about an item is true at the moment it says it',
      'A customer cannot buy something the shop does not have',
      'Two customers looking at the same item see the same thing',
    ],
    defectIds: ['search-stale-after-add', 'oversell-ignores-stock'],
    hintTh: 'Khao Luang มีของเหลือน้อย เลองานลองกดเพิ่มลงตะกร้าจนเกินจำนวนที่มีจริง',
  },
  {
    id: 'm1-indistinguishable-buttons',
    titleEn: 'Indistinguishable Buttons',
    titleTh: 'ปุ่มที่แยกไม่ออก',
    objectiveEn:
      'Fill the cart with several different products, then try to remove one of them using only what the page shows you. Which item did you actually remove?',
    objectiveTh:
      'ใส่สินค้าหลายรายการลงตะกร้า แล้วลองลบออกเพียงรายการเดียว โดยใช้เฉพาะสิ่งที่หน้าเว็บแสดงให้เห็น คุณลบสินค้าตัวไหนจริง ๆ',
    targetType: 'demo',
    targetPath: '/cart',
    difficulty: 'hard',
    successCriteria: [
      'Every control the page offers can be told apart from every other',
      'A control acts on the thing its own label says it acts on',
      'Someone using only what is on screen can tell what their click just did',
    ],
    defectIds: ['remove-buttons-share-accessible-name'],
    hintTh: 'ลองอ่านข้อความบนปุ่มทุกปุ่มที่มี ไม่ใช่แค่ดูว่าปุ่มไหนถูกกด',
  },
])

export function findMission(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id)
}