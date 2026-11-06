import {
  countOccurrences,
  MIN_SECRET_LENGTH,
  type WatchedSecret,
} from '@/domain/evidence/secret-scan'

/**
 * The prompt's own secret scan (D-090).
 *
 * > the change's **shape** — the files, the declarations among the changed
 * > lines — is what the model is shown, and **no source code leaves the
 * > machine**
 *
 * ## Why this exists
 *
 * The extension shows the model **the project's own words**: a file's path, a
 * declaration's name, a command's text. That is the change's *shape*, and it
 * is the only thing that leaves the machine — but a shape is made of words,
 * and a word can be a secret.
 *
 * Two ways that happens, and both are real:
 *
 * 1. **A project's own secret is in the shape.** A file called
 *    `config/secret-token.txt`, a declaration called after a key, a test
 *    command that carries a token in its own text — the extension would show
 *    it to a model, and the model is a service **outside this machine**.
 * 2. **The extension's own credential is in the shape.** Someone typed the
 *    API key into a script; the shape carries it out.
 *
 * So the prompt is **looked for before it is sent**, and a prompt that would
 * carry a credential is **not sent at all**.
 *
 * ## What it is, and what it is not
 *
 * - **It is a check on the way out.** The prompt is built, scanned, and only
 *   then handed to the provider. A finding means **nothing was sent**.
 * - **It is not a check on the way in.** What the model *answers* is the
 *   provider's business, and the provider already scrubs the credential it
 *   knows (D-069). A project's own secret never reaches the model, because
 *   this scan refuses to send a prompt that carries one.
 * - **It watches what it knows.** The credentials it watches for are the
 *   extension's own (the model's API key and the base URL it is sent to) and
 *   the project's own (the values in its `.env` files). **A secret the
 *   project wrote into a script and nowhere else is not watched for** — the
 *   scan cannot know a string is a secret, and pretending otherwise would be
 *   a guarantee nobody can keep.
 *
 * ## What a finding says, and what it never says
 *
 * A finding names **which** secret (the label — *"the model provider's API
 * key"*) and **where** it turned up (the line of the prompt). **It never
 * carries the value**: a report about a leak that quotes the leak is a second
 * copy of it, and the reader of the report would have the credential in their
 * hand.
 *
 * ## The short secret
 *
 * A secret shorter than four characters is **not watched for**, and it is
 * **not reported as "not found"** — it is reported as **unwatched**. Below
 * four characters a "secret" is more likely to be a word in a sentence than
 * a credential, and looking for every occurrence of `cat` would drown the
 * signal in noise. The same rule the arena's scrubber and its evidence scan
 * use, for the same reason.
 *
 * Pure: it decides about strings. It reads no disk and opens no socket.
 */

/** Where a secret turned up in the prompt. */
export type PromptLeak = {
  /**
   * Which secret it was — **the label, never the value**.
   *
   * *"the model provider's API key"*, not the key.
   */
  readonly secret: string
  /**
   * The line of the prompt it turned up on, counted from one.
   *
   * A line is precise and it does not pretend to know more than it does: the
   * prompt is one text, and the line says where in it the credential sat.
   */
  readonly line: number
  /** How many times it turned up in the whole prompt. */
  readonly occurrences: number
}

/** What the scan found. */
export type PromptScan = {
  /**
   * How many secrets were **watched for**.
   *
   * **Zero is a scan that cannot fail**, and the caller is told: the caller
   * refuses to send a prompt it could not check.
   */
  readonly watched: number
  /**
   * The secrets that were **too short to be watched for** — their labels.
   *
   * They were never looked for, so nothing may be said about them.
   */
  readonly unwatched: readonly string[]
  /** What turned up. Empty when nothing did. */
  readonly findings: readonly PromptLeak[]
}

/**
 * Look for the credentials in a piece of text.
 *
 * The text is the **user prompt** — the part built out of the project's own
 * words. The system prompt is this project's own fixed text and carries
 * nothing from the workspace, so there is nothing in it to find.
 */
export function scanPrompt(
  prompt: string,
  secrets: readonly WatchedSecret[],
): PromptScan {
  const findings: PromptLeak[] = []
  const unwatched: string[] = []
  let watched = 0

  for (const secret of secrets) {
    const needle = secret.value.trim()

    // **A short string is not a secret** — and it is not reported as "not
    // found" either: it was never watched for, and a scan that says "clean"
    // about something it never looked for is lying.
    if (needle.length < MIN_SECRET_LENGTH) {
      unwatched.push(secret.label)
      continue
    }

    watched += 1

    const occurrences = countOccurrences(prompt, needle)
    if (occurrences === 0) continue

    findings.push({
      secret: secret.label,
      line: lineOf(prompt, prompt.indexOf(needle)),
      occurrences,
    })
  }

  return { watched, unwatched, findings }
}

/**
 * The line a thing turned up on, counted from one.
 *
 * The first occurrence's line — the place a reader looks first.
 */
function lineOf(text: string, index: number): number {
  if (index <= 0) return 1
  let line = 1
  for (let at = text.indexOf('\n'); at !== -1 && at < index; at = text.indexOf('\n', at + 1)) {
    line += 1
  }
  return line
}

/**
 * What the findings say, in a sentence a person can be shown.
 *
 * **The label and the line — never the value.** The sentence goes to a
 * person, into the run log and into a report, and a report that quoted the
 * credential would be a second copy of it.
 */
export function describeFindings(findings: readonly PromptLeak[]): string {
  return findings
    .map((finding) => {
      const times =
        finding.occurrences === 1 ? 'once' : `${finding.occurrences} times`
      return `${finding.secret} (line ${finding.line}, ${times})`
    })
    .join('; ')
}
