# BOT BOSS ARENA — เอกสารเกมทั้งหมด

**The game, in full.** เอกสารนี้คือสิ่งเดียวที่ต้องอ่านก่อนไปแตะ UI/UX ของเกมนี้

| | |
|---|---|
| **สถานะ** | อธิบายของเกมที่ **สร้างเสร็จแล้ว** ณ 2026-11-19 (M0–M9 รวม M4 the hunt) — ส่วน §7–§8 คือข้อเสนอที่ PM **เลือกทิศทางแล้ว** (ดู §10.1) |
| **ผู้อ่าน** | คนที่จะไปพัฒนา UI/UX ต่อ |
| **แหล่งจริง** | `docs/PRODUCT_SPEC.md` (สเปก) → `docs/DECISIONS.md` (D-001…D-054) → `docs/PROGRESS.md` (สถานะ) — เอกสารนี้ไม่มีอำนาจเหนือกว่า |
| **โค้ด** | `src/domain/campaign/` = กฎทั้งหมด (บริสุทธิ์ ไม่มี I/O) · `src/app/campaign/` = หน้าจอการล่าค้น · `src/app/arena/[missionId]/` = ประตูภารกิจ |
| **ภาษา** | เนื้อหาอธิบายเป็นไทย · **ข้อความในเกมเป็นอังกฤษ + ไทยเสมอ** (คัดลอกมาใช้ได้ตรง ๆ จาก §4 และ §6) |

> **หมายเหตุสำคัญเรื่องความจริง**
> ทุกตัวเลขในเอกสารนี้มาจากโค้ดจริง ณ วันที่กำหนด ไม่ใช่จากการคาดเดา
> ตรวจสอบได้ด้วยการเปิดไฟล์ที่ระบุไว้ในแต่ละหัวข้อ
> ถ้าของใดค้านกับโค้ด **โค้ดคือความจริง** และต้องไปแก้ที่นั่น ไม่ใช่แก้เอกสารนี้

---

## 0. วิธีใช้เอกสารนี้

1. **§1–§3** — เกมคืออะไร ผู้เล่นเล่นอย่างไร ศัพท์ที่ใช้ → อ่านก่อน
2. **§4** — กฎทั้งหมดพร้อมตัวเลขจริงและไฟล์เจ้าของกฎ → **คู่มือระหว่างเขียนโค้ดใหม่** (ถ้าจะเปลี่ยนพฤติกรรม ต้องแก้ที่ไฟล์ที่ระบุ และต้องอัปเดต `docs/DECISIONS.md`)
3. **§5–§6** — ตลาดเบาะทั้งหมด + รายการหน้าจอทั้งหมด (พร้อม `data-testid` ทุกตัว) → **คู่มือระหว่างแก้ UI**
4. **§7** — ทำไมตอนนี้มันยังไม่ใช่เกม และทำไม UX จึงงง → **ส่วนที่สำคัญที่สุดสำหรับงานที่จะทำ**
5. **§8** — ข้อเสนอปรับ UX ที่จัดลำดับแล้ว (**ข้อ 0** = แก้บั๊กจริงก่อน · **A–J** = งาน UX) พร้อมสิ่งที่ห้ามพัง
6. **§9** — กฎที่ห้ามละเมิด (กฎความปลอดภัย + กฎคุณภาพ) → อ่านก่อนเขียนโค้ดใด ๆ
7. **§10** — สิ่งที่ยังไม่ได้ทำ และคำถามที่ต้องรอคำตอบจาก PM

---

## 1. เกมนี้คืออะไร

### 1.1 หนึ่งประโยค

> **คุณเป็นนักสืบสวนที่สั่งทีม AI ให้ไปตรวจร้านค้าปลอมที่มีบั๊กซ่อนอยู่ — กองกำลังของคุณมีจำกัด ตลาดเบาะมีของดีราคาแพง และทุกข้อสรุปต้องพิสูจน์ซ้ำจากร้านที่เพิ่งถูกล้าง**

### 1.2 แนวเกม

| องค์ประกอบ | เกมนี้คือ |
|---|---|
| **สไตล์** | เกมตรวจสอบซอฟต์แวร์ที่เล่นแบบ turn-based ผู้เล่นสั่ง → เอาเอฟจริงรัน → ผู้เล่นตัดสินใจ → สั่งต่อ |
| **โครง** | *resource management* + *deduction* (สอบสวน) — คล้ายเล่น **Minesweeper ที่แทนที่เหมือนด้วยการอ่านหลักฐานจริง** |
| **บทบาทผู้เล่น** | *detective / นักสืบสวน* ไม่ใช่ *player ของเกมยิง* — ผู้เล่นไม่ยิงอะไร ผู้เล่น**เลือกว่าจะเชื่ออะไรและจะพิสูจน์ด้วยเงินจากกองกำลังตัวเอง** |
| **ความตึงเครียด** | มาจาก **ความขาดแคลน** (150 การกระทำ เทียบกับตลาด 320) ไม่ใช่จากศัตรูยิง |
| **ชั้นของ "การเดา"** | มีจริง และถูกทำให้ **เห็นได้** — ยิ่งการกระทำที่ยืนยันแล้ว ยิ่งความเชื่อมั่นขึ้น |

### 1.3 "สนุก" ในที่นี้หมายถึงอะไร

สนุก = มี **การตัดสินใจ** ที่รู้ผล และรู้ว่า **ทำไม** ถึงตัดสินใจแบบนั้น

เกมนี้จะสนุก **เมื่อ**:

- ผู้เล่น **เลือก** ไม่ใช่กดปุ่มเดียวตามลำดับตายตัว (ตอนนี้ยังไม่เป็น — เหตุผลใน §7)
- ผู้เล่นเห็น **ต้นทุน** ของทุกทางเลือก (ราคาเป็นจำนวนการกระทำ เห็นได้)
- ผู้เล่นเห็น **ผลของการตัดสินใจ** ชัด (โดยเฉพาะตอนเดาผิด → เกิด "เบาะแสง" แทนที่จะเงียบ)
- ผู้เล่นเข้าใจว่า **อะไรทำให้อันหนึ่งแรงกว่าอีกอัน** (rule vs value — §4.10)

เกมนี้จะ **ไม่** สนุก และจะรู้สึกเหมือน "ดึงข้อมูลจากเว็บ" ถ้า:

- ผู้เล่นไม่ต้องเลือกอะไรเลย
- ทุกอย่างเป็นตาราง ๆ ที่เท่ากันหมด ไม่มีจุดที่ตาหยุด
- การล้มเหลวกับการสำเร็จ ดูเหมือนกัน

### 1.4 สิ่งที่เกมนี้ไม่ใช่ (ขอบเขต — จาก `docs/PRODUCT_SPEC.md` §3)

ไม่ใช่เกมยิง ไม่ใช่แข่งกับคนอื่น ไม่มี leaderboard ไม่มี multiplayer ไม่มี RBAC ไม่มี CI/CD ไม่รัน shell ในเบราว์เซอร์ ไม่ทดสอบเว็บที่ไม่ได้รับอนุญาต

---

## 2. ผู้เล่นเล่นอย่างไร — ทั้งเกม

### 2.1 ประตูสองบาน

เกมมี **สองทางเข้า** และทั้งคู่จบที่รายงาน bug เหมือนกัน

```
หน้าแรก (/)
├── Play Demo ──────────→ /missions ──→ /arena/[missionId] ──┐  ประตูภารกิจ
│   (เลือกภารกิจ 1 ใน 5)        (เล่นทีละภารกิจ)              │  (ทางเร็ว)
│                                                             │
├── Test My Website ────→ /target ──→ [ถูกบล็อกจริง ตามสเปก]  │
│                                                             │
└── The hunt ───────────→ /campaign ────────────────────────┤  ประตูการล่าค้น
    (ทั้งรอบ 5 ภารกิจ)          (เล่นทั้งแคมเปญ)               │  (ทางหลัก)
                                                            ↓
                                              /runs/[runId]  → รายงาน
                                              /campaigns/[id] → รายงานทั้งรอบ
```

**ประตูภารกิจ** = เล่นภารกิจเดียว เหมือนเล่นเกมเดียว ใช้กองกำลังของตัวเอง (30 การกระทำต่อรอบ)
**ประตูการล่าค้น** = เล่นทั้ง 5 ภารกิจต่อกันในกองกำลังเดียว (150 การกระทำ) นี่คือ "เกม" ที่แท้จริง

### 2.2 วงจรหลัก — The hunt

```
   ┌─────────────────────────────────────────────────────────────┐
   │  1. เริ่มการล่าค้น  (Start a new hunt)                       │
   │     → กองกำลัง 150 ถูกจัดสรร · ภารกิจแรกคือราคา            │
   ├─────────────────────────────────────────────────────────────┤
   │  2. ตลาดเบาะเปิด  →  ผู้เล่นเลือกเบาะ (probe)               │
   │     ราคา = จำนวนการกระทำ (3–17) · เห็นราคาก่อนซื้อเสมอ      │
   ├─────────────────────────────────────────────────────────────┤
   │  3. ดูแผนก่อนรัน  →  ผู้เล่นอ่านทุกขั้น อนุมัติด้วยชื่อ     │
   │     (แผนถูกเขียนลงเป็น plan.json ก่อนรันเสมอ)              │
   ├─────────────────────────────────────────────────────────────┤
   │  4. รันจริง  →  เบราว์เซอร์เดิน เก็บหลักฐานจริง             │
   │     ไม่มีอะไรรันเอง ไม่มี fallback (rule 8)                 │
   ├─────────────────────────────────────────────────────────────┤
   │  5. ผลมาเป็นสองทาง                                           │
   │     • เจอบั๊ก  → เกิด "การ์ด" (card) ในส่วน Cards            │
   │     • ไม่เจอ  → ภารกิจนั้นได้ "เบาะแสง" (clue) มา 1 อัน     │
   ├─────────────────────────────────────────────────────────────┤
   │  6. การ์ดที่ยังเป็น "สงสัย"  → พิสูจน์ซ้ำ (Prove this again)│
   │     รันใหม่จากร้านที่ถูกล้าง → เทียบผลสองครั้ง            │
   │       • fail→fail = เพิ่งซ้ำ (reproduced)                   │
   │       • fail→pass = ไม่ซ้ำ (not reproduced)                  │
   │       • fail→inconclusive = ยังไม่รู้ (inconclusive)         │
   ├─────────────────────────────────────────────────────────────┤
   │  7. คนตัดสิน  →  ยืนยัน (Confirm) หรือ ปฏิเสธ (Reject)      │
   │     คนที่อนุมัติแผนพิสูจน์ = คนที่มีอำนาจสรุป              │
   ├─────────────────────────────────────────────────────────────┤
   │  8. ภารกิจนั้นเสร็จ → เข้าห้องถัดไป (เรียงตามความยาก)      │
   │     โดยถ้าไม่มีบั๊ก → ได้ clue → clue เปิดทางหาให้          │
   ├─────────────────────────────────────────────────────────────┤
   │  9. จบทั้ง 5 ภารกิจ → รายงานทั้งรอบ (/campaigns/[id])      │
   └─────────────────────────────────────────────────────────────┘
```

### 2.3 วงจรรอง — ประตูภารกิจ (ทีละภารกิจ)

```
/arena/[missionId]
  เตรียมแผน (Prepare the run) → ดูแผน → ยืนยัน → รัน → ดูหลักฐาน → รายงาน
  คำสั่งเสริม: ลองขอบเขต · ตรวจการกระทำก่อนหน้า · ยืนยันบั๊กที่สงสัย · ข้ามเบาะ · จบ raid
```

### 2.4 สถานะของหน้าจอที่แสดงผลได้

ทุกหน้าจอในเกมใช้รูปแบบเดียวกัน — **สามสถานะ + หนึ่งการปฏิเสธ** (ห้ามกลืนความล้มเหลว)

| สถานะ | ความหมาย | ตัวอย่าง testid |
|---|---|---|
| `idle` | ยังไม่มีอะไรเกิดขึ้น | `campaign-market` แสดงปุ่มเริ่ม |
| `running` | กำลังทำงาน | `campaign-running`, `campaign-reverifying`, `campaign-reviewing` |
| `done` | เสร็จแล้ว มีผลให้ดู | `campaign-run-result`, `campaign-reverify-result`, `campaign-review-result` |
| `failed` | **ถูกปฏิเสธ** — ต้องมีคำอธิบาย | `campaign-market-error`, `campaign-reverify-error`, `campaign-review-error` |

> **กฎเหล็ก:** สิ่งที่ถูกปฏิเสธต้อง **พูดออกมาเป็นคำ** ว่าทำไม (ภาษาอังกฤษ + ไทย) ห้ามกลืน เพราะสิ่งที่หายไปเงียบ ๆ สอนใครไม่ได้

---

## 3. คำศัพท์ของเกม

| คำ | ไทย (ตามที่เกมใช้จริง) | หมายถึง | โค้ด |
|---|---|---|---|
| **the hunt** | **การล่าคืน** | ทั้งแคมเปญ 5 ภารกิจในกองกำลังเดียว | `CampaignState` |
| **raid** | raid (เกมไม่แปลคำนี้) | หนึ่งใน 5 ภารกิจที่เรียงตามความยาก | `RAID_ORDER` |
| **the boss** | — | ตัวที่มี 5 เกราะ พังทั้งหมด = ชนะ | `state.boss` |
| **shield** | **เกราะ** (แต่มีที่หนึ่งใช้ "โล่" — ดู §7.5) | เกราะของหนึ่ง raid พังเมื่อ raid นั้น **ได้ข้อค้นพบที่ยื่นรายงานได้** | `CampaignShield` |
| **the pool** | กองกำลัง | 150 การกระทำทั้งแคมเปญ | `CAMPAIGN_ACTION_BUDGET` |
| **wave** | คลื่น | หนึ่ง *run* ในสายโซ่ (แต่ละ wave เรียก wave ก่อนหน้าว่า parent) | `CampaignWave` |
| **probe** / **lead** | เบาะ | หนึ่งสูตรทดสอบที่ขายในตลาด (มีราคา) | `CampaignMarketLead` |
| **look** | มองไว้ | เบาะราคาถูก (2 การกระทำ) ที่ **ไม่อ้างอะไรเลย** — มองอย่างเดียว | `CampaignLookView` |
| **card** | การ์ด | เศษซากของ check ที่ **ล้มเหลว** — ต้องพิสูจน์ซ้ำถึงจะเป็นบั๊ก | `CampaignCardView` |
| **proof** | หลักฐานพิสูจน์ | run ที่สอง ซึ่งล้มเหลวเหมือนเดิมจากร้านที่ถูกล้าง | `findProof()` |
| **review** | การตรวจทาน | คนตัดสิน: ยืนยัน (confirm) หรือ ปฏิเสธ (reject) | `acceptFinding` |
| **clue** | เบาะแสง | mission นั้นไม่พบบั๊ก → ได้คำใบ้ของภารกิจนั้นมา 1 อัน | `CampaignClue` |
| **the board** | กระดานนักสืบสวน | โน้ต + หมุด **ของผู้เล่นเอง** อยู่ในเบราว์เซอร์ ไม่เข้าฐานข้อมูล | `useBoard()` |
| **the pool / run** | รอบ | การรันหนึ่งครั้ง | `test_runs` |
| **finding** | ข้อค้นพบ | check ที่ล้มเหลวและจัดเป็น `confirmed_failure` หรือ `suspected_defect` | `isReportableFailure` |

> **คำที่ควรระวัง:** *shield* พังเมื่อ raid ได้ finding **ที่ยื่นรายงานได้** เท่านั้น
> `inconclusive` / `blocked` / `infrastructure_failure` **ไม่** พังเกราะ
> (ถ้าพัง ก็แปลว่าพังตอนที่เครื่องมือพัง ซึ่งไม่ใช่เกม)

> **เอกสารนี้ใช้คำไทย 2 ชุด — อ่านให้เข้าใจก่อน**
> | คำ | สถานะ |
> |---|---|
> | **"การล่าค้น"** | คำที่เอกสารนี้ใช้พูดถึงการล่าค้นทั้งรอบแบบทั่วไป (มีหลายจุด) — **ในโค้ดคำนี้ถูกเลิกใช้แล้ว 2026-11-21 (D-146)** ✅ และอยู่ในทะเบียนคำที่เลิกใช้ (`RETIRED_GAME_WORDS` ✅) พร้อมการ์ดที่เดินไปตรวจโค้ดทั้งบ้าน ✅ ✅ (เอกสารนี้เองยังใช้คำนี้ในเรื่องเล่าของมัน ✅ — เพราะมันคือคำที่เอกสารนี้ใช้พูดถึงการล่าค้นทั้งรอบแบบทั่วไป ✅ ✅) |
> | **"การล่าคืน"** | คำที่โค้ดใช้ ✅ — ข้อเสนอของข้อ D (**ให้ใช้คำนี้ทั้งเกม** ✅ แล้วแก้หน้าแรกที่ยังเขียนว่า "การล่าค้น" ✅) **ทำเสร็จแล้ว 2026-11-21 (D-146)** ✅ |
>
> ส่วนคำว่า **"เกราะ"** ใช้ในเอกสารนี้ทั้งหมดแล้ว เพราะมันคือคำที่โค้ดส่วนใหญ่ใช้ (เหลือจุดเดียวที่ใช้ "โล่" — ดู §7.5)

