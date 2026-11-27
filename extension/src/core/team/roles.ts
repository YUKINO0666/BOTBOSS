/**
 * The agents that work.
 *
 * The PM's picture when the extension was planned (D-067, `EXTENSION_PLAN.md`
 * §0) is a **Multi-Agent Testing Team**: a **Planner**, an **Explorer**, a
 * **Chaos Tester** and a **Verifier** (D-205).
 *
 * ## The four roles, and what each one is
 *
 * - the **Planner** — *what should we test, and why?* It writes the plan
 *   before anything runs.
 * - the **Explorer** — *what else could be tried?* It looks for the seams the
 *   plan did not reach (E8).
 * - the **Chaos Tester** — *what happens at the edge?* It works over the
 *   Explorer's evidence (E9).
 * - the **Verifier** — *did the check run, and what does the evidence say?* It
 *   is a pure judgement after the run.
 *
 * **Two of the four act on the machine and two judge.** The Planner and the
 * Verifier are roles that judge — the Planner before the run, the Verifier
 * after it — and the Explorer and the Chaos Tester are the ones that act.
 * The panel shows all four, because a person watching a team needs to see
 * which of them are working and which are waiting.
 *
 * ## One vocabulary, in one place
 *
 * The panel, the report and the records must not call the same agent two
 * different things, so the names live here and nowhere else. A row read back
 * from a database may name an agent this build does not know, so the reader
 * **asks** rather than assumes — a row that names an agent nobody has heard
 * of is shown as it is, not as one of these.
 */

/** The agents that work. */
export const AGENT_ROLES = ['planner', 'explorer', 'chaos-tester', 'verifier'] as const

/** Which agent a run belongs to. */
export type AgentRole = (typeof AGENT_ROLES)[number]

/**
 * True when the value names an agent.
 *
 * The rows are read back from a database that may hold a value this version of
 * the code does not know, so the reader asks rather than assumes.
 */
export function isAgentRole(value: unknown): value is AgentRole {
  return typeof value === 'string' && (AGENT_ROLES as readonly string[]).includes(value)
}

/**
 * The order the agents are shown in.
 *
 * The Planner first, because it writes the plan the others work from; the
 * Explorer next, because the Chaos Tester's work is built on what it found;
 * the Verifier last, because it judges what all three produced.
 */
export const AGENT_ORDER: readonly AgentRole[] = AGENT_ROLES

/**
 * The agent a plain run belongs to.
 *
 * **The Verifier** — because a run that executes a plan and judges each step
 * as the step finishes is the Verifier's work ✅ ✅. The Explorer's and the
 * Chaos Tester's runs name themselves (E8, E9) ✅ ✅.
 */
export const RUNNING_AGENT_ROLE: AgentRole = 'verifier'

/**
 * The team's name for a run — **derived from the run's own id**.
 *
 * **One rule, in one place, because the two doors must agree** (E6-T1): the
 * panel and the headless walk the same journey, and a journey that gave the
 * two doors different team names would leave **different rows for the same
 * run** — which is exactly what the parity guard holds.
 *
 * **And it is derived, not allocated** — a name that were fresh every time
 * would make the rows of two doors differ, and a team whose name nobody can
 * reproduce is a team nobody can follow.
 */
export function teamIdFor(runId: string): string {
  return `team-${runId}`
}

/** The agents' names, as this product writes them. */
export const AGENT_NAMES: Record<AgentRole, string> = {
  planner: 'the Planner',
  explorer: 'the Explorer',
  'chaos-tester': 'the Chaos Tester',
  verifier: 'the Verifier',
}

/**
 * What an agent is doing.
 *
 * **Four states, and they are the whole truth about an agent** — it has not
 * been asked, it is working, it finished, or it refused. A fifth state
 * ("almost done") would be a state nobody can act on.
 */
export const AGENT_STATES = ['waiting', 'working', 'done', 'refused'] as const

/** Which state an agent is in. */
export type AgentState = (typeof AGENT_STATES)[number]

/** True when the value names a state. */
export function isAgentState(value: unknown): value is AgentState {
  return typeof value === 'string' && (AGENT_STATES as readonly string[]).includes(value)
}

/**
 * The states in words — **looked up, never assembled**.
 *
 * The panel writes no sentence of its own, so the phrase for a state is
 * carried as data from here.
 */
export const AGENT_STATE_PHRASES: Record<AgentState, string> = {
  waiting: 'waiting to be asked',
  working: 'working',
  done: 'finished',
  refused: 'refused',
}

/**
 * What an agent is doing, as the panel is told.
 *
 * **The words are the core's** — the role's name and the state's phrase are
 * both looked up in this module and in `AGENT_STATE_PHRASES` — and **what the
 * agent is working on is the step's own label**, never a sentence written
 * here.
 */
export type AgentActivity = {
  /** Which agent this is. */
  readonly role: AgentRole
  /** What it is doing. */
  readonly state: AgentState
  /**
   * **What it is working on** — the step's own label, or nothing.
   *
   * **The label is the plan's own words** ✅ — so a reader sees the command
   * the extension named, not a sentence this module invented.
   */
  readonly workingOn: string | null
}

/**
 * The four agents, as the panel is told — **every one of them, always**.
 *
 * A panel that shows only the agents that are busy is a panel that hides the
 * waiting ones, and a person watching a team needs to see that three of them
 * are waiting for the fourth.
 */
export function teamActivity(input: {
  /** What each agent is doing, by role — a role may be absent (never asked). */
  readonly activity: Readonly<Partial<Record<AgentRole, { readonly state: AgentState; readonly workingOn?: string | null }>>>
}): readonly AgentActivity[] {
  return AGENT_ORDER.map((role) => {
    const given = input.activity[role]
    return {
      role,
      state: given?.state ?? 'waiting',
      workingOn: given?.workingOn ?? null,
    }
  })
}
