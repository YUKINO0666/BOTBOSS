/**
 * Whose rows a reader is allowed to see (M8-T2, D-071).
 *
 * ## Why this is a value and not a string
 *
 * The scope is carried **explicitly**, from the person who is calling, down
 * through the service, into the repository, and the repository refuses to
 * answer without one. A string would have been easier to pass around and
 * easier to get wrong: a repository that takes a `personId` and builds its own
 * predicate has to be trusted to build the *right* predicate, and there are
 * two of them — one for the room and one for loopback.
 *
 * So the decision is made **once**, here, and the value it makes is the only
 * thing the repositories ever see.
 *
 * ## The two rules
 *
 * - **In the room**, a person sees the rows whose `person_id` is their own id.
 *   Nothing else. A row that belongs to **nobody** — one written before the
 *   room existed — belongs to nobody, and is shown to nobody.
 * - **On loopback**, the machine **is** the perimeter (D-025): there was only
 *   ever one operator, so the rows written before the room existed were that
 *   operator's rows. The local operator sees them.
 *
 * The difference is `includesUnowned`, and it is decided by **who the person
 * is**, not by what the caller would like to see. The local operator is the
 * machine; a person in the room is not.
 *
 * ## `null` means nobody
 *
 * There is no scope for nobody. A request that belongs to nobody reads no
 * rows and writes none — and the functions that take a scope take a
 * `PersonScope`, never a nullable one, so a caller cannot pass "nobody" by
 * accident and be quietly given everything.
 */

/** Whose rows a reader may see. */
export type PersonScope = {
  /** The person's id. The rows are theirs. */
  personId: string
  /**
   * Whether the rows that belong to **nobody** are this person's too.
   *
   * True on loopback, where the machine is the perimeter and the rows written
   * before the room existed could only have been the operator's. False in the
   * room, where an unowned row belongs to nobody and is shown to nobody.
   */
  includesUnowned: boolean
}

/**
 * The scope of a person.
 *
 * **A person, not a request.** The caller that has nobody says so itself —
 * there is no scope for nobody, and a function that took one would have to
 * invent it, and inventing one is how a leak starts.
 */
export function scopeOf(person: { id: string; isLocal: boolean }): PersonScope {
  return { personId: person.id, includesUnowned: person.isLocal }
}

/**
 * The scope of the machine's own operator.
 *
 * The local operator is the machine, so it sees the rows from before the room
 * existed as well as its own. It is a separate function because "the operator"
 * is a fact about the deployment and not a thing anybody signs in as.
 */
export function localScope(personId: string): PersonScope {
  return { personId, includesUnowned: true }
}

/**
 * The scope of a caller that named nobody.
 *
 * **Absence is the narrowest reading.** A caller that does not say whose rows
 * it wants sees the rows that belong to **nobody** and nothing else — not its
 * own, and not anybody else's. It cannot see too much; it can only see too
 * little. So a caller that forgets the scope breaks the product rather than
 * leaking it, which is the safe direction to break in.
 *
 * The empty id is what does the work: no row carries an empty owner, so
 * `person_id = ''` matches nothing, and `includesUnowned` is what lets the
 * rows that belong to nobody through.
 */
export function unownedScope(): PersonScope {
  return { personId: '', includesUnowned: true }
}

/**
 * Does this scope own the thing?
 *
 * **The same question the SQL asks**, asked of a value rather than of a row:
 * a thing with an owner is that owner's, and a thing with **no** owner belongs
 * to whoever the deployment says the unowned rows belong to.
 *
 * This is what the process-wide stores — the prepared plans, the prepared
 * suggestions, the run records — use, because they hold values and not rows.
 *
 * ## The empty id is "nobody" too (M8-T5)
 *
 * A row's owner is `NULL` when nobody owns it; a value's owner is `undefined`
 * when nobody owns it. The **empty id** is the third spelling of the same
 * thing — it is what `unownedScope()` carries, because "no row carries an
 * empty owner" is how the SQL predicate is able to say "nobody's" without a
 * second column.
 *
 * So all three spellings mean the same thing here, and the two layers that
 * answer the question — the rows and the **live registry**, which holds the
 * owner of a run that has not been written down yet — cannot disagree about
 * it. A layer that treated the empty id as a real owner would say the local
 * operator owns nothing while the SQL said the operator owns every unowned
 * row, and the picture of a run would be served to one person and refused to
 * the other.
 */
export function scopeOwns(scope: PersonScope, ownerId: string | undefined): boolean {
  if (ownerId === undefined || ownerId === '') return scope.includesUnowned
  return ownerId === scope.personId
}
