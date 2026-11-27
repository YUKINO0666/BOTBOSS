import type { Discovery } from '../impact/dependents'

/**
 * The fix prompt (E3-T5, FR-08).
 *
 * > **Fix Prompt.** For a failed check, a prompt the developer can hand to an
 * > AI coding agent: the failing check, the evidence, the diff context, the
 * > reason.
 *
 * ## What this is
 *
 * **Control goes back to the human.** The extension does not apply a fix — it
 * does not write to the repository, and it never will (the spec's own Q2). So
 * the thing it can do is hand the developer a **prompt**: the failing check,
 * the evidence that came with it, the change it was about, and the reason.
 * The developer hands that to **their own** agent, in **their own** tool,
 * with **their own** key.
 *
 * ## What it does not carry
 *
 * - **No source code.** The extension's own rule for the model path (E3-T2)
 *   is that no source leaves the machine, and this prompt is meant to be
 *   handed to something else entirely. So the change is carried as its
 *   **shape** — the files, the kinds, the counts, and the declarations among
 *   the changed lines — and never as its text.
 * - **No output text.** The evidence is carried **by reference**: the kind,
 *   where it is, how big it is, and its digest. A command's stdout can hold
 *   a credential, and a prompt that travels is a place a credential travels
 *   to.
 * - **No invention.** Every sentence here is either a **label** of this
 *   module's own, or a **string the records hold**. The tool does not write
 *   what it does not know.
 *
 * ## The one refusal
 *
 * **A prompt with no reason is refused.** A prompt that says *"this failed"*
 * and gives nobody a reason to act on it is a prompt that invites a change
 * nobody chose — and the whole of this project's consent boundary is that a
 * thing is never acted on without a reason. So the builder refuses, with the
 * reason, and the report says what could not be built.
 */

/** One file of the change, as the prompt may carry it. */
export type ChangedFile = {
  /** The file's path, as the project wrote it. */
  readonly path: string
  /** What happened to it — `modified`, `added`, `deleted`. */
  readonly kind: string
  /** How many lines were added. */
  readonly additions: number
  /** How many lines were removed. */
  readonly deletions: number
  /** The declarations among its changed lines, when the reader found any. */
  readonly symbols: readonly string[]
}

/**
 * The change's **shape** — the only part of a change that may travel.
 *
 * **No text.** A prompt that carries the code carries the code out of the
 * machine, and the extension's own rule (E3-T2) is that it does not.
 */
export type ChangeShape = {
  /** The files that changed, in the order the reader gave them. */
  readonly files: readonly ChangedFile[]
  /**
   * **The numbers the change carries** (D-188).
   *
   * **Facts, not source** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ — **and the lines themselves never leave the machine** ✅ ✅ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly numbers?: readonly number[]
  /**
   * **The tests that read this change** (E4-T2) — when the discovery ran.
   *
   * **Paths, never text** ✅ — the same rule the files follow ✅.
   *
   * **Absent when the discovery did not run** ✅ — and then the report says
   * nothing about tests, because a report that said "no test reads this
   * change" when nobody looked would be claiming something nobody checked.
   */
  readonly discovery?: Discovery
}

/** One piece of evidence, as the prompt may carry it. */
export type FixPromptEvidence = {
  /** `stdout`, `stderr` or `artefact`. */
  readonly kind: string
  /** Where it is — a path, never the text. */
  readonly reference: string
  /** How big it is, in bytes. */
  readonly bytes: number
  /** Its digest. */
  readonly digest: string
  /** Whether it was cut. */
  readonly truncated: boolean
}

/** The failing step, as the prompt may carry it. */
export type FixPromptStep = {
  /** The step's own id. */
  readonly id: string
  /** The step as a person reads it. */
  readonly label: string
  /** `command` or `artefact`. */
  readonly kind: string
  /** Why the plan chose it — the project's own words. */
  readonly reason: string
  /** What came of it. */
  readonly detail: string
  /** The status, in the tool's own words. */
  readonly statusLabel: string
}

