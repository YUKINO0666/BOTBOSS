# The room — a user flow

*Observed on a real deployment on 2026-11-25, walked in a real Chromium — every
word below is what the pages said, not what the source was supposed to say.*

This is the **room** (ห้อง) — a game where you command an AI testing squad. You
pick an investigation, the squad opens a **real browser** against a controlled
demo store, collects **evidence** (the actions it took, the screenshots, the
console), and writes a bug report you can defend.

**Nothing runs until you read the plan and approve it with your name.**

**ชนะเมื่อไหร่** ✅ ✅ — การล่าชนะเมื่อ**โล่ทั้ง 5 ตัวแตก** ✅ ✅ (ทุก raid มีโล่ของตัวเอง ✅ ✅
และโล่จะแตกก็ต่อเมื่อ**มีข้อค้นพบที่ยืนยันได้** ✅ ✅) ⇒ รายงานจะขึ้นแผง "The win / ชัยชนะ" ✅ ✅
ส่วน**กอง 150 action** คือขีดจำกัดของการล่าทั้งรอบ ✅ ✅ — ใช้ไปหมดก็เล่นต่อไม่ได้ ✅ ✅
แต่**ไม่ต้องใช้ครบ** ✅ ✅ (ผมชนะโดยเหลือ 75 จาก 150 ✅ ✅) ✅ ✅ ✅ ✅

The player is "ผู้ตรวจสอบ" (the tester) — you give the orders, you read the
evidence, and you decide what is really a bug.

---

## The doors — pick one

| ประตู | ที่อยู่ | มันคืออะไร |
|---|---|---|
| **Missions / ภารกิจ** | `/miss ions` | "Mission Selection" — "Choose an investigation. Each mission runs against the controlled demo store and names the evidence you need to collect." 9 ใบ มีระดับ easy/medium/hard |
| **The hunt / การล่าคืน** | `/campaign` | "the hunt" — "The hunt is under way — 1 / 5 shields are broken, 141 / 150 actions are left in the pool, and 1 finding is filed." เกมไล่ล่า 5 ด่าน กอง action 150 ตัว ตลาดเบาะให้เลือกเอง |
| **The level / ด่าน** | `/level` | "THE ROGUELIKE" / "The level's door" — "Every playthrough rolls a new level. The app you choose is armed for it, the plan is written down, and you read the plan before anything runs." สุ่มด่านใหม่ทุกครั้ง จาก 5 แอป |
| **Your inventory / ของที่คุณมี** | `/inventory` | "Your inventory" — "What your runs have earned you. One of them may be carried into the next level" ของที่รันของคุณหาได้ |
| **Sign in / เข้าสู่ระบบ** | `/signin` | "THE ROOM" / "Sign in" — "You are on this machine, so the arena already knows you as its local operator. Sign in anyway to keep your runs under your own name." |
| **Your own question / คำถามของคุณเอง** | `/objective` | "YOUR OWN QUESTION" / "Ask your own question" — "Write what you want checked, in your own words." **ลิงก์เดียวในเว็บที่พาไปที่นี่** (แถบบนสุดไม่มี) |

---

## Door 1 — Missions (`/missions`)

