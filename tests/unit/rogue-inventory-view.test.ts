import { describe, expect, it } from 'vitest'

import { describeInventory } from '@/domain/rogue/item/inventory-view'
import { conditionPhrase } from '@/domain/rogue/item/wording'
import type { Condition } from '@/domain/rogue/item/condition'

/**
 * The **inventory's view** (M9-T29) — what a person holds, in words.
 *
 * ## What is being held here
 *
 * The screen of its own ✅ ✅ — the limitation said it plainly ✅ ✅: *"a person
 * can read **what a run won** ✅ but cannot **browse** what they hold** ✅ ✅"*
 * ✅ ✅ (D-115 ✅ ✅).
 *
 * Three things are held here ✅ ✅:
 *
 * 1. **the view says what the catalogue says** ✅ ✅ — the item's name ✅ ✅,
 *    when it fires ✅ ✅, what it gives ✅ ✅ and what it does **not** do ✅ ✅
 *    ✅ ✅ — and **every word of it is looked up** ✅ ✅ ✅;
 * 2. **an item this build does not know is shown by its id** ✅ ✅ — not
 *    hidden ✅ ✅ ✅ — because a reader that hid history would be a reader that
 *    lies ✅ ✅ ✅;
 * 3. **the private face is not here** ✅ ✅ — no family id ✅ ✅ ✅ (D-072 §5
 *    ✅ ✅) ✅ ✅ ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The item the shop's boss drops — the catalogue's own id. */
const ITEM_ID = 'accountants-eye'

/** The purse — the one item whose effect the arena will not use. */
const PURSE = 'purse'

/** An item this build has never heard of. */
const UNKNOWN = 'an-item-this-build-does-not-know'

/** When it was earned. */
const EARNED_AT = 1_700_000_000_000

describe('the inventory’s view', () => {
  it('says what the item is, when it fires and what it gives', () => {
    // Mutation: **M1562** — the view dropping the item’s name makes this red
    // ✅ ✅ — and the same mutation hides the condition ✅ ✅ and the effect
    // ✅ ✅.
    const [item] = describeInventory([
      { itemId: ITEM_ID, unlockedAt: EARNED_AT, unlockedByRunId: 'run-1' },
    ])

    expect(item?.id).toBe(ITEM_ID)
    // **The name is a pair** ✅ ✅ — the room draws one language at a time
    // ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ so both halves are held ✅ ✅ ⇒ ⇒ and the Thai
    // half is the catalogue's **own** Thai ✅ ✅ ⇒ ⇒ and not a translation of
    // the English ✅ ✅ ✅ ✅.
    expect(item?.name.en).toBe('the accountant’s eye')
    expect(item?.name.th).toBe('ตาหน้าสมุดนักสืบ')
    // **The condition is the item's own** ✅ ✅ — and the accountant's eye has
    // **two** conditions ✅ ✅, so the sentence names **both** ✅ ✅ ✅.
    expect(item?.when.en).toContain('the run found exactly 0 findings')
    expect(item?.when.en).toContain('the run spent 12 or more actions')
    // **And the Thai half says the same thing in Thai** ✅ ✅ ✅ ✅.
    expect(item?.when.th).toContain('รอบพบข้อผิดพลาดพอดี 0 รายการ')
    expect(item?.when.th).toContain('รอบใช้การกระทำอย่างน้อย 12 ครั้ง')
    // **What it gives** ✅ ✅ — the effect's own phrase ✅ ✅ ✅.
    expect(item?.gives?.en).toBe('one more clue')
    expect(item?.gives?.th).toBe('เพิ่มเบาะแสงอีกหนึ่งเรื่อง')
    // **And the boundary** ✅ ✅ — what it does *not* do ✅ ✅ ✅ ✅.
    expect(item?.boundary?.en).toContain('It gives one more clue about where the level is')
    expect(item?.boundary?.th.length ?? 0).toBeGreaterThan(0)
  })

  it('says the arena will not use the one item whose effect it refuses', () => {
    // Mutation: **M1563** — the view showing the purse’s promise makes this
    // red ✅ ✅.
    //
    // **The purse** ✅ ✅ — six more actions ✅ ✅ — is the one item whose
    // effect the arena refuses as a kind ✅ ✅ (D-073 §2 ✅ ✅ ✅). A screen
    // that said *"six more actions"* ✅ ✅ would promise what the arena will
    // not do ✅ ✅ ✅ ✅.
    const [item] = describeInventory([{ itemId: PURSE, unlockedAt: EARNED_AT }])

    expect(item?.gives?.en).toContain('the arena will not use this one yet')
    expect(item?.gives?.en).not.toContain('six more actions')
    // **And the Thai half says the same thing** ✅ ✅ ✅ ✅.
    expect(item?.gives?.th).toContain('สนามยังไม่ใช้ของชิ้นนี้')
    expect(item?.gives?.th).not.toContain('หกครั้ง')
  })

  it('shows an item this build does not know, rather than hiding it', () => {
    // Mutation: **M1564** — the view hiding an unknown item makes this red
    // ✅ ✅.
    const [item] = describeInventory([{ itemId: UNKNOWN, unlockedAt: EARNED_AT }])

    expect(item?.id).toBe(UNKNOWN)
    // **The id is shown as the name** ✅ ✅ — in both languages ✅ ✅ ⇒ ⇒
    // because an id is a machine's name ✅ ✅ ⇒ ⇒ and it is the same name in
    // both ✅ ✅ ✅ ✅.
    expect(item?.name.en).toBe(UNKNOWN)
    expect(item?.name.th).toBe(UNKNOWN)
    expect(item?.when.en).toContain(UNKNOWN)
    expect(item?.when.th).toContain(UNKNOWN)
    // **And it says nothing it does not know** ✅ ✅ — there is no effect and
    // no boundary for an item the catalogue does not hold ✅ ✅ ✅ ✅.
    expect(item?.gives).toBeUndefined()
    expect(item?.boundary).toBeUndefined()
  })

  it('says when the person earned it, and by which run', () => {
    const [item] = describeInventory([
      { itemId: ITEM_ID, unlockedAt: EARNED_AT, unlockedByRunId: 'run-1' },
    ])

    expect(item?.earnedAt).toBe(new Date(EARNED_AT).toISOString())
    expect(item?.earnedByRunId).toBe('run-1')
  })

  it('keeps the order the rows came in', () => {
    const items = describeInventory([
      { itemId: PURSE, unlockedAt: 2 },
      { itemId: ITEM_ID, unlockedAt: 1 },
    ])

    expect(items.map((item) => item.id)).toEqual([PURSE, ITEM_ID])
  })
})

