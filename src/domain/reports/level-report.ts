import type { RoomCopy } from '@/domain/arena/room-copy'
import { isFaultBrief, type FaultBrief } from '@/domain/rogue/level-brief'
import type { StoredLevel } from '@/domain/reports/records'
import type { ReportBoss, ReportLevel } from '@/domain/reports/report'
import {
  LEVEL_MODE_PHRASES,
  UNKNOWN_LEVEL_MODE,
  UNREADABLE_BOSS_NOTE,
} from '@/domain/reports/vocabulary'

/**
 * The level, as the report says it (M9-T12).
 *
 * ## Everything here is a row
 *
 * The level is **read, never redrawn** (D-072 §7 rule 4). A level redrawn
 * from its seed is a level that may not be the one that was played — the
 * catalogue may have moved, and the report would then be about a level that
 * never ran. So the seed, the app, the objective, the boss's brief and the
 * author all come from the row, and the report says what the row says.
 *
 * ## And the boss is named by its **code**
 *
 * The brief is the boss's **public** face (D-072 §5): its code, its area, its
 * difficulty, its name and the promise the shop makes. The family it belongs
 * to — the answer to *"which fault is this?"* — is **not** in the brief and
 * does not reach the report. A report that named the family would hand the
 * player the answer before they walked the level.
 *
 * ## A brief this build cannot read is said, not hidden
 *
 * A row may hold a brief written by a build that knew a shape this one does
 * not. The report then says so (a looked-up sentence) and shows the rest of
 * the level: a reader that hid the boss without saying why would leave a hole
 * in the page, and a hole reads as "there was nothing there".
 *
 * Pure: it reads a row and writes a block.
 */

/** The level, as the report shows it. */
export function buildReportLevel(level: StoredLevel): ReportLevel {
  const boss = readBoss(level.brief)

  return {
    id: level.id,
    seed: level.seed,
    app: level.app,
    objective: level.objective,
    // **The Thai objective, when the row holds one** ✅ ✅ — and the report
    // shows what the row says ✅ ✅ (D-072 §7 rule 4 ✅ ✅).
    ...(level.objectiveTh === undefined ? {} : { objectiveTh: level.objectiveTh }),
    modeSentence: modeSentenceFor(level.author).en,
    modeSentenceTh: modeSentenceFor(level.author).th,
    ...(boss === undefined
      ? { bossNote: UNREADABLE_BOSS_NOTE.en, bossNoteTh: UNREADABLE_BOSS_NOTE.th }
      : { boss }),
  }
}

/**
 * Who wrote the level, in words.
 *
 * Looked up by the row's **author** — and an author this build does not know
 * gets its own sentence rather than one of the two known ones (rule 8: a
 * label that can lie is worse than no label).
 */
export function modeSentenceFor(author: string): RoomCopy {
  return LEVEL_MODE_PHRASES[author] ?? UNKNOWN_LEVEL_MODE
}

/**
 * The boss, in its public face, when the row holds a brief this build reads.
 *
 * The brief is **parsed, not trusted**: the shape is `.strict()`, so a brief
 * carrying a field this build does not know is refused rather than trimmed.
 * A trimmed brief would have been *offered* to the parser, and the offer is
 * the thing to refuse (`src/domain/rogue/level-brief.ts`).
 */
function readBoss(brief: unknown): ReportBoss | undefined {
  if (!isFaultBrief(brief)) return undefined
  return bossOf(brief)
}

/** The public face of a brief, in the report's shape. */
function bossOf(brief: FaultBrief): ReportBoss {
  return {
    code: brief.code,
    area: brief.area,
    difficulty: brief.difficulty,
    title: brief.titleEn,
    titleTh: brief.titleTh,
    guarantee: brief.guaranteeEn,
    guaranteeTh: brief.guaranteeTh,
  }
}