---

## 4. กฎทั้งหมด — ตัวเลขจริงและไฟล์เจ้าของ

> ทุกข้อในหัวข้อนี้ **เปลี่ยนได้** แต่ต้องผ่านการอนุมัติของ PM และบันทึกใน `docs/DECISIONS.md` เท่านั้น
> ถ้า UI แสดงตัวเลข ตัวเลขนั้น **ต้องมาจากตัวแปรเดียวกับที่โค้ดใช้** ห้ามพิมพ์ค่าคงที่ใน JSX

### 4.1 กองกำลัง — 150 การกระทำ

| กฎ | ค่า | โค้ด |
|---|---|---|
| กองกำลังทั้งหมด | **150** | `CAMPAIGN_ACTION_BUDGET` (`src/domain/campaign/campaign.ts:59`) |
| เหลือเท่าไร | `total − spent − reserved` | `poolState()` |
| กันการซื้อเกิน | เป็น **การอัปเดตแบบมีเงื่อนไขเดียว** — `UPDATE … WHERE actions_used + actions_reserved + ? <= action_budget` | D-052 / pool claim |
| ข้อความตอบโต้ | `"this needs {cost} actions and the campaign has {remaining} left"` | `canAfford()` |

**`reserved` คืออะไร** — จำนวนการกระทำที่ "แผนที่อนุมัติแล้ว" จองไว้ แต่ run ยังไม่จบ
เพราะฉะนั้นผู้เล่นสองคน (หรือสองแท็บ) จองพร้อมกันไม่ได้ การกระทำเดียวจะถูกนับหนึ่งครั้ง

> **ข้อควรระวัง:** เลข 150 ปรากฏที่ `CAMPAIGN_ACTION_BUDGET` — ถ้าจะเปลี่ยน ให้เปลี่ยนที่นี่ที่เดียว แล้วหน้าจอจะเปลี่ยนตาม

### 4.2 ห้ามัลติภาค — เรียงตามความยาก

| # | Raid | ความยาก | ชื่อไทย |
|---|---|---|---|
| 1 | `m1-price-check` | easy | ราคาถูกต้องไหม |
| 2 | `m1-guard-the-gate` | medium | ป้องกันประตูทางเข้า |
| 3 | `m1-invisible-inventory` | medium | สต๊อกที่มองไม่เห็น |
| 4 | `m1-double-charge` | hard | ถูกเรียกเก็บสองครั้ง |
| 5 | `m1-indistinguishable-buttons` | hard | ปุ่มที่แยกไม่ออก |

โค้ด: `RAID_ORDER` (`src/domain/campaign/campaign.ts:70`)

> **ทำไมถึงเป็น 1 เกราะต่อ 1 raid และไม่ใช่ 1 เกราะต่อ 1 บั๊ก**
> จำนวนบั๊กที่ร้านเปิดอยู่อยู่ใน registry ของร้าน (`demo/defects.mjs`) และ **`src/` ห้าม import ไฟล์นั้น** (มีเทสต์บังคับ)
> เกมที่เงื่อนไขชนะขึ้นกับจำนวนบั๊กที่เกมอ่านไม่ได้ = เกมที่ต้องละเมิดกฎเพื่อรู้ว่าชนะหรือยัง
> **เกราะคือหน่วยที่ซื่อสัตย์** — พังเมื่อ raid ได้ finding ที่ยื่นรายงานได้อย่างน้อย 1 อัน

### 4.3 ตลาดเบาะ — 30 เบาะ + 5 มองไว้

| กฎ | ค่า | โค้ด |
|---|---|---|
| จำนวนเบาะที่ขาย | **30** (6 ต่อ raid) | `src/domain/campaign/leads.ts` |
| จำนวน "มองไว้" | **5** (1 ต่อ raid) | เหมือนกัน |
| ราคาของเบาะ | = **จำนวนขั้นในแผน** (`plan.steps.length`) | `CampaignMarketLead.cost` |
| ราคาของ "มองไว้" | **2** | เหมือนกัน |
| ตลาดของ raid ปัจจุบันเท่านั้น | ตลาดแสดงเฉพาะ raid ที่กำลังเล่น | `campaign-view.ts` |
| ราคารวมของเบาะ 30 อัน | **310 การกระทำ** | คำนวณจาก `leads.ts` |
| ราคารวมของตลาด (เบาะ 30 + มองไว้ 5) | **320 การกระทำ** | 310 + 10 |

> ⚠️ **ตัวเลขที่สำคัญที่สุดของเกมนี้**
> ตลาดมีของรวม **320 การกระทำ** (เบาะ 310 + มองไว้ 10) แต่กองกำลังมี **150**
> **ผู้เล่นซื้อได้ไม่ถึงครึ่งของตลาด** — นี่คือกลไกความขาดแคลนที่ทำให้เป็นเกม
> แต่ก็คือเหตุผลที่ UI ต้องทำให้ **ราคาเห็นชัด** มิฉะนั้นผู้เล่นจะรู้สึกว่า "กดซื้อแล้วมันหายไป" โดยไม่รู้ว่าทำไม

### 4.4 เศษซาก (card) และการพิสูจน์

| กฎ | รายละเอียด | โค้ด |
|---|---|---|
| การ์ดเกิดจาก | check ที่ **ล้มเหลว** เท่านั้น | `campaign.ts:216` |
| card ต้องมี | run, check index, verdict, strength, รายงานที่ยื่นแล้ว | `CampaignCardView` |
| พิสูจน์ = run ลูก | ที่ `maxActions === expectedSteps` **และ** มี check **เดียว** ของชนิดเดียวกัน | `findProof()` (`proof.ts`) |
| ถ้าพิสูจน์หลายครั้ง | **ครั้งล่าสุดเท่านั้นที่นับ** | `proof.ts` (sort by `startedAt` desc) |
| เปรียบเทียบผล | `fail→fail` = reproduced · `fail→pass` = not_reproduced · `fail→inconclusive` = inconclusive | `compareVerdicts()` (`reverify.ts`) |

> **ข้อที่มักพลาด:** `fail → inconclusive` **ไม่ใช่** "ไม่ซ้ำ"
> run ที่ถูกบล็อกหรือเบราว์เซอร์ล้ม ไม่ได้บอกอะไรเกี่ยวกับร้านเลย — มันคือ "ยังไม่รู้"
> การถือว่าเป็น "ไม่ซ้ำ" คือการทิ้งข้อค้นพบเพราะเครื่องมือพัง ซึ่งคือสิ่งที่กฎการจำแนกทั้งหมดมีไว้กัน

### 4.5 การตรวจทาน — 10 เหตุผลที่ปฏิเสธ

`src/domain/campaign/accept-finding.ts` — ทุกการปฏิเสธมี**เหตุผลเป็นคำ** ไม่มีการกลืน

| โค้ด | เมื่อไร | ความหมาย |
|---|---|---|
| `NO_NAME` | ไม่ได้ระบุชื่อคนตัดสิน | การตัดสินที่ไม่มีคนทำ ไม่ใช่การตัดสิน |
| `UNKNOWN_FINDING` | ไม่รู้ว่าหมายถึง finding ไหน | — |
| `NO_REPORT` | ยังไม่มีรายงานยื่นเกี่ยวกับ finding นี้ | ยืนยัน/ปฏิเสธอะไรที่ยังไม่มีตัวตน |
| `ALREADY_VERIFIED` | ยืนยันไปแล้ว | — |
| `ALREADY_REJECTED` | มีคนปฏิเสธไปแล้ว | — |
| `NOT_A_SUSPICION` | finding นี้ไม่ได้รอคนตรวจ | — |
| `NOT_THE_FINDING` | การ์ดที่สั่งพิสูจน์ไม่ใช่การ์ดนั้น | — |
| `NO_PROOF` | ยังไม่ได้พิสูจน์ซ้ำ | ยืนยันโดยไม่มีหลักฐานพิสูจน์ = ไม่ได้ |
| `NOT_REPRODUCED` | พิสูจน์แล้วไม่ซ้ำ | — |
| `NOT_THE_APPROVER` | คนไม่ใช่คนที่มีอำนาจ | คนที่อนุมัติแผนพิสูจน์ = คนที่สรุปได้ · คนที่ยื่น finding = คนที่ปฏิเสธได้ |

### 4.6 เบาะแสง (clue)

| กฎ | โค้ด |
|---|---|
| ได้ clue เมื่อ | raid นั้น **จบแล้วแต่ไม่ได้ finding** เท่านั้น | `cluesFor()` (`campaign.ts:317`) |
| เนื้อหาของ clue | = `hintTh` ของ mission ในแคตตาล็อก — **คำใบ้ของภารกิจเอง** ไม่ใช่ของที่เกมเขียนขึ้น | `mission.hintTh` |
| raid ที่ได้ finding | **ไม่ได้ clue** — มีของอยู่แล้ว การมีคำใบ้คือสัญญาณรบกวน | เหมือนกัน |
| mission ที่ไม่มี `hintTh` | ไม่ได้ clue | เหมือนกัน |

### 4.7 กระดานนักสืบสวน (the board)

| กฎ | โค้ด |
|---|---|
| โน้ต + หมุด อยู่ **ในเบราว์เซอร์** เท่านั้น | `src/app/campaign/board.tsx` (`useBoard`) |
| รายงาน **อ่านไม่ได้** | โน้ตไม่ใช่หลักฐาน หมุดไม่ใช่ข้อค้นพบ |
| ฐานข้อมูล **ไม่เคยเห็น** | — |

### 4.8 ร้านค้าถูกล้างเมื่อไร — 3 กฎ

`src/domain/campaign/shop-state.ts` (ลำดับสำคัญ: ข้อ 1 มาก่อนข้อ 2)

| # | เมื่อ | เหตุผล |
|---|---|---|
| 1 | **re-verify เสมอ** | หลักฐานพิสูจน์ต้องยืนคดีของตัวเอง ไม่ใช่ของสิ่งที่รอบก่อนทิ้งไว้ |
| 2 | **wave แรกของ raid** | เลขของ raid ต้องเป็นเลขของ raid นั้น ไม่ใช่ตะกร้าที่ raid ก่อนทิ้งไว้ |
| 3 | **ระหว่าง wave ของ raid เดียวกัน ไม่ล้าง** | wave ถัดไปคือการเดินทางต่อ สถานะร้านคือสิ่งที่ wave กำลังมอง |

### 4.9 คำสั่งหกคำสั่ง

`src/domain/arena/commands.ts` — คำสั่งเดียวกันทั้งสองประตู เขียนคำอธิบายครั้งเดียว

| id | อังกฤษ | ไทย | ต้องมีอะไรถึงจะใช้ได้ |
|---|---|---|---|
| `investigate` | Investigate this element | สืบสวนส่วนนี้ | มีแผนที่ยืนยันแล้ว (ประตูภารกิจเท่านั้น) |
| `edge-case` | Try an edge case | ลองขอบเขต | มี run ที่จบแล้ว (Explorer + Chaos Tester พูดได้) |
| `inspect-previous` | Inspect the previous action | ตรวจดูการกระทำก่อนหน้า | มี run ที่จบแล้ว |
| `verify-suspected` | Verify the suspected bug | ยืนยันบั๊กที่สงสัย | มี check ที่ล้มเหลว (suspected defect) |
| `skip-lead` | Skip this lead | ข้ามเบาะนี้ | มีเบาะบนโต๊ะ |
| `end-raid` | End the raid and generate the report | จบ raid และสร้างรายงาน | มี run แล้ว |

**กฎของพื้นที่คำสั่ง (D-054):**

- ไม่มี **ค่าเริ่มต้น** และไม่มี **fallback workflow** — ถ้าไม่รู้จะทำอะไร เกมถาม ไม่เดา
- คำสั่งที่ใช้ไม่ได้ **ต้องมีเหตุผลภาษาอังกฤษและไทย** ทุกคำสั่ง
- ในประตูการล่าค้น **ไม่มี Explorer** (D-054) — คำสั่งที่แตะเป้าหมายถูก **ทำให้เข้ม** ระหว่างที่มี run กำลังวิ่ง

### 4.10 กฎที่ "การตรวจสอบ" ต้องผ่าน — rule vs value

นี่คือกฎที่ **สร้างความตื่นเต้นที่แท้จริง** และเป็นกฎที่ UI ควรเอามาแสดงให้ชัด

| | **rule (กฎ)** | **value (ค่า)** |
|---|---|---|
| คืออะไร | ความสัมพันธ์ระหว่าง **ตัวเลข/ค่าของเป้าหมายเอง** | การเทียบกับ **สิ่งที่แผนเขียนไว้** |
| ตัวอย่าง | `amounts_match` — ยอดรวมต้องเท่ากับผลบวกของบรรทัดข้างบน; `cookie_secure_on_https` | `amount_is` · `element_present` · `text_is` · `text_lacks` · `text_contains` |
| ล้มเหลวแปลว่า | **เป้าหมายขัดแย้งกับตัวเอง** → `confirmed_failure` | เป้าหมายไม่ตรงกับที่เราเขียนไว้ → `suspected_defect` |
| ใครอาจจะผิด | เป้าหมายเท่านั้น | **แผนอาจจะผิด** |

โค้ด: `checkStrength()` (`src/domain/verification/checks.ts:441`)
**ความแข็งแรงเป็นคุณสมบัติของ "ชนิดของ check" ที่อยู่ในโค้ด** — แผนไม่สามารถยกระดับเดาของตัวเองเป็นบั๊กยืนยันได้ (D-041 / D-045)

> 🔍 **ข้อค้นพบสำคัญจากการอ่านโค้ดตลาด**
> เบาะทั้ง 30 ตัวใช้ check **6 ชนิด** (`amounts_match` · `amount_is` · `element_present` · `text_is` · `text_lacks` · `text_contains`) แต่ **มีแค่ 3 เบาะที่ใช้ `amounts_match`** (ทั้งหมดอยู่ใน raid ราคา)
> แปลว่า **4 ใน 5 raid สามารถให้ได้แค่ `suspected_defect` เท่านั้น** — ไม่มีทางได้ "บอสขัดแย้งกับตัวเอง" แบบที่ raid ราคาได้
> นี่เป็นข้อจำกัดของ **เนื้อหา** ไม่ใช่ของ UI — แต่ UI ต้องรู้ เพราะมันอธิบายว่าทำไมบาง raid "เบา" กว่าในแง่ความรู้สึก

---

## 5. ตลาดเบาะทั้งหมด (ข้อมูลเต็ม)

`src/domain/campaign/leads.ts` — ราคา = จำนวนการกระทำ · checks = จำนวน check ที่แผนคาดหวัง
★ = เบาะที่ใช้ `amounts_match` ซึ่งเป็น **กฎ** (rule) → ล้มเหลวแล้วเป็น `confirmed_failure` · อีก 5 ชนิดเป็น **ค่า** (value) → `suspected_defect` (ดู §4.10)

### 5.1 raid ราคา — `m1-price-check` (รวม 61)

| id | คำถาม (EN) | ราคา | checks | ชนิด check |
|---|---|---|---|---|
| `price-one-line-total` | One coffee, every line | 7 | 1 | `amounts_match` ★ |
| `price-two-line-total` | Two coffees, every line | 9 | 1 | `amounts_match` ★ |
| `price-promo-total` | With a code, every line | 9 | 1 | `amounts_match` ★ |
| `price-tax-on-goods` | Is the tax on the goods? | 10 | 1 | `amount_is` |
| `price-tax-after-code` | Is the tax on the goods after a code? | 12 | 1 | `amount_is` |
| `price-delivery-after-code` | Is delivery charged after a code? | 14 | 1 | `amount_is` |
| `look-price-summary` | Look at the basket total *(มองไว้)* | 2 | 0 | — |

### 5.2 raid ประตู — `m1-guard-the-gate` (รวม 56)

| id | คำถาม (EN) | ราคา | checks | ชนิด check |
|---|---|---|---|---|
| `gate-malformed-address-refused` | Does a malformed address get turned away? | 6 | 1 | `element_present` |
| `gate-malformed-address-no-session` | Does a malformed address get a session? | 6 | 1 | `text_lacks` |
| `gate-wrong-password-no-session` | Does a wrong password get a session? | 11 | 1 | `text_lacks` |
| `gate-wrong-password-stays-at-the-door` | Does a wrong password leave you at the door? | 11 | 1 | `element_present` |
| `gate-same-address-twice` | Does the same address get in twice? | 11 | 1 | `element_present` |
| `gate-answer-names-the-address` | Does the refusal say which address is taken? | 11 | 1 | `text_lacks` |
| `look-gate-header` | Look at the shop's greeting *(มองไว้)* | 2 | 0 | — |

