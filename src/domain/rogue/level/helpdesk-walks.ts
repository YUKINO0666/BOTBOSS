import {
  QUEUE_OVER_LIMIT,
  QUEUE_PATH,
  QUEUE_PRIORITIES,
  QUEUE_TOTAL,
  REPORT_PATH,
  REPORT_WAITING,
  TICKETS_PATH,
  queueCount,
  ticketCard,
  ticketPath,
  ticketStatus,
} from '@/domain/plans/helpdesk-pages'
import {
  HelpdeskScenarioSchema,
  type HelpdeskScenario,
  type HelpdeskTicket,
} from '@/domain/rogue/apps/helpdesk'
import type { AppPlanInput, AppPlanResult } from '@/domain/rogue/level/app-plans'
import {
  goTo,
  readOf,
  type LevelCheckDraft,
  type LevelWalkBuilder,
  type LevelWalkResult,
} from './walk'

/**
 * The **helpdesk's walks** — one per fault family the helpdesk offers (M9-T24).
 *
 * ## What a helpdesk's fault is
 *
 * A boss is a fault, and a fault is a story ✅ — the shop forgot the postage,
 * the board's total left the open work out of it. The helpdesk's stories are
 * the helpdesk's own: the queue's total left the last group out, a closed
 * ticket was shown as open, the ticket did not say who was handling it, the
 * report left the waiting line out, and the desk said nothing when an agent
 * was over its limit.
 *
 * Each walk reads the helpdesk's own pages ✅ and asks the question the
 * catalogue named ✅.
 *
 * ## What the helpdesk does not have
 *
 * **No sign-in** ✅, no basket ✅, no points ✅, no postage ✅ and no tax ✅ — so
 * the helpdesk's walks ask for **no account** ✅ and compare **no money** ✅. A
 * walk that signed up to a helpdesk would be a walk of a shop.
 *
 * ## What the helpdesk's **rule** is
 *
 * **HD-01** — the queue's total against the counts of the groups above it ✅ —
 * and **both sides are the helpdesk's own numbers** ✅, so a helpdesk that
 * leaves the last group out **contradicts itself** ✅ and its failure is a
 * `confirmed_failure` ✅ (D-041, D-045). The other four are **values** ✅ — the
 * page is compared with something the plan wrote down ✅ — and say
 * `suspected_defect` ✅.
 */

/** The context a helpdesk's walk is given. */
export type HelpdeskWalkContext = {
  /** Where the helpdesk is. */
  readonly origin: string
  /** The helpdesk's own tickets — the level's own. */
  readonly tickets: readonly HelpdeskTicket[]
  /** The helpdesk's own rules — the limit one agent may hold. */
  readonly maxOpenPerAgent: number
}

/**
 * The context the helpdesk's walks read.
 *
 * The helpdesk's tickets are the level's **content** ✅ — the same tickets the
 * desk is armed with ✅ — and the walk compares the numbers the desk prints,
 * so the tickets have to be the desk's own ✅.
 */
export function helpdeskWalkContext(
  origin: string,
  scenario: HelpdeskScenario,
): { ok: true; context: HelpdeskWalkContext } | { ok: false; reason: string } {
  if (scenario.tickets.length === 0) {
    return { ok: false, reason: 'the helpdesk holds no ticket, so there is nothing to walk' }
  }
  return {
    ok: true,
    context: {
      origin,
      tickets: scenario.tickets.map((ticket) => ({ ...ticket })),
      maxOpenPerAgent: scenario.rules.maxOpenPerAgent,
    },
  }
}

/**
 * The tickets that are **waiting** — the open ones.
 *
 * A ticket's state is the level's own ✅ (`demo/helpdesk.mjs`), so a ticket
 * that is `open` is one the day holds ✅.
 */
function waitingTickets(tickets: readonly HelpdeskTicket[]): HelpdeskTicket[] {
  return tickets.filter((ticket) => ticket.status === 'open')
}

/**
 * **The quiet sum** (HD-01) — the total leaves the last group out.
 *
 * The walk reads the **count of every group the queue prints** ✅ and the
 * **total the queue prints** ✅, and the check says the total must add up ✅.
 * Both sides are the helpdesk's own numbers ✅ — so a desk that adds up every
 * group but the last one contradicts itself ✅.
 */
