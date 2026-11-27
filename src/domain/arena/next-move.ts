import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { roomCopy } from '@/domain/arena/room-copy'
import type { CampaignCardView, CampaignView } from '@/domain/campaign/campaign-view'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'

/**
 * The "Next move" card — the one place on a screen that says what to do now
 * (M10-T4 — GAME.md §8 item A).
 *
 * ## Why this module exists
 *
 * The hunt was **a grid of panels, none of them more important than the rest**
 * (GAME.md §7.1): the market, the cards, the evidence, the squad, the shields,
 * the clues, the waves and the board all sat in boxes of the same size, so a
 * new player had no way to tell what came first. The card is the answer: **one
 * card at the top of the screen that names the one thing to do now.**
 *
 * ## The card is a function of the state, never a sentence in the page
 *
 * The words live here, in a table **looked up by the state**, and the page
 * renders what this module returns. A sentence written in a JSX file cannot be
 * proved — a unit test can fail when this wording changes or disappears, and a
 * sentence that cannot fail is not a check (rule 9). So the judgement is here,
 * it is pure, and it is testable without a browser.
 *
 * The numbers in a sentence are **data**, not prose: they are filled in from
 * the state (the pool's remainder, the card's place in the list), exactly as
 * the hunt's own report fills a number into its sentence about the pool
 * (`src/domain/campaign/campaign-report.ts`).
 *
 * ## Exactly one thing, and the player keeps every other choice
 *
 * GAME.md §8 item A's own ban: *"the card must not be a place where the game
 * decides for the player — there is always a 'see the others' button · it must
 * not skip the plan's approval (D-035) · it must not hide the other
 * commands."*
 *
 * So the card carries **one** action and **one** way back to everything else:
 *
 * - The action **names** the thing and **takes the player to it**. It never
 *   performs it — in particular it never approves a plan (D-035) and never
 *   buys a probe. The card points; the player presses.
 * - The "see the other options" affordance is **always there**, on every
 *   state, and it leads to the command area — which is where the other
 *   commands live.
 *
 * ## What this module may not reach
 *
 * **The answer key stays on the server.** A card is rendered in the browser,
 * so this module imports **types only** from the hunt's own modules
 * (`@/domain/campaign/campaign-view` is imported with `import type`, so it is
 * erased at compile time). It does **not** import the mission catalogue: the
 * catalogue carries `defectIds` (D-023 rule 3), and a client-reachable import
 * of it would put the answer key in the browser. Every number here therefore
 * comes from the state the screen already holds, or from a constant that
 * carries no answer (the run's own budget).
 */

/** A statement in two languages. */
export type NextMovePhrase = {
  /** The English. */
  readonly en: string
  /** The Thai — the same statement in the other language of the room. */
  readonly th: string
}

/**
 * The states the card can be in.
 *
 * **One state, one sentence.** The table below has an entry for every one of
 * them, and the test holds it to that — a state with no sentence would be a
 * card that says nothing, and a sentence shared by two states would be a card
 * that says the same thing in two different situations.
 */
export type NextMoveState =
  /** There is no hunt yet. */
  | 'no-hunt'
  /** A run is happening right now. */
  | 'running'
  /** A plan is on the table, waiting for a person (D-035). */
  | 'approve-plan'
  /** A card waits to be proved again. */
  | 'prove-card'
  /** Every shield is broken. */
  | 'hunt-won'
  /** The last wave broke its raid's shield — the hunt is on the next raid. */
  | 'raid-ready'
  /** The market is open and the player must choose a probe. */
  | 'choose-probe'
  /** Nothing has been prepared on the mission door. */
  | 'prepare-run'
  /** The squad is drawing up the plan. */
  | 'preparing'
  /** The run is over and what it found is known. */
  | 'read-the-run'
  /** Something was refused, and it is said in words. */
  | 'refused'

/**
 * The one thing to do now.
 *
 * **Either it names a place on the screen (`region`) or it names a page
 * (`href`)** — and never both, so the card can never point at two things at
 * once.
 */