### 5.3 raid สต๊อก — `m1-invisible-inventory` (รวม 75)

| id | คำถาม (EN) | ราคา | checks | ชนิด check |
|---|---|---|---|---|
| `inventory-oversell-refused-by-add` | Does the fifth coffee get refused? | 12 | 1 | `element_present` |
| `inventory-oversell-refused-by-quantity` | Does the shop refuse a quantity above its stock? | 6 | 1 | `element_present` |
| `inventory-oversell-refusal-names-the-stock` | Does the refusal say how many are left? | 6 | 2 | `element_present` + `text_contains` |
| `inventory-stale-search-still-offers` | Does the shop still offer what it has sold out? | 17 | 1 | `text_lacks` |
| `inventory-stale-search-out-of-stock-card` | Does the shop offer a coffee it calls out of stock? | 17 | 1 | `text_lacks` |
| `inventory-stale-search-count` | How many coffees does the search find? | 17 | 1 | `text_is` |
| `look-inventory-search` | Look at what the shop offers *(มองไว้)* | 2 | 0 | — |

### 5.4 raid คิดเงินสองครั้ง — `m1-double-charge` (รวม 78)

| id | คำถาม (EN) | ราคา | checks | ชนิด check |
|---|---|---|---|---|
| `checkout-basket-total-zero` | Is the basket worth nothing after the order? | 13 | 1 | `amount_is` |
| `checkout-basket-subtotal-zero` | Is the basket empty after the order? | 13 | 1 | `amount_is` |
| `checkout-basket-shipping-zero` | Is delivery still charged after the order? | 13 | 1 | `amount_is` |
| `checkout-basket-tax-zero` | Is tax still charged after the order? | 13 | 1 | `amount_is` |
| `checkout-basket-count-empty` | Does the basket still count its contents? | 13 | 1 | `text_is` |
| `checkout-basket-empty-notice` | Does the basket say it is empty? | 13 | 1 | `element_present` |
| `look-checkout-basket-count` | Look at the basket count *(มองไว้)* | 2 | 0 | — |

### 5.5 raid ปุ่ม — `m1-indistinguishable-buttons` (รวม 40)

| id | คำถาม (EN) | ราคา | checks | ชนิด check |
|---|---|---|---|---|
| `a11y-remove-names-the-coffee` | Does the Remove control name the coffee? | 3 | 1 | `element_present` |
| `a11y-remove-names-the-blend` | Does the Remove control name the blend? | 3 | 1 | `element_present` |
| `a11y-remove-names-each-of-three` | Can all three Remove controls be told apart? | 9 | 3 | `element_present` ×3 |
| `a11y-named-remove-takes-that-coffee` | Does the named Remove take the coffee it names? | 9 | 2 | `element_present` + `text_lacks` |
| `a11y-named-remove-leaves-the-others` | Does the named Remove leave the other coffees alone? | 9 | 3 | `element_present` + `text_contains` ×2 |
| `a11y-named-remove-of-the-second-coffee` | Does the second coffee have its own name? | 7 | 2 | `element_present` + `text_contains` |
| `look-a11y-basket-rows` | Look at the basket rows *(มองไว้)* | 2 | 0 | — |

### 5.6 สรุปความขาดแคลน

| raid | ราคารวม | เบาะที่ถูกสุด | เบาะที่แพงสุด | เหลือจากกอง 150 |
|---|---|---|---|---|
| ราคา | 61 | 7 | 14 | 89 |
| ประตู | 56 | 6 | 11 | 94 |
| สต๊อก | 75 | 6 | 17 | 75 |
| คิดเงินสองครั้ง | 78 | 13 | 13 | 72 |
| ปุ่ม | 40 | 3 | 9 | 110 |
| มองไว้ ×5 | 10 | 2 | 2 | 140 |
| **รวมตลาด** | **320** (เบาะ 310 + มองไว้ 10) | | | **ต่ำกว่าครึ่งกอง** |

> **มองไว้ (look)** คือเบาะที่ **ไม่อ้างอะไรเลย** — เปิดเว็บแล้วอ่าน จบ ไม่มี check
> โดยเจตนา (ดูคอมเมนต์ใน `leads.ts`) เพราะเบาะที่อ้างอะไรสักอย่างเมื่อสั้นมากจะ **ล้มเหลวบนตะกร้าที่ว่างเปล่า** แล้วรายงานว่าร้านพัง
> ✅ **แก้แล้ว 2026-11-19 (M10-T1, D-125)** — "มองไว้" ทั้ง 5 อัน **ซื้อได้จริง** ผ่านทางเดียวกับเบาะ (มีราคา · หักจากกอง · **คนต้องอนุมัติแผน**) แต่มัน **ไม่อ้างอะไร** จึง **เข้า raid ไม่ได้** — raid ที่ถูกมองไว้ **ยังไม่ถูกเข้า** และ **ไม่ยอม clue** · ดู §7.8 ข้อ 1

---

## 6. รายการหน้าจอทั้งหมด

### 6.1 แผนที่เส้นทาง

| เส้นทาง | ไฟล์ | คืออะไร | ใครอยู่ |
|---|---|---|---|
| `/` | `src/app/page.tsx` | หน้าแรก | `landing` |
| `/missions` | `src/app/missions/page.tsx` | เลือกภารกิจ | `missions`, `mission-list` |
| `/arena/[missionId]` | `src/app/arena/[missionId]/page.tsx` | ประตูภารกิจ | `arena` |
| `/campaign` | `src/app/campaign/page.tsx` | ประตูการล่าค้น | `campaign` |
| `/campaigns/[campaignId]` | `src/app/campaigns/[campaignId]/page.tsx` | รายงานทั้งรอบ | `campaign-report` |
| `/runs/[runId]` | `src/app/runs/[runId]/page.tsx` | รายงานรอบเดียว | `report` |
| `/target` | `src/app/target/page.tsx` | ถูกบล็อกจริง (ตามสเปก) | `blocked-state` |

API: `/api/runs` · `/api/campaigns` · `/api/runs/progress` · `/api/evidence/screenshot` · `/api/demo/reset`

### 6.2 ประตูการล่าค้น `/campaign` — โครงหน้าจอ

**โครง:** `<main data-testid="campaign">` (max-w-6xl) → หัวเรื่อง → **กริด 2 คอลัมน์** `lg:grid-cols-[2fr_1fr]` → เท้า

| คอลัมน์ | ภาค (เรียงบน→ล่าง) | testid |
|---|---|---|
| **ซ้าย (2fr)** | 1. กองกำลัง | `campaign-pool` |
| | 2. ตลาด | `campaign-market` |
| | 3. การ์ด | `campaign-cards` |
| | 4. หลักฐาน | `campaign-evidence` |
| **ขวา (1fr)** | 5. ทีม AI | `campaign-squad` |
| | 6. คำสั่ง | `campaign-command-area` |
| | 7. เกราะ (บอส) | `campaign-boss` |
| | 8. เบาะแสง | `campaign-clues` |
| | 9. คลื่น | `campaign-waves` |
| | 10. กระดาน | `campaign-board` |

**หัวเรื่อง** — `campaign-header`: คำว่า "The hunt" · ชื่อแคมเปญ (หรือ "No hunt is going") · ไทย `การล่าคืน — {broken} จาก {shields} เกราะถูกทะลุแล้ว` · `<dl>` 3 ช่อง: `campaign-shields` (x/5) · `campaign-remaining` (x/150) · `campaign-findings`

**เนื้อหาแต่ละภาค**

| ภาค | เนื้อหา |
|---|---|
| กองกำลัง | `campaign-pool-numbers` = "{remaining} left of {total} · {spent} spent · {reserved} claimed" · `campaign-pool-bar` — **แถบกว้าง = spent/total (เติมขึ้นเมื่อใช้ ไม่ใช่เหลือ)** |
| ตลาด | ไทย "ตลาดนักสืบ — ทุกเบาะมีราคาจริง ความเสี่ยงจริง และเหตุผลจริง" · ปุ่ม `campaign-restart` ("Start a new hunt (this one ends)") · เบาะแต่ละใบ: `lead-{id}` (ชื่อ EN/TH, `saysEn`/`saysTh`), `lead-cost-{id}` = "{n} actions · this one may change the shop: {w} write, {r} read" หรือ "this one only looks", `lead-reasons-{id}` (ไม่เกิน 3 เหตุผล), ปุ่ม `lead-buy-{id}` = **"Buy this probe"** · **Quick looks** ใน `campaign-looks` — มีปุ่ม `look-buy-{id}` = **"Peek at this"** ✅ (แก้แล้ว 2026-11-19 — §7.8 ข้อ 1) |
| การ์ด | `card-{runId}-{checkIndex}`: คำถาม · เหตุผล · "{strength} · {kind} · run {id}" · `card-review-status-…` = "stands as: **{สถานะ}**" · ปุ่ม `card-prove-…` "Prove this again" / `card-cannot-…` / `card-confirm-…` "Confirm this finding" / `card-reject-…` **"This is not a bug"** / `card-why-not-…` / `card-pin-…` "Pin to my board" |
| หลักฐาน | `evidence-view` (ดู §6.4) + บล็อก `inspected-action` (ดู §6.7) |
| ทีม AI | 4 ใบ: Planner · Explorer · Chaos Tester · Verifier — **อ่านอย่างเดียว ไม่มีปุ่ม** |
| คำสั่ง | ไทย "คำสั่งของคุณ — ทุกตัวเลือกใช้งานได้จริง หรือบอกว่าทำไมถึงใช้ไม่ได้" · 6 ปุ่ม (ดู §4.9) |
| เกราะ | `shield-{raidId}` พร้อม `data-broken="yes\|no"` — "Broken — N finding(s)" / "Standing — N wave(s), nothing found" / "Not entered yet" — **ไม่มี HP ไม่มีแถบ ไม่มีกราฟิก** |
| เบาะแสง | "A raid that finishes without a finding gives up a clue. A raid that found something does not." · `campaign-clue-list` (ไทยล้วน) · ว่าง: `campaign-clue-empty` "No clue yet." |
| คลื่น | `campaign-wave-list` = "#{depth} {raidId} — N actions, N finding(s)" — **เป็นรายการเรียบ ไม่เห็นว่า wave ไหนตาม wave ไหน (ดู §8 ข้อ E)** |
| กระดาน | `board-note-input` (placeholder "What did you notice?") · `board-add-note` "Pin the note" · `board-notes` / `board-pins` / `board-remove-note-{id}` / `board-unpin-{id}` — **บันทึกทันที** ✅ **แต่บอกผลด้วย** ✅ (แก้แล้ว 2026-11-21 — D-144: `board-kept` / `board-not-kept`) ✅ **และรายการหมุดมี empty state** ✅ (`board-pins-empty` ✅) |

**สถานะกลางของการล่าค้น** — `campaign-market-error` · `campaign-buying` ("Looking up the probe…") · `campaign-running` ("Running against the demo store…") · `campaign-run-result` ("The probe finished: {status}" + "Classification: **{classification}**" + `campaign-run-report-link`) · `campaign-prepared` (แผน + `campaign-plan-steps` + `campaign-plan-checks` + `campaign-confirm-name` "Confirmed by" + `campaign-confirm` **"Buy it and run it"**) · `campaign-reverifying` · `campaign-reverify-error` · `campaign-reverify-result` (`campaign-reverify-status` = "first run: {before} → second run: {after} — **{สถานะ}**") · `campaign-reviewing` · `campaign-review-error` · `campaign-review-result` (`campaign-review-status`)

**สถานะ "ยังไม่มีการล่าค้น"** — หน้าจะแสดง**เฉพาะ**ภาค `campaign-market` ขนาดเดียว: "Open the hunt" + ปุ่ม `campaign-start` **"Open the hunt"**

### 6.3 ประตูภารกิจ `/arena/[missionId]`

**โครง:** `<RunProvider>` ครอบ `<main data-testid="arena">` (max-w-6xl) → หัวเรื่อง → แถบ 2 คอลัมน์ → แถบ 2 คอลัมน์ → เท้า

| ตำแหน่ง | ภาค | testid |
|---|---|---|
| หัวเรื่อง | ชื่อภารกิจ + ไทย + แถบสถานะ | `arena-header` · `run-stage` · `action-budget` · `run-status` |
| หัวเรื่อง | เกณฑ์สำเร็จ | `success-criteria` |
| แถบซ้าย (2fr) | โลกเว็บ (iframe ของร้านจริง) | `web-world` · `web-world-frame` · `web-world-pending` · `web-world-offline` · `web-world-retry` · `reset-demo-store` |
| แถบขวา (1fr) | ทีม AI | `squad` |
| แถบซ้าย | หลักฐาน (+ `run-evidence` เมื่อรันจบ) | `evidence-panel` · `inspected-action` · `run-evidence` · `run-report-link` · `follow-up-report-link` |
| แถบขวา | **คำสั่ง** (ควบคุมการรัน + 6 คำสั่ง) | `command-area` · `run-controls` · `run-prepare` · `run-plan` · `run-plan-steps` · `run-plan-checks` · `run-confirm-name` · `run-confirm` · `run-discard` · `run-running` · `run-done` · `run-error` · `run-suggestions` · `suggest-ask` · `suggestion-card` · `suggestion-reason` · `suggestion-confirm` · `run-summary-view` · `run-checks` · `run-steps` · `run-leak-scan` |

**สถานะการรันใน `RunStatusStrip`** — 3 ช่อง: Stage · Action budget · Run status

| phase | Stage | Action budget | Run status |
|---|---|---|---|
| idle | Awaiting a plan | — | Not started |
| preparing | Planning | — | Preparing the plan |
| prepared | Awaiting approval | — | Plan prepared, not confirmed |
| running | Running | — | Running against the demo store |
| done | {run.status} | "{used} / {max} actions" | Completed / Failed / Blocked / Inconclusive / Infrastructure failure / … |
| failed | Refused | — | The run did not happen |

**ปุ่มที่ผู้เล่นกดได้จริงในกล่อง "Your command"** = `run-prepare` ("Prepare the run") + 6 คำสั่ง = **7 ปุ่ม** ดู §7.2

### 6.4 สถานะพิเศษของหน้าจอ (มีแค่ตรงนี้ที่มี)

| ไฟล์ | testid | เนื้อหา |
|---|---|---|
| `arena/[missionId]/loading.tsx` | `arena-loading` · `arena-loading-frame` | "Loading the arena…" — **หน้าจอโหลดเดียวในโปรเจกต์** |
| `arena/[missionId]/error.tsx` | `arena-error` | "Raid interrupted" / "The arena could not be set up" / "Nothing was tested and no evidence was collected." + ปุ่ม `arena-retry` "Try again" |
| `not-found.tsx` | `not-found` · `not-found-missions` | "That page or mission does not exist" — `src/proxy.ts` เขียน 404 **จริง** ให้ mission id ที่ไม่รู้จัก |
| — | — | **ไม่มี `loading.tsx` / `error.tsx` สำหรับ `/campaign`, `/missions`, `/runs/[runId]`, `/campaigns/[campaignId]`, `/target`** — หน้าหลักของเกมไม่มีสถานะ "กำลังโหลด" เลย |

### 6.5 แผงหลักฐาน (ใช้ร่วมกันทั้งสองประตู)

`evidence-view` — ว่าง: "No evidence collected yet" · เมื่อมีของ 6 บล็อกเรียงกัน:

| # | บล็อก | testid |
|---|---|---|
| 1 | Current browser action | `evidence-current` · `evidence-current-action` · `evidence-current-status` |
| 2 | Screenshot | `evidence-screenshot` · `evidence-screenshot-image` |
| 3 | Action history | `evidence-history` / `evidence-history-empty` |
| 4 | Errors and console | `evidence-errors` / `evidence-errors-empty` · `evidence-console` |
| 5 | Expected against actual | `evidence-expectation` / `evidence-expectations-empty` |
| 6 | Evidence supporting the conclusion | `evidence-artefacts` / `evidence-artefacts-empty` |

**แผงหลักฐานไม่มีปุ่มเลย — อ่านอย่างเดียว** วิธีเปลี่ยนสิ่งที่มันแสดงคือไปใช้คำสั่ง
บล็อก `inspected-action` ("The last action") ปรากฏเหนือแผงเมื่อสั่ง *Inspect the previous action*

### 6.6 รายงานรอบเดียว `/runs/[runId]`

`report` → `report-header` (`report-title`, `report-run-id`, `report-objective`, `report-status`, `report-status-phrase`, `report-summary`) · `report-no-finding` · `report-steps-panel` / `report-steps` · `report-repro-panel` / `report-repro-steps` · `report-checks-panel` / `report-checks` · `report-evidence-panel` / `report-evidence` · `report-next-panel` (`report-next-step`, `report-stop`) · `report-finding` (`report-finding-description`, `report-severity`, `report-confidence`, `report-verification-status`, `report-classification`, `report-confidence-note`, `report-severity-note`, `report-review`, `report-reviewed-by`, `report-expected`, `report-actual`, `report-check`)

