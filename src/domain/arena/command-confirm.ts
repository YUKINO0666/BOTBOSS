import type { CommandWorkflow, PlayerCommand } from '@/domain/arena/commands'
import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The command area asks **before it spends** (M10-T3 — GAME.md §8 ข้อ 0.3).
 *
 * ## What was wrong
 *
 * The hunt's command area has six commands, and one of them **spends the
 * pool**: *"Investigate this element"* buys a probe from the market. Pressing
 * it started the buy **straight away** — the player never saw what they were
 * about to get, and the pool was already smaller by the time they understood
 * what they had pressed.
 *
 * A button that spends something is a button a person should be able to
 * **change their mind about**. So a command that spends asks first.
 *
 * ## What this is, and what it is **not**
 *
 * This is a confirmation of **the command** — *you are about to buy this* —
 * and it is **not** a confirmation of the **plan**. The plan still goes
 * through the gate that has always been there: a person sees the plan and
 * approves it before anything runs (D-035). Two different steps, two
 * different things confirmed, and the second one is not weakened by the first
 * (GAME.md §8 ข้อ 0.3, "ห้ามพัง").
 *
 * ## Why the rule lives here and not in the component
 *
 * *Which* commands ask is a question with an answer, and a rule that lives in
 * a JSX file is a rule nobody can prove (rule 9). So the rule is a **table**
 * here — the workflows that spend — and the component asks this module and
 * obeys it.
 *
 * ## Fail-closed
 *
 * A command that spends gets its confirmation **whether or not the caller
 * could say what it costs**. A panel that said *"you are about to buy a
 * probe"* and no price is still a panel the player can refuse; a panel that
 * **did not appear** because the price was missing would be a buy that
 * happened behind the player's back. So missing facts make the panel
 * **shorter**, never absent.
 */

/**
 * The workflows that change the target's state, and therefore ask first.
 *
 * **Only the buy.** The others do not spend the pool:
 *
 * - `prepare-plan` asks the planner for a plan — nothing runs, and the plan
 *   still has to be approved (D-035);
 * - `ask-suggestions`, `inspect-previous` and `open-report` only read;
 * - `verify-suspected` re-proves a finding the player already has, and the
 *   card it acts on names its own cost (the hunt's own rules, D-052).
 *
 * A workflow that is **not** in this list never asks, so a new workflow is
 * quiet until someone writes it down here — and a workflow that spends and
 * is missing from this table would spend without asking, which is the one
 * thing the table exists to prevent.
 */
export const CONFIRMED_WORKFLOWS: readonly CommandWorkflow[] = ['buy-probe']

/**
 * What the player is about to buy.
 *
 * **The facts the caller holds**, not the ones this module computes: the
 * probe's own name comes from the market, and the price comes from the
 * market's own row.
 */
export type BuyFacts = {
  /** The probe's own name, in both languages. */
  title: { en: string; th: string }
  /** What the probe costs, in actions out of the pool. */
  cost: number
  /** How many actions the pool has left. */
  remaining: number
}

/** The confirmation, as the panel shows it. */
export type CommandConfirmation = {
  /** The panel's own heading, in both languages. */
  heading: { en: string; th: string }
  /** What is about to happen, in both languages. */
  what: { en: string; th: string }
  /**
   * What it costs, in both languages.
   *
   * **Absent when the caller could not say** — and the panel still appears.
   */
  cost?: { en: string; th: string }
  /** The button that goes ahead, in both languages. */
  accept: { en: string; th: string }
  /** The button that does not, in both languages. */
  cancel: { en: string; th: string }
}

/**
 * Does this command ask first?
 *
 * **Two rules, both here.** A command that cannot be used asks nothing —
 * there is nothing to confirm — and a command whose workflow spends asks.
 */
export function needsConfirmation(command: PlayerCommand): boolean {
  if (!command.available) return false
  return CONFIRMED_WORKFLOWS.includes(command.workflow)
}

/**
 * The confirmation for a command, when it needs one.
 *
 * **Absent for every command that does not need one** — including a command
 * that cannot be used, and including every command but the buy.
 */
export function buildCommandConfirmation(
  command: PlayerCommand,
  buy?: BuyFacts,
): CommandConfirmation | undefined {
  if (!needsConfirmation(command)) return undefined

  const heading = { en: 'Confirm the command', th: 'ยืนยันคำสั่ง' }
  const accept = { en: 'Buy it', th: 'ซื้อเลย' }
  const cancel = { en: 'Not yet', th: 'ยังไม่' }

  // **The buy's own name, when the caller has it.** A panel that names the
  // probe is a panel the player can read; one that says only *"a probe"* is
  // a panel that asks about something abstract.
  const what =
    buy === undefined
      ? {
          en: `You are about to buy a ${GAME_WORDS.probe.en} from the market.`,
          th: `คุณกำลังจะซื้อ${GAME_WORDS.probe.th}จากตลาด`,
        }
      : {
          en: `You are about to buy: ${buy.title.en}`,
          th: `คุณกำลังจะซื้อ: ${buy.title.th}`,
        }

  // **The price, when the caller has it.** The panel without a price is
  // shorter, never gone.
  const cost =
    buy === undefined
      ? undefined
      : {
          en: `It costs ${buy.cost} action${buy.cost === 1 ? '' : 's'}, and ${buy.remaining} will be left in the pool.`,
          th: `ใช้ ${buy.cost} การกระทำ และเหลือ ${buy.remaining} การกระทำในกอง`,
        }

  return { heading, what, cost, accept, cancel }
}