export type NextMoveAction =
  /** Open the hunt — the hunt's own "Open the hunt" button. */
  | { readonly kind: 'open-hunt'; readonly region: string }
  /** Choose a probe in the market. */
  | { readonly kind: 'choose-probe'; readonly region: string }
  /** Read the plan on the table and approve it. */
  | { readonly kind: 'approve-plan'; readonly region: string }
  /** Prove a card again. */
  | { readonly kind: 'prove-card'; readonly region: string }
  /** Watch the run that is going. */
  | { readonly kind: 'watch'; readonly region: string }
  /** Prepare the run. */
  | { readonly kind: 'prepare-run'; readonly region: string }
  /** Go to the next raid's door. */
  | { readonly kind: 'next-raid'; readonly href: string }
  /** Read the hunt's report. */
  | { readonly kind: 'read-the-report'; readonly href: string }
  /** Read the report of the run that just finished. */
  | { readonly kind: 'read-the-run'; readonly href: string }

/** The card, as the screen draws it. */
export type NextMove = {
  /** Which state the screen is in. */
  readonly state: NextMoveState
  /** The one thing to do now. */
  readonly action: NextMoveAction
  /** The card's sentence — looked up by the state, with the numbers in it. */
  readonly phrase: NextMovePhrase
  /** The label of the one button. */
  readonly actionLabel: NextMovePhrase
  /** The label of the "see the other options" button. */
  readonly otherLabel: NextMovePhrase
}

/**
 * The card's sentences, looked up by the state.
 *
 * **Every state has exactly one.** The wording is here and not in the page,
 * because a sentence in a JSX file cannot be proved (rule 9).
 */
export const NEXT_MOVE_PHRASES: Readonly<Record<NextMoveState, NextMovePhrase>> = {
  'no-hunt': {
    en: 'Open the hunt — the market opens with the first raid.',
    th: `เปิด${GAME_WORDS.hunt.th} — ตลาดจะเปิดพร้อม${GAME_WORDS.raid.th}แรก`,
  },
  running: {
    en: 'The run is going — {progress}.',
    th: 'รอบกำลังเกิดขึ้น — {progress}',
  },
  'approve-plan': {
    en: 'A plan is on the table — read it and approve it before anything runs.',
    th: 'มีแผนอยู่บนโต๊ะ — อ่านและอนุมัติก่อนที่จะมีอะไรรัน',
  },
  'prove-card': {
    en: 'Card {n} waits to be proved again.',
    th: 'การ์ดใบที่ {n} รอการพิสูจน์ซ้ำ',
  },
  'hunt-won': {
    en: 'Every shield is broken — read the hunt’s report.',
    th: `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว — อ่านรายงาน${GAME_WORDS.hunt.th}`,
  },
  'raid-ready': {
    en: 'This raid is done — go to the next raid.',
    th: `${GAME_WORDS.raid.th}นี้เสร็จแล้ว — ไปที่${GAME_WORDS.raid.th}ถัดไป`,
  },
  'choose-probe': {
    en: `Choose one of the ${GAME_WORDS.probe.en}s in the market — {actions} actions left.`,
    th: `เลือก${GAME_WORDS.probe.th} 1 อันจากตลาด — เหลือ {actions} การกระทำ`,
  },
  'prepare-run': {
    en: 'Prepare the run — the squad has up to {actions} actions.',
    th: 'เตรียมแผนก่อนรัน — ทีมมีได้ไม่เกิน {actions} การกระทำ',
  },
  preparing: {
    en: 'The squad is drawing up the plan — nothing runs until you approve it.',
    th: 'ทีมกำลังวางแผน — ยังไม่มีอะไรรันจนกว่าคุณจะอนุมัติ',
  },
  'read-the-run': {
    en: 'The run is over — read what it found.',
    th: 'รอบการทำงานจบแล้ว — อ่านว่าพบอะไร',
  },
  refused: {
    en: 'The run did not happen — read why.',
    th: 'รอบการทำงานไม่ได้เกิดขึ้น — อ่านเหตุผล',
  },
}

/**
 * What the running card says about where it is.
 *
 * **Two forms, both looked up**: the step it is on when the run has published
 * one, and what it says before it has. The card never invents a step it does
 * not have (a gauge drawn from a number nobody published would be a guess).
 */
export const NEXT_MOVE_PROGRESS: Readonly<
  Record<'known' | 'unknown', NextMovePhrase>
> = {
  known: {
    en: 'step {step} of {steps}',
    th: 'ขั้นที่ {step} จาก {steps}',
  },
  unknown: {
    en: 'the browser is working',
    th: 'เบราว์เซอร์กำลังทำงาน',
  },
}

/**
 * The label of the one button, looked up by what the button does.
 *
 * The card **names** the thing; it never performs it. So every label here is
 * the name of a thing the player can go and do.
 */