> ⚠️ **หน้านี้ไม่มีลิงก์กลับไปที่การล่าค้น** นอกจาก "← All missions" เท่านั้น
> ผู้เล่นที่รันเสร็จแล้วกดดูรายงาน **จะหลุดออกจากเกมกลางคัน** — ไม่มีทางกลับไปที่ `/campaign` เลย

### 6.7 รายงานทั้งรอบ `/campaigns/[campaignId]`

`campaign-report` → `campaign-report-header` (`report-shields`, `report-remaining`, `report-findings-count`, `report-reports-count`, `report-pool-left`) · `report-shield-section` / `report-shield-list` / `report-shield-{raidId}` · `report-waves-section` / `report-wave-list` · `report-findings-section` / `report-finding-list` / `report-finding-{runId}-{checkIndex}` / `report-finding-link-{runId}` / `report-findings-empty` · `report-unreached-section` / `report-unreached-list` / `report-unreached-{raidId}` / `report-unreached-empty` · `report-empty-wave-list` · `report-clue-section` / `report-clue-list`

**จุดที่ดีของรายงานนี้:** `report-wave-list` เป็น **ที่เดียวในเกม** ที่แสดงสายโซ่ว่า wave ไหนตาม wave ไหน ("· follows {parentRunId}")
→ ถ้าจะทำให้ผู้เล่นเห็นสายโซ่ (ข้อ E) ให้ยกรูปแบบนี้ไปใช้ที่หน้าการล่าค้น

**ข้อมูลที่มีในเฟรมแต่ยังไม่ถูกวาด:** `report.won` · `boss.won` · `startedAt` · `completedAt` · รายละเอียดของ `reports[]` (ตอนนี้แสดงแค่จำนวน)
→ ข้อมูลเหล่านี้พร้อมสำหรับหน้าชนะ (ข้อ F) แล้ว ไม่ต้องไปเพิ่มข้อมูลใหม่

---

## 7. ทำไมตอนนี้มันยังไม่ใช่เกม และทำไม UX จึงงง

นี่คือส่วนที่สำคัญที่สุดของเอกสาร เพราะพีเอ็มได้บอกตรง ๆ ว่า *"มันไม่เป็นเกมเลย UX งงมาก ไม่สนุก"*
คำวิจารณ์นั้นถูก และมีเหตุผลเฉพาะ **7 ข้อ** พร้อมหลักฐานจากภาพจริง และมี **3 ข้อบกพร่องจริง** ที่เจอระหว่างอ่านโค้ด (§7.8)

### 7.0 หลักฐานจากภาพจริง

ภาพทั้ง 4 อยู่ใน `screenshots/play/` (ถ่ายด้วย `node tools/shots.mjs`)

- `landing.png` — หน้าแรก
- `missions.png` — หน้าเลือกภารกิจ
- `hunt.png` — **หน้าการล่าค้น (สำคัญที่สุด)**
- `arena.png` — **ประตูภารกิจ (สำคัญที่สุด)**

### 7.1 ปัญหา 1 — หน้าจอเป็น "ตารางของแผง" ไม่ใช่ "ที่ที่มีสิ่งให้ทำ"

`hunt.png` มี **10 ภาค** เรียงกันเป็นกริด 2 คอลัมน์ (ซ้าย 4 · ขวา 6) แต่ละภาคเป็นกล่องเทาเข้มขนาดเดียวกัน ไม่มีอะไรเด่นกว่ากันเลย
สายตาของผู้เล่นไม่มีที่จะไปจับ

> **หลักฐาน:** คอลัมน์ซ้ายทำให้ *The market* (6 เบาะยาว) และ *Cards* (การ์ดเต็มรายละเอียด) **ยาวเป็นครึ่งหน้าจอ** ขณะที่ *AI Squad* มี 4 ใบเล็ก ๆ ที่ขึ้นว่า "Idle" ทั้งสี่อัน และ *The shields* มีแค่ 5 บรรทัด
> ผู้เล่นที่เพิ่งเข้ามา **ไม่มีทางรู้ว่าต้องทำอะไรก่อน** เพราะทุกอย่างเท่ากันหมด

### 7.2 ปัญหา 2 — "ทำอะไรต่อ" ถูกซ่อนอยู่ในรายการคำสั่งที่เป็นตัวเลือกที่ 7

`arena.png` เปิดมา สิ่งที่ต้องทำคือ **"Prepare the run"** แต่มันเป็นแค่ปุ่มหนึ่งใน **7 ปุ่ม** ในกล่อง "Your command"
(`run-prepare` + คำสั่ง 6 คำสั่ง) ปุ่มอีก 6 ปุ่ม **เข้ม** (ใช้ไม่ได้) แต่ละปุ่มมีเหตุผลยาว 2 บรรทัด (อังกฤษ + ไทย)

> **ผล:** ผู้เล่นต้อง **อ่าน 4 แผง** เพื่อรู้ว่ามีแค่ 1 ทางที่ทำได้
> นี่คือ "งง" ในรูปแบบที่บังคับให้เกิด — และมัน **แพงกว่าที่จำเป็น** เพราะคำสั่งที่ใช้ไม่ได้ 5 คำสั่งไม่ได้ทำอะไรเลยนอกจากอธิบายว่าทำไม
> (เหตุผลของคำสั่งที่ใช้ไม่ได้ **มีค่า** — เพราะมันบอกว่าเกมไม่ได้ทำงานเสีย แต่ **ไม่จำเป็นต้องอยู่ในกล่องเดียวกับปุ่มที่ใช้ได้**)

### 7.3 ปัญหา 3 — ไม่มี "จังหวะ" ของเกมเลย

| สิ่งที่เกมควรมี | มีอยู่จริงไหม |
|---|---|
| เริ่มเกม / นับถอยหลัง | บอสมี 5 เกราะ แต่ **ไม่เคยเห็นเกราะแตก** — เพราะเกราะพังจากข้อมูลในฐานข้อมูล ไม่ใช่จากแอนิเมชัน |
| ชนะ / แพ้ | ไม่มีหน้าจอชนะ ไม่มีจังหวะชนะ — มีแค่ข้อความ "Every shield is broken. The hunt is won." |
| แพ้ / เสียแต้ม | ไม่มี — กองกำลังหมดก็แค่บอกว่าเหลือ 0 |
| ของตกแต่ง / loot | ไม่มี — รายงาน bug ถูกซ่อนไว้ในลิงก์เล็ก ๆ ท้ายรายงาน |
| เสียง / ภาพเคลื่อนไหว | ไม่มีเลย |
| เสียงงาน (feedback) | ไม่มี — ทุกอย่างเป็นตัวหนังสือ 2-3 บรรทัด |
| คะแนน / เลเวล / รางวัล | ไม่มี |

> **หมายเหตุเรื่องแถบกองกำลัง:** `campaign-pool-bar` กว้างเท่า `spent / total` — คือ **เติมขึ้น** เมื่อใช้
> แถบ HP ของบอสควร **ลดลง** เมื่อใช้ แถบที่เติมขึ้นอ่านเป็น "ความคืบหน้า" ไม่ใช่ "พลังชีวิต"
> (ความหมายนี้ไม่ได้ถูกระบุไว้ในโค้ด — ดูข้อ B)

### 7.4 ปัญหา 4 — ความตื่นเต้นถูกกลืนด้วยตาราง

ตลาดเบาะมี 6 แถว แต่ละแถวมี: คำถาม EN + TH + "6 actions · this one may change the shop: 1 write, 5 read" + เหตุผล + ปุ่ม
ผู้เล่นอ่าน 6 แถวนี้แล้ว **ต้องคำนวณเองว่าจะซื้ออันไหน** — หน้าจอไม่ได้ช่วยอะไรเลย

> **โอกาสที่เสียไป:** เกมนี้มีข้อมูลพอที่จะทำ **"เบาะที่แนะนำ"** ได้ (ดู §8 ข้อ J)
> แต่ตอนนี้ข้อมูลที่มีถูก **แสดงเป็นตาราง** แทนที่จะถูกใช้

### 7.5 ปัญหา 5 — ศัพท์ของเกมกระจาย ไม่มีคำเดียวที่ทำงานเป็นวงจร

หน้าเดียวกันใช้คำพร้อมกัน: `the hunt` · `raid` · `wave` · `probe` · `lead` · `card` · `shield` · `boss` · `pool` · `look` · `clue` · `board` · `finding` · `report`

ผู้เล่นที่เพิ่งเข้ามาเจอ **"Buy this probe"** (คำว่า probe) แต่ใต้เขียนว่า **"6 actions · this one may change the shop"** (คำว่า lead)
แล้วมีบัตรที่เป็น **"card"** ที่ต้อง **"Prove this again"** แล้ว **"Confirm"** แล้ว **"Pin to my board"**
แล้วมี **"The waves"** ที่คือรายการ run

**และภาษาไทยก็ไม่ตรงกับภาษาอังกฤษ — มี 2 คู่ที่ขัดกันเอง:**

| สิ่งเดียวกัน | คำที่ใช้ | อยู่ที่ไหน |
|---|---|---|
| **เกราะของบอส** | **"เกราะ"** (4 ที่) vs **"โล่"** (1 ที่) | `campaign/page.tsx:42,66` · `campaigns/[campaignId]/page.tsx:45` vs `commands.ts:172` |
| **การล่าค้นทั้งรอบ** | **"การล่าคืน"** — **แก้แล้ว 2026-11-21 (D-146)** ✅ — ตอนนี้โค้ดพูดคำเดียวทั้งหมด ✅ (หน้าแรก ✅ · การ์ด "ทำอะไรต่อ" ✅ · หน้าจอชนะ ✅ · สถานะกำลังโหลด ✅ · แถบนำทางร่วม ✅) และคำเก่า *"การล่าค้น"* อยู่ใน**ทะเบียนคำที่เลิกใช้** (`RETIRED_GAME_WORDS` ✅) พร้อม**การ์ดที่เดินไปตรวจโค้ดทั้งบ้าน** ✅ ✅ (ตอนที่เอกสารนี้เขียนไว้ ยังเหลือจุดเดียวที่ใช้คำเก่า ✅ แต่ระหว่างนั้นมีไฟล์ใหม่ที่หยิบคำเก่ามาจากเอกสารนี้ ✅ — ตอนนี้แก้ครบ ✅ ✅) |

ชื่อคำสั่งก็ยัง **ไม่มีภาษาไทยที่แสดง** — `labelTh` ถูกเขียนไว้ครบทุกคำสั่งใน `src/domain/arena/commands.ts` แต่ `command-area.tsx` วาดแค่ `labelEn`
(คำอธิบาย/เหตุผล **มี** ภาษาไทยและถูกวาดจริง — ดูบรรทัด 78–80 ของ `command-area.tsx`)
→ ผู้เล่นภาษาไทยเห็น **ชื่อ** คำสั่งเป็นภาษาอังกฤษทั้ง 6 คำสั่ง ส่วนคำอธิบายเป็นไทย

> **ผล:** เกมนี้มีศัพท์ 14 คำ แต่ผู้เล่นจำได้ 2-3 คำ และ **ไม่มีคำไหนที่ทำหน้าที่เป็น "คำสั่ง"** ของผู้เล่นจริง ๆ

### 7.6 ปัญหา 6 — "rule vs value" ซึ่งเป็นหัวใจของเกม ถูกซ่อนไว้ใต้คำว่า "verified"

การ์ดในภาพเขียนว่า:

> `the total equals the sum of the lines above it` … `stands as: **verified**`

"verified" คือคำที่**ไม่บอกอะไร** — ไม่บอกว่าเป็นบั๊กยืนยันแล้ว (กฎ) หรือแค่ข้อสงสัย (ค่า)
ผู้เล่นจึงไม่รู้ว่าเขากำลัง "ชนะบอส" หรือ "เจอแต่ยังไม่รู้"

> **โอกาสที่เสียไป:** `strength` (`rule` | `value`) **มีอยู่แล้วในข้อมูล** และเป็นตัวแยกระดับความรุนแรงของทั้งเกม
> นี่คือ **ของแถมที่ถูกทิ้งไปโดยไม่ได้ใช้**
> (และข้อเท็จจริงที่ทำให้เรื่องนี้สำคัญขึ้น: **4 ใน 5 raid ทำได้แค่ `suspected_defect`** — ดู §4.10)

### 7.7 ปัญหา 7 — เส้นทาง "โลกเว็บ" เป็นเพียง iframe ที่ไม่ได้เล่น

`arena.png` แสดงร้านจริงใน iframe — ผู้เล่นเห็นร้าน แต่ **คลิกในร้านไม่ได้ผลกับเกม** เพราะรันจริงเกิดในเบราว์เซอร์ของ runner
นอกจากนี้ iframe แสดง **สีขาวแบบหน้าเว็บจริง** ตัดกันกับธีมมืดของเกมอย่างรุนแรง
→ ตาของผู้เล่นถูกดึงไปที่กล่องขาว ๆ ซึ่งเป็นส่วนที่ **ไม่ใช่ตัวเกม** (และเป็นส่วนที่ **คลิกไม่ได้**)

> **แก้ครึ่งที่ "เห็น" ได้แล้ว — 2026-11-20 (M10-T10, D-139)** — หน้าของร้านยังเป็น **สีขาวตามที่ร้านวาดไว้** เพราะร้านคือเป้าหมายที่กำลังทดสอบ: ผู้เล่นต้องทำซ้ำบั๊กด้วยมือ (D-023 rule 3) สิ่งที่เห็นต้องเป็นสิ่งที่ร้านส่งมา
> สิ่งที่แก้คือ **กรอบของเกม**: เดิมหน้าเว็บของร้านถูกวางลงบนพื้นมืดตรง ๆ เหมือนรูโหว่ในเกม → ตอนนี้มี **แถบบอกว่านี่คืออะไร** ("The target under test" / "เป้าหมายที่กำลังทดสอบ") และ **กรอบของสนาม** รอบหน้าเว็บ → หน้าขาวอ่านเป็น "จอของเป้าหมาย" ไม่ใช่รูโหว่ของเกม
> คำในแถบอยู่ที่ `WEB_WORLD_FRAME` ใน `src/domain/missions/web-world.ts` (หน้าเว็บไม่เขียนคำเอง) · พิสูจน์แล้ว 6 mutations, 6 แดง (`tools/proofs/m10-web-world-frame-mutation-proof.py`) · เทสต์ 6 ข้อ (`tests/unit/web-world-frame.test.ts`)
>
> **ครึ่งที่เหลือคือ "คลิกได้"** — ให้การคลิกในร้านขับเกมได้ → ต้องขอคำวินิจฉัยจาก PM ก่อน เพราะมันแตะทั้ง D-035 (แผนต้องมีคนอนุมัติ) และขอบเขตของ browser runner (D-023 rule 4)
>
> ✅ **ครึ่งที่เหลือปิดแล้ว 2026-11-21 (D-152)** ✅ ✅ — พี่เลือกว่า **"คลิก = ข้อเสนอ"** ✅ ✅ (ไม่ใช่ *"คลิก = ขั้นตอนของแผน"* ✅ ✅) → ตอนนี้**คลิกในร้านทำให้เกมขยับจริง** ✅ ✅: เบราว์เซอร์จับคลิกในเฟรม ✅ ✅ แล้วสนาม**ทำแผนจากคลิกนั้น** ✅ ✅ แล้ว**แสดงแผนเหมือนแผนทุกแผน** ✅ ✅ (ทุกขั้น ทำอะไรได้ และทำไม ✅ ✅) และ**คนอนุมัติก่อนเหมือนเดิม** ✅ ✅ — **ประตูอนุมัติไม่ขยับ** ✅ ✅ (D-035 ✅ ✅) และ**ชุดการกระทำไม่ขยับ** ✅ ✅ (มีแต่ `navigate` · `click` · `screenshot` ✅ ✅ ที่ runner มีอยู่แล้ว ✅ ✅) และแผนนี้**ไม่อ้างอะไร** ✅ ✅ — ไม่มี check ✅ ✅ จึง**คืน finding ไม่ได้** ✅ ✅ (กติกาเดียวกับ "มองไว้" ✅ ✅ — M10-T1 ✅ ✅) และ**บอกได้ว่าใครสั่ง** ✅ ✅ — โหมดคือ `player` ✅ ✅ ไม่ใช่ `scripted` ✅ ✅ (rule 8 ✅ ✅)

### 7.8 ข้อบกพร่องจริง 3 ข้อที่เจอระหว่างอ่านโค้ด

สามข้อนี้ไม่ใช่ "ความรู้สึก" — เป็น **ข้อบกพร่องที่ทำให้เกมเล่นไม่ได้ตามที่ออกแบบไว้**

