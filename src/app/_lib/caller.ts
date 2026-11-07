import { arenaDatabase } from '@/db/database'
import { resolvePerson, type ResolvedPerson } from '@/runner/http/person'

/**
 * Who is calling a route (D-071).
 *
 * ## One question, one answer
 *
 * Three routes ask it — the mission door, the hunt, and the two read routes
 * that show a run that is happening right now. Each of them used to carry its
 * own copy of "read the cookie off the request and ask `src/runner/http/person.ts`
 * who that is", and a copy is a thing that can drift: the day one of them is
 * edited and the other is not, the room has **two answers** to the question of
 * who is calling, and only one of them is the one the pages use.
 *
 * So the question is asked here, once, and the routes ask it.
 *
 * ## `null` means nobody
 *
 * A request that belongs to nobody is not the local operator — it is nobody,
 * and the caller of this function has to decide what to do about it. A route
 * that answers "sign in first" and a route that answers 403 are both right;
 * answering with somebody else's rows is not.
 *
 * ## The database is a getter, not a value
 *
 * On loopback the answer is a fact about the machine and the database is never
 * opened: a route that had to open the arena's store to find out who is
 * calling would pay for a store it may not touch on every request, including
 * the ones it refuses.
 */
export type CallerIdentifier = (request: Request) => ResolvedPerson | null

/** The caller the application sees: the machine's operator, or a signed-in person. */
export const defaultCaller: CallerIdentifier = (request) =>
  resolvePerson(request, () => arenaDatabase())
