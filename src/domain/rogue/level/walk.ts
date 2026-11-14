import { findReadStep, type PlanStep } from '@/domain/plans/plan'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * The **vocabulary of a walk** — what a level's plan is made of (M9-T11).
 *
 * ## What a walk is
 *
 * A level is **data** (D-072 §3), and a boss is a **family** of faults with a
 * **judge** — the check kind that can tell whether the fault is there. So a
 * level's plan has to do two things: walk the pages the boss needs, and ask
 * the question the catalogue named.
 *
 * A **walk** is the first of those: the steps, in the order a player would take
 * them, and the check the walk expects to find. It is written per **family**,
 * because a family is a fault and a fault is a story — the shop forgot the
 * postage in the total, the shop sold more than it had, the shop let a second
 * sign-up overwrite an account. Each story has its own walk, and each walk
 * reads the shop's own pages the way a person would.
 *
 * ## Why the check is written before the step
 *
 * A check names **what it reads** — the selector — and the step is looked up
 * from that. A check that named a step by number would point at the wrong line
 * the moment a step was added above it, and a check pointing at the wrong line
 * fails for a reason that has nothing to do with the product.
 *
 * So a walk's check is a **draft**: it says which selector it means, and
 * `resolveCheck` turns that into a check with a step number — or **refuses**,
 * because a walk that does not read what its check names is a walk whose check
 * could never be judged. A check that could never be judged is a check that
 * cannot fail, and rule 9 says a check that cannot fail is not a check.
 *
 * That refusal is this task's acceptance criterion, and it lives in **one**
 * place so it can be proved to fail: the table of walks is a **parameter**,
 * so a test can hand in a walk that reads something else and watch the refusal
 * fire.
 *
 * ## What this module does not do
 *
 * It does not know what a shop is, and it does not decide which level a run
 * walks. The shop's own walks are in `shop-walks.ts`; the entry point is
 * `plan.ts`.
 */

/**
 * The account a walk signs up with.
 *
 * **Supplied by the caller** — the door — and never derived from the world's
 * name: the world's name is a capability (D-079), and a capability is not an
 * email address. The address is also fresh, because the shop's accounts live
 * in the world and a world that already had an account would make a walk
 * about a second sign-up mean something else.
 */
export type LevelAccount = {
  /** The address the walk signs up with. */
  readonly email: string
  /** The password the walk signs up with. */
  readonly password: string
}

/**
 * One thing the level's app serves — a product, a card, a booking.
 *
 * The shape is **structural**, so this module never has to know what a product
 * is: the app knows, and the app hands over the numbers a walk needs — the id
 * (which control to press), the name (which text to look for), **the amount**
 * (the number a check compares — a price, a quantity of story points) and
 * **the stock** (how many of it there are).
 *
 * **And the app's own state of it** (`state` ✅) — a task's column ✅ — for
 * the app whose things have one ✅ and for no other ✅.
 */
export type LevelItem = {
  /** The id the app finds the thing by. */
  readonly id: string
  /** The name the app prints. */
  readonly name: string
  /** The number a walk compares — a price, a quantity of story points. */
  readonly amount: number
  /** How many of it there are — the shop's stock. */
  readonly stock: number
  /** The app's own state of it — a task's column. */
  readonly state?: string
}

/** One promotion the app honours. */
export type LevelPromo = {
  /** What the code takes off: a share of the goods, or a flat amount. */
  readonly kind: 'percent' | 'flat'
  /** The size of the discount. */
  readonly value: number
}

/**
 * The numbers the app's quotes are computed from.
 *
 * The same shape as the shop's own rules, and the same shape as the booking
 * desk's and the helpdesk's — because the walk needs "the postage", "the
 * threshold", "the tax rate" and "the promotions", and every app has its own
 * of those.
 */
export type LevelRules = {
  /** What the postage costs. */
  readonly shippingFlat: number
  /** The goods total above which the postage is free. */
  readonly freeShippingThreshold: number
  /** The rate of tax: a share of the goods, below one. */
  readonly vatRate: number
  /** The promotion codes, by the code itself. */
  readonly promoCodes: Readonly<Record<string, LevelPromo>>
}

