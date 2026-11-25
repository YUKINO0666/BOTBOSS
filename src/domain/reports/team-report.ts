import { AGENT_ORDER, isAgentRole, agentNameOf, type AgentRole } from '@/domain/arena/agent-role'
import type { ReportFinding, ReportStatus, RunReport } from '@/domain/reports/report'
import type { StoredCheck, StoredRun } from '@/domain/reports/records'
import { TEAM_NEXT_STEPS, TEAM_SUMMARIES } from '@/domain/reports/vocabulary'
import {
  classifyStoredCheck,
  isReportableFailure,
} from '@/domain/verification/result-classification'

/**
 * The team, as a reader sees it (M7-T4, D-061).
 *
 * The PM's answer — *"2 เอเจนต์ 2 runs ตามลำดับ"* — is two agents, two runs,
 * one after the other. So the arena now has a thing to report: **the team**,
 * which is more than one run and is not any one of them.
 *
 * ## The rule is the same one a single run obeys
 *
 * M5's rule is that a report is a function of the stored rows, with no free
 * text anywhere in the builder. That rule holds here too, and it is why this
 * module has no sentence of its own:
 *
 * - every **member** is a run, and its report is the run's own report — the
 *   very one `/runs/[runId]` shows, built by the very same builder. So the
 *   team page cannot say anything about a run that the run's own page does
 *   not say;
 * - the team's **counts** are counted from the rows;
 * - the team's **finding** is the finding of its strongest member — and
 *   "strongest" is the run's own `classifyOutcome`, not a judgement made
 *   here;
 * - the team's **sentences** are looked up by the team's status, in
 *   `src/domain/reports/vocabulary.ts`, like every other sentence in a report.
 *
 * Pure: it reads rows and writes a report. It opens no file and holds no
 * state.
 */

/** One run of the team, and the report it has on its own. */
export type TeamMember = {
  /** The run's own id. */
  runId: string
  /**
   * Which agent made the run.
   *
   * Absent when the row names no agent this build knows — and then the name
   * is shown as the row holds it, rather than guessed at.
   */
  agent?: AgentRole
  /** The agent's name, as the row holds it. */
  agentName: string
  /** The run's own report — the same one the run's page shows. */
  report: RunReport
}

/**
 * The team's finding, and whose it is.
 *
 * The finding itself is a run's own finding; the team adds **whose** it is,
 * because a team has two agents and a reader has to know which one found it.
 */
export type TeamFinding = {
  /** Which agent found it. */
  agentName: string
  /** The run that found it. */
  runId: string
  /** The finding itself. */
  finding: ReportFinding
}

/** The team, as a reader sees it. */
export type TeamReport = {
  /** The team's id — the run that started it. */
  teamId: string
  /** The team's runs, oldest first. */
  members: readonly TeamMember[]
  /** The agents that took part, in the order the roles are named. */
  agents: readonly AgentRole[]
  /** How many runs the team made. */
  runs: number
  /** How many checks the team made, across every run. */
  checks: number
  /** How many of them failed. */
  failed: number
  /**
   * How many findings the team produced.
   *
   * Counted the way the campaign counts them: a failed check whose
   * classification is something a report may be about. An inconclusive
   * failure is not one — nothing was established about the target.
   */
  findings: number
  /** The team's outcome, from the rows. */
  status: ReportStatus
  /** One sentence, looked up by the status. */
  summary: string
  /** The same sentence in Thai. */
  summaryTh: string
  /** The team's finding, when it has one. */
  finding?: TeamFinding
  /** What to do next, looked up by the status. */
  nextStep: string
  /** The same sentence in Thai. */
  nextStepTh: string
}

/** What the team report is built from. */
export type TeamReportInput = {
  /** The team's runs, oldest first. */
  runs: readonly StoredRun[]
  /** Each run's own report, in the same order. */
  reports: readonly RunReport[]
  /** The team's checks, across every run. */
  checks: readonly StoredCheck[]
}

