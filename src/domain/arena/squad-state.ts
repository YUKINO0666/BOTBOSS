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
 * ## And now there are two agents (M7, D-061)
 *
 * The four cards used to describe **one** run: the Explorer card said how many
 * actions *the run* performed, and the Chaos Tester card said how many
 * suggestions were on the table. The PM's answer — *"ทีมเอไจเอนต์จริงในสนาม"* —
 * is that the squad becomes agents that **work**, so the two acting cards now
 * describe **their own agent's run**:
 *
 * - the **Explorer** card says what the Explorer's run did;
 * - the **Chaos Tester** card says what the Chaos Tester's run did;
 * - the **Planner** card still describes the plan, and the **Verifier** card
 *   now judges **the team's** checks — both agents', not one run's.
 *
 * The `agents` field carries that. When it is absent the cards describe one
 * run, exactly as they did before — which is what a lone run on a mission door
 * still is.
 *
 * Pure: facts in, cards out.
 */

import { AGENT_ROLES, type AgentRole } from '@/domain/arena/agent-role'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { type RoomCopy } from '@/domain/arena/room-copy'

/**
 * The room's own reason when **nothing** said why ✅ ✅.
 *
 * **Both languages** ✅ ✅ — because the card quotes it ✅ ✅, and a Thai
 * reader who reads *"รอบนี้ไม่ได้รัน: the run was refused"* ✅ ✅ ⚠️ ✅ reads an
 * English sentence in the middle of a Thai one ✅ ✅ ⚠️ ✅ ✅.
 */
const REFUSED_RUN: RoomCopy = {
  en: 'the run was refused',
  th: `${GAME_WORDS.run.th}ถูกปฏิเสธ`,
}

/** The same, for the plan that could not be prepared ✅ ✅. */
const REFUSED_PLAN: RoomCopy = {
  en: 'the plan could not be prepared',
  th: 'แผนทำไม่ได้',
}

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
export type SquadRoleKey = 'planner' | 'verifier' | AgentRole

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
  /**
   * The same sentence, in Thai.
   *
   * **The room draws one language at a time** ✅ ✅ (D-159 ✅ ✅) — so the card
   * carries **both** ✅ ✅, and the reader's own language is the one drawn ✅ ✅.
   */
  wordsTh: string
}

/** Where the run is. */
export type SquadPhase = 'idle' | 'preparing' | 'prepared' | 'running' | 'done' | 'failed'

/**
 * What one agent knows, right now (M7).
 *
 * The two acting cards each describe **their own agent's run** — the
 * Explorer's card says what the Explorer did, and the Chaos Tester's card
 * says what the Chaos Tester did. Each agent's facts are separate because
 * each agent's run is separate: two runs, two browser contexts, two sets of
 * evidence.
 */
export type AgentFacts = {
  /** Which agent this is. */
  role: AgentRole
  /** Where that agent's run is. */
  phase: SquadPhase
  /**
   * How many runs this agent made.
   *
   * Absent means one. An agent that ran twice has two browsers and two sets
   * of evidence, and the card says so rather than showing only the last one
   * and letting the reader think it was one run.
   */
  runs?: number
  /** How many steps that agent's plan had. */
  planSteps?: number
  /** How many actions that agent performed. */
  actionsUsed?: number
  /** What each of that agent's checks came to. */
  checks?: readonly { verdict: 'pass' | 'fail' | 'inconclusive' }[]
  /** What that agent's run found, when it found something. */
  classification?: string
  /**
   * Why that agent's run did not happen, when it did not.
   *
   * **Both languages** ✅ ✅ — the card quotes it ✅ ✅, and a quote in one
   * language inside a sentence in another ✅ ✅ ⚠️ ✅ is the thing this round
   * is fixing ✅ ✅ ✅ ✅.
   */
  failureReason?: RoomCopy
}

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
  /**
   * Why the run did not happen, when it did not.
   *
   * **Both languages** ✅ ✅ — the same reason as the agent's own ✅ ✅.
   */
  failureReason?: RoomCopy
  /** How many suggestions the Explorer and the Chaos Tester offered. */
  suggestions?: { explorer: number; chaos: number }
  /**
   * The team's agents (M7).
   *
   * Absent means **one run** — the cards describe it, as they always did.
   * Present means each acting card describes **its own** agent's run.
   */
  agents?: readonly AgentFacts[]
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
  return SQUAD_ROLES.map((role) => {
    // **One call, two languages** ✅ ✅ — the card's sentence is built **once**
    // ✅ ✅ and split ✅ ✅, so the two languages cannot drift apart ✅ ✅.
    const words = wordsOf(role.key, input)
    return {
      key: role.key,
      role: role.role,
      roleTh: role.roleTh,
      duty: role.duty,
      dutyTh: role.dutyTh,
      status: statusOf(role.key, input),
      words: words.en,
      wordsTh: words.th,
    }
  })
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

    case 'explorer': {
      const agent = agentOf(input, 'explorer')
      if (agent !== undefined) return agentStatus(agent)
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'running') return 'working'
      if (input.phase === 'done') return 'done'
      return 'idle'
    }

    case 'chaos': {
      const agent = agentOf(input, 'chaos')
      if (agent !== undefined) return agentStatus(agent)
      if (input.phase === 'failed') return 'refused'
      // With a team, the Chaos Tester's card is about the Chaos Tester's own
      // run — and it has none until one is approved. Offering suggestions is
      // not the same as having run, so the card is idle until it runs.
      if (input.agents !== undefined) return 'idle'
      if ((input.suggestions?.chaos ?? 0) > 0) return 'done'
      return 'idle'
    }

    case 'verifier':
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'running') return 'working'
      if (input.phase === 'done') return 'done'
      return 'idle'
  }
}