/** What a walk is given. */
export type LevelWalkContext = {
  /** Where the app is. */
  readonly origin: string
  /** The account the walk creates and signs in with. */
  readonly account: LevelAccount
  /** The level's own content — what the app sells. */
  readonly items: readonly LevelItem[]
  /** The numbers the app's quotes are computed from. */
  readonly rules: LevelRules
  /**
   * Which **scenario** of the family the level is playing.
   *
   * A family has several scenarios and they do not walk the same pages: the
   * pricing family plays "one item", "one heavy item" and "one item with a
   * promotion", and only the third may touch the promotion box — the other two
   * may not, because their level's route does not reach it and the run's
   * allowlist would refuse the step.
   *
   * So the walk is told which scenario it is. The scenario is the **level's
   * own boss** (D-072 §3): it comes out of the level, and the caller does not
   * get to choose it.
   */
  readonly variant: string
}

/**
 * A read, named by what it reads.
 *
 * `occurrence` says **which** read of that selector is meant, for a walk that
 * reads the same thing twice — the basket's total before an order and after
 * it. Counting from the start is the only way to say that without pinning a
 * number a later step would move.
 */
export type LevelReadRef = {
  /** The selector the step reads. */
  readonly selector: string
  /** Which read of that selector. The first, unless it says otherwise. */
  readonly occurrence?: number
}

/**
 * The check a walk expects, before the step it is about is known.
 *
 * Only the kinds the **catalogue's judges** use are here: the five kinds the
 * shop's families name — `amounts_match`, `amount_is`, `text_lacks`,
 * `text_contains` and `element_present`. A walk cannot invent a kind of its
 * own, and it cannot judge a boss with a check the catalogue did not name.
 */
export type LevelCheckDraft =
  | {
      readonly kind: 'amounts_match'
      /** The lines, in the order the page prints them. */
      readonly terms: readonly (LevelReadRef & { readonly sign: 1 | -1 })[]
      /** The step that printed the total. */
      readonly total: LevelReadRef
      /** How much two amounts may differ and still be "the same". */
      readonly tolerance: number
    }
  | {
      readonly kind: 'amount_is'
      readonly read: LevelReadRef
      readonly amount: number
      readonly tolerance: number
    }
  | {
      readonly kind: 'text_lacks'
      readonly read: LevelReadRef
      readonly text: string
    }
  | {
      readonly kind: 'text_contains'
      readonly read: LevelReadRef
      readonly text: string
    }
  | {
      readonly kind: 'element_present'
      readonly read: LevelReadRef
    }

/** A walk: the steps, and the check the walk expects to find. */
export type LevelWalk = {
  /** The steps, in order. */
  readonly steps: readonly PlanStep[]
  /** The check, before the step it is about is known. */
  readonly check: LevelCheckDraft
}

/** What a walk answered. */
export type LevelWalkResult =
  | { readonly ok: true; readonly walk: LevelWalk }
  | { readonly ok: false; readonly reason: string }

/**
 * A walk of one family.
 *
 * **The context is the app's own** ✅ — the shop's walks read the shop's
 * context ✅ and the board's walks read the board's ✅ — so the type is
 * **generic** ✅, and the table below is the table of the app that owns it ✅.
 */
export type LevelWalkBuilder<TContext = LevelWalkContext> = (context: TContext) => LevelWalkResult

/**
 * The walks, by the **family** they judge.
 *
 * Keyed by the family's own id — the demo registry's id for the same fault —
 * because the family is what the level's boss names.
 */
export type LevelWalkTable<TContext = LevelWalkContext> = Readonly<
  Record<string, LevelWalkBuilder<TContext>>
>

/** What `resolveCheck` decided. */
export type LevelCheckResolution =
  | { readonly ok: true; readonly check: PlanCheck }
  | { readonly ok: false; readonly reason: string }

