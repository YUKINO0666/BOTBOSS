import type { AppKind } from '@/domain/rogue/app-kind'
import { APP_KINDS, hasSurface, type AppKindId } from '@/domain/rogue/app-kinds'
import type { LevelRoute } from '@/domain/rogue/level-allowlist'

/**
 * The **level against its app** (M9-T17, D-085).
 *
 * ## What this is
 *
 * A level is a **project under test** (D-085), and the project is named by the
 * level. So the level and its app have to agree about three things:
 *
 * 1. the **pages** the level has, and the route it walks, must be pages the
 *    app actually has — a task board has no `checkout`, and a level that walks
 *    one is a level that cannot be put on screen;
 * 2. the **content** the level supplies must be content the app can serve —
 *    the shop's products, the board's tasks;
 * 3. the content's **ids** must be distinct, because an id is how the app
 *    finds the thing.
 *
 * ## Why one place, and not two
 *
 * The **private** level (`level.ts`) and the **public** level
 * (`public-level.ts`) both have to hold to this, and they are two different
 * modules — one server-only, one a client may import. So the checks live here,
 * in a module neither of them owns, and both call it. Two copies of "is this
 * page one the app has?" are two answers, and the answers would drift.
 *
 * ## What this module does not do
 *
 * It does not open a browser, and it does not decide which level a run walks.
 * It is the **judgement** and nothing else.
 */

/**
 * The app kind with this id.
 *
 * The id is an `AppKindId`, so it is already one the catalogue holds — the
 * narrowing happened when the name was parsed (`AppKindNameSchema`). So this
 * is a lookup and not a question, and it cannot answer "nothing".
 */
export function appOf(id: AppKindId): AppKind<AppKindId> {
  return APP_KINDS[id]
}

/**
 * Everything wrong with a level's fit to its app, in words.
 *
 * An empty list means the level fits. The reasons are sentences rather than
 * codes, because the caller is usually a server that has to tell an author
 * *"this is not a level: …"* and can fix everything that is wrong in one go.
 */
export function levelAppProblems(
  app: AppKind<AppKindId>,
  archetypes: readonly string[],
  route: readonly string[],
  content: readonly unknown[],
): string[] {
  const problems: string[] = []

  for (const page of archetypes) {
    if (!hasSurface(app, page)) {
      problems.push(`"${page}" is not a kind of page the ${app.id} has`)
    }
  }

  for (const page of route) {
    if (!hasSurface(app, page)) {
      problems.push(`the route walks "${page}", which is not a kind of page the ${app.id} has`)
    }
  }

  const parsed = app.contentSchema.safeParse(content)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    problems.push(`the content is not the ${app.id}'s: ${issues}`)
    return problems
  }

  const ids = parsed.data.map((item) => item.id)
  if (new Set(ids).size !== ids.length) {
    problems.push('two items share an id')
  }

  return problems
}

/**
 * The level as the **allowlist** reads it: the pages it walks, and the ids of
 * the things it may reach (M9-T5).
 *
 * The content is read through the app's own schema first, so the ids are the
 * app's ids and not whatever a caller put in the level.
 */
export function levelRouteOf(
  app: AppKind<AppKindId>,
  route: readonly string[],
  content: readonly unknown[],
): LevelRoute {
  const parsed = app.contentSchema.safeParse(content)
  const items = parsed.success ? parsed.data.map((item) => ({ id: item.id })) : []
  return { app: app.id, route, items }
}