export const NEXT_MOVE_ACTION_LABELS: Readonly<
  Record<NextMoveAction['kind'], NextMovePhrase>
> = {
  'open-hunt': { en: 'Open the hunt', th: `เปิด${GAME_WORDS.hunt.th}` },
  'choose-probe': { en: `Choose a ${GAME_WORDS.probe.en}`, th: `เลือก${GAME_WORDS.probe.th}` },
  'approve-plan': { en: 'Read the plan and approve it', th: 'อ่านแผนแล้วอนุมัติ' },
  'prove-card': { en: 'Prove it again', th: 'พิสูจน์อีกครั้ง' },
  watch: { en: 'Watch the run', th: 'ดูรอบ' },
  'prepare-run': roomCopy('prepareTheRun'),
  'next-raid': { en: 'Go to the next raid', th: `ไปที่${GAME_WORDS.raid.th}ถัดไป` },
  'read-the-report': { en: 'Read the hunt’s report', th: `อ่านรายงาน${GAME_WORDS.hunt.th}` },
  'read-the-run': { en: 'Read the report for this run', th: 'อ่านรายงานของรอบนี้' },
}

/**
 * The label of the way back to everything else.
 *
 * **Always there, on every state** — GAME.md §8 item A's own ban: the card
 * must never hide the other commands, and the only way to guarantee that is
 * to carry the way back on the card itself.
 */
export const NEXT_MOVE_OTHER_LABEL: NextMovePhrase = {
  en: 'See the other options',
  th: 'ดูตัวเลือกอื่น',
}

/** The hunt, as the screen shows it, and what is happening on it. */
export type HuntNextMoveInput = {
  /**
   * The hunt — **absent when there is no hunt yet**.
   *
   * It is the same view the page renders, so the card and the panels below it
   * cannot disagree about the pool, the cards or the shields.
   */
  readonly view?: CampaignView
  /** Is a wave running right now? */
  readonly running: boolean
  /** Is a plan on the table, waiting for a person? */
  readonly prepared: boolean
  /**
   * Which step the run is on, and how many it has.
   *
   * Absent until the run publishes one — and the card then says it does not
   * know, rather than inventing a step.
   */
  readonly step?: { readonly current: number; readonly total: number }
}

/** The mission door, as the screen shows it. */
export type MissionNextMoveInput = {
  /** Where the run is. */
  readonly phase: 'idle' | 'preparing' | 'prepared' | 'running' | 'done' | 'failed'
  /** Which step the run is on, and how many it has. */
  readonly step?: { readonly current: number; readonly total: number }
  /** The run's report, when the run is over. */
  readonly reportHref?: string
  /** The next raid's door, when this raid is not the last one. */
  readonly nextRaidHref?: string
}

/**
 * The hunt's next move.
 *
 * **The order is the design.** The states are asked in the order a player
 * meets them:
 *
 * 1. **There is no hunt** — nothing else can be asked.
 * 2. **A run is going** — nothing may be started while it runs.
 * 3. **A plan is on the table** — the gate is waiting on the person (D-035).
 * 4. **A card waits to be proved** — that is what turns a suspicion into a
 *    finding, so it comes before the next probe.
 * 5. **Every shield is broken** — the hunt is over.
 * 6. **The last wave broke its raid's shield** — the hunt has moved on.
 * 7. **Otherwise the market is open** — choose a probe.
 */
export function nextMoveForHunt(input: HuntNextMoveInput): NextMove {
  const view = input.view

  if (view === undefined) {
    return build('no-hunt', {
      kind: 'open-hunt',
      region: 'campaign-start',
    })
  }

  if (input.running) {
    return build('running', { kind: 'watch', region: 'campaign-evidence' }, input.step)
  }

  if (input.prepared) {
    return build('approve-plan', {
      kind: 'approve-plan',
      region: 'campaign-prepared',
    })
  }

  const waiting = view.cards.filter(waitsToBeProved)
  const first = waiting[0]
  if (first !== undefined) {
    return build(
      'prove-card',
      { kind: 'prove-card', region: cardRegion(first) },
      { n: waiting.indexOf(first) + 1 },
    )
  }

  if (view.complete) {
    return build('hunt-won', {
      kind: 'read-the-report',
      href: `/campaigns/${view.id}`,
    })
  }

  if (raidJustFinished(view)) {
    return build('raid-ready', { kind: 'choose-probe', region: 'campaign-market' })
  }

  return build(
    'choose-probe',
    { kind: 'choose-probe', region: 'campaign-market' },
    { actions: view.budget.remaining },
  )
}

