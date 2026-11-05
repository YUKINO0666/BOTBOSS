import path from 'node:path'

import { redactCredentialShaped } from '@/llm/redact'

import { MAX_OUTPUT_CHARS, bound } from '../execution/executor'
import type { ProcessResult } from '../execution/executor'
import type { ProjectProfile } from '../project/detector'

/**
 * The evidence collector (E2-T2).
 *
 * > The **evidence collector** — exit code, stdout, stderr, duration, and the
 * > artefacts the **project** produced.
 *
 * ## What the evidence is, and what it is not
 *
 * The evidence is **what the project's own tooling produced**:
 *
 * - the **exit code**, the **stdout**, the **stderr** and the **duration** of
 *   the command the person approved;
 * - the **artefacts** the project made — the coverage directory, the JUnit
 *   report, the HTML report, the screenshots — **found by name, never taken**.
 *
 * **The extension takes no screenshot of its own** (D-067, FR-06). It runs the
 * project's command and the project's command makes the artefacts; the
 * extension's only part is to *notice* them and *name* them. A picture the
 * project made is the project's picture, and a report that showed it as the
 * extension's evidence would be claiming something that never happened.
 *
 * ## The artefacts are referenced, not copied
 *
 * The record holds the **path**, the **kind**, the **size** and a **digest** —
 * and the file itself stays where the project put it. That is deliberate:
 *
 * - the project's coverage report is **the project's**, and copying it into
 *   the extension's storage would duplicate data the project already owns;
 * - the extension's storage therefore has **no quota to break**, and the only
 *   thing it holds at size is the command's own output, which is bounded.
 *
 * The **digest** is what makes the reference worth something: a reader can
 * tell whether the artefact is still the one the run saw.
 *
 * ## The output is scrubbed before it is stored
 *
 * A test suite prints whatever it prints, and a failing test often prints the
 * thing that broke — which may be a credential. So the collector runs the
 * output through the arena's own credential-shaped scrubber
 * (`redactCredentialShaped`, the same one the LLM adapter uses) **before** it
 * is kept. The shapes it knows are the three that actually turn up: an
 * Anthropic key, a header carrying a key, and a bearer token.
 *
 * **This is reuse, not a copy** (D-056): the extension imports the arena's
 * scrubber rather than writing a second one that would find fewer secrets.
 */

/** What kind of thing an artefact is. */
export type ArtefactKind = 'coverage' | 'junit' | 'html_report' | 'screenshots' | 'log'

/**
 * One artefact the project produced.
 *
 * **The path is relative to the project root**, so the record is portable and
 * cannot carry an absolute path from somebody else's machine.
 */
export type CollectedArtefact = {
  /** What kind of thing it is. */
  readonly kind: ArtefactKind
  /** Where it is, relative to the project root. */
  readonly relativePath: string
  /** **Why it was looked for** — which tool writes it. */
  readonly source: string
  /** How big it is, in bytes. */
  readonly bytes: number
  /** A digest of what was there — the first sixteen hex characters of a sha256. */
  readonly digest: string
}

/**
 * Everything one run gathered.
 *
 * **The output is bounded** — the same bound the executor applies (D-036's
 * rule, the arena's: a command that printed ten megabytes is a command whose
 * evidence is too big to keep, and **the cut says so**).
 */
export type EvidenceBundle = {
  /** The process's exit code; `null` when it was killed. */
  readonly exitCode: number | null
  /** How long it took, in milliseconds. */
  readonly durationMs: number
  /** What it printed on stdout — scrubbed and bounded. */
  readonly stdout: string
  /** What it printed on stderr — scrubbed and bounded. */
  readonly stderr: string
  /** **Was the output cut?** The cut is said, never silent. */
  readonly truncated: boolean
  /** The artefacts the project produced. */
  readonly artefacts: readonly CollectedArtefact[]
}

/**
 * What a probe found at a path.
 *
 * **The seam, so a test need not touch a disk.** The digest is over the
 * artefact's **own bytes** for a file, and over its **sorted list of
 * "path:size"** for a directory — so a directory's digest changes when its
 * contents change, and not when it is merely touched.
 */
export type ProbeResult = {
  /** Is it a file or a directory? */
  readonly kind: 'file' | 'directory'
  /** How many bytes it holds. */
  readonly bytes: number
  /** The digest of what was there. */
  readonly digest: string
}

/**
 * How a path is measured.
 *
 * **It answers `null` when nothing is there** — and "nothing is there" is the
 * answer that matters: an artefact that does not exist is **not recorded**,
 * because evidence that does not exist is never reported as evidence.
 */
export type FileProbe = (absolutePath: string) => Promise<ProbeResult | null>

