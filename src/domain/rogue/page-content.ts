import { z } from 'zod'

import type { AppKind } from '@/domain/rogue/app-kind'
import { APP_KINDS } from '@/domain/rogue/app-kinds'
import { SHOP_COPY_BOUNDS, SHOP_COPY_GROUPS } from '@/domain/rogue/apps/shop'

/**
 * The **words a level may write on the app's pages** (M9-T4).
 *
 * ## What this is
 *
 * A roguelike needs a new level every run, and a new level is the same app
 * with new **numbers** (M9-T3's scenario) and new **words** (this module).
 * The words are what make a level feel like a different shop: its name, what
 * the front page calls itself, what it says when the basket is empty.
 *
 * ## The catalogue is **closed**, and it belongs to the app
 *
 * A page is a **kind**, not a URL, and the kinds are the app's own (D-085):
 * the shop has nine, a task board has its own. So the catalogue of copy slots
 * is **per app**, and the schema is **built from the app** — the app says
 * which groups a level may write and how long each word may be, and this
 * module turns that into a shape.
 *
 * A level that names a group the app does not have is **refused** — so a
 * level cannot smuggle a page in through a name, and the app's renderer never
 * has to cope with a page it has never seen.
 *
 * ## Two checkers, one shape
 *
 * The shop checks what arrives (`demo/pages.mjs`, by hand, because the demo has
 * no dependencies) and this module checks what the arena is about to send
 * (Zod). **Two checkers, one shape** — and a unit test holds them to each
 * other, because a shape that drifts in one place is a level the arena thinks
 * it may send and the shop refuses.
 *
 * The two agree on **what is a group**, **what is a slot** and **how long a
 * word may be**. They do not have to agree on the *wording* of a refusal: the
 * shop says *"the word \"tagline\" of \"home\" is longer than 200 characters"*
 * and the arena says *"this is not a set of words: home.tagline …"*. Both
 * refuse, and both refuse **before** anything is armed.
 *
 * ## The words a finding is read through belong to the app
 *
 * The catalogue is **not** every word on the page. It is the **copy slots** —
 * the words that make a level feel like a different shop. The words a check
 * reads and a plan clicks ("Subtotal", "In stock", "Add to cart") are the
 * app's own, and a level cannot write them: a level that could rewrite them
 * could write a finding off the page.
 *
 * So this module is the **half** of the page a level may touch, and the app
 * keeps the other half in its own code.
 *
 * ## The words are bounded, and they are escaped
 *
 * Every slot has a length, and every word is text (never a number, never
 * nothing). The word then reaches the page through the app's own `esc()`, so
 * a word that carries markup is **text on the page**, never markup in it.
 */

/** The shop's groups — the identity, and the nine kinds of page it renders. */
export const PAGE_CONTENT_GROUPS = SHOP_COPY_GROUPS

export type PageContentGroup = (typeof PAGE_CONTENT_GROUPS)[number]

/** The shop's bounds, group by group, slot by slot. */
export const PAGE_CONTENT_BOUNDS = SHOP_COPY_BOUNDS

/**
 * The slots of one group — the words of that group, and their bounds.
 *
 * A level's author is shown this: a model that is asked to "write the words of
 * the shop's front page" needs to know **which** words it may write, and a
 * prompt that did not say so would get an answer that is refused.
 */
export function pageContentSlots(group: PageContentGroup): Record<string, number> {
  return PAGE_CONTENT_BOUNDS[group]
}

/**
 * The slots of one group — the words of that group, and their bounds.
 *
 * Every slot is **optional**: a level writes the words it wants to write and
 * the app's own words stand for the rest. Optional is not open — a slot the
 * app does not have is still refused.
 */
function wordsSchema(bounds: Record<string, number>) {
  const shape = Object.fromEntries(
    Object.entries(bounds).map(([slot, max]) => [slot, z.string().min(1).max(max).optional()]),
  )
  return z.object(shape).strict()
}

/**
 * The shape of a level's words, **for this app**.
 *
 * `.strict()` at both levels: a group the app does not have is refused, and a
 * slot inside a group the app does not have is refused.
 *
 * Every group is **optional** — a level writes the words it wants to write and
 * the app's own words stand for the rest — and an unknown group is still
 * refused, because optional is not the same as open.
 */
export function pageContentSchema(app: AppKind): z.ZodType<Record<string, unknown>> {
  const shape: Record<string, z.ZodTypeAny> = {}
  for (const group of app.copyGroups) {
    shape[group] = wordsSchema(app.copyBounds[group] ?? {}).optional()
  }
  return z.object(shape).strict() as unknown as z.ZodType<Record<string, unknown>>
}

/**
 * The shape of a level's words for the **shop** — the app of today.
 *
 * Kept as a named export because the shop is the app the arena has today, and
 * a shape that is only reachable through a function is a shape nobody holds
 * to anything.
 */
export const PageContentSchema = pageContentSchema(APP_KINDS.shop)

export type PageContent = z.infer<typeof PageContentSchema>

export type PageContentParseResult = { ok: true; content: PageContent } | { ok: false; reason: string }

/**
 * Parse the words a level wrote for this app, and refuse a set the app would
 * not take.
 *
 * The refusal carries every reason at once, so a caller that is told *"this is
 * not a set of words: …"* can fix everything that is wrong in one go.
 */
export function parsePageContentFor(app: AppKind, input: unknown): PageContentParseResult {
  const parsed = pageContentSchema(app).safeParse(input)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `this is not a set of words: ${issues}` }
  }
  return { ok: true, content: parsed.data as PageContent }
}

/**
 * Parse the words a level wrote for the **shop** — the app of today.
 */
export function parsePageContent(input: unknown): PageContentParseResult {
  return parsePageContentFor(APP_KINDS.shop, input)
}
