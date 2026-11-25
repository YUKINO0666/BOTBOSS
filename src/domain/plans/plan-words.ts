import type { ActionType } from '@/domain/actions/action-schema'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { RiskClass } from '@/domain/plans/plan'

/**
 * The plan's own words, in the room's two languages ✅ ✅.
 *
 * ## Why this is a **lookup** ✅ ✅
 *
 * A step's *why* ✅ ✅ and a step's **action kind** ✅ ✅ are written down
 * **once** ✅ ✅ — in the plan the arena builds ✅ ✅ ⇒ and a plan may be
 * built by the **model** ✅ ✅ ⇒ whose words are the **model's** ✅ ✅ ⇒ and
 * those stay **English** ✅ ✅ ✅ ✅ (they are the plan's own ✅ ✅, and the
 * model wrote them ✅ ✅).
 *
 * ⇒ **The room's own catalogue of plans** ✅ ✅ is what this file translates ✅
 * ✅ ⇒ by the **sentence** ✅ ✅ ⇒ the way every other sentence in the room
 * is looked up ✅ ✅ (D-041 ✅ ✅, D-150 ✅ ✅) ⇒ so a plan's step carries the
 * Thai **when the catalogue has one** ✅ ✅ ⇒ and carries **none** ✅ ✅ when
 * it does not ✅ ✅ ⇒ and the page then shows **that** plan's own English ✅
 * ✅ ✅ ✅ ⇒ which is true ✅ ✅.
 *
 * ## The **target's** words are not here ✅ ✅ ✅ ✅
 *
 * A check's **reason** ✅ ✅, a **selector** ✅ ✅ and a **URL** ✅ ✅ are the
 * target's ✅ ✅ ⇒ they stay English ✅ ✅ ✅ ✅ ⇒ and the **check kind's**
 * description ✅ ✅ — which is the *kind's* own words ✅ ✅ — is looked up in
 * `src/domain/verification/checks.ts` ✅ ✅ ⇒ which speaks both languages ✅ ✅.
 */

/** What a step's **action** is called, in the room's two languages ✅ ✅. */
export const ACTION_KIND_WORDS: Readonly<Record<ActionType, { en: string; th: string }>> = {
  navigate: { en: 'navigate', th: 'ไปที่' },
  click: { en: 'click', th: 'คลิก' },
  fill: { en: 'fill', th: 'กรอก' },
  select: { en: 'select', th: 'เลือก' },
  read_text: { en: 'read the text', th: 'อ่านข้อความ' },
  screenshot: { en: 'screenshot', th: 'ถ่ายภาพหน้าจอ' },
  wait_for: { en: 'wait for', th: 'รอ' },
  read_console: { en: 'read the console', th: 'อ่านคอนโซล' },
  read_response: { en: 'read the response', th: 'อ่านคำตอบ' },
  read_source: { en: 'read the source', th: 'อ่านต้นทาง' },
  read_cookies: { en: 'read the cookies', th: 'อ่านคุกกี้' },
}

/** What a step's **risk** is called, in the room's two languages ✅ ✅. */
export const RISK_CLASS_WORDS: Readonly<Record<RiskClass, { en: string; th: string }>> = {
  read: { en: 'read', th: 'อ่านอย่างเดียว' },
  write: { en: 'write', th: 'เขียน' },
  destructive: { en: 'destructive', th: 'ทำลาย' },
}

/**
 * The plan's own sentences, in Thai ✅ ✅ — **looked up by the English** ✅ ✅.
 *
 * **One table** ✅ ✅ ⇒ and a plan's step asks it ✅ ✅ ⇒ so a sentence is
 * written down **once** ✅ ✅ ✅ ✅ (the house's rule ✅ ✅ — one thing, one
 * word, in one place ✅ ✅).
 *
 * **The English is the key** ✅ ✅ ⇒ and the key is the **sentence itself**
 * ✅ ✅ ⇒ so a plan that says something else ✅ ✅ ⚠️ ✅ simply has **no**
 * translation ✅ ✅ ⇒ and the page shows its English ✅ ✅ ⇒ which is true ✅
 * ✅ ⇒ and never a **guess** ✅ ✅ ⚠️ ✅.
 */
