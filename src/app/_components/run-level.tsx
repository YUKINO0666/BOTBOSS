import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import type { ReportLevel } from '@/domain/reports/report'

/**
 * The level a run played (M9-T12).
 *
 * ## Every word here came out of the database
 *
 * The panel draws what the report builder returned and **writes no sentence
 * of its own** — the same rule the item's panel obeys (D-091). A page that
 * wrote its own words about the level would be a sentence no test could fail.
 *
 * ## The boss is named by its **code**
 *
 * The code says nothing (`BOSS-07`): the family the boss belongs to is the
 * answer to *"which fault is this?"* and it stays on the server (D-072 §5).
 * The name, the promise and the two languages are the boss's **public** face,
 * and they are what a reader gets.
 */
export function RunLevel({ level }: { level: ReportLevel }) {
  return (
    <section className="arena-panel p-5" data-testid="report-level">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="theLevelThisRunPlayed" />
      </h2>
      <p className="mt-2 max-w-sm text-sm text-arena-body" data-testid="report-level-mode-sentence">
        <Bilingual en={level.modeSentence} th={level.modeSentenceTh} />
      </p>

      {/* **The objective, in both languages** ✅ ✅ — the report **reads the
          row** ✅ ✅ (D-072 §7 rule 4 ✅ ✅), and the row holds both ✅ ✅
          (migration v8 ✅ ✅). A level written **before** that migration ✅ ✅
          has no Thai objective ✅ ✅ — and then the English one stands alone
          ✅ ✅, which is true ✅ ✅ and not a hole ✅ ✅. */}
      <div className="mt-3" data-testid="report-level-objective">
        <p className="max-w-sm text-xs text-arena-body">{level.objective}</p>
        {level.objectiveTh === undefined ? null : (
          <p className="max-w-sm text-xs text-arena-body" lang="th" data-testid="report-level-objective-th">
            {level.objectiveTh}
          </p>
        )}
      </div>

      <dl className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="report-level-facts">
        <div>
          <dt className="max-w-sm text-xs text-arena-mute">
            <RoomCopyText name="theSeedLabel" />
          </dt>
          <dd className="mt-1 max-w-sm break-all font-mono text-xs" data-testid="report-level-seed">
            {level.seed}
          </dd>
        </div>
        <div>
          <dt className="max-w-sm text-xs text-arena-mute">
            <RoomCopyText name="theProjectUnderTestLabel" />
          </dt>
          <dd className="mt-1 font-mono text-sm" data-testid="report-level-app">
            {level.app}
          </dd>
        </div>
      </dl>

      {level.boss === undefined ? (
        <p className="mt-3 max-w-sm text-xs text-arena-mute" data-testid="report-level-boss-note">
          <Bilingual en={level.bossNote ?? ''} th={level.bossNoteTh ?? level.bossNote ?? ''} />
        </p>
      ) : (
        <div className="mt-3 space-y-2" data-testid="report-level-boss">
          <p className="text-xs font-semibold text-arena-ink" data-testid="report-level-boss-code">
            {level.boss.code} · {level.boss.area} · {level.boss.difficulty}
          </p>
          {/* The pair is written out rather than handed to `Bilingual`: the
              English side is a heading, and a heading is not phrasing content,
              so it cannot live inside the pair's `span`. **Both sides carry a
              `lang`** ✅ ✅ (2026-11-22 ✅ ✅) — the room draws **one** of them
              ✅ ✅, and the `lang` is what tells it which ✅ ✅. */}
          <div className="arena-pair">
            <h3
              className="text-base font-semibold"
              lang="en"
              data-testid="report-level-boss-title"
            >
              {level.boss.title}
            </h3>
            <p className="text-base font-semibold" lang="th" data-testid="report-level-boss-title-th">
              {level.boss.titleTh}
            </p>
          </div>
          <div className="arena-pair">
            <p
              className="max-w-sm text-xs text-arena-body"
              lang="en"
              data-testid="report-level-boss-guarantee"
            >
              {level.boss.guarantee}
            </p>
            <p
              className="max-w-sm text-xs text-arena-body"
              lang="th"
              data-testid="report-level-boss-guarantee-th"
            >
              {level.boss.guaranteeTh}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
