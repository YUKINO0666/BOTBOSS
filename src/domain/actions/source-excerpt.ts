/**
 * The parts of a document a needle appears in.
 *
 * A check that asks "does this payload come back in the page?" does not need
 * the whole page — it needs the sentences around the payload, and a count of
 * how many times the payload came back. Returning the whole document would
 * drown the evidence in markup; returning nothing would leave the check blind.
 *
 * The count matters as much as the excerpts: "the payload appears once" and
 * "the payload appears in every row of the table" are different findings, and
 * only the second one is worth a report.
 *
 * Pure: it takes strings and returns strings. No I/O, no framework.
 */

/** How much text is kept on each side of a match, by default. */
export const DEFAULT_CONTEXT_CHARS = 120

/** How many excerpts are returned, by default. */
export const DEFAULT_MAX_EXCERPTS = 10

/** What a search for a needle found. */
export type SourceExcerpts = {
  /** Whether the needle appears at all. */
  found: boolean
  /** How many times the needle appears. */
  occurrences: number
  /** Whether some occurrences were left out of the excerpts. */
  truncated: boolean
  /** The text around each occurrence. */
  excerpts: string[]
}

/**
 * Find the text around every occurrence of a needle.
 *
 * The window is `contextChars` on each side of the match, so an excerpt shows
 * the payload in the sentence that contains it — a header that says
 * "reflected" is not much of a finding, but a line that says "you searched
 * for *<script>*" is.
 *
 * Overlapping needles are counted once per *occurrence*, not once per
 * starting offset: after a match the search resumes at the end of the match,
 * so "aaa" in "aaaa" is one occurrence and not two.
 */
export function excerptAround(
  source: string,
  needle: string,
  contextChars: number = DEFAULT_CONTEXT_CHARS,
  maxExcerpts: number = DEFAULT_MAX_EXCERPTS,
): SourceExcerpts {
  // An empty needle matches everywhere and nowhere; it would also never end
  // the loop below, because the search would not advance.
  if (needle.length === 0) {
    return { found: false, occurrences: 0, truncated: false, excerpts: [] }
  }

  const context = Math.max(0, contextChars)
  const limit = Math.max(0, maxExcerpts)
  const excerpts: string[] = []
  let occurrences = 0
  let from = 0

  while (from <= source.length) {
    const at = source.indexOf(needle, from)
    if (at === -1) break

    occurrences += 1

    if (excerpts.length < limit) {
      const start = Math.max(0, at - context)
      const end = Math.min(source.length, at + needle.length + context)
      excerpts.push(source.slice(start, end))
    }

    from = at + needle.length
  }

  return {
    found: occurrences > 0,
    occurrences,
    truncated: occurrences > excerpts.length,
    excerpts,
  }
}
