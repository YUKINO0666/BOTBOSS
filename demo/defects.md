# Seeded defects in the demo store

<!-- GENERATED FILE — do not edit by hand. Run `npm run docs:defects`. -->

Every defect below is a deliberate bug in the site under test. They are the
product. The demo is built correct first and verified correct by
`tests/unit/demo-store.test.ts`; these are switched on one at a time, each with
a characterisation test in `tests/unit/demo-defects.test.ts` that asserts the
**wrong** behaviour, so that silently fixing one breaks the build.

**This file is not served to the arena and the runner never reads it.** It lives
in `demo/`, which is outside `src/`, and nothing in `src/` imports it.

**9 of 14 defects ship enabled:** `cart-total-omits-shipping`, `checkout-leaves-cart-intact`, `search-stale-after-add`, `oversell-ignores-stock`, `remove-buttons-share-accessible-name`, `signup-accepts-invalid-email`, `login-accepts-wrong-password`, `signup-enumerates-existing-email`, `session-survives-logout`. Everything else runs correct, so a mission whose environment is not deployed shows a store that behaves correctly rather than one that breaks in a designed way.

| | Count |
| --- | --- |
| Total | 14 |
| Easy | 3 |
| Medium | 7 |
| Hard | 4 |

## Security scope

Five defects touch authentication and session handling. They are only safe
while every one of these holds. Treat these as preconditions rather than
permissions — this document grants no authorisation to weaken anything:

- the demo binds `127.0.0.1` only;
- every account, password and address in the demo is invented;
- `POST /__test__/reset` (with the `X-Demo-Reset: 1` header) wipes all of it;
- the arena never sends the demo's credentials anywhere — it drives a browser
  against a loopback origin and nothing else.

If the demo is ever bound to a routable interface, disable those five first.

Nothing in this document authorises weakening anything. If any precondition
above stops holding, these five defects must be switched off.

## Index

| Id | Area | Difficulty | Enabled | Surfaced by |
| --- | --- | --- | --- | --- |
| `cart-total-omits-shipping` | pricing | easy | **yes** | `m1-price-check` |
| `vat-includes-shipping` | pricing | medium | no | `m1-price-check` |
| `free-shipping-uses-pre-discount-subtotal` | pricing | hard | no | `m1-price-check` |
| `quantity-zero-keeps-line` | cart | medium | no | `m1-double-charge` |
| `checkout-leaves-cart-intact` | checkout | hard | **yes** | `m1-double-charge` |
| `double-submit-creates-two-orders` | checkout | medium | no | `m1-double-charge` |
| `search-stale-after-add` | search | medium | **yes** | `m1-invisible-inventory` |
| `oversell-ignores-stock` | inventory | medium | **yes** | `m1-invisible-inventory` |
| `remove-buttons-share-accessible-name` | a11y | hard | **yes** | `m1-indistinguishable-buttons` |
| `signup-accepts-invalid-email` | auth | easy | **yes** | `m1-guard-the-gate` |
| `login-accepts-wrong-password` | auth | easy | **yes** | `m1-guard-the-gate` |
| `duplicate-email-overwrites-account` | auth | medium | no | `m1-guard-the-gate` |
| `signup-enumerates-existing-email` | auth | medium | **yes** | `m1-guard-the-gate` |
| `session-survives-logout` | auth | hard | **yes** | `m1-guard-the-gate` |

## pricing

### `cart-total-omits-shipping` — Cart total omits shipping

**ยอดรวมตะกร้าไม่รวมค่าจัดส่ง**

- **Difficulty:** easy
- **Mission:** `m1-price-check`
- **Expected:** The total equals subtotal, minus discount, plus shipping, plus VAT.
- **Actual:** The shipping line is displayed, but the total ignores it.
- **Reproduction:** Add one ฿420 item, open /cart, and compare the total against the four lines above it.

### `vat-includes-shipping` — VAT is charged on shipping as well as goods

**ภาษีมูลค่าเพิ่มคิดรวมค่าจัดส่ง**

- **Difficulty:** medium
- **Mission:** `m1-price-check`
- **Expected:** VAT is 7% of the goods total. Shipping is charged outside VAT.
- **Actual:** VAT is 7% of goods plus shipping, so the tax line is larger than it should be.
- **Reproduction:** Add one ฿420 item so shipping is charged, then check whether VAT equals 7% of ฿420 or of ฿470.

### `free-shipping-uses-pre-discount-subtotal` — Free shipping is decided before the discount is applied

**การส่งฟรีตัดสินใจก่อนหักส่วนลด**

- **Difficulty:** hard
- **Mission:** `m1-price-check`
- **Expected:** The free-shipping threshold is checked against the amount actually owed for goods.
- **Actual:** The threshold is tested against the pre-discount subtotal, so a discount that drops the goods total below the threshold still gets free shipping.
- **Reproduction:** Add Doi Tang Kolo 250g (฿420) and Akha 1000g (฿1750) — ฿2,170, over the ฿2,000 threshold. Apply WELCOME10, which takes the goods total to ฿1,953. Shipping should come back at ฿50 because the amount actually owed is now under the threshold; under this defect it stays at ฿0.

## cart

### `quantity-zero-keeps-line` — A quantity of zero keeps the line in the cart

**จำนวน 0 ยังค้างอยู่ในตะกร้า**

