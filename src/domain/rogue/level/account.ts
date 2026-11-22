import type { LevelAccount } from '@/domain/rogue/level/walk'

/**
 * The **account** a walk signs up with ✅ ✅.
 *
 * ## Why it is not derived from the world's name
 *
 * The world's name is a **capability** (D-079) ✅ ✅ — whoever holds it can
 * read that shop's basket ✅ ✅, its accounts ✅ ✅ and its orders ✅ ✅ — so it
 * is never turned into an email address ✅ ✅ ✅. The seed is **public** ✅ ✅
 * (it is in the level's own row ✅ ✅) and the account is a **throwaway** ✅ ✅
 * in a world of its own ✅ ✅, so the address says nothing about anybody ✅ ✅ ✅.
 *
 * ## Why the shape matters
 *
 * The shop refuses a malformed address ✅ ✅ and a short password ✅ ✅ — so a
 * walk that meant to be refused for something else ✅ ✅ would be refused for
 * the **wrong reason** ✅ ✅ ✅.
 *
 * ## Pure
 *
 * A function of the seed ✅ ✅ — no I/O, no clock, no randomness ✅ ✅ ✅.
 */
export function levelAccount(seed: string): LevelAccount {
  return {
    email: `level-${seed}@shop.test`,
    password: `Lvl-${seed.replace(/-/g, '').slice(0, 12)}`,
  }
}