/**
 * The mission door's next move.
 *
 * The door is a **different screen with the same card**: the plan is asked
 * for, the plan is approved, the run happens, and then the run is read. The
 * states are the same ones the hunt has, minus the ones that only the hunt
 * has (a card, a market, a shield).
 */
export function nextMoveForMission(input: MissionNextMoveInput): NextMove {
  if (input.phase === 'preparing') {
    return build('preparing', { kind: 'watch', region: 'run-status' })
  }

  if (input.phase === 'prepared') {
    return build('approve-plan', { kind: 'approve-plan', region: 'run-plan' })
  }

  if (input.phase === 'running') {
    return build('running', { kind: 'watch', region: 'run-status' }, input.step)
  }

  if (input.phase === 'done') {
    return input.reportHref === undefined
      ? build('read-the-run', { kind: 'watch', region: 'run-done' })
      : build('read-the-run', { kind: 'read-the-run', href: input.reportHref })
  }

  if (input.phase === 'failed') {
    return build('refused', { kind: 'watch', region: 'run-error' })
  }

  if (input.nextRaidHref === undefined) {
    return build('prepare-run', { kind: 'prepare-run', region: 'run-prepare' }, {
      actions: DEFAULT_RUN_BUDGET.maxActions,
    })
  }

  return build('prepare-run', { kind: 'prepare-run', region: 'run-prepare' }, {
    actions: DEFAULT_RUN_BUDGET.maxActions,
  })
}

/**
 * Does this card still wait to be proved?
 *
 * **A card that has been proved already does not wait.** The proof is the
 * run that proved it again, and a card that has one has been through the
 * shop twice — so naming it as *waiting* would be naming a thing that is
 * already done.
 */
function waitsToBeProved(card: CampaignCardView): boolean {
  return card.canProveAgain && card.proofRunId === undefined
}

/**
 * Did the last wave break its raid's shield?
 *
 * **A quick look enters no raid** (D-125), so a wave that was a look is not
 * a raid's wave and breaks nothing. A wave with no finding breaks nothing
 * either — a shield breaks on a **reportable** finding and nothing else.
 */
function raidJustFinished(view: CampaignView): boolean {
  const last = view.waves[view.waves.length - 1]
  if (last === undefined) return false
  if (last.raidId === undefined) return false
  if (last.findings === 0) return false
  // The hunt's current raid is the first raid whose shield still stands, so a
  // wave in another raid is a wave that broke one.
  return last.raidId !== view.currentRaid
}

/** Where a card lives on the screen. */
function cardRegion(card: CampaignCardView): string {
  return `card-${card.runId}-${card.checkIndex}`
}

/**
 * The card, from a state and an action.
 *
 * **The words are looked up, and the numbers are filled in** — the sentence
 * comes from the table and the number comes from the state, so no prose is
 * written here.
 */
function build(
  state: NextMoveState,
  action: NextMoveAction,
  values: Readonly<Record<string, string | number>> = {},
): NextMove {
  const phrase = NEXT_MOVE_PHRASES[state]
  const progress = values.progress

  const en =
    state === 'running' && progress === undefined
      ? fill(phrase.en, { progress: NEXT_MOVE_PROGRESS.unknown.en })
      : fill(phrase.en, values)
  const th =
    state === 'running' && progress === undefined
      ? fill(phrase.th, { progress: NEXT_MOVE_PROGRESS.unknown.th })
      : fill(phrase.th, values)

  return {
    state,
    action,
    phrase: { en, th },
    actionLabel: NEXT_MOVE_ACTION_LABELS[action.kind],
    otherLabel: NEXT_MOVE_OTHER_LABEL,
  }
}

/**
 * Fill a sentence's slots.
 *
 * **A slot with no value is a bug, and it is loud.** The function throws
 * rather than leaving `{actions}` on the screen: a card that shows a
 * placeholder is worse than a card that does not appear, and the throw is
 * caught by the tests that hold every state's sentence whole.
 */
function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (_whole, key: string) => {
    const value = values[key]
    if (value === undefined) {
      throw new Error(`the next move's sentence needs "${key}" and the state did not give it`)
    }
    return String(value)
  })
}