/**
 * Turn a walk's draft into a check — or say why it cannot be one.
 *
 * The draft names **what it reads**, and the step is found by that. A walk
 * that does not read what its check names is **refused**, not patched: the
 * check would be about a step that is not there, the verifier could never
 * judge it, and the run would end `inconclusive` over a plan nobody can fix
 * by running it again.
 *
 * This is the **one** place a check is bound to a step, and it is where the
 * task's acceptance criterion lives: *"a plan for a level is refused when a
 * check could never be answered by its own step"*.
 */
export function resolveCheck(
  draft: LevelCheckDraft,
  steps: readonly PlanStep[],
): LevelCheckResolution {
  const stepOf = (ref: LevelReadRef): number | undefined =>
    findReadStep(steps, ref.selector, ref.occurrence ?? 0)

  switch (draft.kind) {
    case 'amounts_match': {
      const terms: { step: number; sign: 1 | -1 }[] = []
      for (const term of draft.terms) {
        const index = stepOf(term)
        if (index === undefined) {
          return { ok: false, reason: `the walk has no step that reads ${quote(term.selector)}` }
        }
        terms.push({ step: index, sign: term.sign })
      }

      const total = stepOf(draft.total)
      if (total === undefined) {
        return {
          ok: false,
          reason: `the walk has no step that reads ${quote(draft.total.selector)}`,
        }
      }

      return {
        ok: true,
        check: { kind: 'amounts_match', terms, total, tolerance: draft.tolerance },
      }
    }

    case 'amount_is': {
      const index = stepOf(draft.read)
      if (index === undefined) {
        return { ok: false, reason: `the walk has no step that reads ${quote(draft.read.selector)}` }
      }
      return {
        ok: true,
        check: { kind: 'amount_is', step: index, amount: draft.amount, tolerance: draft.tolerance },
      }
    }

    case 'text_lacks': {
      const index = stepOf(draft.read)
      if (index === undefined) {
        return { ok: false, reason: `the walk has no step that reads ${quote(draft.read.selector)}` }
      }
      return { ok: true, check: { kind: 'text_lacks', step: index, text: draft.text } }
    }

    case 'text_contains': {
      const index = stepOf(draft.read)
      if (index === undefined) {
        return { ok: false, reason: `the walk has no step that reads ${quote(draft.read.selector)}` }
      }
      return { ok: true, check: { kind: 'text_contains', step: index, text: draft.text } }
    }

    case 'element_present': {
      const index = stepOf(draft.read)
      if (index === undefined) {
        return { ok: false, reason: `the walk has no step that reads ${quote(draft.read.selector)}` }
      }
      return { ok: true, check: { kind: 'element_present', step: index } }
    }
  }
}

// --- the steps a walk is made of -------------------------------------------

/**
 * Go to a page.
 *
 * A navigation is a GET, so it reads. What it changes is the page, not the
 * target.
 */
export function goTo(url: string): PlanStep {
  return { action: { type: 'navigate', url }, risk: 'read' }
}

/**
 * Press a control.
 *
 * A click is the only action that may change the target's state by itself —
 * it can submit a form, sign in, add to a basket, sign out — so it is a
 * **write** whatever the plan says, and it says **why** it is there. A step
 * that changes the target without a reason is refused by the gate (D-035).
 */
export function press(selector: string, why: string): PlanStep {
  return { action: { type: 'click', selector }, risk: 'write', why }
}

/**
 * Type into a field.
 *
 * A fill changes the **page**, not the target: what lands on the server is a
 * click's doing, and that click is named. The text itself is never written
 * down anywhere else (D-036).
 */
export function typeIn(selector: string, text: string): PlanStep {
  return { action: { type: 'fill', selector, text }, risk: 'read' }
}

/** Read the text of an element. */
export function readOf(selector: string): PlanStep {
  return { action: { type: 'read_text', selector }, risk: 'read' }
}

/** A selector, quoted. */
function quote(value: string): string {
  return `"${value}"`
}