1. **Open** `http://127.0.0.1:3120/missions` → "STEP 1 OF 3", หัว "Mission Selection", ข้อความ "Choose an investigation. Each mission runs against the controlled demo store and names the evidence you need to collect."
2. **อ่าน** ลิงก์สามบรรทัดใต้ย่อหน้าแนะนำ: "Or play the hunt — five raids, one pool of 150 actions →" · "Or open the level's door — a new level every time →" · "Or ask your own question — in your own words →"
3. **ค้นหา** ในช่อง "Search missions…" หรือกดตัวกรอง ALL / EASY / MEDIUM / HARD — บรรทัดนับเปลี่ยนจาก "9 missions available" เป็นบรรทัดอย่าง "1 of 9 missions match" (ตัวเลขแรกคือจำนวนที่ตรงกับตัวกรอง); ถ้าไม่เจอ ขึ้น "No mission matches that filter" พร้อมลิงก์ "Clear filters"
4. **Click** ใบภารกิจที่ต้องการ — เช่น "The Price is Right" (ราคาถูกต้องไหม) → หน้า "STEP 2 OF 3" ของภารกิจนั้น
5. **อ่าน** การ์ดบนสุด: "Prepare the run — the squad has up to 30 actions." และ **Success criteria** ของภารกิจ
6. **Click** "Prepare the run" — *ดู "ข้อความเตือน" ด้านล่าง* เพราะมีปุ่มนี้ **สองปุ่ม** และมีแค่ปุ่มในแถบ "Your command" ที่ยิงจริง
7. **อ่าน** แผนที่ปรากฏ: "The plan for m1-price-check · scripted · http://127.0.0.1:3101", คำเตือนว่าแผนเปลี่ยนเป้าหมายหรือไม่ ("This plan may change the target: 2 steps write, 9 read."), ขั้นตอน 0–10 ทีละข้อ (มีเหตุผลของแต่ละขั้น), และหัว "What it expects to find" → "0. the total equals the sum of the lines above it (rule)"
8. **Type** ชื่อของคุณในช่อง "Confirmed by" (ติดค่า "the tester" ไว้ก่อน — **ควรพิมพ์ทับ**)
9. **Click** "Confirm this plan and run it" → หน้าเปลี่ยนเป็น "The run is over — read what it found." พร้อมตัวนับ action ที่ใช้ไป
10. **อ่าน** สรุป: "1 of 1 checks failed: the total equals the sum of the lines above it"
11. **Click** "Read the report for this run" → `/runs/<runId>` = "STEP 3 OF 3"
12. **อ่าน** ในรายงาน: หัวเรื่องที่เป็นข้อความจริงของเป้าหมาย, แถบ "confirmed_failure" + "the run found a confirmed failure: the target contradicts itself", Severity / Confidence / Verification status / Classification, "What was expected" vs "What actually happened", "The steps, in the order they happened", "How to reproduce it"
13. **ดาวน์โหลด** ผ่าน "Export as Markdown" / "Export as JSON" (ได้ `run-<id>-report.md` / `.json`)

**ภารกิจของแอปอื่น** ทำงานเหมือนกัน แต่หน้าจะบอกว่า "The project under test — This mission is played on the Task board, not on the shop." เช่น
"The Sprint's Total" (บอร์ดงาน) · "The Desk's Total" (ระบบจอง) · "The Queue's Count" (ฝ่ายช่วยเหลือ) ·
"The Statement's Sum" (โปรแกรม)

![หน้าภารกิจ](screenshots/userflow/03-mission-price-check.png)

---

## Door 2 — The hunt (`/campaign`)

