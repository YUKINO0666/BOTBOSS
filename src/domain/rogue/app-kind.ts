import { z } from 'zod'

/**
 * The **shape of an app kind** — what a project under test brings (D-085).
 *
 * ## Why this module holds no data
 *
 * An app kind is a **parameter** of a level: the shop, a task board, a booking
 * system, a helpdesk, a program with a command line. The catalogue of kinds
 * lives in `app-kinds.ts` and each kind's own data lives in `apps/<kind>.ts`.
 * This module holds only the **shape** they all answer to, so:
 *
 * - the catalogue can hold **several** kinds at once (a catalogue that could
 *   only hold one kind would be a catalogue in name only);
 * - the kind's own module does not have to import the catalogue, and so the
 *   two cannot make a circle.
 *
 * ## What a kind brings
 *
 * - **surfaces** — the kinds of page it has. The level's route is a walk over
 *   these, and the run's allowlist is built from them (M9-T5).
 * - **reach** — what each kind of page may reach: the paths, and the prefix of
 *   the collection of things it reaches.
 * - **content** — the things the app serves (the shop's products). Their ids
 *   are the ones a run may reach.
 * - **scenario** — what a world of this app reads when it is armed (M9-T3).
 * - **copy** — the words a level may write on the app's pages (M9-T4).
 * - **areas** — the app's own vocabulary of *where* a fault lives.
 * - **the drawer** — how this app's content is drawn from a seed (M9-T8).
 *
 * ## What a kind does not bring
 *
 * The **fault families** — the private face of the boss. They live in
 * `fault-grammar.ts`, which no client may import, and they are the shop's
 * today. An app kind says what an app *is*, never what is wrong with it.
 */

/**
 * What one kind of page reaches.
 *
 * `paths` are the paths the page reaches **exactly**; `collection` is the
 * prefix of a collection of things the page reaches (the product pages, whose
 * ids are the level's own products).
 */
export type ArchetypeReach = {
  readonly paths: readonly string[]
  readonly collection?: string
}

/**
 * What a drawer is asked for.
 *
 * The **seed** is the only randomness there is: the same seed and the same
 * shape draw the same content, every time and on every machine (D-072 §3).
 * The **shape** says what the scenario has to be — and it is what makes the
 * drawer's answer mean something: one light thing in the basket and three
 * different things in the basket are not the same catalogue.
 */
export type ContentDrawRequest = {
  /** The seed the level is drawn from. */
  readonly seed: string
  /** The shape of the scenario the content has to carry. */
  readonly shape: string
}

/**
 * What a drawer answered.
 *
 * A drawer **refuses** rather than throws: a shape the app cannot draw is a
 * thing the caller has to be told about, in words, and it is not an
 * exception — it is a refusal like every other one in this project.
 */
export type ContentDrawResult =
  | { readonly ok: true; readonly content: readonly { readonly id: string }[] }
  | { readonly ok: false; readonly reason: string }

/**
 * How an app kind draws its content from a seed.
 *
 * The drawer is **the app's own**: the shop's drawer knows what a product is
 * and what a light one costs, and the board's drawer knows what a task is.
 * The arena asks the app for its content and never learns what a product or a
 * task is — that is what makes the app kind a **parameter** rather than a
 * second copy of the shop (D-085).
 */
export type ContentDrawer = (request: ContentDrawRequest) => ContentDrawResult

/**
 * A **page's name** — one kind of page of the app under test.
 *
 * A name rather than an enum, because the closed list of pages belongs to the
 * app (D-085) and the app is a parameter. The list is enforced where the app
 * is known: on the family, on the variant, and on the level — never here,
 * where the app is not.
 */
export const PageNameSchema = z.string().min(1).max(40)

/**
 * The **name of an app**, in the two languages the room speaks.
 *
 * **The app's own name, and not a level's to write.** A level may write the
 * words on the app's pages (M9-T4), and the name of the project under test is
 * not one of them — a level that could rename the board would make the room's
 * own buttons lie about what they open.
 */
export type AppLabel = {
  readonly en: string
  readonly th: string
}

/**
 * What an app kind is.
 *
 * The id is a parameter so that the catalogue can be typed by it: the
 * catalogue's own union of ids is what a level names, and this generic says
 * which kind a given entry is.
 */
export type AppKind<TId extends string = string> = {
  /** The app kind's id — how a level names the project under test. */
  readonly id: TId
  /** What this app is called, in the room's two languages. */
  readonly label: AppLabel
  /**
   * Whether a **level of this app can be played** today.
   *
   * **A public statement about the arena, not about the boss.** It says the
   * desk has no walks yet — nothing about what is wrong with it, and nothing
   * about any family. The room's own choice of what to play reads it (D-110),
   * and the **walks themselves stay on the server**: the walks are keyed by the
   * family's id, which is the boss's identity, so this flag is the only part of
   * that answer that may reach the browser.
   *
   * **It is held to the server's own table by a test** — the flag and the
   * walks are two lists, and the project holds two lists together with a test
   * (D-108's rule), not with a comment.
   */
  readonly playable: boolean
  /** The kinds of page the app has. */
  readonly surfaces: readonly string[]
  /** The schema that accepts one of those kinds and nothing else. */
  readonly surfaceSchema: z.ZodType<string>
  /** What each kind of page reaches — the closed table. */
  readonly reach: Readonly<Record<string, ArchetypeReach>>
  /** The content a level of this app supplies. */
  readonly contentSchema: z.ZodType<readonly { readonly id: string }[]>
  /** How this app's content is drawn from a seed. */
  readonly drawContent: ContentDrawer
  /** What a world of this app reads when it is armed. */
  readonly scenarioSchema: z.ZodType<unknown>
  /** The groups of words a level may write. */
  readonly copyGroups: readonly string[]
  /** How long each word may be, group by group, slot by slot. */
  readonly copyBounds: Readonly<Record<string, Readonly<Record<string, number>>>>
  /** The app's own vocabulary of where a fault lives. */
  readonly areas: readonly string[]
}

/** The answer to "which app kind is this?" — the kind, or a reason. */
export type AppKindLookup<TId extends string = string> =
  | { ok: true; app: AppKind<TId> }
  | { ok: false; reason: string }
