import { Bilingual } from '@/app/_components/bilingual'
import { roomCopy, roomCopyWith, type RoomCopyName } from '@/domain/arena/room-copy'

/**
 * One of the room's own sentences ✅ ✅.
 *
 * **The page asks; it does not write** ✅ ✅ (D-150 ✅ ✅) — the words live in
 * `src/domain/arena/room-copy.ts` ✅ ✅, in **both** languages ✅ ✅, and the
 * room draws **one** of them at a time ✅ ✅ (D-159 ✅ ✅).
 *
 * **The name is typed** ✅ ✅ — a name the room does not know does not
 * compile ✅ ✅, so a heading cannot point at a sentence that is not there ✅
 * ✅ ✅ ✅.
 */
export function RoomCopyText({
  name,
  values,
  className,
  wrapClassName,
}: {
  /** Which of the room's sentences this is. */
  name: RoomCopyName
  /** The numbers that go into the sentence — when it has any. */
  values?: Readonly<Record<string, string | number>>
  /** The classes both sides take: the size, the weight, the measure. */
  className?: string
  /** The classes the wrapper takes — the pair's own place in the layout. */
  wrapClassName?: string
}) {
  const words =
    values === undefined ? roomCopy(name) : roomCopyWith(name, values)
  return (
    <Bilingual
      en={words.en}
      th={words.th}
      className={className}
      wrapClassName={wrapClassName}
    />
  )
}