1. **Open** `/campaign` → บรรทัดสถานะ "The hunt is under way — 1 / 5 shields are broken, 141 / 150 actions are left in the pool, and 1 finding is filed."
2. **อ่าน** แผง "Your command" — "Your command — every option either does a real thing or says why it cannot." คำสั่ง: "Investigate this element" · "Try an edge case" · "Inspect the previous action" · "Verify the suspected bug" · "Skip this probe" · "End the raid and generate the report" (ข้อที่ใช้ไม่ได้จะเขียนเหตุผลกำกับ — เช่น "No run has finished yet, so there is no previous action to look at.")
3. **อ่าน** "The pool" → "141 left of 150 · 9 spent · 0 claimed"
4. **อ่าน** "The boss" → "1 / 5 shields broken" แล้วไล่ทีละด่าน: "Broken — 1 finding" · "Up next — the hunt is on this raid" · "Not yet reached"
5. **อ่าน** "The market" → "The market of detectives — every probe has a real price, a real risk and a real reason." ตารางหัวคอลั่น "The probe / What it costs / What it may change / Buy"
6. **Click** "Buy" ในแถวที่เลือก → การ์ดบนสุดเปลี่ยนเป็น "A plan is on the table — read it and approve it before anything runs." พร้อมปุ่ม "Read the plan and approve it" — **แผนยังไม่รัน**
7. **อ่าน** แผน: ต้นทางและราคา ("6 actions · 126 left after"), คำเตือน "This probe may change the shop: 1 write, 5 read.", ขั้นตอน 0–5 (ขั้นที่พิมพ์ข้อความเขียนว่า "the text this step types is not shown here, and is never written down"), และ "What it expects to find" → "0. the element was on the page" + "still a suspicion — it has to be proved"
8. **Type** ชื่อ แล้ว **Click** "Buy it and run it" (หมายเหตุ: **ปุ่มนี้ต่างจากภารกิจ** ซึ่งเป็น "Confirm this plan and run it")
9. **รอ** → ระหว่างรัน การ์ดเขียน "The run is going — the browser is working." พร้อมปุ่ม "Watch the run" และแผงสแกวดเขียน "Running against the demo store…" พร้อมขั้นตอนที่กำลังรัน
10. **ดูผล** → เกราะของ raid ที่เพิ่งเล่นเปลี่ยนเป็น "Broken — 1 finding", ตลาดขยับไป raid ถัดไป, "The waves" ได้บรรทัดใหม่, กอง action ลดลง
11. **อ่าน** ส่วน "Cards" → "Every failed check is a card. Prove one again from a clean shop and the arena will say whether it happened again. A suspicion that reproduced may then be confirmed by the person who approved the proof." แต่ละใบมีคำบอกความแรง ("the target contradicts itself" vs "still a suspicion — it has to be proved"), บรรทัดสถานะ ("stands as: verified · raised by the tester · proof approved by the tester") และปุ่ม "Prove this again" · "Pin to my board"
    *สิ่งที่วัดได้:* การ์ดที่ยืนยันแล้วจะเขียนกำกับว่า "this finding is already confirmed — the run’s own evidence settled it" — คือไม่ต้องพิสูจน์ซ้ำ ✅
12. **Click** "Prove it again" **ในส่วน Cards** → รันซ้ำจากร้านสะอาด (กอง action ลดลง เช่น 100 → 91) แล้วดูผลของทั้งสองรอบบนการ์ดเดิม — *หมายเหตุ: ผมวัดได้ว่าการ์ดเดิมหลังพิสูจน์ซ้ำ **ยังเขียนคำเดิม** ยังไม่เห็นแผงเปรียบเทียบสองคำตัดสินบนหน้าจอนี้*
13. **Click** "End the raid and generate the report" → ไป `/campaigns/<id>` = "THE CAMPAIGN REPORT" (หัว "The hunt report — 5 of 5 shields broken")
    *ถ้าโล่แตกครบทั้ง 5 ตัว* ✅ ✅ รายงานจะมี**แผงชัยชนะ** ✅ ✅ ขึ้นต้นรายงาน: หัว "The win" (ไทย "ชัยชนะ") ✅ ✅ และประโยคว่า **"Every shield is broken. The hunt is won."** ✅ ✅ (ไทย *"ทุกโล่ถูกทะลุแล้ว การล่าคืนชนะแล้ว"*) ✅ ✅
    *และหัวหน้าจอการล่าจะเปลี่ยนเป็น* ✅ ✅ **"The hunt is won — 5 / 5 shields are broken, and 8 findings are filed."** ✅ ✅
    *หมายเหตุ:* แผงชัยชนะอยู่**ในหน้ารายงาน** ✅ ✅ ไม่ใช่ในหน้าการล่า ✅ ✅ (ผมเดินเสร็จแล้วเห็นว่าหน้าการล่าไม่มีแผงนี้ ✅ ✅)
14. **อ่าน** รายงาน: "Shields broken 3 / 5" · "Actions left 100 / 150" · "Findings 4" · "Reports filed 4" · บรรทัด "… of 150 actions were never spent" · ตาราง "The shields" · "The waves" · หัว "What the waves earned" แล้วใต้มันว่า "No wave of this hunt earned an item." · หัว "The findings"
15. **ดาวน์โหลด** "Export as Markdown" / "Export as JSON"

![รายงานการล่า](screenshots/userflow/hunt-endraid.png)