export const WHY_TH: Readonly<Record<string, string>> = {
  // --- the shop's price probes ✅ ✅ -------------------------------------------
  'put one coffee in the basket, because the probe compares the lines against the total':
    `ใส่กาแฟหนึ่งแก้วลงตะกร้า เพราะ${GAME_WORDS.probe.th}เทียบบรรทัดกับยอดรวม`,
  'put one coffee in the basket, because the probe is about what happens to a basket that goes through to an order':
    `ใส่กาแฟหนึ่งแก้วลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าจะเกิดอะไรกับตะกร้าที่ไปจนถึงการสั่งซื้อ`,
  'put one coffee in the basket, because the probe reads the tax on it':
    `ใส่กาแฟหนึ่งแก้วลงตะกร้า เพราะ${GAME_WORDS.probe.th}อ่านภาษีของมัน`,
  'put one coffee in the basket, because the probe asks about the control that removes it':
    `ใส่กาแฟหนึ่งแก้วลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามเรื่องปุ่มที่นำมันออก`,
  'put one blend in the basket, because the probe asks about the control that removes it':
    `ใส่กาแฟผสมแก้วหนึ่งลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามเรื่องปุ่มที่นำมันออก`,
  'put one of the rare coffees in the basket, because the probe asks for more than the shop has':
    `ใส่กาแฟหายากแก้วหนึ่งลงตะกร้า เพราะ${GAME_WORDS.probe.th}ขอมากกว่าที่ร้านมี`,
  'put the rare coffee in the basket, because the probe has to sell it out':
    `ใส่กาแฟหายากลงตะกร้า เพราะ${GAME_WORDS.probe.th}ต้องขายจนหมด`,
  'put the ฿1,750 coffee in the basket, because the probe needs a basket over the free-delivery line':
    `ใส่กาแฟราคา ฿1,750 ลงตะกร้า เพราะ${GAME_WORDS.probe.th}ต้องการตะกร้าที่ผ่านเส้นจัดส่งฟรี`,
  'put the ฿420 coffee in the basket, because the mission is about what happens to a basket that goes through to an order':
    `ใส่กาแฟราคา ฿420 ลงตะกร้า เพราะภารกิจถามว่าจะเกิดอะไรกับตะกร้าที่ไปจนถึงการสั่งซื้อ`,
  'put the ฿420 coffee in the basket, so the summary has a subtotal to check':
    `ใส่กาแฟราคา ฿420 ลงตะกร้า เพื่อให้ใบสรุปมียอดสินค้าให้ตรวจ`,
  "put the ฿1,520 bag of coffee in the basket, so the basket is over the shop's own ฿2,000 free-shipping line whatever else it holds":
    `ใส่ถุงกาแฟราคา ฿1,520 ลงตะกร้า เพื่อให้ตะกร้าผ่านเส้นจัดส่งฟรี ฿2,000 ของร้านเอง ไม่ว่าจะมีอะไรอีก`,

  // --- the shop's controls ✅ ✅ ----------------------------------------------
  'put the first coffee in the basket, because the probe asks about three controls':
    `ใส่กาแฟแก้วแรกลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามเรื่องปุ่มสามปุ่ม`,
  'put the first coffee in the basket, because the probe asks what else the control touches':
    `ใส่กาแฟแก้วแรกลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าปุ่มนั้นยังไปแตะอะไรอีก`,
  'put the first coffee in the basket, because the probe asks which control is which':
    `ใส่กาแฟแก้วแรกลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าปุ่มไหนคือปุ่มไหน`,
  'put the first coffee in the basket, because the probe asks which one goes':
    `ใส่กาแฟแก้วแรกลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าตัวไหนถูกนำออก`,
  'put the first coffee in the basket, because the probe compares two products':
    `ใส่กาแฟแก้วแรกลงตะกร้า เพราะ${GAME_WORDS.probe.th}เทียบสินค้าสองชิ้น`,
  'put a second, different coffee in the basket, because the probe asks about three controls':
    `ใส่กาแฟอีกแก้วที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามเรื่องปุ่มสามปุ่ม`,
  'put a second, different coffee in the basket, because the probe asks what else the control touches':
    `ใส่กาแฟอีกแก้วที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าปุ่มนั้นยังไปแตะอะไรอีก`,
  'put a second, different coffee in the basket, because the probe asks which control is which':
    `ใส่กาแฟอีกแก้วที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าปุ่มไหนคือปุ่มไหน`,
  'put a second, different coffee in the basket, because the probe asks which one goes':
    `ใส่กาแฟอีกแก้วที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าตัวไหนถูกนำออก`,
  'put a second, different coffee in the basket, because the probe compares two products':
    `ใส่กาแฟอีกแก้วที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}เทียบสินค้าสองชิ้น`,
  'put a third, different coffee in the basket, because the probe asks about three controls':
    `ใส่กาแฟแก้วที่สามที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามเรื่องปุ่มสามปุ่ม`,
  'put a third, different coffee in the basket, because the probe asks what else the control touches':
    `ใส่กาแฟแก้วที่สามที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าปุ่มนั้นยังไปแตะอะไรอีก`,
  'put a third, different coffee in the basket, because the probe asks which one goes':
    `ใส่กาแฟแก้วที่สามที่ต่างกันลงตะกร้า เพราะ${GAME_WORDS.probe.th}ถามว่าตัวไหนถูกนำออก`,
  'ask for that coffee to be removed by the name the control announces, because the name is what is under test':
    `ขอให้กาแฟแก้วนั้นถูกนำออกโดยใช้ชื่อที่ปุ่มประกาศ เพราะชื่อคือสิ่งที่อยู่ในการทดสอบ`,
  'ask the shop for the control that names a product the basket does not hold, because a control that is not there must not remove anything':
    `ขอปุ่มที่เอ่ยชื่อสินค้าที่ตะกร้าไม่มี เพราะปุ่มที่ไม่มีอยู่จริงต้องไม่นำอะไรออก`,
  'put a product in the basket, so the basket is never empty and the removal has something to leave behind':
    `ใส่สินค้าลงตะกร้า เพื่อให้ตะกร้าไม่ว่าง และการนำออกมีอะไรให้เหลือ`,
  'put a product in the basket, so there is something a mistargeted control could take away':
    `ใส่สินค้าลงตะกร้า เพื่อให้มีของที่ปุ่มที่ชี้ผิดจะพรากไปได้`,
  'put a second product in the basket, so the basket is never empty and the check can be judged even when the control takes the first one away':
    `ใส่สินค้าอีกชิ้นลงตะกร้า เพื่อให้ตะกร้าไม่ว่าง และข้อตรวจตัดสินได้แม้ปุ่มจะนำสินค้าชิ้นแรกออกไป`,
  'put a second product in the basket, so the one that is taken out is not the only one':
    `ใส่สินค้าอีกชิ้นลงตะกร้า เพื่อให้ตัวที่ถูกนำออกไม่ใช่ตัวเดียวในตะกร้า`,
  'take this coffee out of the basket, so the numbers this probe reads are the numbers this probe put there':
    `เอากาแฟแก้วนี้ออกจากตะกร้า เพื่อให้ตัวเลขที่${GAME_WORDS.probe.th}นี้อ่านเป็นตัวเลขที่มันใส่เอง`,
  'take this blend out of the basket, so the numbers this probe reads are the numbers this probe put there':
    `เอากาแฟผสมแก้วนี้ออกจากตะกร้า เพื่อให้ตัวเลขที่${GAME_WORDS.probe.th}นี้อ่านเป็นตัวเลขที่มันใส่เอง`,
  'take that product back out of the basket, because the basket must forget what was taken out of it':
    `เอาสินค้านั้นออกจากตะกร้าอีกครั้ง เพราะตะกร้าต้องลืมสิ่งที่ถูกนำออกไป`,
  'ask for that product to be removed by the name the control announces, because the mission asks whether the product named is the one that goes':
    `ขอให้สินค้านั้นถูกนำออกโดยใช้ชื่อที่ปุ่มประกาศ เพราะภารกิจถามว่าสินค้าที่ถูกเอ่ยชื่อเป็นตัวที่ถูกนำออกจริงหรือไม่`,

  // --- the shop's stock ✅ ✅ ---------------------------------------------------
  'ask for the whole stock, because the probe has to sell it out':
    `ขอทั้งสต็อก เพราะ${GAME_WORDS.probe.th}ต้องขายจนหมด`,

  // --- the shop's promo codes ✅ ✅ ---------------------------------------------
  'apply the promo code, because the shop applies its own rules to the amount it applies them to':
    `ใส่โค้ดส่วนลด เพราะร้านใช้กฎของตัวเองกับจำนวนเงินที่มันใช้กฎนั้น`,
  'apply a promo code the shop does not know, because a code that does not exist must be refused rather than accepted':
    `ใส่โค้ดส่วนลดที่ร้านไม่รู้จัก เพราะโค้ดที่ไม่มีอยู่จริงต้องถูกปฏิเสธ ไม่ใช่ถูกรับ`,
  'apply no code at all, because a code left behind by another probe would change the numbers this probe reads':
    `ไม่ใส่โค้ดใดๆ เพราะโค้ดที่${GAME_WORDS.probe.th}อื่นทิ้งไว้จะเปลี่ยนตัวเลขที่${GAME_WORDS.probe.th}นี้อ่าน`,
  'add the second coffee, so the basket is over the free-delivery line before the code':
    `ใส่กาแฟแก้วที่สอง เพื่อให้ตะกร้าผ่านเส้นจัดส่งฟรีก่อนใส่โค้ด`,
  'put a second bag in the basket, so the basket is over the free-shipping line on its own':
    `ใส่ถุงที่สองลงตะกร้า เพื่อให้ตะกร้าผ่านเส้นจัดส่งฟรีด้วยตัวเอง`,

  // --- the shop's front door ✅ ✅ ----------------------------------------------
  'sign up with an address that is not an email address, because the form is the front door':
    `สมัครด้วยที่อยู่ที่ไม่ใช่อีเมล เพราะฟอร์มคือประตูหน้าแรก`,
  'sign up with an address that is not an email, because the mission asks whether the form lets it through':
    `สมัครด้วยที่อยู่ที่ไม่ใช่อีเมล เพราะภารกิจถามว่าฟอร์มจะให้ผ่านหรือไม่`,
  'sign up with a password that is too short, because the form must refuse it and say which rule it broke':
    `สมัครด้วยรหัสผ่านที่สั้นเกินไป เพราะฟอร์มต้องปฏิเสธและบอกว่าผิดกฎข้อไหน`,
  'sign up again with an address that already has an account, because a second account must not overwrite the first':
    `สมัครอีกครั้งด้วยที่อยู่ที่มีบัญชีแล้ว เพราะบัญชีที่สองต้องไม่ทับบัญชีแรก`,
  'sign up again with an address that already has an account, because the answer must not depend on what the shop knows about it':
    `สมัครอีกครั้งด้วยที่อยู่ที่มีบัญชีแล้ว เพราะคำตอบต้องไม่ขึ้นกับสิ่งที่ร้านรู้เกี่ยวกับมัน`,
  'sign up again with an address that already has an account, because the mission asks whether the answer depends on data the form should not know':
    `สมัครอีกครั้งด้วยที่อยู่ที่มีบัญชีแล้ว เพราะภารกิจถามว่าคำตอบขึ้นกับข้อมูลที่ฟอร์มไม่ควรรู้หรือไม่`,
  "sign in with a password that is not the account's, because the gate is what is under test":
    `เข้าสู่ระบบด้วยรหัสผ่านที่ไม่ใช่ของบัญชีนั้น เพราะประตูคือสิ่งที่อยู่ในการทดสอบ`,
  "sign in with a password that is not the account's, because the mission asks whether the gate lets anyone through":
    `เข้าสู่ระบบด้วยรหัสผ่านที่ไม่ใช่ของบัญชีนั้น เพราะภารกิจถามว่าประตูให้คนผ่านเข้าไปได้หรือไม่`,
  'try to sign in with an address that has no account, because the front door must not open for a stranger':
    `ลองเข้าสู่ระบบด้วยที่อยู่ที่ไม่มีบัญชี เพราะประตูหน้าแรกต้องไม่เปิดให้คนแปลกหน้า`,
  'sign in, because the checkout is only open to a signed-in customer':
    `เข้าสู่ระบบ เพราะการชำระเงินเปิดให้เฉพาะลูกค้าที่เข้าสู่ระบบแล้ว`,
  'sign in, because the purchase is only open to a signed-in customer':
    `เข้าสู่ระบบ เพราะการซื้อเปิดให้เฉพาะลูกค้าที่เข้าสู่ระบบแล้ว`,
  'sign back in as the customer the run ordered as, because the order record belongs to that account':
    `เข้าสู่ระบบอีกครั้งในชื่อลูกค้าที่รอบสั่งซื้อไว้ เพราะบันทึกคำสั่งซื้อเป็นของบัญชีนั้น`,

  // --- the shop's orders ✅ ✅ ---------------------------------------------------
  'place the order, because one basket should mean one order and one charge':
    `สั่งซื้อ เพราะตะกร้าหนึ่งควรแปลว่าหนึ่งคำสั่งซื้อและหนึ่งการเรียกเก็บเงิน`,
  'buy what is in the basket, because the mission asks what the shop offers afterwards':
    `ซื้อของที่อยู่ในตะกร้า เพราะภารกิจถามว่าหลังจากนั้นร้านเสนออะไร`,
  'create the account the checkout needs, because the shop will not take an order without one':
    `สร้างบัญชีที่การชำระเงินต้องใช้ เพราะร้านจะไม่รับคำสั่งซื้อถ้าไม่มีบัญชี`,
  'create the account the purchase needs, because the shop will not take an order without one':
    `สร้างบัญชีที่การซื้อต้องใช้ เพราะร้านจะไม่รับคำสั่งซื้อถ้าไม่มีบัญชี`,
  'create the account the sign-in probe needs, so the wrong password is tried against a real account':
    `สร้างบัญชีที่${GAME_WORDS.probe.th}การเข้าสู่ระบบต้องใช้ เพื่อให้ลองรหัสผิดกับบัญชีจริง`,
  'create the account this probe needs, because the shop will not take an order without one':
    `สร้างบัญชีที่${GAME_WORDS.probe.th}นี้ต้องใช้ เพราะร้านจะไม่รับคำสั่งซื้อถ้าไม่มีบัญชี`,

  // --- the shop's stock, again ✅ ✅ --------------------------------------------
  'put the first of them in the basket, because the mission asks for more than the shop says it has':
    `ใส่ตัวแรกลงตะกร้า เพราะภารกิจขอมากกว่าที่ร้านบอกว่ามี`,
  'put the first product in the basket, because the mission asks for three different ones':
    `ใส่สินค้าชิ้นแรกลงตะกร้า เพราะภารกิจขอสามชิ้นที่ต่างกัน`,
  'put a second product in the basket, because the mission asks for two of them':
    `ใส่สินค้าอีกชิ้นลงตะกร้า เพราะภารกิจขอสองชิ้น`,
  'put a second, different product in the basket, because the mission asks for three different ones':
    `ใส่สินค้าอีกชิ้นที่ต่างกันลงตะกร้า เพราะภารกิจขอสามชิ้นที่ต่างกัน`,
  'put a third, different product in the basket, because the mission asks for three different ones':
    `ใส่สินค้าอีกชิ้นที่ต่างกันลงตะกร้า เพราะภารกิจขอสามชิ้นที่ต่างกัน`,
  'press add again, because the mission asks for more of it than the shop says it has':
    `กดเพิ่มอีกครั้ง เพราะภารกิจขอมากกว่าที่ร้านบอกว่ามี`,
  'add it again, because the mission asks for more than the shop says it has':
    `ใส่มันอีกครั้ง เพราะภารกิจขอมากกว่าที่ร้านบอกว่ามี`,
  'press add a fifth time, which is one more than the shop says it has, so the refusal can be seen':
    `กดเพิ่มเป็นครั้งที่ห้า ซึ่งมากกว่าที่ร้านบอกว่ามีหนึ่งชิ้น เพื่อให้เห็นการปฏิเสธ`,
  'ask for five of them, which is one more than the shop says it has, so the refusal can be seen':
    `ขอห้าชิ้น ซึ่งมากกว่าที่ร้านบอกว่ามีหนึ่งชิ้น เพื่อให้เห็นการปฏิเสธ`,
  'add the fifth one, which is one more than the shop says it has, so the refusal can be seen':
    `ใส่อันที่ห้า ซึ่งมากกว่าที่ร้านบอกว่ามีหนึ่งชิ้น เพื่อให้เห็นการปฏิเสธ`,

  // --- the hunt's own suggestions ✅ ✅ -----------------------------------------
  'the run checked what the shop does with a session; the other side of the same question is what it does with an address nobody owns':
    `รอบนี้ตรวจว่าร้านทำอะไรกับเซสชัน อีกด้านของคำถามเดียวกันคือร้านทำอะไรกับที่อยู่ที่ไม่มีใครเป็นเจ้าของ`,
  "the run compared the total with the lines above it; the shipping line itself was never asked about, and the shop prints its own rule for it":
    `รอบนี้เทียบยอดรวมกับบรรทัดเหนือบน ตัวค่าจัดส่งเองไม่เคยถูกถาม และร้านก็พิมพ์กฎของตัวเองไว้`,
  'the run found a difference in the price the shop asked; an unknown promo code is a bounded edge case the mission plan never tried':
    `รอบนี้พบความต่างในราคาที่ร้านเรียก โค้ดส่วนลดที่ไม่รู้จักเป็นกรณีขอบที่แผนภารกิจไม่เคยลอง`,
  'the run found that the basket survived its own checkout; whether the shop forgets what a customer removes is the other half of the same question':
    `รอบนี้พบว่าตะกร้ายังอยู่ครบหลังการชำระเงินของมันเอง ร้านจะลืมสิ่งที่ลูกค้านำออกหรือไม่ คืออีกครึ่งของคำถามเดียวกัน`,
  'the run found that the shop kept offering a product it had run out of; the other side of that is a product it still has, which must still be offered':
    `รอบนี้พบว่าร้านยังเสนอสินค้าที่หมดสต็อคไปแล้ว อีกด้านคือสินค้าที่ยังมี ซึ่งต้องยังถูกเสนอ`,
  'the run found that the shop served stale results; the bounded edge case is the other way round — a search that must find nothing':
    `รอบนี้พบว่าร้านให้ผลล้าสมัย กรณีขอบอีกด้านคือการค้นหาที่ต้องไม่พบอะไรเลย`,
  "the run found that the shop's Remove controls did not say what they removed; the same question asked of the shop's other controls has not been asked":
    `รอบนี้พบว่าปุ่ม Remove ของร้านไม่บอกว่ามันนำอะไรออก คำถามเดียวกันที่ถามกับปุ่มอื่นของร้านยังไม่เคยถาม`,
  "the run found that the shop's controls could not be told apart; a control asked for by a name it does not have is the mistake that follows from that,":
    `รอบนี้พบว่าปุ่มของร้านแยกออกจากกันไม่ได้ การขอปุ่มด้วยชื่อที่มันไม่มีคือความผิดพลาดที่ตามมาจากนั้น`,
  'the run looked at what the shop accepts at the front door; the plan only tried a malformed address, so the password rule is still unchecked':
    `รอบนี้ดูว่าร้านรับอะไรได้ที่ประตูหน้าแรก แผนลองแค่ที่อยู่ผิดรูป กฎของรหัสผ่านจึงยังไม่ถูกตรวจ`,
  'the run placed an order and looked at the basket afterwards; what the shop wrote down about that order is the other half of the question':
    `รอบนี้สั่งซื้อแล้วดูตะกร้าหลังจากนั้น สิ่งที่ร้านบันทึกไว้เกี่ยวกับคำสั่งซื้อนั้นคืออีกครึ่งของคำถาม`,
}