/**
 * How strong a status is, when the team has more than one run.
 *
 * A table, not a sentence: the team is as strong as its strongest member, and
 * "stronger" has to mean something a reader can check. A confirmed failure
 * beats a suspected defect (the target contradicts itself, rather than
 * disagreeing with the test), and anything that says nothing was established
 * beats a clean run — because a team that could not judge a check has not
 * passed, it has not finished.
 */
const STATUS_STRENGTH: Readonly<Record<ReportStatus, number>> = {
  confirmed_failure: 6,
  suspected_defect: 5,
  inconclusive: 4,
  infrastructure_failure: 3,
  blocked: 2,
  cancelled: 1,
  passed: 0,
}

/** Build the team's report. */
export function buildTeamReport(input: TeamReportInput): TeamReport {
  const members = zipMembers(input.runs, input.reports)
  const status = teamStatusFor(members)
  const strongest = strongestMember(members)

  const failed = input.checks.filter((check) => check.verdict === 'fail')
  const findings = failed.filter((check) => isReportableFailure(classifyStoredCheck(check)))

  return {
    teamId: members[0]?.runId ?? '',
    members,
    agents: agentsOf(members),
    runs: members.length,
    checks: input.checks.length,
    failed: failed.length,
    findings: findings.length,
    status,
    summary: TEAM_SUMMARIES[status].en,
    summaryTh: TEAM_SUMMARIES[status].th,
    ...(strongest?.report.finding === undefined
      ? {}
      : {
          finding: {
            agentName: strongest.agentName,
            runId: strongest.runId,
            finding: strongest.report.finding,
          },
        }),
    nextStep: TEAM_NEXT_STEPS[status].en,
    nextStepTh: TEAM_NEXT_STEPS[status].th,
  }
}

/**
 * The runs and their reports, side by side.
 *
 * A run without a report is **not** shown: a member the reader cannot read
 * is not a member, and a team that counted a run whose report is missing
 * would claim a run nobody can look at.
 */
function zipMembers(
  runs: readonly StoredRun[],
  reports: readonly RunReport[],
): TeamMember[] {
  const members: TeamMember[] = []
  for (const run of runs) {
    const report = reports.find((candidate) => candidate.runId === run.id)
    if (report === undefined) continue
    members.push({
      runId: run.id,
      ...(isAgentRole(run.agentRole) ? { agent: run.agentRole } : {}),
      agentName: agentNameOf(run.agentRole),
      report,
    })
  }
  return members
}

/**
 * The agents that took part, in the order the roles are named.
 *
 * A run that names no agent is **not** counted here: the panel shows what
 * the agents did, and a run with no agent on it is a run of nobody's — but
 * it is still in the team's members, so the reader sees it.
 */
function agentsOf(members: readonly TeamMember[]): AgentRole[] {
  const present = new Set(members.flatMap((member) => (member.agent === undefined ? [] : [member.agent])))
  return AGENT_ORDER.filter((role) => present.has(role))
}

/**
 * The team's outcome: the outcome of its strongest member.
 *
 * A team with no members has no outcome to say, and a clean one says
 * `passed` — the same word a single clean run gets, because the vocabulary
 * of spec §6 stage 5 is a vocabulary of failures and a clean team has none.
 */
function teamStatusFor(members: readonly TeamMember[]): ReportStatus {
  const strongest = strongestMember(members)
  if (strongest === undefined) return 'passed'
  return strongest.report.status
}

/**
 * The member that decides the team's outcome.
 *
 * The **first** of the strongest ones wins: the team's runs are oldest
 * first, so a tie goes to the run that found it first — and a reader
 * following the runs in order finds the same one the report names.
 */
function strongestMember(members: readonly TeamMember[]): TeamMember | undefined {
  let best: TeamMember | undefined
  for (const member of members) {
    if (best === undefined) {
      best = member
      continue
    }
    if (STATUS_STRENGTH[member.report.status] > STATUS_STRENGTH[best.report.status]) {
      best = member
    }
  }
  return best
}