![การล่าที่ชนะแล้ว](screenshots/userflow/hunt-won-report.png)

---

## Door 3 — The level (`/level`)

1. **Open** `/level` → "THE ROGUELIKE" / "The level's door"
2. **Click** แอปใต้ "What are we testing?" — "Coffee shopร้านกาแฟ" · "Task boardบอร์ดงาน" · "Booking deskระบบจอง" · "Helpdeskฝ่ายช่วยเหลือ" · "Programโปรแกรม" (หน้าเว็บเขียนสองภาษาติดกันโดยไม่มีช่องว่าง) → ปุ่มล่างเปลี่ยนเป็น "Draw a \<ชื่อแอป\> level"
3. **(ทางเลือก)** เลือกของที่ถือใต้ "What do you carry?" — "Carry nothing" · "the compass" · "the second attempt" · "the purse" · "the accountant's eye" · "the source lens" (**เฉพาะของที่คุณมี**)
4. **Click** "Draw a coffee shop level" (ชื่อแอปที่เลือกจะอยู่ในปุ่ม) → ระหว่างสุ่มปุ่มเปลี่ยนเป็น "Drawing the level…"
5. **อ่าน** หน้าสาธารณะของบอส: บรรทัดรหัส (วัดได้สองครั้ง: "BOSS-10 · auth · easy" และ "BOSS-02 · pricing · medium"), ชื่อ ("The Open Gate" / "The Collector") และคำสัญญาของแอป — **ตระกูนของบอสไม่ปรากฏบนหน้าจอ** (และรหัส/ชื่อ**เปลี่ยนทุกครั้งที่สุ่ม**)
6. **อ่าน** แผน: "The plan for level:5a6e0328-7a85-40c0-bc18-a2a926d196b7 · scripted · http://127.0.0.1:3101" (uuid เปลี่ยนทุกครั้ง) แล้วจึงเป็น "This plan may change the target: 1 step write, 5 read." (หรือ "This plan only looks; it changes nothing." ถ้าเป็นด่านที่อ่านอย่างเดียว) พร้อมขั้นตอน และเช็คที่คาดหวัง (บรรทัด "element_present" แล้วใต้มันว่า "the element was on the page")
7. **(ถ้าถือของ)** อ่านกล่องของ: หัว "The run carries the compass." แล้วใต้มัน "It gives one failed action may be tried again." และ "It lets one blocked path be opened again, and only a path the level already declared."
8. **Type** ชื่อ → **Click** "Confirm this plan and play the level"
9. **รอ** → จบที่ "The run finished: verifying" พร้อมบรรทัดสรุป ("1 of 1 checks failed: …"), การจัดประเภท และสองทางออก: "See the report" · "Draw another level"
   *สิ่งที่วัดได้:* ข้อความท้ายหน้าเป็น **"The run finished: verifying"** — คำว่า "verifying" คือ**สถานะจบในคำของผลิตภัณฑ์เอง** (ไม่ใช่ "verifying" ที่กำลังทำงาน) และการจัดประเภทของด่านคือ **`suspected_defect`** ("the target disagrees with something the test wrote down") ต่างจากภารกิจที่เป็น `confirmed_failure`
10. **Click** "See the report" → `/runs/<runId>` พร้อมบล็อก "The level this run played" (บรรทัด Seed, รหัสบอส เช่น "BOSS-02 · pricing · medium", ชื่อบอส "The Collector")
11. **ดูแอปในมุมของห้องเอง** — `/shop/` (หัว "Shop" และบรรทัดไทย "หน้าร้าน" อยู่คนละบรรทัด, "6 products") · `/shop/cart` ("Subtotal — ยอดรวมสินค้า", "Total — ยอดชำระ") · `/shop/board` (หัว "Task Board" / บรรทัดไทย "บอร์ดงาน") · `/shop/sprint` ("Total points 10", "Capacity 4", "Over capacity: 10 points against a capacity of 4") · `/shop/terminal` ("Ledger Terminal", "Command", "Run")

![หน้าด่าน](screenshots/userflow/level-level.png)

