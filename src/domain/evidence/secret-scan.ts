/**
 * The secret-leak scan.
 *
 * Spec §9 rule 6 is short and absolute:
 *
 * > Credentials stay server-side. Never in client components, `NEXT_PUBLIC_*`,
 * > logs, screenshots, or reports.
 *
 * Everything the runner keeps is a **log, a report, or a screenshot**, so the
 * rule is a rule about the evidence store. D-036 keeps the *plan's* words out
 * of it by construction — what the runner typed is a length and a digest, and
 * a check's expected text is too. But a construction is a promise about the
 * paths that were thought of, and this module is the part that checks the
 * promise without having to trust it: **after the run, the evidence is read
 * back and looked for the secrets the arena holds.**
 *
 * Two things this module is careful about.
 *
 * 1. **A finding never carries the secret.** It carries the *label* the caller
 *    gave the secret ("the model provider's API key"), the place it turned up
 *    and how many times. A report about a leak that quoted the leak would be
 *    a second copy of it, and the reader of the report would have the
 *    credential in their hand.
 * 2. **A short string is not a secret.** Below four characters a "secret" is
 *    more likely to be a word in a sentence than a credential, and looking for
 *    every occurrence of `cat` would drown the signal in noise. The same rule
 *    the credential scrubber uses, for the same reason.
 *
 * What the scan looks for is **the arena's own credentials** — the model's API
 * key and the base URL it is sent to. The *target's* words are a different
 * matter and are deliberately **not** scanned for: a page that prints a stack
 * trace is the evidence, and a page that echoes back what a plan typed is the
 * target's word (D-036 rule 4). The scan is about the harness leaking its own
 * secrets, not about the target saying things.
 *
 * Pure: it decides about strings, it does not touch a disk.
 */

/**
 * The shortest string treated as a secret.
 *
 * The same number the credential scrubber uses. Four characters is low enough
 * for a test key and high enough to spare ordinary words.
 */
export const MIN_SECRET_LENGTH = 4

/**
 * A secret the scan watches for.
 *
 * The label is what a reader is shown instead of the value, so it must
 * describe the secret without repeating it: *"the model provider's API key"*,
 * not *"sk-ant-…"*.
 */
export type WatchedSecret = {
  /** What this secret is, in words. Never the value. */
  label: string
  /** The secret itself. */
  value: string
}

/** Where a secret turned up. */
export type LeakPlace =
  /** The action log — one line per action. */
  | 'the action log'
  /** The console log — what the page printed. */
  | 'the console log'
  /** The plan record — what the run was asked to do. */
  | 'the plan record'
  /** The verification report — what the checks came to. */
  | 'the verification report'
  /** A screenshot's bytes. */
  | 'a screenshot'
  /** The name of an artefact on disk. */
  | 'an artefact name'
  /**
   * The words the report carries of an artefact.
   *
   * A report that quotes an artefact quotes a **copy** of it, and a copy is
   * a new way out of the machine — so the copy is looked for too, and this
   * is the place it is found in.
   */
  | 'the report'

/** One place a secret turned up. */
export type LeakFinding = {
  /** Where it turned up. */
  place: LeakPlace
  /** Which secret it was — the label, never the value. */
  secret: string
  /** How many times it was found there. */
  occurrences: number
}

/** A place, and what is written there. */
export type ScannedPlace = {
  /** Which place this is. */
  place: LeakPlace
  /** What is written there. */
  text: string
}

/**
 * Look for the secrets in a set of places.
 *
 * The places are scanned in the order they are given, and the findings are in
 * that order too: a report that lists the same leak twice in a different order
 * each time is a report nobody can diff.
 */
export function scanPlaces(
  places: readonly ScannedPlace[],
  secrets: readonly WatchedSecret[],
): LeakFinding[] {
  const findings: LeakFinding[] = []
  for (const place of places) {
    findings.push(...scanText(place.text, secrets, place.place))
  }
  return findings
}

/**
 * Look for the secrets in one piece of text.
 *
 * A secret shorter than `MIN_SECRET_LENGTH` is **refused**: it is not looked
 * for at all, and it is not reported as "not found" either — a short string
 * was never watched for, and a scan that says "clean" about something it never
 * looked for is lying.
 */
export function scanText(
  text: string,
  secrets: readonly WatchedSecret[],
  place: LeakPlace,
): LeakFinding[] {
  const findings: LeakFinding[] = []

  for (const secret of secrets) {
    const needle = secret.value.trim()
    if (needle.length < MIN_SECRET_LENGTH) continue

    const occurrences = countOccurrences(text, needle)
    if (occurrences === 0) continue

    findings.push({ place, secret: secret.label, occurrences })
  }

  return findings
}

/**
 * How many times the needle is in the haystack.
 *
 * Non-overlapping, left to right: `aaaa` in `aaaaa` is one occurrence, not
 * two. The count is a fact about the evidence, and a fact that over-counts is
 * as wrong as one that under-counts.
 */
export function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0

  let count = 0
  let at = haystack.indexOf(needle)
  while (at !== -1) {
    count += 1
    at = haystack.indexOf(needle, at + needle.length)
  }
  return count
}
