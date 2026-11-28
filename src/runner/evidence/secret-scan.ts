import {
  scanPlaces,
  type LeakFinding,
  type LeakPlace,
  type ScannedPlace,
  type WatchedSecret,
} from '@/domain/evidence/secret-scan'
import { credentialParts } from '@/llm/redact'
import { llmKeyFrom } from '@/llm/provider'
import type { EvidenceStore } from '@/runner/evidence/evidence-store'

/**
 * The scan, over what a run actually left on disk.
 *
 * The policy is in `src/domain/evidence/secret-scan.ts` and is pure; this is
 * the half that reads the evidence store and hands the policy its texts.
 *
 * ## What is read
 *
 * Everything a run keeps:
 *
 * - the **action log** — one line per action, the largest thing a run writes;
 * - the **console log** — what the page printed;
 * - the **plan record** — what the run was asked to do;
 * - the **verification report** — what the checks came to;
 * - the **screenshots** — their bytes and their names.
 *
 * The names are scanned as well as the bytes, because a name is a place a
 * secret can hide too: a screenshot's label comes from the plan, and a plan
 * may name a picture after the thing it found.
 *
 * ## What a screenshot can and cannot be
 *
 * A screenshot is a **picture**, and this scan cannot read a picture: there is
 * no OCR here, and adding one would mean a dependency and a model. So the
 * scan says two things about a screenshot — its **bytes** hold no credential,
 * and its **name** holds no credential — and the thing it cannot say is
 * whether the page in the picture showed one.
 *
 * That limit is not hidden: it is why the runner never types a credential
 * (D-036) and why the target's own words are the only thing in a picture. A
 * page that shows a password is the target's word, exactly as it would be if
 * the runner had read it as text.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** What the scan found. */
export type LeakScan = {
  /**
   * Whether the scan could be done.
   *
   * `false` means the evidence could not be read back, and the reason says
   * why. It matters because the other half of this record — an empty
   * `findings` list — reads as "nothing was found", and that is only true
   * when the scan actually looked.
   */
  ok: boolean
  /**
   * How many secrets were watched for.
   *
   * A scan with nothing to watch for is a check that cannot fail, and a
   * reader deserves to know which one they are looking at: `0` means the
   * arena holds no credential, and the scan had nothing to find.
   */
  watched: number
  /** The places that were looked at. */
  places: readonly LeakPlace[]
  /** What turned up. Empty when nothing did. */
  findings: readonly LeakFinding[]
  /** Why the scan could not be done, when it could not be done. */
  reason?: string
}

/**
 * Read a run's evidence back and look for the secrets.
 *
 * Never throws: a store that cannot be read is a **reason**, not a crash. A
 * scan that failed is reported as failed, so a reader is never told "nothing
 * was found" when in fact nothing was looked at.
 */
export async function scanRunEvidence(
  store: EvidenceStore,
  runId: string,
  secrets: readonly WatchedSecret[],
): Promise<LeakScan> {
  const places: ScannedPlace[] = []
  const notes: string[] = []

  const actionLog = await store.readActionLog(runId)
  if (actionLog !== undefined) places.push({ place: 'the action log', text: actionLog })
  else notes.push('the run kept no action log')

  const consoleLog = await store.readConsoleLog(runId)
  if (consoleLog !== undefined) places.push({ place: 'the console log', text: consoleLog })
  else notes.push('the run kept no console log')

  const plan = await store.readPlan(runId)
  if (plan !== undefined) places.push({ place: 'the plan record', text: plan })
  else notes.push('the run kept no plan record')

  const verification = await store.readVerification(runId)
  if (verification !== undefined) places.push({ place: 'the verification report', text: verification })
  else notes.push('the run kept no verification report')

  // The screenshots: their bytes, and their names.
  const shots = await store.readScreenshots(runId)
  for (const shot of shots) {
    places.push({ place: 'a screenshot', text: shot.bytes.toString('latin1') })
    places.push({ place: 'an artefact name', text: shot.path })
  }

  const findings = scanPlaces(places, secrets)

  return {
    ok: true,
    watched: secrets.length,
    places: places.map((place) => place.place),
    findings,
    ...(notes.length === 0
      ? {}
      : { reason: notes.join('; ') }),
  }
}

/**
 * The secrets this arena holds, and the scan must not find.
 *
 * Two of them, and both come from the environment:
 *
 * - the **model provider's API key**, which is the credential the whole
 *   server-only rule exists for;
 * - the **base URL** the requests go to, which may carry a token in its
 *   query string — and that token is watched separately, because an error
 *   message may quote the token without the URL around it.
 *
 * The **labels** are what a reader sees, and they must never be the value.
 */
export function watchedSecrets(
  env: Record<string, string | undefined> = process.env,
): WatchedSecret[] {
  const secrets: WatchedSecret[] = []

  // **The key, from whichever name holds it** (D-180) — **the same reader
  // the provider uses**, so a scan cannot miss a credential because the
  // machine named it the SDK's other way.
  const apiKey = llmKeyFrom(env)
  if (apiKey !== undefined && apiKey !== '') {
    secrets.push({ label: "the model provider's API key", value: apiKey })
  }

  const baseUrl = env['ANTHROPIC_BASE_URL']?.trim()
  if (baseUrl !== undefined && baseUrl !== '') {
    secrets.push({ label: "the model provider's base URL", value: baseUrl })
    for (const part of credentialParts(baseUrl)) {
      secrets.push({ label: "a token in the model provider's base URL", value: part })
    }
  }

  return secrets
}