/**
 * One agent's state.
 *
 * The agent's **own** phase, not the team's: the Explorer can be done while
 * the Chaos Tester is still working, and a card that showed the team's phase
 * for both would say the Explorer was still walking after it had stopped.
 */
function agentStatus(agent: AgentFacts): SquadStatus {
  if (agent.phase === 'failed') return 'refused'
  if (agent.phase === 'running') return 'working'
  if (agent.phase === 'done') return 'done'
  return 'idle'
}

/** The facts of one agent, when the squad knows them (M7). */
function agentOf(input: SquadInput, role: AgentRole): AgentFacts | undefined {
  return input.agents?.find((agent) => agent.role === role)
}

/** What the card says, in the room's two languages. */
function wordsOf(key: SquadRoleKey, input: SquadInput): RoomCopy {
  const steps = input.planSteps ?? 0
  const actions = input.actionsUsed ?? 0
  const failed = (input.checks ?? []).filter((check) => check.verdict === 'fail').length
  const checks = input.checks?.length ?? 0

  switch (key) {
    case 'planner':
      switch (input.phase) {
        case 'idle':
          return {
            en: 'Idle — waiting for a confirmed plan',
            th: 'ว่าง — รอแผนที่ยืนยันแล้ว',
          }
        case 'preparing':
          return {
            en: 'Writing the plan — nothing runs until it is shown to you',
            th: `กำลังเขียนแผน — ยังไม่มี${GAME_WORDS.run.th}ไหนเริ่มขึ้นจนกว่าคุณจะเห็นแผน`,
          }
        case 'prepared':
          return {
            en: `Proposed a plan of ${steps} step${steps === 1 ? '' : 's'} — waiting for your approval`,
            th: `เสนอแผนที่มี ${steps} ขั้นตอน — รอการอนุมัติของคุณ`,
          }
        case 'running':
          return {
            en: `Proposed the plan of ${steps} step${steps === 1 ? '' : 's'} that is running now`,
            th: `เสนอแผนที่มี ${steps} ขั้นตอนซึ่งกำลังรันอยู่ใน${GAME_WORDS.run.th}นี้`,
          }
        case 'done':
          return {
            en: `Proposed the plan of ${steps} step${steps === 1 ? '' : 's'} that ran`,
            th: `เสนอแผนที่มี ${steps} ขั้นตอนซึ่งรันไปแล้ว`,
          }
        case 'failed':
          return {
            en: `Refused: ${input.failureReason?.en ?? REFUSED_PLAN.en}`,
            th: `ปฏิเสธ: ${input.failureReason?.th ?? REFUSED_PLAN.th}`,
          }
      }
      break

    case 'explorer': {
      const agent = agentOf(input, 'explorer')
      if (agent !== undefined) return explorerWords(agent)
      switch (input.phase) {
        case 'idle':
        case 'preparing':
        case 'prepared':
          return {
            en: 'Idle — no approved plan to walk yet',
            th: 'ว่าง — ยังไม่มีแผนที่อนุมัติให้เดิน',
          }
        case 'running':
          return {
            en: 'Walking the plan against the demo store',
            th: 'กำลังเดินแผนทดสอบกับร้านตัวอย่าง',
          }
        case 'done':
          return {
            en: `Performed ${actions} action${actions === 1 ? '' : 's'} in the browser`,
            th: `ทำ ${actions} การกระทำในเบราว์เซอร์`,
          }
        case 'failed':
          return {
            en: `Did not run: ${input.failureReason?.en ?? REFUSED_RUN.en}`,
            th: `${GAME_WORDS.run.th}นี้ไม่ได้รัน: ${input.failureReason?.th ?? REFUSED_RUN.th}`,
          }
      }
      break
    }

    case 'chaos': {
      const agent = agentOf(input, 'chaos')
      if (agent !== undefined) return chaosWords(agent)
      // With a team, the Chaos Tester says what it is **waiting for** — and
      // that is the Explorer's evidence, not a count of suggestions.
      if (input.agents !== undefined) {
        const chaos = input.suggestions?.chaos ?? 0
        if (chaos > 0) {
          return {
            en: `Offered ${chaos} edge case${chaos === 1 ? '' : 's'} — waiting for your approval`,
            th: `เสนอกรณีขอบเขต ${chaos} รายการ — รอการอนุมัติของคุณ`,
          }
        }
        return {
          en: 'Waiting for the Explorer to finish, so there is something to push at',
          th: 'รอผู้สำรวจทำงานให้จบ เพื่อจะได้มีอะไรมาดัน',
        }
      }
      const chaos = input.suggestions?.chaos ?? 0
      const explorer = input.suggestions?.explorer ?? 0
      if (input.phase === 'failed') {
        return {
          en: `Did not run: ${input.failureReason?.en ?? REFUSED_RUN.en}`,
          th: `${GAME_WORDS.run.th}นี้ไม่ได้รัน: ${input.failureReason?.th ?? REFUSED_RUN.th}`,
        }
      }
      if (chaos === 0 && explorer === 0) {
        return {
          en: 'Idle — the Explorer and the Chaos Tester speak after a run',
          th: `ว่าง — ผู้สำรวจและผู้ทดสอบพลาดพลาดจะพูดหลังจากมี${GAME_WORDS.run.th}`,
        }
      }
      return {
        en: `Offered ${explorer} exploration${explorer === 1 ? '' : 's'} and ${chaos} edge case${
          chaos === 1 ? '' : 's'
        }`,
        th: `เสนอการสำรวจ ${explorer} รายการ และกรณีขอบเขต ${chaos} รายการ`,
      }
    }

    case 'verifier':
      switch (input.phase) {
        case 'idle':
        case 'preparing':
        case 'prepared':
          return {
            en: 'Idle — nothing to check yet',
            th: 'ว่าง — ยังไม่มีอะไรให้ตรวจ',
          }
        case 'running':
          return {
            en: 'Waiting for the run to finish',
            th: `รอให้${GAME_WORDS.run.th}จบ`,
          }
        case 'done': {
          // With **two** agents, the Verifier judged **both** agents' checks —
          // so the counts are the team's, and the card says whose finding it
          // was. With one agent there is nothing to tell apart, and the
          // single-run sentence is the exact one.
          const team = input.agents
          if (team !== undefined && team.length > 1) {
            const teamChecks = team.flatMap((member) => member.checks ?? [])
            const teamFailed = teamChecks.filter((check) => check.verdict === 'fail').length
            const found = team.find((member) => member.classification !== undefined)
            return {
              en: `Judged ${teamChecks.length} check${teamChecks.length === 1 ? '' : 's'} from ${
                team.length
              } agent${team.length === 1 ? '' : 's'} — ${teamFailed} failed${
                found === undefined
                  ? ''
                  : `, and the ${nameOf(found.role)} is a ${found.classification}`
              }`,
              th: `ตรวจ ${teamChecks.length} ข้อตรวจจาก ${team.length} เอเจนต์ — ล้มเหลว ${teamFailed} ข้อ${
                found === undefined ? '' : ` และ${nameThOf(found.role)}คือ ${found.classification}`
              }`,
            }
          }
          if (checks === 0) {
            return {
              en: 'The plan declared no checks, so there was nothing to judge',
              th: 'แผนไม่ได้ประกาศข้อตรวจเลย จึงไม่มีอะไรให้ตรวจสอบ',
            }
          }
          if (failed === 0) {
            return {
              en: `Judged ${checks} check${checks === 1 ? '' : 's'} — none of them failed`,
              th: `ตรวจ ${checks} ข้อตรวจ — ไม่มีข้อไหนล้มเหลว`,
            }
          }
          return {
            en: `Judged ${checks} check${checks === 1 ? '' : 's'} — ${failed} failed${
              input.classification === undefined ? '' : `, and the run is a ${input.classification}`
            }`,
            th: `ตรวจ ${checks} ข้อตรวจ — ล้มเหลว ${failed} ข้อ${
              input.classification === undefined ? '' : ` และ${GAME_WORDS.run.th}นี้คือ ${input.classification}`
            }`,
          }
        }
        case 'failed':
          return {
            en: `Did not run: ${input.failureReason?.en ?? REFUSED_RUN.en}`,
            th: `${GAME_WORDS.run.th}นี้ไม่ได้รัน: ${input.failureReason?.th ?? REFUSED_RUN.th}`,
          }
      }
      break
  }

  return { en: '', th: '' }
}