---

## Door 4 — Your inventory (`/inventory`)

1. **Open** `/inventory` → "Your inventory" / "What your runs have earned you."
2. **อ่าน** หัว "What you hold" — รายการของที่คุณมี
3. **อ่าน** ของแต่ละชิ้นในสามหัวข้อ: "When it fires" · "What it gives" · "What it does not do" และบรรทัด "Earned" บอกว่าได้มาจากรันไหน
4. **อ่าน** หมายเหตุท้าย: "An item is earned by a run that filed a finding. It changes how the plan's own actions are paid for — and nothing else, so the permitted set of actions does not widen."
5. **Click** "← Back to the level's door" เพื่อเอาของชิ้นหนึ่งไปถือในด่านถัดไป

![ของที่คุณมี](screenshots/userflow/objective2-inventory.png)

---

## Door 5 — Sign in (`/signin`)

1. **Open** `/signin` → "THE ROOM" / "Sign in" และ "You are on this machine, so the arena already knows you as its local operator. Sign in anyway to keep your runs under your own name."
2. **Type** ใน "Your name" (ไทยพิมพ์กำกับ "ชื่อที่คุณจะใช้ในห้อง") และ "Your password" ("รหัสผ่าน") — ข้อความกำกับ "At least 8 characters. It is stored as a hash, never as itself."
3. **Click** "Create an account" (ครั้งแรก) → ระบบพาไปหน้าแรก `/` พร้อมคุกกี้ `bba_session` · หรือ **Click** "Sign in" ถ้ามีบัญชีแล้ว
4. **รหัสผิด** → หน้ายังอยู่ที่ `/signin` และขึ้น "that name or that password is not right" (บอกเหมือนกันทั้งชื่อไม่มีและรหัสผิด)
5. **อ่าน** หมายเหตุใต้ฟอร์ม: "If you have forgotten the password for your own account here, there is no way to recover it: this machine keeps no copy of it and has no reset link. You can still use the arena as its local operator."

![ประตู](screenshots/userflow/01-signin.png)

---

## Door 6 — Your own question (`/objective`)

1. **กลับไป** `/missions` แล้ว **Click** ลิงก์บรรทัดที่สาม: "Or ask your own question — in your own words →"
2. **อ่าน** "YOUR OWN QUESTION" / "Ask your own question" และ "Write what you want checked, in your own words. The planner writes the plan for it, you approve the plan, and then a real browser runs it against the demo store."
3. **Type** คำถามของคุณในช่องใต้ป้าย "What do you want checked?" (placeholder คือ "the discount code is not applied to my basket" — เป็น*ตัวอย่าง*ในช่อง ไม่ใช่ค่าที่กดได้)
4. **(ทางเลือก)** **Type** ใน "What should be true afterwards? (optional — one per line)" — หนึ่งบรรทัดต่อหนึ่งข้อ
5. **Click** "Write the plan for me" → **บนเครื่องนี้ผลคือการปฏิเสธ**: ปุ่มหายไปและขึ้นบรรทัดสีเหลือง "the project ships no plan for an objective someone wrote — the model planner writes one, and this arena is running the scripted planner" (HTTP 422 `{"ok":false,"code":"NO_PLAN"}`) — **คำถามที่พิมพ์ยังอยู่ในช่อง และไม่มีอะไรรันจริง**
6. **อ่าน** หมายเหตุท้ายหน้า: "A finding against your own question is a suspicion, not a verdict: the target disagreed with something you wrote down. A finding about the target contradicting itself is stronger, and the report says which one it is."

> **ประตูนี้ต้องมีโมเดล** — ต้องตั้ง `BOT_BOSS_LLM_PROVIDER` + `ANTHROPIC_API_KEY` ไว้ในตัวสนาม
> ขั้นตอนหลังจากนี้ (มีแผนให้อ่าน → ใส่ชื่อ → กดยืนยัน → รัน) **ยังไม่เคยถูกเดินผ่านบนเครื่องนี้** จึงยังบอกไม่ได้ว่าเป็นอย่างไร