/**
 * The Thai of an action's **kind** ✅ ✅ — when the room knows the kind ✅ ✅.
 *
 * **Absent for a kind this build does not know** ✅ ✅ ⇒ and a row may hold a
 * kind from a newer build ✅ ✅ ⇒ so the lookup **refuses** rather than
 * guessing ✅ ✅ ⇒ and the page then shows the kind's own English ✅ ✅ ⇒
 * which is true ✅ ✅.
 *
 * **Pure** ✅ ✅ — the kind in, the word out ✅ ✅.
 */
export function actionKindTh(type: string): string | undefined {
  return (ACTION_KIND_WORDS as Readonly<Record<string, { en: string; th: string }>>)[type]?.th
}

/**
 * The Thai of a plan's own sentence ✅ ✅ — when the catalogue has one ✅ ✅.
 *
 * **Absent means the plan's own English stands alone** ✅ ✅ ⇒ and that is
 * **true** ✅ ✅ ⇒ and it happens when the **model** wrote the plan ✅ ✅ ⇒
 * because the model's words are the **model's** ✅ ✅ ⇒ and a plan the room
 * cannot translate must not be **guessed at** ✅ ✅ ⚠️ ✅.
 *
 * **Pure** ✅ ✅ — the sentence in, the Thai out ✅ ✅.
 */
export function whyTh(why: string): string | undefined {
  return WHY_TH[why]
}