/** What the Explorer's card says, when it has a run of its own (M7). */
function explorerWords(agent: AgentFacts): RoomCopy {
  const actions = agent.actionsUsed ?? 0
  const runs = agent.runs ?? 1
  switch (agent.phase) {
    case 'idle':
    case 'preparing':
    case 'prepared':
      return {
        en: 'Idle — no approved plan to walk yet',
        th: 'ว่าง — ยังไม่มีแผนที่อนุมัติให้เดิน',
      }
    case 'running':
      return {
        en: 'Walking the plan against the demo store',
        th: 'กำลังเดินแผนทดสอบกับร้านตัวอย่าง',
      }
    case 'done':
      if (runs > 1) {
        return {
          en: `Performed ${actions} actions in the browser, across ${runs} runs`,
          th: `ทำ ${actions} การกระทำในเบราว์เซอร์ รวม ${runs} ${GAME_WORDS.run.th}`,
        }
      }
      return {
        en: `Performed ${actions} action${actions === 1 ? '' : 's'} in the browser`,
        th: `ทำ ${actions} การกระทำในเบราว์เซอร์`,
      }
    case 'failed':
      return {
        en: `Did not run: ${agent.failureReason?.en ?? REFUSED_RUN.en}`,
        th: `${GAME_WORDS.run.th}นี้ไม่ได้รัน: ${agent.failureReason?.th ?? REFUSED_RUN.th}`,
      }
  }
}