| # | บกพร่อง | หลักฐาน | ผลต่อผู้เล่น |
|---|---|---|---|
| **1** | **"มองไว้" ทั้ง 5 อันซื้อไม่ได้** | `leads.ts` เก็บ `LOOKS` แยกจาก `LEADS` · `findLead()` ค้นแค่ใน `LEADS` (`leads.ts:378`) · `lead-market.ts:190-191` `prepare(leadId)` เรียก `findLead` → ของที่เป็น "มองไว้" ได้ `UNKNOWN_LEAD` · **API มีแค่ `action: 'buy'` + `leadId`** ไม่มี action สำหรับ "มองไว้" เลย (`api/campaigns/route.ts:58,137`) · `LookCard` ไม่มีปุ่ม (`campaign-client.tsx:760-773`) | ตลาดแสดงของ 5 ชิ้นพร้อม **ราคา** แต่ซื้อไม่ได้ ดูเหมือนกดแล้วไม่มีอะไรเกิดขึ้น → **ความรู้สึกว่า "เกมไม่ตอบสนอง"** |
| **2** | **คำสั่ง "Investigate this element" ซื้อเบาะอันแรกเสมอ** | `campaign-client.tsx:548,551` → `buy(view.market[0]?.id ?? '')` | ผู้เล่นกดคำสั่งที่ดูเหมือนทั่วไป แต่ได้เบาะ **อันแรกในตลาด** ไม่ใช่อันที่กำลังมอง → กดผิดของโดยไม่รู้ตัว |
| **3** | **ไม่มีปุ่มยืนยันในพื้นที่คำสั่ง** | `command-area.tsx` — ปุ่มที่ใช้ได้ **เรียก handler ทันที** ไม่มีขั้นยืนยัน | ข้อ 2 จึงเริ่ม "ซื้อ" เบาะทันทีโดยผู้เล่นไม่ได้เลือก — ขัดกับ D-035 ใน **ความรู้สึก** (แม้ตัวโค้ดจะยังถามยืนยันในขั้นถัดไป) |

> ข้อ 1 และ 2 เป็น **ข้อบกพร่องที่ควรแก้ก่อนงาน UX** — เพราะงาน UX ที่วางไว้ใน §8 จะสร้างอินเทอร์เฟซใหม่ที่อาจซ่อนข้อบกพร่องเหล่านี้ไว้ใต้เลเยอร์ใหม่ ซึ่งแย่กว่าเดิม

> ✅ **ข้อ 1 แก้แล้ว — 2026-11-19 (M10-T1, D-125)** — วัดโค้ดจริงอีกครั้งก่อนลงมือ: ยังเป็นจริงทุกข้อ ✅ (ไม่มี `findLook` · เส้นทางเซิร์ฟเวอร์รับแค่ `leadId` · `LookCard` ไม่มีปุ่ม · และ **รายการ "มองไว้" ไม่มีเทสต์เลย**) ✅ ตอนนี้ **ซื้อได้จริง** ✅ — `findLook` เพิ่มแล้ว ✅ · เส้นทางเซิร์ฟเวอร์มี action `peek` ✅ · `LookCard` มีปุ่ม ✅ · แถวในฐานข้อมูลมีคอลัมน์ `look_id` ของตัวเอง (migration v7, เพิ่มอย่างเดียว) ✅ · และ **มองไว้เข้า raid ไม่ได้** ✅ — เป็นการ **แอบดู** ไม่ใช่ความพยายาม ✅ ดังนั้น raid ที่ถูกมองไว้ **ไม่ยอม clue** ✅ และคลื่นนั้น **ไม่นับเป็น wave ของ raid** ✅
>
> ✅ **หลักฐาน** — 19 mutations, 19 แดง (`tools/proofs/m10-mutation-proof.py`) ✅ · เทสต์ 17 ข้อ (`tests/unit/quick-look.test.ts`) ✅
>
> ✅ **ข้อ 2 และ 3 แก้แล้ว** — คำสั่ง "Investigate this element" **ซื้อเบาะที่ผู้เล่นเลือก** ✅ ไม่ใช่เบาะอันแรก ✅ (M10-T2 ✅ ✅) และพื้นที่คำสั่ง**ยืนยันก่อนเริ่มซื้อ** ✅ ✅ (M10-T3 ✅ ✅) — โดยขั้นที่เพิ่มคือการยืนยัน**คำสั่ง** ✅ ไม่ใช่การยืนยัน**แผน** ✅ (แผนยังต้องมีคนอนุมัติ — D-035 ✅ ✅) ✅

### 7.9 ช่องว่างอื่นที่ควรรู้ (ยังไม่ใช่บั๊ก แต่เป็นจุดที่เกมหลุด)

| ช่องว่าง | ที่ไหน |
|---|---|
| **ไม่มี "Step 3 of 3"** | `/missions` และ `/target` เขียน "Step 1 of 3" · `/arena` เขียน "Step 2 of 3" — แต่**ไม่มีหน้าจอไหนเป็นขั้นที่ 3** — **แก้แล้ว 2026-11-21 (M10-T11, D-140)**: รายงานของรันคือขั้นที่ 3 ✅ (รันเกิดขึ้นแล้ว และนี่คือสิ่งที่มันเจอ) ✅ หน้ารายงานจึงเขียน "Step 3 of 3" ✅ และ**รันที่มาจากการล่าค้นย้อนกลับไปที่การล่าค้นนั้นได้** ✅ (ชื่อการล่าค้นมาจากแถวของรันเอง ✅ · ลิงก์มีเฉพาะรันที่**เคย**อยู่ในการล่าค้น ✅ ✅) |
| **รายงานรอบเดียวไม่มีทางกลับไปที่การล่าค้น** | `/runs/[runId]` มีแค่ "← All missions" — ไม่มีลิงก์ไป `/campaigns/{id}` — **แก้แล้ว 2026-11-21 (D-140)**: มี "← Back to the hunt" ✅ เมื่อรันนั้นเป็นของการล่าค้น ✅ ✅ |
| **หน้าการล่าค้นไม่มีสถานะโหลด** | ไม่มี `loading.tsx` สำหรับ `/campaign` (มีแค่ที่ประตูภารกิจ) — หน้าหลักของเกมไม่มีอะไรบอกว่ากำลังมา — **แก้แล้ว 2026-11-21 (M10-T12, D-141)**: มี `src/app/campaign/loading.tsx` ✅ เป็นโครงเดียวกับหน้าจอจริง (คอลัมน์เดียวกัน ✅ และสถานะเดียวกันที่จะได้ ✅) · พูดว่ากำลังรออะไร ✅ ทั้งสองภาษา ✅ · **ไม่ตอบแทนชื่อของภาคจริง** ✅ (`campaign-pool` ✅ `campaign-market` ✅ `campaign-command-area` ✅ `next-move-card` ✅) · และ**ไม่มีตัวเลข** ✅ เพื่อไม่ให้มีใครเข้าใจผิดว่าเป็นตัวเลขของการล่าค้น ✅ |
| **กระดานไม่มีปุ่มบันทึกและไม่มี empty state ของรายการหมุด** | เขียนทันทีลง `localStorage` เงียบ ๆ (ดู §6.2) — **แก้แล้ว 2026-11-21 (D-144)**: กระดาน**ตอบว่าเก็บได้หรือไม่ได้** ✅ (`writeBoard` ตอบกลับ: เก็บไว้ ✅ · เบราว์เซอร์ไม่ให้เก็บ ✅ · เบราว์เซอร์ปฏิเสธ ✅ · ไม่มีใครให้เก็บ ✅) และกระดาน**พูดออกไป** บนหน้าจอ ✅ — เดิมเบราว์เซอร์ที่ไม่ให้เก็บ (privacy mode) **กลืนโน้ตทุกอันไปเงียบ ๆ** ✅ และ**รายการหมุดมีอยู่เสมอ** ✅ พร้อมบอกว่า"ยังไม่มีอะไรถูกหมุด" ✅ (เดิมรายการหมุดโผล่มาเฉพาะตอนมีของ ผู้เล่นจึงแยกไม่ออกว่ากระดานทำหายของหรือไม่เคยมี) ✅ · พิสูจน์แล้ว 8 mutations, 8 แดง (`tools/proofs/m10-board-keep-mutation-proof.py`) ✅ · เทสต์ 6 ข้อ (`tests/unit/board-keep.test.ts`) ✅ + e2e เดินกระดานในเบราว์เซอร์จริง ✅ |
| **หน้าจอไม่มีแถบนำทางร่วม** | `layout.tsx` ไม่มี nav — ทุกหน้าจอต้องเดินมาจากลิงก์เฉพาะ — **แก้แล้ว 2026-11-21 (D-145)**: `layout.tsx` วาดแถบประตูของเกม ✅ · ประตูสี่บานมาจาก**รายการเดียว** (`src/domain/arena/doors.ts`) ✅ — การล่าคืน · ภารกิจ · เลเวล · ของที่คุณมี ✅ · **ทุกหน้าจอมีแถบเดียวกัน** ✅ ✅ · แถบนี้**ขัดกับ DESIGN.md** ✅ ที่เขียนว่า *"ไม่มีแถบนำทางร่วม"* — **PM ตัดสินใจ: GAME.md ชนะ** ✅ (แก้ DESIGN.md แล้ว และบันทึกข้อขัดกันไว้ที่ **D-145** ✅) ✅ |

### 7.10 สรุปการวินิจฉัย

| | ปัญหา | ระดับ |
|---|---|---|
| 1 | 10 ภาคเท่ากัน ไม่มีจุดสนใจ | โครงสร้าง |
| 2 | สิ่งที่ต้องทำถูกฝังในรายการคำสั่ง 7 ปุ่ม | โครงสร้าง |
| 3 | ไม่มีจังหวะของเกม (เริ่ม/ชนะ/แพ้/เสียง) · แถบกองเติมขึ้นแทนที่จะลด | บรรยากาศ |
| 4 | ข้อมูลดี ๆ ถูกแสดงเป็นตาราง | การนำเสนอ |
| 5 | ศัพท์ 14 คำ · ไทยกับอังกฤษไม่ตรงกัน · ชื่อคำสั่งไม่มีไทย | ภาษา |
| 6 | rule vs value ถูกซ่อนใต้คำว่า "verified" | ความหมาย |
| 7 | โลกเว็บขาว ๆ ดึงสายตาออกจากเกม | ภาพ |
| **+3** | **ข้อบกพร่องจริง: มองไว้ซื้อไม่ได้ · คำสั่งซื้อเบาะผิดอัน · ไม่มีขั้นยืนยันในพื้นที่คำสั่ง** | **ต้องแก้** |

> **สาเหตุรวม:** เกมนี้ถูกสร้างเหมือน **เครื่องมือ** ไม่ใช่เกม
> ทุกอย่างถูกต้อง ทุกอย่างมีเหตุผล และ **ทุกอย่างเท่ากันหมด**
> เกมที่สนุกต้องมี **สิ่งที่สำคัญกว่าสิ่งอื่น** และ **การเปลี่ยนแปลงที่มองเห็นได้**

---

## 8. ข้อเสนอปรับ UX (เรียงตามความสำคัญ)

แต่ละข้อ: **อะไรเปลี่ยน · ทำที่ไหน · ห้ามพังอะไร · วัดด้วยอะไร**

> **อ่านก่อน:** ข้อเสนอ **ข้อ 0** คือการแก้ข้อบกพร่องจริง 3 ข้อจาก §7.8 — ควรทำ **ก่อน** ข้ออื่นทั้งหมด
> เพราะถ้าแก้ UI ก่อน อินเทอร์เฟซใหม่จะ **ซ่อน** ข้อบกพร่องเหล่านี้ไว้ใต้เลเยอร์ใหม่ (แล้วแก้ยากขึ้นและแพงขึ้น)

---

### ข้อ 0 — แก้ข้อบกพร่องจริง 3 ข้อก่อน (ไม่ใช่งาน UX แต่คือพื้นฐานของมัน)

| # | แก้อะไร | ทำที่ไหน | ขนาด |
|---|---|---|---|
| **0.1** | ✅ **เสร็จแล้ว 2026-11-19 (M10-T1, D-125)** — ทำให้ "มองไว้" ซื้อได้ — ต่อ `Look` เข้ากับเส้นทางเตรียมแผน แล้วให้ UI มีปุ่ม | `src/domain/campaign/leads.ts` (เพิ่ม `findLook`) + `src/runner/orchestrator/lead-market.ts` (`prepare` → รับ lead **หรือ** look) + `src/app/api/campaigns/route.ts` (เพิ่ม action `peek`) + `src/app/campaign/campaign-client.tsx` (`LookCard` ใส่ปุ่ม) + `src/db/migrations.ts` (v7: คอลัมน์ `look_id`) | กลาง · **เสร็จแล้ว** |
| **0.2** | คำสั่ง "Investigate this element" ต้องซื้อ **เบาะที่ผู้เล่นเลือก** ไม่ใช่อันแรก — หรือเปลี่ยนข้อความคำสั่งให้บอกตรง ๆ ว่ามันซื้ออันแรก | `src/app/campaign/campaign-client.tsx:548,551` + `src/domain/arena/commands.ts` (คำอธิบาย `saysEn`/`saysTh` ตอนนี้บอกว่า *"ซื้อเบาะแรกในตลาด"* — ซึ่ง **ตรงกับความจริง** แต่ **ชื่อ** คำสั่งว่า "สืบสวนส่วนนี้" ทำให้ผู้เล่นเข้าใจว่ากำลังสืบสวน "ส่วนนี้" ทั้งที่ไม่มีส่วนไหนถูกเลือก) | เล็ก |
| **0.3** | พื้นที่คำสั่งต้องมี **ขั้นยืนยัน** ก่อนที่จะเริ่มซื้อ — ให้ผู้เล่นเห็นว่าจะได้อะไรก่อนกด | `src/app/_components/command-area.tsx` + `campaign-client.tsx` | กลาง |

**ห้ามพัง** — ข้อ 0.3 ต้อง **ไม่** ข้ามขั้นยืนยันแผนของ D-035 (แผนยังต้องมีคนอนุมัติ) — ขั้นที่เพิ่มคือการยืนยัน**คำสั่ง** ไม่ใช่การยืนยัน**แผน**
**วัดด้วยอะไร** — e2e 3 ข้อ: (1) กดซื้อที่ `campaign-looks` แล้วได้แผนมา · (2) กดคำสั่ง `investigate` แล้วได้เบาะ **ที่เลือก** ไม่ใช่ `market[0]` · (3) กดคำสั่งแล้วเห็นขั้นยืนยันก่อนเริ่มซื้อ

---

### A. การ์ด "ทำอะไรต่อ" หนึ่งใบ — จุดสนใจเดียวของหน้าจอ

**อะไรเปลี่ยน** — เพิ่มการ์ดใหญ่ 1 ใบด้านบนของทุกหน้าจอ เรียกว่า *"Next move"* มีพื้นที่เดียวที่ผู้เล่นต้องตัดสินใจ:

| สถานะ | การ์ดบอกว่า |
|---|---|
| ยังไม่เริ่ม | "เริ่มการล่าค้น — กองกำลัง 150 การกระทำ" + ปุ่มเริ่ม |
| กำลังเลือกเบาะ | "เลือกเบาะ 1 อันจากตลาด — เหลือ 150 การกระทำ" + ปุ่มซื้อ |
| กำลังรัน | "กำลังรัน… ขั้นที่ 3 จาก 9" + แถบความคืบหน้า |
| มีการ์ดรอพิสูจน์ | "การ์ด 1 อันรอการพิสูจน์ — พิสูจน์ซ้ำ (ใช้ 7 การกระทำ)" |
| เสร็จแล้ว | "raid นี้พร้อม — ไปที่ raid ถัดไป" |

**ทำที่ไหน** — `src/app/campaign/campaign-client.tsx` (หน้าการล่าค้น) + `src/app/arena/[missionId]/page.tsx` (ประตูภารกิจ) + คำนวณ state ใน `src/domain/` (บริสุทธิ์ ทดสอบได้โดยไม่ต้องเปิดเบราว์เซอร์)

**ห้ามพัง** — การ์ดนี้ **ห้าม** เป็นที่ที่ตัดสินใจแทนผู้เล่น ต้องมีปุ่ม "ดูอื่น" เสมอ · ต้องไม่ข้ามขั้นยืนยันแผน (D-035) · ต้องไม่ซ่อนคำสั่งอื่น ถ้าซ่อนต้องยังเข้าถึงได้

**วัดด้วยอะไร** — e2e: หน้าจอแรกมี `data-testid="next-move"` เสมอ และมันบอก **1 คำสั่ง** เดียวที่ทำได้

---

### B. บอสและกองกำลัง ต้อง "เห็น" เป็นแถบชีวิต