---

## What you need before you start

- **ร้านตัวอย่างที่ `http://127.0.0.1:3101` ต้องเปิดอยู่** — คือระบบที่ถูกทดสอบ (`npm run demo`) หน้า `/shop/…` คือหน้าต่างของร้านที่สนาม proxy ให้ ส่วนแผนของรันชี้ไปที่ร้านตรง ๆ
- **ไม่ต้องใช้ API key** สำหรับภารกิจ / การล่า / ด่าน — หน้าแรกเขียนไว้สองบรรทัด: ปุ่ม "Play Demo" และใต้มันว่า "Pick a mission and reproduce a known defect in the controlled demo website. No API key required."
- **ประตูคำถามของคุณเองต้องมีโมเดล** — ไม่มี = ตอบ `NO_PLAN` ทันที
- **ลงชื่อไม่บังคับบนเครื่องนี้** — ถ้าอยากให้รันอยู่ในชื่อคุณเอง ให้กด "Create an account" (รหัส ≥ 8 ตัว)
- **เลือกแอป** เมื่อจะเล่นด่าน — ห้าตัวเลือก: Coffee shop / Task board / Booking desk / Helpdesk / Program
- **ถ้าจะถือของ ให้ดู `/inventory` ก่อน** — ของที่คุณถือเท่านั้นที่โผล่ในลิสต์
- **ปุ่ม "Reset demo store"** บนหัวเว็บ "Web World" — ล้างตะกร้า บัญชี และคำสั่งซื้อ **ของทุกคนในห้อง** และย้อนกลับไม่ได้

---

## Where the evidence is

- **รายงานรัน** — `/runs/<runId>`: ข้อความ finding, Severity / Confidence / Verification status / Classification, "What was expected" vs "What actually happened", "The steps, in the order they happened", "How to reproduce it", "The checks, and what came of them", "The evidence this leans on" และปุ่ม export
- **รายการรันของคุณ** — `/runs`: "RUN REPORTS" / "Your runs", ช่องค้นหา + ปุ่ม "SEARCH"
- **รายงานการล่า** — `/campaigns/<id>`: "THE CAMPAIGN REPORT" — เกราะที่แตก คลื่นที่วิ่ง ของที่แต่ละคลื่นได้ ข้อค้นพบทั้งหมด สิ่งที่การล่าไม่ได้ไป และคลื่นที่ไม่พบอะไร
- **หลักฐานสด** บนหน้าภารกิจ/การล่า — แผง "Evidence": "Current browser action" · "Screenshot" · "Action history" · "Errors and console" · "Expected against actual"
- **ของที่ได้** — `/inventory` (ได้จากรันที่ได้พบข้อค้นพบ)
- **สมุดจดนักสืบสวน** — บนหน้าการล่า: "Pin to my board" → "The detective's board" — **อยู่ในเบราว์เซอร์ของคุณเท่านั้น ระบบไม่เก็บ รายงานอ่านไม่ได้**
- **ไฟล์ส่งออก** — กดจากหน้าเว็บเท่านั้น ถ้าเรียกด้วย `curl` จากนอกหน้าเว็บจะได้ 403 `{"ok":false,"reason":"the request did not come from this page"}` (เป็นการ์ด same-origin ไม่ใช่บั๊ก)

---

## The rough edges

วัดจากการเดินในเบราว์เซอร์จริง เรียงตามที่เจอ

### ภารกิจ

