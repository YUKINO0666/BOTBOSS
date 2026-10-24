/**
 * The names a piece of evidence may be given.
 *
 * A run's id and a screenshot's label both come from outside the runner — a
 * run id from the database, a label from the plan, which a model wrote. Either
 * one becomes part of a **path on disk**, so both have to be made safe before
 * they are used, and the check has to happen in one place that everything goes
 * through. A path built by joining an unchecked string is a path outside the
 * store: `../../etc/passwd` is three characters away from `screenshots`.
 *
 * The rules are deliberately narrow rather than clever. A name is kept when it
 * is made of characters that cannot mean anything else, and it is refused
 * otherwise. Refusing is always safe: the worst outcome of a refused name is a
 * screenshot the report cannot find, while the worst outcome of an accepted one
 * is a file written outside the store.
 *
 * Pure: it decides about strings, it does not touch a filesystem.
 */

/** The most a run id may be long. */
export const MAX_RUN_ID_LENGTH = 64

/** The most an artifact name may be long. */
export const MAX_ARTIFACT_NAME_LENGTH = 80

/**
 * A run id is safe when it starts with a letter or a digit, and is made only
 * of letters, digits, dots, underscores and dashes.
 *
 * The first character rules out a leading dot, which rules out `.` and `..`
 * and every hidden directory. The rest rules out a path separator and
 * everything a shell would treat specially.
 */
const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/**
 * An artifact name is safe when it is made of letters, digits, dots,
 * underscores and dashes.
 *
 * A space is allowed in the middle and becomes a dash; a name that is only
 * spaces or dashes becomes `artifact`. Everything else is dropped rather than
 * escaped, because an escaped name (`%2F`) is a name that has to be unescaped
 * before it can be used, and unescaping is where the danger comes back.
 */
const ARTIFACT_NAME_PATTERN = /[^A-Za-z0-9._-]+/g

/**
 * Is this run id safe to use as a directory name?
 *
 * The answer is what the store asks before it makes a directory, and what a
 * test pins — a name that is refused here must never reach the filesystem.
 */
export function isSafeRunId(runId: string): boolean {
  if (runId.length === 0 || runId.length > MAX_RUN_ID_LENGTH) return false
  if (!RUN_ID_PATTERN.test(runId)) return false
  if (runId.includes('..')) return false
  return true
}

/**
 * Make a run id safe, or refuse it.
 *
 * Returns `null` when the id cannot be made safe without changing what it
 * means. Silently rewriting an id would be worse than refusing it: the report
 * would name a run that does not exist, and the evidence would be filed under
 * a name nobody asked for.
 */
export function safeRunId(runId: string): string | null {
  return isSafeRunId(runId) ? runId : null
}

/**
 * Make an artifact name safe, or refuse it.
 *
 * The name is a *label*, not a path: it names a screenshot, and the store
 * decides where the file goes. So the name is cleaned rather than refused —
 * a label of "sign in page!" is still worth keeping as `sign-in-page`.
 *
 * `null` means the name carried nothing usable at all.
 */
export function safeArtifactName(name: string): string | null {
  const cleaned = name
    .trim()
    .slice(0, MAX_ARTIFACT_NAME_LENGTH)
    .replace(/ /g, '-')
    .replace(ARTIFACT_NAME_PATTERN, '')
    .replace(/^[.-]+/, '')

  if (cleaned.length === 0) return null
  return cleaned
}