**อะไรเปลี่ยน** — เกราะ 5 อันกลายเป็นแถบ HP ของบอส (แถวเดียว 5 ช่อง) เรียงตาม `RAID_ORDER`
ช่องที่**พังแล้ว** = แตก / หรือเป็นสีที่ต่างออกมาชัด · ช่องที่**กำลังเล่น** = มีกรอบกะพริบ · ช่องที่**ยังไม่ไป** = จาง

กองกำลัง 150 = แถบเดียวที่ **เหลือน้อยลงเรื่อย ๆ** และ**เปลี่ยนสี**เมื่อต่ำกว่า 30
> **สิ่งที่ต้องกลับด้าน:** แถบ `campaign-pool-bar` ปัจจุบันกว้างเท่า `spent / total` = **เติมขึ้น**เมื่อใช้
> ต้องเปลี่ยนเป็น `remaining / total` = **ลดลง** — ไม่งั้นแถบที่ดูเหมือน HP จะอ่านผิดทาง

**ทำที่ไหน** — `campaign-boss` + `campaign-pool` ใน `campaign-client.tsx`; ตัวเลขมาจาก `CampaignState` อยู่แล้ว (`boss.broken`, `budget.remaining`) — **ห้ามพิมพ์ค่าคงที่**

**ห้ามพัง** — เกราะยังพังด้วยเงื่อนไขเดิมเท่านั้น (finding ที่ยื่นรายงานได้) · ต้องแสดง **ว่าเกราะพังเพราะอะไร** ไม่ใช่แค่เปลี่ยนสี · ตัวเลขที่แสดงต้องมาจาก `budget.remaining` จริง (อย่าคำนวณซ้ำใน UI)

**วัดด้วยอะไร** — e2e: `campaign-shields` แสดง x/5 · ภาพหน้าจอต้องอ่านออกว่าเกราะไหนพังแล้วโดยไม่ต้องอ่านตัวเลข · แถบกองต้อง **สั้นลง** เมื่อมีการกระทำ

---

### C. แยก "บอสโดน" ออกจาก "เบาะแสง" — ใช้ `strength` ที่มีอยู่แล้ว

**อะไรเปลี่ยน** — นี่คือข้อเสนอที่ **ได้ผลมากที่สุดต่อโค้ดที่น้อยที่สุด**

| `strength` | แสดงว่า | ใช้ที่ |
|---|---|---|
| `rule` | **"เป้าหมายขัดแย้งกับตัวเอง"** + สีแดง + ไอคอนแตก | เสียง/แอนิเมชัน "ตีผ่าน" |
| `value` | **"ยังเป็นข้อสงสัย — ต้องพิสูจน์"** + สีเหลือง + ป้าย "?" | ไม่มีแอนิเมชัน "ตีผ่าน" |

คำว่า `verified` ต้อง **หายไป** และถูกแทนด้วยคำที่บอกความหมาย

**ทำที่ไหน** — `src/app/campaign/campaign-client.tsx` (การ์ด) + `src/app/runs/[runId]/page.tsx` (รายงาน) — `strength` อยู่ใน `CampaignCardView` และ `StoredCheck` แล้ว

**ห้ามพัง** — **ห้าม** ให้ผู้เล่นเลือกได้ว่าจะเชื่อ rule หรือ value · `strength` เป็นคุณสมบัติของ **ชนิด check** ในโค้ด (D-041) ห้ามย้ายไปให้แผนหรือผู้เล่นกำหนด

**วัดด้วยอะไร** — e2e: การ์ด `rule` และการ์ด `value` แสดงข้อความต่างกัน · unit: `checkStrength` เท่าเดิม

---

### D. ศัพท์เดียวสำหรับการกระทำทั้งหมด

**อะไรเปลี่ยน** — เลือกคำเดียวแทน `probe` / `lead` / `test` และใช้ให้เหมือนกันทุกที่
ข้อเสนอ: **"ทดสอบ" (test)** เป็นสิ่งที่ผู้เล่นซื้อ · **"เบาะ" (lead)** เป็นสิ่งที่อยู่ในตลาด · **"การ์ด" (card)** คือผลที่ได้ · **"คลื่น" (wave)** คือรอบการทำงาน

เพิ่ม **กฎการใช้คำ** ลงในเอกสารนี้: คำใดใช้ใน UI ต้องตรงกับคำในโค้ด และ **ห้ามใช้คำใหม่ใน UI ที่ไม่มีใน `docs/DECISIONS.md`**

> ✅ **กฎนี้เขียนลงเอกสารนี้แล้ว 2026-11-21 (D-150)** ✅ ✅ — ดู **กฎการใช้คำ** ด้านล่าง ✅ ✅

**กฎการใช้คำ** (บังคับตั้งแต่ 2026-11-21 — D-150) ✅ ✅

1. **คำของเกมเขียนไว้ที่เดียว** ✅ ✅ — `src/domain/arena/vocabulary.ts` ✅ ✅ คือบ้านเดียวของคำที่ผู้เล่นต้องเข้าใจ ✅ ✅ ไฟล์ไหนที่จะพูดคำนั้น **ถาม** จากตาราง ✅ ✅ ห้ามพิมพ์คำนั้นด้วยมือ ✅ ✅ และ**การ์ดเดินไปตรวจทุกไฟล์ใน `src/`** ✅ ✅ — ถ้ามีไฟล์ไหนเขียนคำของเกมด้วยมือ การ์ดจะแดง ✅ ✅
2. **คำที่ใช้ใน UI ต้องตรงกับคำในโค้ด** ✅ ✅ — เช่น ถ้าโค้ดเรียกสิ่งที่ผู้เล่นซื้อว่า `probe` ✅ ✅ หน้าจอต้องพูดว่า *"probe"* ✅ ✅ ไม่ใช่ *"lead"* ✅ ✅ และไม่ใช่ *"test"* ✅ ✅
3. **ห้ามใช้คำใหม่ใน UI ที่ไม่มีใน `docs/DECISIONS.md`** ✅ ✅ — คำใหม่ทุกคำต้องมีที่ลงทะเบียนก่อน ✅ ✅ และทะเบียนนั้นคือ `GAME_WORDS` ✅ ✅ — ตัวคำที่เกม "คิดขึ้นเอง" ✅ ✅ (การล่าคืน · เกราะ · เบาะ · เบาะแสง · กองกำลัง · คลื่น · มองไว้ · หลักฐานพิสูจน์ · การตรวจทาน · กระดานนักสืบสวน · ตลาดนักสืบ ✅ ✅) มีการ์ดคุมทุกตัว ✅ ✅ ส่วนคำที่**ภาษาไทยใช้ทั่วไป** ✅ ✅ (รอบ · รายงาน · ตลาด · การ์ด · ข้อค้นพบ · raid ✅ ✅) เป็น**ภาษาเขียน** ✅ ✅ ไม่ใช่สำเนาของคำในเกม ✅ ✅

**สองช่องว่างที่เจอในโค้ดตอนนี้ (ต้องปิดในข้อเดียวกันนี้):**

| ช่องว่าง | หลักฐาน | ข้อเสนอ |
|---|---|---|
| **ชื่อคำสั่งไม่มีไทย** | `commands.ts` เขียน `labelTh` ครบ 6 คำสั่ง แต่ `command-area.tsx` วาดแค่ `labelEn` | วาด `labelTh` ด้วย (บรรทัดใต้ชื่อ) — แก้ที่ `command-area.tsx` ได้เลย ไม่ต้องแตะโดเมน |
| **เกราะ vs เกราะ** | หัวเรื่องเขียน "เกราะถูกทะลุแล้ว" แต่เหตุผลปฏิเสธคำสั่งเขียน "ทุกเกราะถูกทะลุแล้ว" | เลือกคำเดียวทั้งเกม — ข้อเสนอคือ **"เกราะ"** เพราะ `RAID_ORDER`/D-052 ใช้คำนี้ แล้วแก้ `commands.ts` ให้ตรงกัน (ห้ามเปลี่ยนชื่อที่อยู่ใน `docs/DECISIONS.md` โดยไม่บันทึก) |

**ทำที่ไหน** — `src/domain/arena/commands.ts`, `src/domain/campaign/campaign-view.ts`, `src/app/campaign/campaign-client.tsx`, `src/app/arena/[missionId]/run-panel.tsx`, `src/app/_components/command-area.tsx`

**ห้ามพัง** — คำที่ผู้เล่นต้องเข้าใจ (คำสั่ง, ราคา, ผลลัพธ์) ต้องเหมือนเดิมทุกที่ที่ปรากฏ · ห้ามแปลข้อความที่อยู่ใน `docs/DECISIONS.md` โดยไม่บันทึก

**วัดด้วยอะไร** — คำที่ซ้ำซ้อนและมีความหมายต่างกันต้องมีน้อยลง — ตรวจด้วยการ grep คำใน JSX เทียบ

> ✅ **ทำไปแล้วเป็นส่วนใหญ่** ✅ — มี**คำศัพท์กลาง** (`src/domain/arena/vocabulary.ts` ✅) ที่เก็บคำที่ผู้เล่นต้องเข้าใจไว้ที่เดียว ✅ พร้อม**ทะเบียนคำที่เลิกใช้** ✅ (`RETIRED_GAME_WORDS` ✅) และ**การ์ดที่เดินไปตรวจโค้ดทั้งบ้าน** ✅ ✅ — ชื่อคำสั่งมีไทยแล้ว ✅ (วาดทั้งสองภาษา ✅) · คำของเกราะรวมแล้ว ✅ · **คำของการล่าค้นรวมแล้ว 2026-11-21 (D-146)** ✅ ✅ (เดิมสะกดได้สองแบบ ✅ หน้าจอเดียวพูดสองคำ ✅ → ตอนนี้คำเดียว ✅ และคำเก่าอยู่ในทะเบียน ✅ ✅) ✅ — **คำของเกราะรวมแล้ว 2026-11-21 (D-147)** ✅ ✅ — ไฟล์หน้าการล่าค้นทั้ง 5 ไฟล์**ถามคำศัพท์กลาง** แทนการเขียนคำเอง ✅ ✅ และ**การ์ดที่ถือพวกเขา** ✅ โตขึ้นเป็น 7 ไฟล์ ✅ ✅ พร้อม **5 mutations, 5 แดง** ✅ ✅ — **ชื่อภาษาอังกฤษของสิ่งที่ผู้เล่นซื้อรวมแล้ว 2026-11-21 (D-148)** ✅ ✅ — พี่เลือก **"probe"** ✅ ✅ (ไม่ใช่ *"ทดสอบ" (test)* ที่ข้อเสนอในเอกสารนี้บอก ✅) → คำสั่งกับตลาด**ถามคำศัพท์กลาง** แล้ว ✅ ✅ (ภาษาไทย *"เบาะ"* ไม่ขยับ ✅ ✅) ✅ และถ้อยคำของไอเทมที่พูด *"lead"* ทั้งที่หมายถึง **เบาะแสง** ✅ ก็แก้แล้ว ✅ ✅ (โดยอีกเซสชัน ✅ ✅ พร้อมการ์ดว่าสองภาษาต้องพูดคำเดียวกัน ✅ ✅) ✅ — **ปิดข้อนี้ครบแล้ว 2026-11-21 (D-150)** ✅ ✅ — คำของเกมที่เกม "คิดขึ้นเอง" ✅ ✅ (การล่าคืน · เกราะ · เบาะ · เบาะแสง · กองกำลัง · ตลาดนักสืบ ✅ ✅) **เขียนด้วยมือใน 9 ไฟล์** ✅ ⚠️ ✅ → ตอนนี้**ถามคำศัพท์กลาง** ทั้งหมด ✅ ✅ และ**การ์ดเดินไปตรวจทุกไฟล์ใน `src/`** ✅ ✅ (แทนที่จะถือเฉพาะ 7 ไฟล์ของคำเดียว ✅ ✅) พร้อม **15 mutations, 15 แดง** ✅ ✅ — **คำไทยของกองกำลัง** ✅ ✅ ตัดสินแล้ว ✅ ✅ คือ *"กองกำลัง"* ✅ ✅ (คำเดิม *"บ่อนของการทดสอบ"* ✅ ✅ บันทึกไว้ใน D-150 ✅ ✅) และ**กฎการใช้คำ** ✅ ✅ + **ทะเบียนคำใน `docs/DECISIONS.md`** ✅ ✅ เขียนไว้แล้ว ✅ ✅ · e2e: ทุกคำสั่งที่แสดงต้องมีข้อความไทยกำกับ

---

### E. วาดสายโซ่ของคลื่นให้เห็นเป็นสาย

**อะไรเปลี่ยน** — `campaign-waves` ตอนนี้คือรายการเรียบ (`<ol>` ธรรมดา) ให้เปลี่ยนเป็น **แผนผังแบบ parent → child** (เยื้องตามความลึก `wave.depth` ที่มีอยู่แล้ว)
เพื่อให้เห็นว่า **การ์ดที่พิสูจน์เป็นลูกของ run เดิม** — ตอนนี้ความสัมพันธ์นี้ **มองไม่เห็นเลย**

**ทำที่ไหน** — `src/app/campaign/campaign-client.tsx` (`campaign-wave-list`) — ข้อมูล `depth` + `parentRunId` มีอยู่แล้วใน `CampaignWave`

**ห้ามพัง** — ห้ามย้ายข้อมูลกระดานหรือหมุดเข้าฐานข้อมูล

---

### F. จังหวะชนะ — bug report เป็นของตกแต่ง

**อะไรเปลี่ยน** — เมื่อเกราะหลังสุดแตก เกมควรมี **หน้าจอ/แผง "ชนะ"** ที่แสดง:
- 5 เกราะที่แตก (แต่ละอันพร้อม raid ที่มันมา)
- **รายงาน bug ทั้งหมดที่ยื่น** เป็น "ของตกแต่ง" (แต่ละใบเป็นลิงก์ไปที่รายงาน)
- ตัวเลขสรุป: ใช้การกระทำไปกี่ / เหลือกี่ / พบกี่ finding / ยื่นกี่ report

**ทำที่ไหน** — `src/app/campaigns/[campaignId]/page.tsx` (รายงานทั้งรอบ) — ข้อมูลมีครบแล้วใน `CampaignReport` (`boss`, `shields`, `findings`, `reports`, `poolLeft`)

**ห้ามพัง** — ต้องไม่เป็นการ "เล่นใหม่" — รายงานต้องยังเป็นรายงานจริงที่อ่านแล้วป้องกันตัวเองได้ (M5) · ห้ามเพิ่มข้อความที่ไม่มีที่มาในข้อมูล

---

### G. "มองไว้" ต้องเป็นการ **แอบดู 1 คลิก**

> ✅ **เสร็จแล้ว 2026-11-20 (M10-T8, D-135)** ✅ ✅ — ตอนนี้ "มองไว้" **แอบดู 1 คลิก** ✅ ✅ — **ปุ่มเดียว** ✅ ✅ และ**ปุ่มบอกก่อนว่าจะเกิดอะไร** ✅ ✅ (แผนของ "มองไว้" อยู่บนการ์ด **ก่อน** กด ✅ ✅) และ**คลิกนั้นคือการอนุมัติ** ✅ ✅ — แต่ **gate ยังอยู่** ✅ ✅: แผนถูกเตรียม ✅ ✅ ตรวจ ✅ ✅ หักจากกองกำลังจริง (2 การกระทำ) ✅ ✅ และการยืนยัน **ผูกกับ digest ของแผนนั้น** ✅ ✅ (D-035 ✅ ✅) · เข้า raid ไม่ได้ ✅ ✅ · ไม่มี check ✅ ✅ จึง **ยืนยันอะไรไม่ได้** ✅ ✅
> ✅ **หน้าตาเดิมที่เขียนไว้ข้างล่างเป็น “ก่อนแก้”** ✅ ✅ — *"ยังต้องกด ซื้อ → ดูแผน → ยืนยัน → รอ"* ✅ ✅ ไม่จริงแล้ว ✅ ✅ (มันคือภาพ **ก่อน** M10-T8 ✅ ✅) ✅

> **ข้อเท็จจริงที่ต้องรู้ก่อน (ตอนเขียนข้อนี้):** ตอนนี้ "มองไว้" 5 อัน **ซื้อได้แล้ว** ✅ (2026-11-19 — M10-T1, D-125, §7.8 ข้อ 1) ✅ — แต่ยัง **ต้องกดซื้อ → ดูแผน → ยืนยัน → รอ** ✅ เหมือนเบาะทั่วไป ✅
> ข้อ 0.1 ทำให้มัน **ซื้อได้** ✅ ข้อนี้คือการทำให้มัน **คุ้มและเร็ว** ✅

**อะไรเปลี่ยน** — ปัจจุบัน "มองไว้" คือเบาะราคา 2 ที่ **ต้องกดซื้อ → ดูแผน → ยืนยัน → รอ** เหมือนเบาะทั่วไป
ควรเป็น **ปุ่มเดียว** ที่รันแล้วเอาผลมาโชว์ทันที (เพราะมันไม่มี check และไม่อ้างอะไร — ความเสี่ยงต่ำ)