1. **ปุ่ม "Prepare the run" ตัวแรก (บนการ์ดบนสุด) ไม่ทำอะไรเลย** — ไม่ยิง request ไป `/api/runs` และไม่ scroll ด้วย (`window.scrollY` ยังเป็น 0) ขณะที่ปุ่มชื่อเดียวกันในแถบ "Your command" ทำงานจริง ⇒ **คนที่กดปุ่มเด่นบนสุดจะเห็นหน้าไม่เปลี่ยนเลย และอาจคิดว่าเว็บพัง**
   *สาเหตุที่วัดได้:* การ์ดบนสุดเป็นปุ่ม **เลื่อนไปยังพื้นที่** (`scrollIntoView` บน `id="run-prepare"`) แต่หน้าเว็บมี `id` แค่ 5 ตัว (`main`, `next-move`, `command`, `squad-fold-body`, `_R_`) และ **`run-prepare` ไม่ใช่หนึ่งในนั้น** — มีแต่ `data-testid="run-prepare"` ⇒ `region?.scrollIntoView` จึงไม่มีอะไรเกิดขึ้น
   *ขอบเขต:* ตรวจแล้ว **ทั้ง 9 region** ที่การ์ดชี้ไป (`run-prepare`, `run-plan`, `run-status`, `run-done`, `run-error`, `campaign-market`, `campaign-prepared`, `campaign-evidence`, `campaign-start`) **ไม่มี `id` ที่ตรงกันเลย** ⇒ ปุ่มการ์ดทุกปุ่มที่ควร "เลื่อนไปที่งาน" **ไม่เคยพาคนไปไหน**
2. **ข้อความสองข้อขัดกันเองบนหน้าเดียว** — หลังรันที่เจอบั๊ก คำสั่ง "Verify the suspected bug" ยังเขียนว่า "No check has failed yet, so there is no suspected bug to prove." ทั้งที่หน้าเดียวกันบอก "1 of 1 checks failed" และ "confirmed_failure"
3. **หัวหน้าจอยังเขียน "verifying" หลังรันจบ** — Stage "verifying", Run status "Verifying", การ์ด "The run finished: verifying" (ในฐานข้อมูลเองก็เป็น `status='verifying'` ทั้งที่มี `completed_at` และ `stop_reason='plan_complete'`)
4. **เฟรม "Web World" ไม่เปลี่ยน** — ยังขึ้น "Your cart is empty." ทั้งที่รันเจอ subtotal ฿770 (เพราะรันเดินร้านของตัวเอง ไม่ใช่ร้านที่คนกำลังมอง) ⇒ ดูเหมือนรันไม่ได้ทำอะไร
5. **สวิตช์ "ไทย" เปลี่ยนได้แค่สตริงที่เขียนไว้สองภาษา** — วัดแล้ว: `/missions` เหลืออังกฤษเกือบทั้งหน้า (หัว "Mission Selection", ลิงก์ทั้งสาม, "Search missions…", ALL/EASY/MEDIUM/HARD, "9 missions available", "Environment ready", "STEP 1 OF 3") · `/level` เหลือกล่องแผนทั้งกล่องเป็นอังกฤษ · `/campaign` เหลือตัวนับกองกับแถบบอสเป็นอังกฤษ · **`/inventory` แทบไม่เปลี่ยนอะไรเลย** · `/signin` เหลือหัวข้อ/ป้าย/ปุ่มเป็นอังกฤษ · `/target` แทบไม่เปลี่ยน
6. **ช่อง "Confirmed by" ติดค่า "the tester"** — กดยืนยันโดยไม่พิมพ์อะไรก็ได้ และรายงานบันทึกว่า "confirmed by the tester" ⇒ ขั้นตอน "ยืนยันด้วยชื่อ" ถูกข้ามได้เงียบ ๆ
7. **"Clear filters" มีเฉพาะตอนผลลัพธ์ว่าง** — ถ้ายัง match อยู่ จะไม่มีปุ่มล้างบนหน้า
8. **ถ้อยคำสองจุด** — "1 of 9 missions match" (เอกพจน์แต่ใช้พหูพจน์) และ "The arena keeps the newest 200 runs; 1 older ones were removed."
9. **ประตูเป้าหมายปิดอยู่โดยเจตนา** — `/target` บอก "Not yet available. Browsing arbitrary URLs is the last feature we build, and it stays disabled until the target allowlist and SSRF protections are in place." (นี่คือข้อจำกัดที่ถูกต้อง ไม่ใช่บั๊ก)

### การล่า

