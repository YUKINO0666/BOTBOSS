import type { Db } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { listTeamRuns } from '@/db/repositories/runs'
import { readRunReport } from '@/db/read-report'
import { buildTeamReport } from '@/domain/reports/team-report'
import type { TeamReport } from '@/domain/reports/team-report'
import type { PersonScope } from '@/domain/people/scope'
import type { StoredCheck } from '@/domain/reports/records'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * Reading a team's report back (M7-T4).
 *
 * The team is **the rows**: the run that started it, and the runs that name
 * it. So the reader asks the runs table who is in the team, hands each of
 * them to the **same reader the single-run page uses**, and gives the
 * builder what came back.
 *
 * That is the whole trick, and it is what makes the e2e promise true: a
 * reader with the database open finds the same thing the page found, because
 * the page found it the same way — through `readRunReport`, which is the
 * report the writer built the run with.
 *
 * Nothing is cached and nothing is held: the page asks, the database answers,
 * and the answer is the team's report.
 */

/**
 * The report for a team, when the team is there.
 *
 * `undefined` when there is no such run — the caller decides what that
 * means.
 *
 * A **lone run is a team of one**: the reader does not distinguish, because
 * the run's own page is already the truth about it, and a page that said
 * "the team" over one run would be naming something that is not there.
 *
 * **The scope is required** (M8-T2, D-071). A team is one person's team: the
 * root run and the members that name it are all read through the same scope,
 * so a member that belongs to somebody else is not in the team — the team
 * panel cannot show a stranger's run by listing it as a member.
 */
export function readTeamReport(
  db: Db,
  runId: string,
  scope: PersonScope,
  target?: TargetDeclaration,
): TeamReport | undefined {
  const runs = listTeamRuns(db, runId, scope)
  if (runs.length === 0) return undefined

  const reports = []
  const checks: StoredCheck[] = []

  for (const run of runs) {
    const report = readRunReport(db, run.id, scope, target)
    if (report === undefined) continue
    reports.push(report)
    checks.push(...listChecks(db, run.id))
  }

  return buildTeamReport({ runs, reports, checks })
}
