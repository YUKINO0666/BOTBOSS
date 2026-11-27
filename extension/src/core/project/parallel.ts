/**
 * A bounded pool (D-202).
 *
 * ## Why this module exists
 *
 * **The extension reads a project's files, and a project has thousands of
 * them.** The index reads every file the workspace holds, the resolver tries
 * every file an import might name, and the workspace walk lists every
 * directory the project has — and all three did it **one at a time**.
 *
 * A read that waits for the one before it is a read that spends its time
 * waiting. Measured on this repository — a workspace of **17,000 files** —
 * the index made **5,944 reads** and every one of them waited for the last:
 * **626 ms of the 921 ms** was the disk being asked questions in a queue.
 *
 * ## What it promises
 *
 * 1. **At most `limit` at a time.** A pool that opened every file at once
 *    would ask the machine for more than it can give, and a workspace of a
 *    hundred thousand files would open a hundred thousand handles.
 * 2. **The results come back in the order the items went in.** The index's
 *    answer is a *list* — the files it read, in order — and a pool that
 *    returned them in the order they finished would make the answer depend
 *    on how fast the disk was. Two runs over the same project must answer
 *    the same.
 * 3. **The work is the caller's.** Nothing here knows what a read is; it
 *    only knows how many to run at once.
 */

/**
 * Run `fn` over every item, at most `limit` at a time.
 *
 * **The results are in the input's order** — not the order they finished.
 */
export async function mapWithLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  if (items.length === 0) return results

  // **A limit of zero would run nothing** — and a caller that asked for
  // nothing must get nothing, not a hang. The floor is one.
  const width = Math.max(1, Math.min(limit, items.length))

  // **One cursor, and every worker takes the next index.** The cursor is
  // the only thing they share, and it moves before the work starts — so no
  // two workers can be handed the same item.
  let next = 0

  const worker = async (): Promise<void> => {
    for (;;) {
      const index = next
      next += 1
      if (index >= items.length) return
      const item = items[index] as T
      results[index] = await fn(item, index)
    }
  }

  await Promise.all(Array.from({ length: width }, () => worker()))

  return results
}