/**
 * What the Chaos Tester's card says, when it has a run of its own (M7).
 *
 * It is not the Explorer's sentence: the Chaos Tester did not walk the
 * journey, it **pushed at what the Explorer found**, and a card that said
 * "walking the plan" for both agents would describe a team that did the same
 * work twice.
 */
function chaosWords(agent: AgentFacts): RoomCopy {
  const actions = agent.actionsUsed ?? 0
  const runs = agent.runs ?? 1
  switch (agent.phase) {
    case 'idle':
      return {
        en: 'Idle — waiting for the Explorer to finish, so there is something to push at',
        th: 'ว่าง — รอผู้สำรวจทำงานให้จบ เพื่อจะได้มีอะไรมาดัน',
      }
    case 'preparing':
      return {
        en: 'Writing its own plan — nothing runs until it is shown to you',
        th: `กำลังเขียนแผนของตัวเอง — ยังไม่มี${GAME_WORDS.run.th}ไหนเริ่มขึ้นจนกว่าคุณจะเห็นแผน`,
      }
    case 'prepared':
      return {
        en: 'Proposed a plan of its own — waiting for your approval',
        th: 'เสนอแผนของตัวเอง — รอการอนุมัติของคุณ',
      }
    case 'running':
      return {
        en: 'Pushing at the seams the Explorer found',
        th: 'กำลังดันตรงรอยต่อที่ผู้สำรวจพบ',
      }
    case 'done':
      if (runs > 1) {
        return {
          en: `Tried ${actions} actions against the seams the Explorer found, across ${runs} runs`,
          th: `ลอง ${actions} การกระทำกับรอยต่อที่ผู้สำรวจพบ รวม ${runs} ${GAME_WORDS.run.th}`,
        }
      }
      return {
        en: `Tried ${actions} action${actions === 1 ? '' : 's'} against the seams the Explorer found`,
        th: `ลอง ${actions} การกระทำกับรอยต่อที่ผู้สำรวจพบ`,
      }
    case 'failed':
      return {
        en: `Did not run: ${agent.failureReason?.en ?? REFUSED_RUN.en}`,
        th: `${GAME_WORDS.run.th}นี้ไม่ได้รัน: ${agent.failureReason?.th ?? REFUSED_RUN.th}`,
      }
  }
}

/** An agent's name, as the panel writes it. */
function nameOf(role: AgentRole): string {
  const card = SQUAD_ROLES.find((member) => member.key === role)
  return card?.role ?? role
}

/** An agent's name, in Thai — the same name, in the room's other language. */
function nameThOf(role: AgentRole): string {
  const card = SQUAD_ROLES.find((member) => member.key === role)
  return card?.roleTh ?? role
}

/** The agents, in the order the panel shows them. */
export const SQUAD_AGENT_ORDER: readonly AgentRole[] = AGENT_ROLES