**ทำที่ไหน** — `src/app/campaign/campaign-client.tsx` (`campaign-looks`) + เส้นทางใหม่ใน `src/app/api/campaigns/route.ts`
(`Look` ต้องมี path ที่เตรียมแผนได้เหมือน `Lead` — ดูข้อ 0.1)

**ห้ามพัง** — แม้จะ "ดู" ก็ต้องผ่าน gate เหมือนกัน (แผนต้องถูกยืนยัน) เพราะมันยัง **เดินเว็บจริง** · ต้องหักจากกองกำลังตามจริง (2 การกระทำ) · ห้ามทำให้ "มองไว้" กลายเป็นทางลัดที่ได้ finding (มันไม่มี check จึงยืนยันอะไรไม่ได้)

**วัดด้วยอะไร** — e2e: กด "มองไว้" 1 อัน → เห็นผล → กองกำลังลดลง 2 · ห้ามให้ผลของการมองมี verdict

---

### H. ถามชื่อผู้เล่น **ครั้งเดียว** แล้วจำไว้

**อะไรเปลี่ยน** — ตอนนี้ช่องกรอกชื่ออยู่ในการ์ดยืนยันแผน (`campaign-confirm-name`) และค่าเริ่มต้นคือ `"the tester"`
ถามชื่อ **ครั้งแรกที่เข้าเกม** เก็บไว้ในเบราว์เซอร์ (localStorage) แล้วใช้ทั้งเกม

**ทำที่ไหน** — `src/app/campaign/campaign-client.tsx` (ชื่อผู้เล่น) + ฝั่ง client ใน `src/app/arena/[missionId]/run-panel.tsx`

**ห้ามพัง — สำคัญ** — ชื่อผู้เล่นที่เก็บในเบราว์เซอร์เป็น **ของสำหรับแสดงผลเท่านั้น**
**เซิร์ฟเวอร์ยังต้องบันทึกชื่อผู้อนุมัติจริงในฐานข้อมูลเสมอ** (D-044 / D-035) — เบราว์เซอร์ **ห้าม** เป็นที่เก็บสิทธิ์อนุมัติ
ห้ามใช้ชื่อที่เก็บในเบราว์เซอร์แทนการยืนยันจากเซิร์ฟเวอร์

---

### I. เรียงหน้าจอตาม **"ตอนนี้ผู้เล่นต้องการอะไร"**

**อะไรเปลี่ยน** — ลำดับปัจจุบันของประตูภารกิจคือ: หัวเรื่อง → โลกเว็บ → ทีม AI → หลักฐาน → คำสั่ง
ลองเปลี่ยนเป็น: **การ์ด Next move (บนสุด)** → สิ่งที่กำลังทำ (คำสั่ง) → **โลกเว็บ** → หลักฐาน → ทีม AI (ย่อ/พับได้)
เหตุผล: ผู้เล่นต้องการ "ทำอะไร" ก่อน → แล้วค่อย "ดูเป้าหมาย" → แล้วค่อย "ดูหลักฐาน"

**ทำที่ไหน** — `src/app/arena/[missionId]/page.tsx`, `src/app/campaign/campaign-client.tsx`

**ห้ามพัง** — ต้องไม่ทำให้ `web-world` (iframe) เล็กลงจนใช้งานไม่ได้ · ต้องไม่ซ่อนคำสั่งใช้ไม่ได้ทั้งหมด (เหตุผลของมันคือส่วนหนึ่งของความซื่อสัตย์ — D-054)

---

### J. ให้ตลาด **แนะนำ** เบาะ 1 อัน

**อะไรเปลี่ยน** — ตลาดมี 6 เบาะราคา 6–17 ในกอง 150 และ**ผู้เล่นไม่มีข้อมูลพอจะตัดสิน** ยกเว้นราคา
เกมมีข้อมูลอยู่แล้ว 2 อย่างที่ใช้ได้ทันที:
- **ความสัมพันธ์ระหว่างราคากับจำนวน check** — เบาะที่ตรวจเยอะ (เช่น 3 checks) ให้ข้อมูลมากกว่า
- **`strength`** — เบาะที่ใช้ `amounts_match` ให้ `confirmed_failure` (บอสโดน) ส่วนอื่นให้ `suspected_defect` (ข้อสงสัย)

ข้อเสนอ: ขึ้นการ์ด "**เราแนะนำ**" 1 อัน พร้อมเหตุผล 1 บรรทัด — แต่**ไม่ใช่**ปุ่มเดียวที่ทำได้ (ผู้เล่นยังเลือกเองได้ทั้ง 6 อัน)

**ทำที่ไหน** — `src/domain/campaign/campaign-view.ts` (คำนวณ) + `src/app/campaign/campaign-client.tsx` (แสดง)

**ห้ามพัง — สำคัญ** — คำแนะนำ **ต้องคำนวณจากข้อมูลที่มีอยู่จริงเท่านั้น** ห้ามเขียน "แนะนำ" จากการตัดสินใจของมนุษย์เกี่ยวกับว่าบั๊กไหนอยู่ตรงไหน
ห้ามใช้ `defectIds` หรือ `aimsAt` — **ที่ต้องไม่เข้าถึงเบราว์เซอร์เด็ดขาด** (D-023 rule 3)
ห้ามทำให้แผนที่ "แนะนำ" นับเป็นการยืนยันอัตโนมัติ — ผู้เล่นยังต้องกดยืนยัน (D-035)

---

## 9. กฎที่ห้ามละเมิด

**อ่านก่อนเขียนโค้ดใด ๆ ที่แตะเกมนี้** — มาจาก `docs/PRODUCT_SPEC.md` §9 และ §12 และ `CLAUDE.md`

### 9.1 กฎความปลอดภัย (ห้ามยกเว้น แม้แต่กรณีเพื่อให้งานเสร็จเร็ว)

1. **ห้ามอ่อนแอดเทสต์หรือปิดการตรวจความปลอดภัยเพื่อให้ผลเขียว** ถ้าเทสต์ผิด ให้แก้เทสต์ **และบอกว่าแก้**
2. **ห้ามบอกว่าเทสต์ผ่าน ถ้าไม่ได้รันจริงและไม่ได้ดูผลจริง** — ต้องแปะเอาต์จริงลงใน `docs/PROGRESS.md`
3. **ห้ามสร้างผลทดสอบปลอม** — การกระทำที่ล้มเหลวไม่ใช่บั๊ก ต้องจัดเป็น `confirmed_failure` / `suspected_defect` / `infra_failure` / `blocked` / `inconclusive`
4. **เบราว์เซอร์รันเฉพาะ action ที่ผ่าน Zod เท่านั้น** จากชุดคงที่ 11 ชนิด (`ACTION_TYPES` — `navigate` · `click` · `fill` · `select` · `read_text` · `screenshot` · `wait_for` · `read_console` · `read_response` · `read_source` · `read_cookies`) · ไม่มีทางใดที่โมเดลหรือผู้ใช้รัน JavaScript หรือ shell ในเบราว์เซอร์
5. **การนำทางต้องอยู่ใน allowlist ที่ตรวจแล้ว** — resolve DNS แล้วเทียบทุก address กับช่วง loopback/private/link-local/CGNAT/cloud-metadata และตรวจซ้ำหลังทุก redirect · **fail closed**
6. **ข้อมูลลับอยู่ฝั่งเซิร์ฟเวอร์เท่านั้น** — ห้ามใน client component, `NEXT_PUBLIC_*`, log, screenshot หรือรายงาน · แอปต้องไม่มีวันอ่าน `.claude/settings.json`
7. **ห้ามสร้างหลักฐานปลอม** — screenshot และ log ต้องมาจากการรันจริง
8. **ต้องติดป้ายผลจำลอง** — ทุก run พก `plannerMode: 'llm' | 'scripted'` และต้องแสดงใน UI และรายงาน
9. **เช็คที่ล้มเหลวเองไม่ได้ ไม่นับเป็นเช็ค** — ทุก guard ต้องพิสูจน์ได้ว่าจะแดงเมื่อของที่มันคุ้มเสีย

### 9.2 กฎที่เฉพาะงาน UI/UX

| กฎ | ที่มา |
|---|---|
| **คำสั่งที่ถูกปฏิเสธต้องพูดออกมาเป็นคำ** (อังกฤษ + ไทย) ไม่มีการกลืน | D-054 |
| **คำสั่งที่แตะเป้าหมายต้องเข้มระหว่างที่มี run กำลังวิ่ง** | D-054 |
| **ไม่มีค่าเริ่มต้นและไม่มี fallback** — ไม่รู้จะทำอะไรก็ถาม | D-054 |
| **เบราว์เซอร์ "เรียกชื่อ" เท่านั้น ไม่ "ส่งของ"** — ส่งแผนมาเอง = ถูกปฏิเสธ (D-044) | D-044 |
| **ข้อความที่แผนพิมพ์ ต้องไม่ถึงเบราว์เซอร์และไม่ถึงหลักฐาน** (เหลือแต่ความยาว + digest) | D-036 |
| **กระดานอยู่ในเบราว์เซอร์** — รายงานอ่านไม่ได้ ฐานข้อมูลไม่เคยเห็น | D-052 |
| **ความแข็งแรงของ check เป็นคุณสมบัติของชนิด check ในโค้ด** — ผู้เล่น/แผนเลื่อนไม่ได้ | D-041 / D-045 |
| **การวิจารณ์ finding ต้องมีคน** — ไม่มีชื่อ = ไม่มีการตัดสิน (`NO_NAME`) | M4-T4 |
| **กองกำลังเป็นขีดจำกัดจริง** — ต้องค้าง/ถูกปฏิเสธเมื่อเกิน ไม่ใช่แค่เตือน | D-034 / D-052 |
| **`defectIds` / `aimsAt` ห้ามเข้าถึงเบราว์เซอร์เด็ดขาด** | D-023 rule 3 |
| **`src/` ห้าม import `demo/defects.mjs`** (มีเทสต์บังคับ) — เพราะไฟล์นั้นคือกุญแจ | D-023 |
| **ค่าที่แสดงใน UI ต้องมาจากตัวแปรเดียวกับที่โค้ดใช้** — ห้ามพิมพ์ `150` ลงใน JSX | D-052 |

### 9.3 ขอบเขตของสถาปัตยกรรม (บังคับด้วย ESLint)

```
src/domain/   บริสุทธิ์ ไม่มี I/O ไม่ import framework — ทดสอบได้เต็มที่
src/runner/   เซิร์ฟเวอร์เท่านั้น — ที่เดียวที่ import 'playwright' ได้
src/llm/      เซิร์ฟเวอร์เท่านั้น
src/db/       ที่เดียวที่แตะ SQLite — migration ต้องมีเวอร์ชัน ห้ามทำลายข้อมูล
src/app/      UI เท่านั้น — ห้าม import 'playwright' ห้ามอ่านข้อมูลลับ
demo/         ระบบที่อยู่ใต้การทดสอบ — เซิร์ฟเวอร์ Node ไม่มี dependency
```

---

## 10. สิ่งที่ยังไม่ได้ทำ และคำถามที่ต้องรอคำตอบ

### 10.1 สถานะของงาน ( ณ 2026-11-21 )

