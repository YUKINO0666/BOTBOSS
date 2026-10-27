/**
 * The squad, as the arena shows it while it works.
 *
 * Spec §5 C says the four roles are *"logical roles"* — they do not have to be
 * separate agents — and that each is an **interactive agent card**. So the
 * card has to say something true, and the truth changes as the run moves.
 *
 * ## Why this is a builder and not four strings in the page
 *
 * A card that always says *"Idle — waiting for a confirmed plan"* is a card
 * that is **wrong** the moment a plan is confirmed, and a panel that lies
 * about its own state is worse than no panel. So the words are computed from
 * the run's own facts, in one place, and the page renders them.
 *
 * ## The words are facts, not narration
 *
 * Every sentence this module produces is either a **count** the run reported
 * (how many steps, how many actions, how many checks, how many suggestions) or
 * a **state** the run reached. Nothing here says the squad is "working hard"
 * or "thinking" — a card that says *working* when nothing is happening is a
 * card that invents activity, and inventing activity is what the demo store
 * does, not the arena.
 *
 * Pure: facts in, cards out.
 */

/** The four roles, as they are named in the spec. */
export const SQUAD_ROLES = [
  {
    key: 'planner',
    role: 'Planner',
    roleTh: 'ผู้วางแผน',
    duty: 'Proposes a sequence of tests from the objective.',
    dutyTh: 'เสนอลำดับการทดสอบจากเป้าหมายของภารกิจ',
  },
  {
    key: 'explorer',
    role: 'Explorer',
    roleTh: 'ผู้สำรวจ',
    duty: 'Performs permitted browser actions.',
    dutyTh: 'ทำการกระทำในเบราว์เซอร์ที่ได้รับอนุญาต',
  },
  {
    key: 'chaos',
    role: 'Chaos Tester',
    roleTh: 'ผู้ทดสอบพลาดพลาด',
    duty: 'Tries bounded edge cases and invalid input.',
    dutyTh: 'ลองขอบเขตและข้อมูลที่ผิดรูปแบบอย่างมีขอบเขต',
  },
  {
    key: 'verifier',
    role: 'Verifier',
    roleTh: 'ผู้ตรวจสอบ',
    duty: 'Checks outcomes against explicit assertions.',
    dutyTh: 'ตรวจสอบผลลัพธ์เทียบกับเกณฑ์ที่ระบุชัดเจน',
  },
] as const

/** Which role a card is for. */
export type SquadRoleKey = (typeof SQUAD_ROLES)[number]['key']

/** What a card is doing. */
export type SquadStatus =
  /** Nothing is happening. */
  | 'idle'
  /** Something is happening right now. */
  | 'working'
  /** Something finished. */
  | 'done'
  /** Something was refused. */
  | 'refused'

/** One card. */
export type SquadMember = {
  /** Which role the card is for. */
  key: SquadRoleKey
  /** The role's name, in English. */
  role: string
  /** The role's name, in Thai. */
  roleTh: string
  /** What the role does. */
  duty: string
  /** What the role does, in Thai. */
  dutyTh: string
  /** What the card is doing now. */
  status: SquadStatus
  /** One sentence: what this role is doing right now. */
  words: string
}

/** Where the run is. */
export type SquadPhase = 'idle' | 'preparing' | 'prepared' | 'running' | 'done' | 'failed'

/**
 * What the squad knows, right now.
 *
 * Every field is optional because every field is a fact that only exists at
 * some point in a run: there is no plan before the planner writes one, and no
 * check before the verifier makes it.
 */
export type SquadInput = {
  /** Where the run is. */
  phase: SquadPhase
  /** How many steps the plan has. */
  planSteps?: number
  /** How many actions the run performed. */
  actionsUsed?: number
  /** What each check came to. */
  checks?: readonly { verdict: 'pass' | 'fail' | 'inconclusive' }[]
  /** What the run found, when it found something. */
  classification?: string
  /** Why the run did not happen, when it did not. */
  failureReason?: string
  /** How many suggestions the Explorer and the Chaos Tester offered. */
  suggestions?: { explorer: number; chaos: number }
}

