import type { Db } from '@/db/database'
import { readRunReport } from '@/db/read-report'
import { countRuns, searchRuns } from '@/db/repositories/runs'
import { findMission } from '@/domain/missions/catalog'
import type { PersonScope } from '@/domain/people/scope'
import type { ReportStatus, RunReport } from '@/domain/reports/report'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { ResultClassification } from '@/domain/verification/result-classification'

/**
 * Reading the runs back, as a **list**.
 *
 * The limitation said it plainly: *"there is no page that lists every run and
 * no way to search the reports"* (`docs/LIMITATIONS.md` §3.5). The rows were
 * already there — the runs are written down when they finish — so this is a
 * **read** and a **page**, not a new model and not a migration.
 *
 * ## One builder, two callers
 *
 * Every word a row shows here is the word the **report** shows, because the
 * list is built from the report and not from the row: `readRunReport` is
 * called for each run, and the list takes the report's own status, the
 * report's own phrase and the report's own finding. So the page and
 * `/runs/[runId]` cannot disagree — a reader who opens the database finds the
 * same status, the same phrase and the same classification on both screens
 * (M5-T3, M5-T4).
 *
 * And the classification is **recomputed, not copied**: it comes out of the
 * same `classifyStoredCheck` the run used, so a list that says
 * `confirmed_failure` says it because the check was a rule that failed, and
 * not because a column was written somewhere.
 *
 * ## Whose rows
 *
 * **The scope is a required argument** (M8-T2, D-071). A read that forgets
 * whose rows it wants does not compile, and a read that names the wrong
 * person's scope reads nothing — the id is not the question, the owner is.
 *
 * ## The search is honest about what it cannot answer
 *
 * A search that matches nothing returns **nothing**: it does not fall back to
 * the whole list. A page that answered a question it could not answer by
 * showing everything would be a page that lies, and the count beside the list
 * says what was left out.
 */

/** How many runs the list shows at once. */
const RUNS_ON_A_PAGE = 50

/** One run, as the list shows it. */
export type RunListItem = {
  /** The run's id — the thing a reader can search for. */
  runId: string
  /** When the run started. */
  startedAt: number
  /** When the run finished, when it did. */
  completedAt?: number
  /** The mission the run was for, when it named one. */
  missionId?: string
  /** The mission's name, in English — the catalogue's own words. */
  missionTitle?: string
  /** The mission's name, in Thai — the catalogue's own words. */
  missionTitleTh?: string
  /** The run's outcome, in the spec's vocabulary. */
  status: ReportStatus
  /** The same outcome, in words — looked up, never assembled. */
  statusPhrase: string
  /** The same sentence in Thai. */
  statusPhraseTh: string
  /** Where the plan came from: `scripted` or `llm` (rule 8). */
  plannerMode: string
  /**
   * The finding's classification, when the run found something.
   *
   * **Absent when the run found nothing.** The vocabulary of spec §6 stage 5
   * is a vocabulary of *failures*, and a clean run has none of them — so a
   * list that gave a clean run a classification would be describing a
   * failure nobody found.
   */
  classification?: ResultClassification
  /** The finding's title — the target's own words, in the run's reason. */
  findingTitle?: string
  /**
   * The strength of the check that failed: `rule` or `value`.
   *
   * It is the run's own strength, and it says what the classification
   * means: a rule means the target contradicts itself, a value means it is
   * still a suspicion (D-041, D-045).
   */
  strength?: 'rule' | 'value'
}

/** The list, as the page shows it. */
export type RunList = {
  /** The runs that matched, newest first. */
  runs: RunListItem[]
  /** The search that was asked, trimmed. */
  query: string
  /** Whether a search was asked at all — an empty query is not a search. */
  searched: boolean
  /** How many runs the scope holds in all — so the page can say what a search left out. */
  total: number
}

/**
 * The scope's runs, newest first, and the ones a search matched.
 *
 * **The scope is required** (M8-T2, D-071) — a read that does not say whose
 * rows it wants does not compile, and a read that names somebody else's
 * scope reads nothing.
 *
 * `target` is what lets the report name the person who confirmed a finding.
 * The list does not show that, but it is handed the same target the report
 * page hands the report, so the two screens cannot drift apart.
 */
export function readRunsList(
  db: Db,
  scope: PersonScope,
  query: string = '',
  target?: TargetDeclaration,
): RunList {
  const text = query.trim()
  const rows = searchRuns(db, scope, text, RUNS_ON_A_PAGE)

  const runs: RunListItem[] = []
  for (const row of rows) {
    // The report is the run's own account of itself, read through the same
    // scope — so a run that is not the scope's own reads as nothing here too.
    const report = readRunReport(db, row.id, scope, target)
    if (report === undefined) continue
    runs.push(describeRun(report))
  }

  return {
    runs,
    query: text,
    searched: text !== '',
    total: countRuns(db, scope),
  }
}

/**
 * One run, as the list shows it.
 *
 * Every field is a **stored field** or a **looked-up phrase**: the status and
 * its phrase come from the report builder, the finding's title is the
 * target's own words, and the mission's names are the catalogue's. Nothing
 * here is a sentence this file wrote.
 */
function describeRun(report: RunReport): RunListItem {
  const mission = report.missionId === undefined ? undefined : findMission(report.missionId)
  const finding = report.finding

  return {
    runId: report.runId,
    startedAt: report.startedAt,
    ...(report.completedAt === undefined ? {} : { completedAt: report.completedAt }),
    ...(report.missionId === undefined ? {} : { missionId: report.missionId }),
    ...(mission === undefined ? {} : { missionTitle: mission.titleEn, missionTitleTh: mission.titleTh }),
    status: report.status,
    statusPhrase: report.statusPhrase,
    statusPhraseTh: report.statusPhraseTh,
    plannerMode: report.plannerMode,
    ...(finding === undefined
      ? {}
      : {
          classification: finding.classification,
          findingTitle: finding.title,
          strength: finding.strength,
        }),
  }
}
