/**
 * The **draw** — how a level's numbers are chosen from a seed.
 *
 * A roguelike needs a new level every run, and the level's numbers have to be
 * **the same every time the same seed is drawn** (D-072 §3): a player who
 * replays a seed must get the same shop, and a record that names a seed must
 * mean one level and not several.
 *
 * So nothing here may use `Math.random()` and nothing here may read the clock.
 * The only input is the **seed** and a **salt** — the salt says *which*
 * number is being asked for, so one seed can yield a catalogue, a price and a
 * stock without any of them repeating by accident.
 *
 * The hash is **FNV-1a**: a small, well-known, pure function. It is not a
 * cryptographic hash and it is not asked to be — it only has to spread a seed
 * over a range, and it has to do it the same way on every machine and every
 * run. The arena's own seed is a uuid, so the input is already unguessable;
 * what the hash adds is *spread*, not *secrecy*.
 */

/**
 * The hash of a seed and a salt, as an unsigned 32-bit number.
 *
 * The arithmetic is kept in the unsigned range with `>>> 0` at every step, so
 * the answer is the same number on every engine — a level drawn in one
 * process and a level drawn in another are the same level.
 */
export function seedNumber(seed: string, salt: string): number {
  let hash = 0x811c9dc5

  for (const text of [seed, salt]) {
    for (let index = 0; index < text.length; index += 1) {
      // `charCodeAt` is the code point of the UTF-16 unit; the same text
      // always gives the same units, which is all a spread needs.
      hash ^= text.charCodeAt(index)
      // 16777619 is FNV's prime; the multiply is done in two halves so the
      // intermediate product stays inside the exact range of a double.
      hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0
    }
    // A separator, so `seed + salt` and `salt + seed` do not hash alike.
    hash = (hash ^ 0x2f) >>> 0
  }

  return hash >>> 0
}

/**
 * A number in `[0, length)` drawn from the seed.
 *
 * The modulo is the one place the spread is imperfect: it is not uniform over
 * the range, and it does not need to be. What it must be is **the same** for
 * the same seed and salt, so a level is a level.
 */
export function seedIndex(seed: string, salt: string, length: number): number {
  if (!Number.isInteger(length) || length <= 0) {
    throw new Error(`a seed cannot pick from ${length} things`)
  }
  return seedNumber(seed, salt) % length
}

/**
 * One thing drawn from a list, by the seed.
 *
 * The list is read **as it is given**, so the order of the list is part of
 * the seed's meaning: changing the order changes the level, which is what
 * makes the seed worth writing down.
 */
export function seedPick<T>(seed: string, salt: string, choices: readonly T[]): T {
  if (choices.length === 0) {
    throw new Error('a seed cannot pick from an empty list')
  }
  return choices[seedIndex(seed, salt, choices.length)] as T
}

/**
 * A number in `[min, max]` drawn from the seed.
 *
 * The bounds are inclusive on both ends, so `min === max` is the one number
 * the seed can pick — which is how a draw says "this scenario's number is
 * fixed".
 */
export function seedRange(seed: string, salt: string, min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new Error(`a seed cannot draw between ${min} and ${max}`)
  }
  const span = max - min + 1
  return min + seedIndex(seed, salt, span)
}

/**
 * Several **different** things, drawn from the seed.
 *
 * The order of the choices is not the answer: each choice is given a score
 * from the seed, the scores are sorted, and the first `count` win. So the same
 * seed picks the same set, and no two picks are the same thing — which is what
 * "three different products" needs, and what a plain `seedPick` three times
 * cannot promise.
 */
export function seedPickMany<T>(
  seed: string,
  salt: string,
  choices: readonly T[],
  count: number,
): T[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`a seed cannot pick ${count} things`)
  }
  if (count > choices.length) {
    throw new Error(`a seed cannot pick ${count} things out of ${choices.length}`)
  }

  const scored = choices.map((choice, index) => ({
    choice,
    score: seedNumber(seed, `${salt}#${index}`),
  }))
  scored.sort((left, right) => left.score - right.score)

  return scored.slice(0, count).map((entry) => entry.choice)
}
