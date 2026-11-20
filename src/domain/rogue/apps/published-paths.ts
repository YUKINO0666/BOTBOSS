import { APP_KINDS, APP_KIND_IDS, type AppKindId } from '@/domain/rogue/app-kinds'

/**
 * The paths the room publishes — **one closed list, built from the app kinds'
 * own reach tables** (D-085, D-094, M9-T5).
 *
 * ## Why the list is not written by hand
 *
 * The room serves the demo store's pages from its own origin (D-071 §4,
 * M8-T4), and the store hosts **five** apps today (D-094): the shop, the task
 * board, the booking desk, the helpdesk and the program. A window that
 * forwards *whatever it is asked for* is not a shop window — it is an open
 * door to the store, and the store has a **back door** (`/__test__/…`) where
 * the arena arms a world and resets every world in the room.
 *
 * So the window asks a list first. The list used to be written by hand, and a
 * list written by hand is a list that **drifts**: a path the store serves and
 * the list does not name is a page nobody can open, and a path the list names
 * and the store does not serve is a window that lies.
 *
 * So the list is **built**: an app kind's **reach table** — the closed table
 * of what each of its kinds of page may reach (M9-T5) — is the only place a
 * path is named, and this module reads all five of them. A path that no app
 * owns is not published, and the app that owns a path is the only app that
 * may be served it.
 *
 * ## A world is one app (D-094)
 *
 * The store dispatches by the **world's** app: a board's world never reaches
 * the shop's handlers, and each app's paths answer *not found* in the other's
 * world. So the room publishes **per app**, and the window's **world check**
 * asks the question the store would ask: *is this path the world's app's?*
 *
 * ## What this module does not do
 *
 * It does not judge a request, and it does not know the method a path answers
 * — the store's own routing says that (`src/domain/shop/store-paths.ts`). It
 * says **whose** paths these are, and that is all.
 */

/** What one app owns: the exact paths its pages reach, and the collections. */
export type AppPublication = {
  /** The paths the app serves exactly. */
  readonly paths: readonly string[]
  /** The prefixes of the collections the app serves (the product pages). */
  readonly collections: readonly string[]
}

/** How a published path is served: exactly, or as one of a collection's items. */
export type PublishedPath = {
  /** The app that owns the path. */
  readonly app: AppKindId
  /** Whether the path is one of the app's own, or an item of a collection. */
  readonly kind: 'exact' | 'collection'
}

/**
 * What one app owns, read off its own reach table.
 *
 * The table is the app kind's (D-085): the paths each of its kinds of page
 * reaches, and the collection each of them reaches. Nothing else is named, so
 * nothing else can be published.
 */
export function publishedPathsFor(app: AppKindId): AppPublication {
  const reach = APP_KINDS[app].reach

  const paths: string[] = []
  const collections: string[] = []
  for (const page of Object.values(reach)) {
    for (const path of page.paths) {
      if (!paths.includes(path)) paths.push(path)
    }
    if (page.collection !== undefined && !collections.includes(page.collection)) {
      collections.push(page.collection)
    }
  }

  return { paths, collections }
}

/**
 * Every app's paths, in one table.
 *
 * Built from the **catalogue** — the closed list of app kinds — so a new app
 * kind is published the day it is added, and no path is written down twice.
 */
function buildPublication(): Readonly<Record<AppKindId, AppPublication>> {
  const table = {} as Record<AppKindId, AppPublication>
  for (const id of APP_KIND_IDS) table[id] = publishedPathsFor(id)
  return table
}

/** What each app owns. */
const PUBLICATION = buildPublication()

/**
 * What each app owns, named.
 *
 * The table the closed list is built from, so a reader — or a test — can ask
 * what **one** app publishes without reading the others' tables.
 */
export const APP_PUBLICATION: Readonly<Record<AppKindId, AppPublication>> = PUBLICATION

/** Every path the room publishes — the closed list, exact paths only. */
export const PUBLISHED_PATHS: readonly string[] = APP_KIND_IDS.flatMap(
  (id) => PUBLICATION[id].paths,
)

/** Every collection the room publishes, and the app that owns it. */
export const PUBLISHED_COLLECTIONS: readonly { readonly app: AppKindId; readonly prefix: string }[] =
  APP_KIND_IDS.flatMap((id) =>
    PUBLICATION[id].collections.map((prefix) => ({ app: id, prefix })),
  )

/**
 * Is this path one of a collection's items?
 *
 * A collection is a prefix and an **id**: `/product/doi-tang-kolo` is the
 * shop's product page, `/product/` is not a page, and `/product/a/b` is not
 * one either. The same rule the store's own router keeps.
 */
function isCollectionItem(path: string, prefix: string): boolean {
  if (!path.startsWith(prefix)) return false
  const id = path.slice(prefix.length)
  return id.length > 0 && !id.includes('/')
}

/**
 * The published path this is — and the app that owns it.
 *
 * `undefined` for a path no app owns: a path that is not published, and a
 * path that is published by **another** app are two different things, so the
 * caller is told which.
 */
export function publishedPath(path: string): PublishedPath | undefined {
  for (const id of APP_KIND_IDS) {
    const publication = PUBLICATION[id]
    if (publication.paths.includes(path)) return { app: id, kind: 'exact' }
    for (const prefix of publication.collections) {
      if (isCollectionItem(path, prefix)) return { app: id, kind: 'collection' }
    }
  }
  return undefined
}

/**
 * The app that owns this path — or nothing, when no app owns it.
 */
export function appOwningPath(path: string): AppKindId | undefined {
  return publishedPath(path)?.app
}

/**
 * **The world check**: is this path the one this app serves?
 *
 * A world is **one** app (D-094): the store hands a board's world to the
 * board's handlers, and the shop's paths answer *not found* in it. So a
 * window that served the shop's basket in a board's world would be answering
 * a question about a shop that is not there — and the answer would leak that
 * the path exists.
 *
 * This is the pure half of that rule, and the window's judge asks it before
 * anything is fetched.
 */
export function pathBelongsToApp(path: string, app: AppKindId): boolean {
  return appOwningPath(path) === app
}