/** The prompt, and the step it is about. */
export type FixPrompt = {
  /** Which step it is about. */
  readonly stepId: string
  /** The step's label — so a reader can tell the prompts apart. */
  readonly label: string
  /** The prompt itself: the thing a developer hands to their own agent. */
  readonly text: string
}

/**
 * The section headings — **this module's own words**.
 *
 * A prompt is a thing a person reads and then hands on, so it needs a shape
 * of its own; these are its labels, and every other word in it comes from the
 * records.
 */
export const FIX_PROMPT_HEADINGS = {
  title: 'BOT BOSS ARENA — a check that failed',
  theCheck: 'The check',
  whyThisStep: 'Why the plan chose it',
  theEvidence: 'The evidence',
  theChange: 'The change this run was about',
  noChange: 'No change was read for this run, so this prompt carries no diff context.',
  noSource: 'No source code is carried here: the prompt names the files and the declarations, and the code stays on the machine.',
  whatToDo: 'What to do',
  whatToDoText:
    'Read the check, the evidence and the reason below. Fix the cause of the failure, and do not change what the check expects.',
} as const

/**
 * Build the fix prompt for one failed step.
 *
 * **A step with no reason is refused** — and the refusal says why, in words
 * a person can read.
 */
export function buildFixPrompt(input: {
  /** The step that failed. */
  readonly step: FixPromptStep
  /** The evidence it produced. */
  readonly evidence: readonly FixPromptEvidence[]
  /** The change's shape, when the run read one. */
  readonly change?: ChangeShape
}): { ok: true; prompt: FixPrompt } | { ok: false; reason: string } {
  const reason = input.step.reason.trim()

  if (reason === '') {
    return {
      ok: false,
      reason:
        'this step carries no reason, and a prompt that gives nobody a reason to act on it is a prompt that invites a change nobody chose',
    }
  }

  const lines: string[] = []

  lines.push(`# ${FIX_PROMPT_HEADINGS.title}`)
  lines.push('')

  lines.push(`## ${FIX_PROMPT_HEADINGS.theCheck}`)
  lines.push('')
  lines.push(`- **Step:** \`${input.step.label}\` (${input.step.kind})`)
  lines.push(`- **Status:** ${input.step.statusLabel}`)
  lines.push(`- **What came of it:** ${input.step.detail}`)
  lines.push('')

  lines.push(`## ${FIX_PROMPT_HEADINGS.whyThisStep}`)
  lines.push('')
  lines.push(reason)
  lines.push('')

  lines.push(`## ${FIX_PROMPT_HEADINGS.theEvidence}`)
  lines.push('')
  if (input.evidence.length === 0) {
    lines.push('This check produced no evidence.')
  } else {
    for (const item of input.evidence) {
      const cut = item.truncated ? ', cut' : ''
      lines.push(
        `- ${item.kind} — \`${item.reference}\` (${item.bytes} bytes, digest \`${item.digest}\`${cut})`,
      )
    }
  }
  lines.push('')

  lines.push(`## ${FIX_PROMPT_HEADINGS.theChange}`)
  lines.push('')
  if (input.change === undefined || input.change.files.length === 0) {
    lines.push(FIX_PROMPT_HEADINGS.noChange)
  } else {
    for (const file of input.change.files) {
      const symbols =
        file.symbols.length === 0 ? '' : ` — ${file.symbols.join(', ')}`
      lines.push(
        `- \`${file.path}\` (${file.kind}, +${file.additions} −${file.deletions})${symbols}`,
      )
    }
    lines.push('')
    lines.push(FIX_PROMPT_HEADINGS.noSource)
  }
  lines.push('')

  lines.push(`## ${FIX_PROMPT_HEADINGS.whatToDo}`)
  lines.push('')
  lines.push(FIX_PROMPT_HEADINGS.whatToDoText)
  lines.push('')

  return {
    ok: true,
    prompt: {
      stepId: input.step.id,
      label: input.step.label,
      text: lines.join('\n'),
    },
  }
}
