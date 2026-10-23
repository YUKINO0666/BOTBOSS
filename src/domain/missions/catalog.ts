import { MissionSchema, type Mission } from './mission'

/**
 * The M1 mission catalogue.
 *
 * Missions are validated at import time: a malformed entry crashes the build
 * rather than reaching a player mid-run. The demo defect ids named here are
 * checked against demo/defects.mjs by tests/unit/demo-defects.test.ts, so the
 * catalogue cannot quietly claim a defect that was removed or renamed.
 *
 * Bilingual per the PM: English headings, Thai explanations.
 */

/** @type {readonly Mission[]} */
export const MISSIONS: readonly Mission[] = MissionSchema.array().parse([
  {
    id: 'm1-price-check',
    titleEn: 'The Price is Right',
    titleTh: 'ราคาถูกต้องไหม',
    objectiveEn: 'Add two products to the cart and check whether the total you are shown is the total you would actually pay.',
    objectiveTh:
      'เพิ่มสินค้า 2 ชนิดลงตะกร้า แล้วตรวจสอบว่ายอดที่แสดงตรงกับยอดที่คุณต้องจ่ายจริงหรือไม่ ลองเทียบทีละบรรทัด: ยอดสินค้า ส่วนลด ค่าจัดส่ง และภาษี',
    targetType: 'demo',
    targetPath: '/cart',
    difficulty: 'easy',
    successCriteria: [
      'Subtotal equals the sum of the line totals shown in the cart table',
      'Total equals subtotal − discount + shipping + VAT',
      'The shipping row is not merely displayed but actually included in the total',
    ],
    defectIds: ['cart-total-omits-shipping'],
    hintTh: 'ลองเลือกสินค้าที่ทำให้ยอดรวมต่ำกว่า 2,000 บาท ค่าจัดส่งจะไม่ถูกยกเว้นแล้วสังเกตได้ชัดขึ้น',
  },
  {
    id: 'm1-guard-the-gate',
    titleEn: 'Guard the Gate',
    titleTh: 'ป้องกันประตูทางเข้า',
    objectiveEn: 'Sign up for an account with a deliberately malformed email address and see whether the form lets you through.',
    objectiveTh:
      'ลองสมัครสมาชิกด้วยอีเมล์ที่ผิดรูปแบบโดยตั้งใจ แล้วดูว่าแบบฟอร์มจะปล่อยให้คุณผ่านไหม ระบบควรปฏิเสธและบอกเหตุผลอย่างชัดเจน',
    targetType: 'demo',
    targetPath: '/signup',
    difficulty: 'easy',
    successCriteria: [
      'Signup rejects an address with no @ symbol',
      'Signup rejects an address with no dot in the domain',
      'Signup rejects an address with spaces',
      'A rejected signup explains which field was wrong',
    ],
    defectIds: ['signup-accepts-invalid-email'],
    hintTh: 'ลองใช้อีเมล์อย่าง "not-an-email" หรือ "a@b" แล้วดูว่าระบบตอบสนองอย่างไร',
  },
  {
    id: 'm1-invisible-inventory',
    titleEn: 'Invisible Inventory',
    titleTh: 'สต๊อกที่มองไม่เห็น',
    objectiveEn: 'Add a product, then search for it. Does the search index know the shop changed?',
    objectiveTh:
      'เพิ่มสินค้าชิ้นหนึ่งลงตะกร้า แล้วค้นหาชื่อสินค้านั้น ดูว่าดัชนีการค้นหารู้จักการเปลี่ยนแปลงของร้านหรือยัง ผลการค้นหาควรอัปเดตทันทีหลังเพิ่มสินค้า',
    targetType: 'demo',
    targetPath: '/',
    difficulty: 'medium',
    successCriteria: [
      'A product added during the session appears in search results immediately',
      'Re-running the same search after adding a product returns the new product',
      'The result count on the page matches the number of cards actually shown',
    ],
    defectIds: ['search-stale-after-add'],
    hintTh: 'ค้นหาด้วยคำค้นเดิมทั้งก่อนและหลังเพิ่มสินค้า แล้วเทียบจำนวนผลลัพธ์',
  },
])

export function findMission(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id)
}