- **Difficulty:** medium
- **Mission:** `m1-double-charge`
- **Expected:** Setting a quantity to zero removes the line, or is rejected.
- **Actual:** The line survives at quantity zero, so the basket still carries a ฿50 shipping charge for goods that are worth nothing.
- **Reproduction:** Add one item, set its quantity to 0, and observe the line and the total.

## checkout

### `checkout-leaves-cart-intact` — The cart survives checkout

**ตะกร้ายังอยู่หลังชำระเงิน**

- **Difficulty:** hard
- **Mission:** `m1-double-charge`
- **Expected:** A placed order empties the cart, so it cannot be submitted twice by accident.
- **Actual:** The order is placed and the cart still holds the same items, ready to be charged again.
- **Reproduction:** Check out a full cart, then look at the cart again without re-adding anything.

### `double-submit-creates-two-orders` — Submitting checkout twice places two orders

**กดยืนยันสองครั้งได้สองคำสั่งซ้ำ**

- **Difficulty:** medium
- **Mission:** `m1-double-charge`
- **Expected:** A repeated submit is rejected or de-duplicated, so one basket yields one order.
- **Actual:** Each submit creates another order for the same basket.
- **Reproduction:** Post the checkout form twice with the same contents and count the orders.

## search

### `search-stale-after-add` — Search returns stale results after stock changes

**ผลการค้นหาค้างหลังมีสินค้าเพิ่ม**

- **Difficulty:** medium
- **Mission:** `m1-invisible-inventory`
- **Expected:** Search reflects the current catalogue on every request.
- **Actual:** Search results are cached and keep serving the previous result set.
- **Reproduction:** Search for a term, sell the last unit of a matching item out, then search for the same term again — the shop still serves the results it had before the sale.

## inventory

### `oversell-ignores-stock` — More can be ordered than is in stock

**สั่งได้มากกว่าที่มีในสต็อก**

- **Difficulty:** medium
- **Mission:** `m1-invisible-inventory`
- **Expected:** The cart refuses a quantity above the remaining stock.
- **Actual:** The cart accepts it, and stock is driven negative by the resulting order.
- **Reproduction:** Add Khao Luang repeatedly — it has 4 in stock — and keep going. The cart takes them all, and the order drives the stock below zero.

## a11y

### `remove-buttons-share-accessible-name` — Every Remove button has the same name

**ปุ่มลบทุกปุ่มใช้ชื่อเดียวกันหมด**

- **Difficulty:** hard
- **Mission:** `m1-indistinguishable-buttons`
- **Expected:** Each control is distinguishable — by visible text or an accessible name including the product.
- **Actual:** Every row offers a button labelled only "Remove", so acting by label hits the wrong row. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.
- **Reproduction:** Put three different products in the cart, then read the name each Remove button announces — DevTools → Elements → the button → Accessible name, or a screen reader.

## auth

### `signup-accepts-invalid-email` — Signup accepts an invalid email address

**สมัครสมาชิกด้วยอีเมล์ที่ไม่ถูกต้อง**

- **Difficulty:** easy
- **Mission:** `m1-guard-the-gate`
- **Expected:** Signup rejects an address that is not a valid email and says why.
- **Actual:** Signup succeeds and the account is created anyway.
- **Reproduction:** Submit the signup form with the email 'not-an-email'.

### `login-accepts-wrong-password` — Sign-in accepts the wrong password

**เข้าสู่ระบบด้วยรหัสผ่านผิดได้**

- **Difficulty:** easy
- **Mission:** `m1-guard-the-gate`
- **Expected:** A wrong password is refused and no session is issued.
- **Actual:** Any password is accepted for a known email address, and the user is signed in.
- **Reproduction:** Create an account, then sign in to it with a deliberately wrong password.

### `duplicate-email-overwrites-account` — Signing up again with a known email overwrites that account

**สมัครซ้ำด้วยอีเมล์เดิมเขียนทับบัญชีเดิม**

- **Difficulty:** medium
- **Mission:** `m1-guard-the-gate`
- **Expected:** Signup is refused for an address that already has an account, leaving it untouched.
- **Actual:** The existing account is replaced, and the original password no longer works.
- **Reproduction:** Sign up as one user, then sign up again with the same email and a different password, then sign in with each password.

### `signup-enumerates-existing-email` — Signup reveals whether an email is already registered

**หน้าสมัครบอกว่าอีเมล์นี้มีบัญชีแล้วหรือยัง**

- **Difficulty:** medium
- **Mission:** `m1-guard-the-gate`
- **Expected:** Signup gives the same answer whether or not the address is taken, so it cannot be used to enumerate accounts.
- **Actual:** A taken address produces a message that names the problem; an unused one produces a different message.
- **Reproduction:** Submit the signup form once with a fresh address and once with an address you already registered, and compare the two responses.

### `session-survives-logout` — A session still works after logging out

**session ยังใช้ได้หลังออกจากระบบ**

- **Difficulty:** hard
- **Mission:** `m1-guard-the-gate`
- **Expected:** Logging out ends the session on the server, so the old cookie value is worthless.
- **Actual:** Logging out clears the cookie in the browser but leaves the session valid server-side.
- **Reproduction:** Sign in, note the session cookie, log out, then send that cookie value in a request by hand.

