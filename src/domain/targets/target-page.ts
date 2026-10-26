/**
 * A page of the target, as the planner may look at it.
 *
 * The shape lives in the domain because it is a **fact about a target**, not
 * about how it was fetched: the runner produces it (that is I/O) and the
 * planner reads it (that is pure). Keeping the shape in the middle is what
 * lets `src/llm/` stay free of `src/runner/`.
 */
export type TargetPage = {
  /** The URL the page came from, after any redirect. */
  url: string
  /** The status the server answered with. */
  status: number
  /** The markup, cut to a limit that says so. */
  body: string
  /** Whether the body was cut short. */
  truncated: boolean
}

/** A page the guard would not let the planner read. */
export type TargetPageRefusal = {
  /** The URL that was refused. */
  url: string
  /** Why, in words. */
  reason: string
}