function quietSumWalk(context: HelpdeskWalkContext): LevelWalkResult {
  const steps = [goTo(`${context.origin}${QUEUE_PATH}`)]
  for (const priority of QUEUE_PRIORITIES) {
    steps.push(readOf(queueCount(priority)))
  }
  steps.push(readOf(QUEUE_TOTAL))

  const check: LevelCheckDraft = {
    kind: 'amounts_match',
    terms: QUEUE_PRIORITIES.map((priority) => ({ selector: queueCount(priority), sign: 1 as const })),
    total: { selector: QUEUE_TOTAL },
    tolerance: 0,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The stubborn state** (HD-02) — a closed ticket is shown as open.
 *
 * The walk reads the **state the list prints beside a closed ticket** ✅, and
 * the check says the state must not say *"Open"* ✅. The closed ticket is the
 * level's own ✅ — the desk's content says which ticket is closed ✅ — so the
 * walk does not have to guess ✅.
 *
 * And the walk reads the **cell** ✅ and not the whole row ✅: only that cell
 * carries the state ✅, and a check that read the row would see the word
 * *"Open"* in some other column and fail for a reason that is not the fault ✅.
 */
function stubbornStateWalk(context: HelpdeskWalkContext): LevelWalkResult {
  const closed = context.tickets.find((ticket) => ticket.status === 'closed')
  if (closed === undefined) {
    return {
      ok: false,
      reason: 'the desk holds no closed ticket, so there is no state to be wrong about',
    }
  }

  const steps = [
    goTo(`${context.origin}${TICKETS_PATH}`),
    readOf(ticketStatus(closed.id)),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_lacks',
    read: { selector: ticketStatus(closed.id) },
    text: 'Open',
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The night shift** (HD-03) — the ticket does not say who handles it.
 *
 * The walk reads **the ticket's own card** ✅ — the whole ticket, as its page
 * prints it ✅ — and the check says the card must **name the handler** ✅.
 *
 * **And it reads the card and not the one line that may be missing** ✅: the
 * fault removes the *"Handled by"* line ✅, so a check that read only that line
 * would find **nothing** ✅ — and a check that found nothing is
 * **inconclusive** ✅, never a failure ✅, so it could not see the fault at
 * all ✅.
 *
 * **And the ticket it picks is one whose customer is not its handler** ✅ — the
 * card prints the customer too ✅, so a ticket whose customer carried the
 * handler's name would **still say the name** with the fault armed ✅, and the
 * check could not fail ✅. A level where every ticket is like that is
 * **refused** ✅.
 *
 * **And nothing else is asked of the ticket** ✅: its title is the **app's own
 * word** ✅ — the helpdesk's own catalogue of ticket titles ✅, none of which
 * carries a person's name ✅ — so a check for that would be a check that
 * **could never fail** ✅, and it is not here ✅.
 */
function nightShiftWalk(context: HelpdeskWalkContext): LevelWalkResult {
  const ticket = context.tickets.find((candidate) => candidate.customer !== candidate.assignee)
  if (ticket === undefined) {
    return {
      ok: false,
      reason:
        'every ticket carries its handler’s name in the customer’s column, so the card would say the name with or without the fault',
    }
  }

  const steps = [
    goTo(`${context.origin}${ticketPath(ticket.id)}`),
    readOf(ticketCard(ticket.id)),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_contains',
    read: { selector: ticketCard(ticket.id) },
    text: ticket.assignee,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The wordless morning** (HD-04) — the report leaves the waiting line out.
 *
 * The walk reads the **line** ✅ — the report's own line of waiting tickets ✅
 * — and the check says the line has to be **there** ✅. A report that leaves
 * the line out is the fault the catalogue names ✅.
 */
function wordlessMorningWalk(context: HelpdeskWalkContext): LevelWalkResult {
  const steps = [
    goTo(`${context.origin}${REPORT_PATH}`),
    readOf(REPORT_WAITING),
  ]

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: REPORT_WAITING },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The silent desk** (HD-05) — the desk says nothing when an agent is over
 * the limit.
 *
 * The walk reads the **notice** ✅ — the helpdesk's own words ✅ — and the
 * check says the notice has to be there ✅. A desk that is over its limit and
 * prints no notice is the fault the catalogue names ✅.
 *
 * **And an agent really has to be over the limit** ✅ — the desk prints the
 * notice only when one is ✅, so a walk that looked for it on a desk that is
 * not over would fail for a reason that is not the fault ✅. So the walk counts
 * the open tickets **each** handler holds ✅ and refuses a desk where nobody is
 * over ✅.
 */
function silentDeskWalk(context: HelpdeskWalkContext): LevelWalkResult {
  const held = new Map<string, number>()
  for (const ticket of waitingTickets(context.tickets)) {
    held.set(ticket.assignee, (held.get(ticket.assignee) ?? 0) + 1)
  }
  const over = [...held.entries()].filter(([, count]) => count > context.maxOpenPerAgent)
  if (over.length === 0) {
    return {
      ok: false,
      reason:
        'no handler holds more open tickets than the desk takes, so there is no notice to look for — the desk would not print one',
    }
  }

  const steps = [
    goTo(`${context.origin}${QUEUE_PATH}`),
    readOf(QUEUE_OVER_LIMIT),
  ]

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: QUEUE_OVER_LIMIT },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * The **helpdesk's walks**, by the family they judge.
 *
 * Keyed by the family's own id ✅ — the demo registry's id for the same fault
 * ✅ — because the family is what the level's boss names ✅.
 */
export function helpdeskWalkTable(): Readonly<Record<string, LevelWalkBuilder<HelpdeskWalkContext>>> {
  return {
    'queue-count-misses-the-last-group': quietSumWalk,
    'a-closed-ticket-is-still-open': stubbornStateWalk,
    'the-ticket-page-does-not-say-who-handles-it': nightShiftWalk,
    'the-report-does-not-say-what-is-waiting': wordlessMorningWalk,
    'the-queue-does-not-say-when-an-agent-is-over-the-limit': silentDeskWalk,
  }
}

/**
 * Everything wrong with the helpdesk's **tickets**, in words.
 *
 * **One thing, and it is the only one there is.** A ticket's id is a **closed
 * shape** — lowercase letters, digits and dashes ✅ — so it can carry no quote, no
 * backslash and no control character ✅, and a check that looked for those would be a
 * check that **could never fail** ✅. What the id can do is be **the same
 * twice** ✅, and two tickets with one id are two rows with one id — so a
 * selector that names one of them would name two ✅, and the check would read
 * the wrong one ✅.
 *
 * So this is the one thing the level's own tickets may get wrong here ✅, and a
 * level whose tickets cannot be told apart is refused, in words ✅.
 */
export function helpdeskTicketProblems(tickets: readonly HelpdeskTicket[]): string[] {
  const problems: string[] = []
  const ids = new Set<string>()

  for (const ticket of tickets) {
    if (ids.has(ticket.id)) {
      problems.push(`two tickets carry the id "${ticket.id}", so a row that names it would name two`)
    }
    ids.add(ticket.id)
  }

  return problems
}

/**
 * The **helpdesk's own plan** — how a level of the helpdesk becomes a plan.
 *
 * The helpdesk's own refusals ✅: the scenario it is not armed with ✅, the
 * tickets that are not the level's own ✅, and the tickets that cannot be told
 * apart ✅.
 */
export function helpdeskPlanBuilder(input: AppPlanInput): AppPlanResult {
  const scenario = HelpdeskScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {
    const issues = scenario.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return {
      ok: false,
      reason: `the helpdesk is not armed with a scenario it can serve: ${issues}`,
    }
  }

  const levelIds = new Set(scenario.data.tickets.map((ticket) => ticket.id))
  const contentIds = new Set(
    input.content
      .map((item: unknown) =>
        typeof item === 'object' && item !== null ? (item as { id?: unknown }).id : undefined,
      )
      .filter((id: unknown): id is string => typeof id === 'string'),
  )
  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {
    return {
      ok: false,
      reason: "the helpdesk is armed with tickets that are not the level's own",
    }
  }

  const idProblems = helpdeskTicketProblems(scenario.data.tickets)
  if (idProblems.length > 0) {
    return { ok: false, reason: idProblems.join('; ') }
  }

  // **The walks may be handed in** ✅ — the same parameter the shop's, the
  // board's and the desk's builders take ✅ — so that the refusals here can be
  // proved to fail ✅ (rule 9).
  const table = (input.table ?? helpdeskWalkTable()) as Readonly<
    Record<string, LevelWalkBuilder<HelpdeskWalkContext>>
  >
  const build = table[input.family]
  if (build === undefined) {
    return { ok: false, reason: `there is no walk for the fault family "${input.family}"` }
  }

  const context = helpdeskWalkContext(input.origin, scenario.data)
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }

  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }

  return { ok: true, steps: walked.walk.steps, check: walked.walk.check }
}