/**
 * The squad's cards, from what the run knows.
 *
 * The four roles are computed in the order the spec lists them, and each one
 * says something **different**: the Planner is about the plan, the Explorer
 * about the actions, the Chaos Tester about what could be tried next, and the
 * Verifier about the checks.
 */
export function buildSquadState(input: SquadInput): SquadMember[] {
  return SQUAD_ROLES.map((role) => ({
    key: role.key,
    role: role.role,
    roleTh: role.roleTh,
    duty: role.duty,
    dutyTh: role.dutyTh,
    status: statusOf(role.key, input),
    words: wordsOf(role.key, input),
  }))
}

/** What the card's state is. */
function statusOf(key: SquadRoleKey, input: SquadInput): SquadStatus {
  switch (key) {
    case 'planner':
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'preparing') return 'working'
      if (input.phase === 'prepared' || input.phase === 'running' || input.phase === 'done') {
        return 'done'
      }
      return 'idle'

    case 'explorer':
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'running') return 'working'
      if (input.phase === 'done') return 'done'
      return 'idle'

    case 'chaos':
      if (input.phase === 'failed') return 'refused'
      if ((input.suggestions?.chaos ?? 0) > 0) return 'done'
      return 'idle'

    case 'verifier':
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'running') return 'working'
      if (input.phase === 'done') return 'done'
      return 'idle'
  }
}

/** What the card says. */
function wordsOf(key: SquadRoleKey, input: SquadInput): string {
  const steps = input.planSteps ?? 0
  const actions = input.actionsUsed ?? 0
  const failed = (input.checks ?? []).filter((check) => check.verdict === 'fail').length
  const checks = input.checks?.length ?? 0

  switch (key) {
    case 'planner':
      switch (input.phase) {
        case 'idle':
          return 'Idle — waiting for a confirmed plan'
        case 'preparing':
          return 'Writing the plan — nothing runs until it is shown to you'
        case 'prepared':
          return `Proposed a plan of ${steps} step${steps === 1 ? '' : 's'} — waiting for your approval`
        case 'running':
          return `Proposed the plan of ${steps} step${steps === 1 ? '' : 's'} that is running now`
        case 'done':
          return `Proposed the plan of ${steps} step${steps === 1 ? '' : 's'} that ran`
        case 'failed':
          return `Refused: ${input.failureReason ?? 'the plan could not be prepared'}`
      }
      break

    case 'explorer':
      switch (input.phase) {
        case 'idle':
        case 'preparing':
        case 'prepared':
          return 'Idle — no approved plan to walk yet'
        case 'running':
          return 'Walking the plan against the demo store'
        case 'done':
          return `Performed ${actions} action${actions === 1 ? '' : 's'} in the browser`
        case 'failed':
          return `Did not run: ${input.failureReason ?? 'the run was refused'}`
      }
      break

    case 'chaos': {
      const chaos = input.suggestions?.chaos ?? 0
      const explorer = input.suggestions?.explorer ?? 0
      if (input.phase === 'failed') {
        return `Did not run: ${input.failureReason ?? 'the run was refused'}`
      }
      if (chaos === 0 && explorer === 0) {
        return 'Idle — the Explorer and the Chaos Tester speak after a run'
      }
      return `Offered ${explorer} exploration${explorer === 1 ? '' : 's'} and ${chaos} edge case${
        chaos === 1 ? '' : 's'
      }`
    }

    case 'verifier':
      switch (input.phase) {
        case 'idle':
        case 'preparing':
        case 'prepared':
          return 'Idle — nothing to check yet'
        case 'running':
          return 'Waiting for the run to finish'
        case 'done':
          if (checks === 0) {
            return 'The plan declared no checks, so there was nothing to judge'
          }
          if (failed === 0) {
            return `Judged ${checks} check${checks === 1 ? '' : 's'} — none of them failed`
          }
          return `Judged ${checks} check${checks === 1 ? '' : 's'} — ${failed} failed${
            input.classification === undefined ? '' : `, and the run is a ${input.classification}`
          }`
        case 'failed':
          return `Did not run: ${input.failureReason ?? 'the run was refused'}`
      }
      break
  }

  return ''
}