describe('the condition’s words', () => {
  it('says every comparison the way it is written', () => {
    // Mutation: **M1565** — the comparison’s words coming from anywhere but
    // the table makes this red ✅ ✅.
    const cases: { condition: Condition; expected: string; th: string }[] = [
      {
        condition: { kind: 'actionsUsed', op: '>=', n: 12 },
        expected: 'the run spent 12 or more actions',
        th: 'รอบใช้การกระทำอย่างน้อย 12 ครั้ง',
      },
      {
        condition: { kind: 'actionsUsed', op: '<', n: 5 },
        expected: 'the run spent fewer than 5 actions',
        th: 'รอบใช้การกระทำน้อยกว่า 5 ครั้ง',
      },
      {
        condition: { kind: 'budgetLeft', op: '<=', n: 3 },
        expected: 'the run had left at most 3 actions',
        th: 'รอบเหลือการกระทำไม่เกิน 3 ครั้ง',
      },
      {
        condition: { kind: 'findings', op: '===', n: 0 },
        expected: 'the run found exactly 0 findings',
        th: 'รอบพบข้อผิดพลาดพอดี 0 รายการ',
      },
      {
        condition: { kind: 'checksPassed', op: '>', n: 2 },
        expected: 'the run passed more than 2 checks',
        th: 'รอบผ่านข้อตรวจมากกว่า 2 รายการ',
      },
    ]

    for (const { condition, expected, th } of cases) {
      expect(conditionPhrase(condition).en).toBe(expected)
      expect(conditionPhrase(condition).th).toBe(th)
    }
  })

  it('says the conditions that are not comparisons', () => {
    // Mutation: **M1566** — the plain conditions’ words coming from anywhere
    // but the table makes this red ✅ ✅.
    expect(conditionPhrase({ kind: 'firstNActions', n: 4 }).en).toBe(
      "the run's first 4 actions",
    )
    expect(conditionPhrase({ kind: 'firstNActions', n: 4 }).th).toBe(
      'การกระทำ 4 แรกของรอบ',
    )
    expect(conditionPhrase({ kind: 'afterAFailedAction' }).en).toBe('an action failed')
    expect(conditionPhrase({ kind: 'afterAFailedAction' }).th).toBe(
      'มีการกระทำหนึ่งครั้งที่ล้มเหลว',
    )
    expect(conditionPhrase({ kind: 'runBlocked' }).en).toBe('the run was blocked')
    expect(conditionPhrase({ kind: 'runBlocked' }).th).toBe('รอบถูกบล็อก')
    // **The difficulty is the room's word** ✅ ✅ — the catalogue holds the
    // value and the room holds the name (D-150 ✅ ✅) ⇒ ⇒ so the phrase asks
    // for the name ✅ ✅ ⇒ ⇒ and never draws the raw value ✅ ✅.
    expect(conditionPhrase({ kind: 'levelDifficulty', atLeast: 'hard' }).en).toBe(
      'the level is at least hard',
    )
    expect(conditionPhrase({ kind: 'levelDifficulty', atLeast: 'hard' }).th).toBe(
      'ระดับของเลเวลอย่างน้อย ยาก',
    )
  })
})