/**
 * A place an artefact may be found.
 *
 * **Every candidate names the tool that writes it.** The extension does not
 * wander the project's directories looking for anything that looks like
 * evidence — it looks in the **known places**, and it says which tool each
 * place belongs to.
 */
export type ArtefactCandidate = {
  /** What kind of thing it is. */
  readonly kind: ArtefactKind
  /** Where it is, relative to the project root. */
  readonly relativePath: string
  /** **Which tool writes it**, in words. */
  readonly source: string
  /** Does this project declare that tool? */
  readonly appliesTo: (profile: ProjectProfile) => boolean
}

/**
 * The places an artefact may be.
 *
 * **The list is short because the tools are few**, and each entry says which
 * tool it belongs to — so a reader who sees `playwright-report` in the
 * evidence knows exactly who wrote it.
 *
 * **A project that declares none of these tools gets no artefacts**, and the
 * report says so rather than showing an empty list as though something was
 * missing.
 */
export const ARTEFACT_CANDIDATES: readonly ArtefactCandidate[] = [
  {
    kind: 'coverage',
    relativePath: 'coverage',
    source: 'the coverage directory vitest and jest write',
    appliesTo: (profile) => profile.testFramework === 'vitest' || profile.testFramework === 'jest',
  },
  {
    kind: 'html_report',
    relativePath: 'playwright-report',
    source: 'the HTML report playwright writes',
    appliesTo: (profile) => profile.testFramework === 'playwright',
  },
  {
    kind: 'screenshots',
    relativePath: 'test-results',
    source: 'the directory playwright writes its screenshots and traces into',
    appliesTo: (profile) => profile.testFramework === 'playwright',
  },
  {
    kind: 'junit',
    relativePath: 'junit.xml',
    source: 'the JUnit report pytest writes when it is asked for one',
    appliesTo: (profile) => profile.language === 'python',
  },
]

/**
 * Collect the evidence of one run.
 *
 * **The order is the order of the questions**: the output is scrubbed and
 * bounded first (it is the only thing held at size), and then the artefacts
 * are looked for — each one **inside the project root**, or not at all.
 */
export async function collectEvidence(input: {
  /** What the command produced. */
  readonly result: ProcessResult
  /** The project the command ran in. */
  readonly project: ProjectProfile
  /** How a path is measured. */
  readonly probe?: FileProbe
}): Promise<EvidenceBundle> {
  const { result, project } = input

  const stdout = bound(redactCredentialShaped(result.stdout))
  const stderr = bound(redactCredentialShaped(result.stderr))
  const truncated = result.stdout.length > MAX_OUTPUT_CHARS || result.stderr.length > MAX_OUTPUT_CHARS

  const artefacts = await collectArtefacts(project, input.probe)

  return {
    exitCode: result.code,
    durationMs: result.durationMs,
    stdout,
    stderr,
    truncated,
    artefacts,
  }
}

/**
 * Look for the artefacts the project's own tools would have written.
 *
 * **Every candidate is resolved against the project root and checked to be
 * inside it.** A path that would leave the project is refused — the extension
 * reads the project's files and nothing else (the same line the command
 * policy draws for commands).
 */
async function collectArtefacts(
  project: ProjectProfile,
  probe: FileProbe | undefined,
): Promise<readonly CollectedArtefact[]> {
  if (probe === undefined) return []

  const found: CollectedArtefact[] = []
  for (const candidate of ARTEFACT_CANDIDATES) {
    if (!candidate.appliesTo(project)) continue

    const absolute = path.resolve(project.root, candidate.relativePath)
    if (!isInside(project.root, absolute)) continue

    const probed = await probe(absolute)
    if (probed === null) continue

    found.push({
      kind: candidate.kind,
      relativePath: candidate.relativePath,
      source: candidate.source,
      bytes: probed.bytes,
      digest: probed.digest,
    })
  }
  return found
}

/**
 * Is `candidate` inside `root`?
 *
 * **The same rule the command policy uses** (`command-policy.ts`), copied here
 * rather than imported so this module stays free of the planning layer — the
 * two rules are the same rule and both are proved.
 */
export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(candidate))
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

/**
 * Did the command say anything at all?
 *
 * **This is what makes `inconclusive` reachable.** A test runner that printed
 * nothing has not reported anything, and a report that called that *passed*
 * would be claiming a verification that did not happen — the same landmine the
 * arena found in M5.
 *
 * **A typecheck prints nothing when it succeeds**, and that is fine: the
 * expectation says whether the output is part of the verdict, and the
 * expectation is the **kind of check's** business, not this function's.
 */
export function producedOutput(bundle: Pick<EvidenceBundle, 'stdout' | 'stderr'>): boolean {
  return bundle.stdout.trim() !== '' || bundle.stderr.trim() !== ''
}
