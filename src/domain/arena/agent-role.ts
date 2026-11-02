/**
 * The agents that work.
 *
 * Until 2026-11-01 the arena's "AI Squad" was four **cards** over one run's
 * actions: `src/domain/arena/squad-state.ts` said so in its own words — *"the
 * four roles are 'logical roles' — they do not have to be separate agents"* —
 * and there was one planner, one runner and one browser context (D-032).
 *
 * The PM's answer (*"ทีมเอไจเอนต์จริงในสนาม"*, D-061) is that the squad becomes
 * agents that work. So there are now **two roles that act**:
 *
 * - the **Explorer**, which walks the plan and finds the seams;
 * - the **Chaos Tester**, which pushes at the edges the Explorer found.
 *
 * The **Planner** and the **Verifier** are not agents that act: the Planner
 * writes the plan *before* the run, and the Verifier is a pure judgement
 * *after* it (D-041). They stay roles that judge.
 *
 * ## One vocabulary, in one place
 *
 * The names here are the names the project already used. A suggestion has said
 * which of the two it came from since M3-T4 (`origin: 'explorer' | 'chaos'`),
 * and a step's row has said which agent ran it since the schema was written
 * (`test_steps.agent_role`). So this module does not invent a third spelling —
 * it names the two roles that act, and everything else reads them from here.
 */

/** The roles that act. */
export const AGENT_ROLES = ['explorer', 'chaos'] as const

/** Which agent a run belongs to. */
export type AgentRole = (typeof AGENT_ROLES)[number]

/**
 * True when the value names an agent.
 *
 * The rows are read back from a database that may hold a value this version of
 * the code does not know, so the reader asks rather than assumes — a row that
 * names an agent nobody has heard of is shown as it is, not as one of these.
 */
export function isAgentRole(value: unknown): value is AgentRole {
  return typeof value === 'string' && (AGENT_ROLES as readonly string[]).includes(value)
}

/**
 * The order the agents are shown in.
 *
 * The Explorer first: it is the one that walks the journey, and the Chaos
 * Tester's work is built on what it found. A team listed the other way round
 * would show the second agent's work before the first agent's.
 */
export const AGENT_ORDER: readonly AgentRole[] = AGENT_ROLES

/**
 * The agents' names, as the arena writes them.
 *
 * One place, so the panel and the report cannot call the same agent two
 * different things. The report names an agent in every finding it carries,
 * and a reader who saw "the Chaos Tester" on the panel and "the chaos tester"
 * on the report would have to guess whether they were the same agent.
 */
export const AGENT_NAMES = {
  explorer: 'Explorer',
  chaos: 'Chaos Tester',
} as const

/**
 * An agent's name, from whatever the row holds.
 *
 * A row may name an agent this build does not know — the database may hold a
 * value written by a later version. Then the name is shown **as it is**, not
 * guessed at: a report that called an unknown agent the Explorer would be
 * claiming something the rows do not say.
 */
export function agentNameOf(value: string | undefined): string {
  if (value === undefined) return 'an agent this build does not know'
  if (isAgentRole(value)) return AGENT_NAMES[value]
  return value
}