10. **"End the raid and generate the report" ไม่ได้จบ raid** — มันพาไปหน้ารายงาน `/campaigns/<id>` แล้วกลับมาที่ `/campaign` ยังเขียนว่า "The hunt is under way — 3 / 5 shields are broken…" ปุ่มที่จบการล่าจริงคือ "Start a new hunt (this one ends)"
11. **ปุ่ม "Prove this again" บนการ์ด next-move ด้านบนไม่ได้สั่งพิสูจน์อะไร** — ไม่มี request ไป `/api/campaigns` (ตรวจจาก wire) ปุ่มจริงอยู่ในส่วน "Cards"
12. **แผนที่วางไว้บนโต๊ะหายเมื่อ refresh** — การ์ดบนสุดไม่ขึ้น "A probe is on the table" อีก และ "Skip this probe" ตอบว่า "There is no plan on the table to skip." (แผนยังอยู่บนเซิร์ฟเวอร์ แต่หน้าจอไม่มีทางกลับไปหา)
13. **แผง "Evidence" และ "Inspect the previous action" ว่างเปล่าหลัง refresh** — ทั้งที่การล่ามีคลื่นเก็บไว้แล้ว มันเติมเฉพาะในเซสชันเบราว์เซอร์ที่รันเอง
14. **ห้องใช้สถานะเดียวกันทุกเบราว์เซอร์** — อีกเซสชันหนึ่งที่ซื้อเบาะจะทำให้ตัวเลขเกราะและกองของคุณขยับตลอด
15. **console error บน `/campaign`** — 404 จากการ poll `GET /api/runs/progress` ตอนที่ยังไม่มีรันกำลังวิ่ง (เป็นพฤติกรรมที่ตั้งใจ แต่ก็ยังขึ้นเป็น error ใน console)

### ด่าน

16. **หลังกด "Draw a … level" ปุ่มเลือกแอปและ dropdown ของที่ถือหายไป** — ไม่กลับมาจนกว่ารันจบ ⇒ อยากเปลี่ยนแอปต้อง reload `/level` เพราะไม่มีปุ่มย้อนกลับในสถานะ prepared/running

---

## Where the pictures came from

ทุกภาพถ่ายด้วย **Chromium จริง** ✅ ✅ บนสนามที่ `http://127.0.0.1:3120` ✅ ✅
พร้อมร้านตัวอย่างที่ `http://127.0.0.1:3101` ✅ ✅ — และ**วัดความสูงตัวอักษรทุกครั้ง** ✅ ✅
(**48px** ✅ ✅) เพราะเครื่องนี้ไม่มีฟอนต์ระบบ ✅ ✅ ⚠️ ✅ ถ้าไม่ตั้ง `LD_LIBRARY_PATH` ✅ ✅ ⚠️ ✅
+ `FONTCONFIG_FILE` ✅ ✅ ⚠️ ✅ ทุกตัวอักษรจะสูง **0px** ✅ ✅ ⚠️ ✅ และหน้าจอจะดูเหมือนว่าพัง ✅ ✅ ⚠️ ✅
ทั้งที่ DOM ถูกต้อง ✅ ✅ ⚠️ ✅ ⇒ **ความล้มเหลวเงียบที่ดูเหมือนบั๊กของผลิตภัณฑ์** ✅ ✅ ⚠️ ✅
(CLAUDE.md ✅ ✅ §"This machine's browser environment" ✅ ✅) ✅ ✅ ✅ ✅

*สคริปต์ที่ใช้เดินเว็บเป็นของชั่วคราว ✅ ✅ — ไม่ได้อยู่ในต้นไม้ของผลิตภัณฑ์ ✅ ✅ เพราะมันเป็นเครื่องมือวัด ✅ ✅ ⚠️ ✅
ไม่ใช่ส่วนหนึ่งของห้อง ✅ ✅ ⚠️ ✅ — ถ้าจะให้ทำซ้ำ ให้เขียนสคริปต์ Playwright ที่เปิดเบราว์เซอร์ด้วย
`LD_LIBRARY_PATH` ✅ ✅ + `FONTCONFIG_FILE` ✅ ✅ แล้วเดินตามขั้นตอนข้างบน ✅ ✅ ✅ ✅