| งาน | สถานะ |
|---|---|
| M0–M3 | เสร็จ |
| M4 (the hunt) | **เสร็จ** · 163 mutations, 163 แดง |
| M5 (บันทึก + รายงาน) | **เสร็จ** · 36 mutations, 36 แดง |
| M6 (stabilisation) | **เสร็จ** |
| M7–M9 | **เสร็จ** · PM เซ็นอัป M9 เมื่อ 2026-11-14 และเซ็น "ทั้งหมดที่ทำเสร็จ" เมื่อ 2026-11-19 (D-122) |
| **M10 (the game's layer)** | **เสร็จ** · PM เซ็นเมื่อ 2026-11-21 — *"เซ็น m10 และ E5"* ✅ (D-151 ✅ ✅) · 66 mutations, 66 แดง ✅ |
| **ข้อ 0 — บั๊กจริง 3 ข้อ** | **เสร็จทั้งสามข้อ** — ข้อ 0.1 **เสร็จ 2026-11-19** ✅ (M10-T1, D-125 ✅ ✅ — 19 mutations, 19 แดง ✅ ✅) · ข้อ 0.2 **เสร็จ** ✅ (M10-T2 ✅ ✅ — คำสั่งซื้อเบาะที่ผู้เล่นเลือก ✅ ✅) · ข้อ 0.3 **เสร็จ** ✅ (M10-T3 ✅ ✅ — พื้นที่คำสั่งยืนยันก่อนเริ่มซื้อ ✅ ✅) ✅ |
| **UX/UI ตาม §8** | **ทำเสร็จทั้งหมด** — PM เลือก *"ทั้งสองอย่าง — เริ่ม A + C + F"* (2026-11-19) → M10-T4 … T9 ✅ · ข้อ 0.2 และ 0.3 ✅ (M10-T2, M10-T3 ✅) · **§7.9 แก้ไปแล้วครบ 5 จาก 5** ✅ (D-140 ✅ · D-141 ✅ · D-144 ✅ · **D-145 ✅**) — **แถบนำทางร่วมเสร็จแล้ว** ✅ (PM ตัดสินใจว่า **GAME.md ชนะ** ✅ — แก้ DESIGN.md แล้ว และบันทึกข้อขัดกันไว้ที่ D-145 ✅) ✅ · **และ PM เซ็น M10 เมื่อ 2026-11-21** ✅ (D-151 ✅ ✅) ✅ |

### 10.2 สิ่งที่ทำได้ทันทีโดยไม่ต้องขออนุมัติ (อยู่ในขอบเขต UI)

**ข้อ 0.2 · 0.3** (แก้บั๊กจริง — ฝั่งผู้ใช้เท่านั้น) — แก้ตัวเลือกเบาะในคำสั่ง + เพิ่มขั้นยืนยันคำสั่ง
(`campaign-client.tsx` + `command-area.tsx` — ไม่แตะตรรกะ ไม่แตะความปลอดภัย ไม่แตะข้อมูล)

**A, B, C, D, E, F, H, I** — เป็นการเปลี่ยน **การแสดงผล** ไม่แตะตรรกะ ไม่แตะความปลอดภัย ไม่แตะข้อมูล

### 10.3 สิ่งที่ **ควรขออนุมัติก่อน** (เขตแตะสถาปัตยกรรม/การเข้าถึงข้อมูล)

> ✅ **ทุกข้อในตารางนี้ **เสร็จแล้ว** ✅ ✅ — PM ตอบครบ 2026-11-19 ✅ ✅ (ดู `docs/IMPLEMENTATION_PLAN.md` §M10 ✅ ✅) และ **เซ็น M10 เมื่อ 2026-11-21** ✅ ✅ (D-151 ✅ ✅) ✅ ตารางนี้จึงเหลือเป็น **บันทึกว่าอะไรถูกขออนุมัติไปแล้ว** ✅ ✅ ไม่ใช่รายการของที่ยังรอ ✅ ✅

| ข้อ | ทำไมต้องขอ |
|---|---|
| ~~**0.1** (ทำให้ "มองไว้" ซื้อได้)~~ | ✅ **เสร็จแล้ว 2026-11-19** — PM อนุมัติแล้ว (M10-T1, D-125) · `Look` เข้าแผนผังด้วยทางเดียวกับ `Lead` (แต่ **ไม่มี check** → **ไม่มีการ์ด**) · เข้า raid ไม่ได้ (เป็นการ **แอบดู**) · คอลัมน์ `look_id` (migration v7) |
| ~~**G** (มองไว้ 1 คลิก)~~ | ✅ **เสร็จแล้ว 2026-11-20 (M10-T8, D-135)** — PM อนุมัติแล้ว ✅ ✅ · **ปุ่มเดียว** ✅ ✅ และปุ่ม**บอกก่อนว่าจะเกิดอะไร** ✅ ✅ · คลิกคือการอนุมัติ ✅ ✅ — แต่ **gate ยังอยู่** ✅ ✅ (แผนถูกเตรียม ✅ ✅ ตรวจ ✅ ✅ หักกองกำลังจริง ✅ ✅ ผูกกับ digest ✅ ✅ — D-035 ✅ ✅) · เข้า raid ไม่ได้ ✅ ✅ · ไม่มี check ✅ ✅ |
| ~~**J** (แนะนำเบาะ)~~ | ✅ **เสร็จแล้ว (M10-T8)** — PM เลือก *"ทั้งสองอย่าง — เริ่ม A + C + F"* ✅ ✅ → ตลาด**แนะนำเบาะ 1 อัน** ✅ ✅ เป็น **ตราป้าย** ✅ ✅ ไม่ใช่การเลือกแทนผู้เล่น ✅ ✅ · คำนวณจากข้อมูลที่มีอยู่จริง ✅ ✅ ไม่มี `defectIds` ✅ ✅ · `src/domain/campaign/market-recommendation.ts` ✅ |
| ~~**F** (หน้าชนะ)~~ | ✅ **เสร็จแล้ว (M10-T6)** — PM เลือก *"ทั้งสองอย่าง — เริ่ม A + C + F"* ✅ ✅ → **แผงชนะ** ✅ ✅ มี **การ์ดที่รายงานแล้วเป็นของกวาด** ✅ ✅ และตัวเลข ✅ ✅ · วาดจาก **แถวของรายงาน** ✅ ✅ ไม่มี free text ✅ ✅ (M5 ✅ ✅) · `src/domain/campaign/win-panel.ts` ✅ |
| ~~**เสียง/แอนิเมชัน**~~ | ✅ **เสร็จแล้ว (M10-T9)** — PM เลือก *"เพิ่มเสียง/ภาพเคลื่อนไหว แต่มีทางปิด"* ✅ ✅ → **มีสวิตช์ปิดเสียง** ✅ ✅ · เคารพ `prefers-reduced-motion` ✅ ✅ · **ไม่มี e2e ไหนรอเสียง** ✅ ✅ |

### 10.4 คำถามที่ควรถาม PM (พร้อมตัวเลขวัด)

> ✅ **คำถามทั้งสามข้อ **ตอบแล้ว** ✅ ✅ — PM ตอบ 2026-11-19 ✅ ✅ และ **เซ็น M10 เมื่อ 2026-11-21** ✅ ✅ (D-151 ✅ ✅) ✅ คำถามจึงอยู่ตรงนี้เป็น**บันทึกคำตอบ** ✅ ✅ ไม่ใช่งานค้าง ✅ ✅

> **ถามที่ 1 — "เกม" ในความหมายของพีเอ็มคืออะไร**
> (ก) เกมที่ชนะ/แพ้ชัดเจน มีบอสมี HP แต่เป็นเกมวางแผน
> (ข) เกมที่ต้องคิด เน้นการเลือกเบาะ แล้วให้ระบบช่วยตัดสินใจ
> (ค) ทั้งสองอย่าง
> → ข้อเสนอ: **(ค)** โดยเริ่มจาก A + C + F ซึ่งให้ผลมากสุดต่อโค้ดน้อยสุด
> ✅ **ตอบแล้ว: (ค)** ✅ ✅ — *"ทั้งสองอย่าง — เริ่ม A + C + F"* ✅ ✅ → **แถบ HP ของบอส** ✅ ✅ (M10-T7 ✅ ✅) · **แผงชนะ** ✅ ✅ (M10-T6 ✅ ✅) · **ตลาดแนะนำเบาะ** ✅ ✅ (M10-T8 ✅ ✅) ✅

> **ถามที่ 2 — ความยาวของรอบเล่น**
> ตอนนี้ 1 รอบ = 1 เบาะ (3–17 การกระทำ) แล้วต้องรอเบราว์เซอร์รันจริง
> ข้อเสนอ: แสดง **ความคืบหน้าสด** (มีอยู่แล้วใน `live-progress.ts`) ให้ผู้เล่นเห็นว่า "กำลังทำอะไรอยู่"
> → เป็นการเปลี่ยนการแสดงผลล้วน ๆ และแก้ปัญหา "ไม่มีจังหวะ" ได้มาก
> ✅ **ตอบแล้ว: ทำ** ✅ ✅ — **ความคืบหน้าสด** ✅ ✅ มีอยู่แล้ว (`live-progress.ts` ✅ ✅) และ **หน้าจอเรียงตาม "ตอนนี้ผู้เล่นต้องการอะไร"** ✅ ✅ (M10-T4 ✅ ✅ — การ์ด "ทำอะไรต่อ" ✅ ✅) ✅

> **ถามที่ 3 — เสียง/แอนิเมชัน**
> เพิ่มเสียงหรือแอนิเมชันไหม? ถ้าเพิ่ม ต้องมีทางปิด (การเข้าถึง) และต้องไม่ทำให้ e2e เปราะ
> ✅ **ตอบแล้ว: เพิ่ม** ✅ ✅ — *"เพิ่มเสียง/ภาพเคลื่อนไหว แต่มีทางปิด"* ✅ ✅ → **มีสวิตช์ปิดเสียง** ✅ ✅ (M10-T9 ✅ ✅) · `prefers-reduced-motion` ถูกเคารพ ✅ ✅ · **ไม่มี e2e ไหนรอเสียง** ✅ ✅ ✅

### 10.5 สิ่งที่ **ไม่ควร** ทำ (เพราะจะทำลายเกม)

| อย่า | เพราะ |
|---|---|
| อย่าให้ผู้เล่น "เลือกบั๊ก" จากรายชื่อ | `defectIds` / `aimsAt` ห้ามเข้าถึงเบราว์เซอร์ (D-023 rule 3) — เกมจะกลายเป็นการอ่านเฉลย |
| อย่าให้ "ข้ามรอบ" โดยไม่หักกองกำลัง | กองกำลังคือกลไกความขาดแคลน — ถ้าข้ามได้ เกมจะไม่มีความตึงเครียด |
| อย่าให้ "ยืนยันอัตโนมัติ" | D-035 — แผนต้องมีคนอนุมัติเสมอ |
| อย่าแสดงค่าที่แผนพิมพ์ | D-036 — เป็นรหัสผ่าน |
| อย่าทำให้ `rule` และ `value` ดูเหมือนกัน | นั่นคือหัวใจของเกม — §4.10 |
| อย่าเพิ่ม dependency ใหม่โดยไม่ขออนุมัติ | `package.json` — ทุก version ถูก pin ไว้ |

---

## ภาคผนวก ก — ศัพท์อังกฤษ/ไทยที่ใช้จริงในเกม

> คัดลอกไปใช้ได้ตรง ๆ แต่ต้องเขียนใหม่ให้เข้ากับบริบท
> ทุกแถวในตารางนี้ **ถูกดึงมาจากโค้ดจริง** — คอลัมน์ "ที่ใช้" บอกไฟล์ที่เขียนมัน
> (คำที่เป็น **คำเดียวกันแต่คนละคำ** ถูกทำเครื่องหมาย ⚠️ — ดู §7.5)

### ก.1 หัวเรื่องและคำบรรยายของหน้าจอ

| อังกฤษ | ไทย | ที่ใช้ |
|---|---|---|
| The hunt | การล่าค้นทั้งรอบ ⚠️ | `app/page.tsx:45` — หน้าแรก (ที่อื่นใช้ "การล่าคืน") |
| Open the hunt | เปิดการล่าค้น | `app/page.tsx:50` · `campaign-client.tsx:347` |
| Opening the hunt… | กำลังเปิดการล่าค้น… | `campaign-client.tsx:359,444` |
| Start a new hunt (this one ends) | เริ่มการล่าค้นใหม่ (อันเดิมจบลง) | `campaign-client.tsx:444` |
| Every shield is broken. The hunt is won. | ทุกเกราะถูกทะลุแล้ว การล่าค้นชนะแล้ว | `campaign-client.tsx:453` |
| A hunt is a pool of 150 actions, five raids, and the runs that break their shields. | การล่าคืนคือกองกำลัง 150 การกระทำ ห้ามัลติภาค และรอบการทดสอบที่ทำลายเกราะของแต่ละมัลติภาค | `campaign/page.tsx:38,42` |
| เริ่มการล่าคืนเพื่อเปิดตลาด | — | `campaign/page.tsx:43` (ไทยล้วน) |
| การล่าคืน — {broken} จาก {shields} เกราะถูกทะลุแล้ว | — | `campaign/page.tsx:66` |
| รายงานการล่าคืน — {broken} จาก {shields} เกราะถูกทะลุ | — | `campaigns/[campaignId]/page.tsx:45` |
| Mission Selection | การเลือกภารกิจ | `missions/page.tsx:39` |
| Step 1 of 3 / Step 2 of 3 | — | ⚠️ **ไม่มีขั้นที่ 3** (§7.9) |
| Play Demo | เล่นเดโม | `app/page.tsx:20` |
| Test My Website | ทดสอบเว็บของคุณ | `app/page.tsx:28` |
| Web World | โลกเว็บ | ประตูภารกิจ |
| AI Squad | ทีม AI | `campaign-client.tsx:531` |
| Evidence | หลักฐาน | `campaign-client.tsx:517` |
| Your command | คำสั่งของคุณ | `campaign-client.tsx:537` |
| คำสั่งของคุณ — ทุกตัวเลือกใช้งานได้จริง หรือบอกว่าทำไมถึงใช้ไม่ได้ | — | `campaign-client.tsx:539` |
| The pool | กองกำลัง | `campaign-client.tsx:410` |
| The market | ตลาดนักสืบ | `campaign-client.tsx:431` · ไทยที่ `447` |
| ตลาดนักสืบ — ทุกเบาะมีราคาจริง ความเสี่ยงจริง และเหตุผลจริง | — | `campaign-client.tsx:448` |
| Quick looks | มองไว้ | `campaign-client.tsx:470` · ปุ่ม `look-buy-{id}` = "Peek at this" ✅ (แก้แล้ว 2026-11-19 — §7.8 ข้อ 1 ✅ ✅) |
| Cards | การ์ด | `campaign-client.tsx:484` |
| The shields | เกราะ | `campaign-client.tsx:585` — ⚠️ คำสั่งใช้ "โล่" (`commands.ts:172`) |
| Clues | เบาะแสง | `campaign-client.tsx:615` |
| The waves | คลื่น | `campaign-client.tsx:638` |
| The detective's board | กระดานนักสืบสวน | `campaign/board.tsx` |
| โน้ตและหลักฐานที่คุณกระดาษไว้ — อยู่ในเบราว์เซอร์นี้เท่านั้น รายงานอ่านไม่ได้ | — | `campaign/board.tsx:287` |

### ก.2 ปุ่ม

| อังกฤษ | ไทย | ที่ใช้ |
|---|---|---|
| Buy this probe | ซื้อเบาะนี้ | `campaign-client.tsx:753` |
| Prove this again | พิสูจน์อีกครั้ง | `campaign-client.tsx:976` |
| Proving it again… | กำลังพิสูจน์อีกครั้ง… | `campaign-client.tsx:976` |
| Confirm this finding | ยืนยันข้อค้นพบนี้ | `campaign-client.tsx:993` |
| Pin to my board | ปักลงกระดาน | `campaign-client.tsx:1021` |
| Unpin from my board | ถอดออกจากกระดาน | `campaign-client.tsx:1021` |
| Prepare the run | เตรียมแผนก่อนรัน | ประตูภารกิจ |

### ก.3 คำสั่ง 6 คำสั่ง — มี `labelTh` ครบทุกคำสั่ง แต่ **ยังไม่ถูกวาด** (§7.5)

| id | อังกฤษ | ไทย (`labelTh` — ยังไม่ถูกใช้) | เหตุผลที่ปฏิเสธ (`reasonTh`) |
|---|---|---|---|
| `investigate` | Investigate this element | สืบสวนส่วนนี้ | กำลังรันอยู่ตอนนี้ — รอให้เสร็จก่อน · ทุกโล่ถูกทะลุแล้ว จึงไม่มีอะไรให้สืบสวนต่อ · บ่อนของการทดสอบหมดแล้ว — ไม่มีการกระทำเหลือ · ยังไม่มีเบาะใหม่ของ raid นี้ขาย |
| `edge-case` | Try an edge case | ลองขอบเขต | ผู้สำรวจและผู้ทดสอบพลาดพลาดพูดที่ประตูภารกิจ — ในการล่าคืน เบาะในตลาดคือกรณีขอบเขตที่มีขอบเขต |
| `inspect-previous` | Inspect the previous action | ตรวจดูการกระทำก่อนหน้า | ยังไม่มีรันที่เสร็จ จึงไม่มีการกระทำก่อนหน้าให้ดู |
| `verify-suspected` | Verify the suspected bug | ยืนยันบั๊กที่สงสัย | ทุกการ์ดมาจากเบาะที่ตลาดไม่ขายอีกแล้ว จึงไม่มีใบใดพิสูจน์ซ้ำได้ · ยังไม่มีการตรวจสอบใดที่ล้มเหลว จึงไม่มีบั๊กที่สงสัยให้ยืนยัน |
| `skip-lead` | Skip this lead | ข้ามเบาะนี้ | ไม่มีแผนอยู่บนโต๊ะให้ข้าม |
| `end-raid` | End the raid and generate the report | จบ raid และสร้างรายงาน | ยังไม่มีอะไรถูกรัน จึงไม่มีรายงานให้จบด้วย |

### ก.4 ข้อความสถานะและการปฏิเสธ

| อังกฤษ | ไทย | ที่ใช้ |
|---|---|---|
| The probe finished: {status} | — | `campaign-client.tsx:817` |
| This card cannot be proved again: the probe that raised it is not one the market sells any more, so its plan cannot be rebuilt. | — | `campaign-client.tsx:980` |
| There is nothing on sale right now. | — | `campaign-client.tsx:463` |
| No evidence collected yet | ยังไม่มีหลักฐาน | `app/_components/evidence-panel.tsx:61` |
| ยังไม่มีอะไรถูกรัน — ต้องกดยืนยันก่อน แล้วเบราว์เซอร์จริงจะเปิดขึ้น | — | `campaign-client.tsx:903` |
| this needs {n} actions and the campaign has {m} left | งานนี้ต้องใช้ {n} การกระทำ แต่แคมเปญเหลือ {m} | ปฏิเสธเรื่องงบ (`campaign.ts`) |
| the check failed again, from a clean shop — the shop did it twice | ตรวจล้มเหลวอีกครั้งจากร้านที่สะอาด — ร้านทำสองครั้ง | เปรียบเทียบผล (`reverify.ts:60`) |
| nothing was filed about this finding, so there is nothing to confirm | ยังไม่มีรายงานเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ยืนยัน | เหตุผลการปฏิเสธ (`accept-finding.ts:111`) |

---

## ภาคผนวก ข — ข้อมูลอ้างอิงเร็ว

| ต้องการรู้ | เปิดไฟล์ |
|---|---|
| กฎการล่าค้นทั้งหมด | `src/domain/campaign/campaign.ts` |
| ตลาดเบาะ 30 + 5 | `src/domain/campaign/leads.ts` |
| การ์ด / มุมมองที่ผู้เล่นเห็น | `src/domain/campaign/campaign-view.ts` |
| การตรวจทาน + 10 เหตุผลที่ปฏิเสธ | `src/domain/campaign/accept-finding.ts` |
| การหาหลักฐานพิสูจน์ | `src/domain/campaign/proof.ts` |
| เปรียบเทียบผลสองรอบ | `src/domain/campaign/reverify.ts` |
| กฎล้างร้าน | `src/domain/campaign/shop-state.ts` |
| รายงานทั้งรอบ | `src/domain/campaign/campaign-report.ts` |
| คำสั่ง 6 คำสั่ง + เหตุผล | `src/domain/arena/commands.ts` |
| ชนิดของ check + rule/value | `src/domain/verification/checks.ts` |
| การจำแนกผล | `src/domain/verification/result-classification.ts` |
| หน้าจอการล่าค้น | `src/app/campaign/campaign-client.tsx` |
| หน้าจอประตูภารกิจ | `src/app/arena/[missionId]/page.tsx` + `run-panel.tsx` |
| กระดานนักสืบสวน | `src/app/campaign/board.tsx` |
| รายงานรอบเดียว | `src/app/runs/[runId]/page.tsx` |
| รายงานทั้งรอบ | `src/app/campaigns/[campaignId]/page.tsx` |
| ถ่ายภาพหน้าจอ | `node tools/shots.mjs` |
| รันอาร่า | `npm run dev` (3066) + `npm run demo` (3101) |
| รันเทสต์ | `npm run check` · `npm run test:e2e` (ห้ามใช้ `npx playwright test` — D-030) |

---

*เอกสารนี้อัปเดตล่าสุด 2026-11-21 · สถานะ: อธิบายของเกมที่สร้างแล้ว (M0–M10 ✅ ✅ — **PM เซ็น M10 เมื่อ 2026-11-21** ✅ ✅ D-151 ✅ ✅) · วินิจฉัย 7 ปัญหา + ข้อบกพร่องจริง 3 ข้อ (**ข้อ 1 แก้แล้ว** — M10-T1, D-125 ✅ ✅) · ข้อเสนอ 11 ข้อ (ข้อ 0 = แก้บั๊กก่อน, A–J = งาน UX) · **PM เลือกทิศทางแล้ว 2026-11-19** ✅ — *"ข้อ 0 ก่อน — บั๊กจริง 3 ข้อ แล้วค่อย UX"* ✅ · *"ทั้งสองอย่าง — เริ่ม A + C + F"* ✅ · *"เพิ่มเสียง/ภาพเคลื่อนไหว แต่มีทางปิด"* ✅ · **และทุกข้อใน §10.3/§10.4 เสร็จแล้ว** ✅ ✅ (ดู `docs/IMPLEMENTATION_PLAN.md` §M10 ✅ ✅)*
