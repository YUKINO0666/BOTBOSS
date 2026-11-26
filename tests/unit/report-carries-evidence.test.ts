import { DEFAULT_BRAND_NAME_EN } from '@/domain/arena/brand'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { listEvidence, resolveInside, saveEvidence } from '@/db/repositories/evidence'
import { saveMission } from '@/db/repositories/missions'
import { saveRun } from '@/db/repositories/runs'
import { formatActionLogEntry, summariseAction } from '@/domain/evidence/action-log'
import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import { localScope, scopeOf } from '@/domain/people/scope'
import { buildRunReport } from '@/domain/reports/build-report'
import {
  MAX_CARRIED_EVIDENCE,
  type ReportEvidenceInput,
} from '@/domain/reports/evidence-content'
import { toExportedJson, toExportedMarkdown } from '@/domain/reports/export'
import type { StoredCheck, StoredMission, StoredRun, StoredStep } from '@/domain/reports/records'
import { EVIDENCE_WITHOUT_NOTES } from '@/domain/reports/vocabulary'

/**
 * The report **carries** the evidence (the gap in LIMITATIONS §3.3).
 *
 * The report used to *name* the evidence — its id, its type, its path, its
 * description — and the reader **opened the files**. These tests are about
 * the change that closed that gap, and about the four guards that keep it
 * honest:
 *
 * 1. **the words appear** — a reader of the report (or of the exported JSON
 *    or Markdown) sees what the evidence showed;
 * 2. **a typed value never does** — what the runner typed never reaches the
 *    evidence (D-036), so nothing carried here can be a password;
 * 3. **a credential never does** — the report is a new way out of the
 *    machine, so the words are looked for before they are carried (D-050);
 * 4. **a picture's bytes never do** — a screenshot is named and referenced,
 *    never embedded;
 *
 * and the rule that makes them all honest: **the cut limit is announced**, so
 * a reader cannot argue from a fragment.
 */

const mission: StoredMission = {
  id: 'm1-price-check',
  title: 'The Price is Right',
  description: 'the price mission',
  objective: 'check whether the total shown is the total paid',
  targetType: 'demo',
  difficulty: 'easy',
  createdAt: 1_700_000_000_000,
}

const run: StoredRun = {
  id: 'run-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verifying',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 2,
  resultSummary: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran to the end',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the project',
}

const steps: StoredStep[] = [
  {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    agentRole: 'runner',
    actionType: 'navigate',
    sanitizedActionInput: '{"type":"navigate","url":"http://127.0.0.1:3101/cart"}',
    status: 'ok',
    actualOutcome: 'ended at http://127.0.0.1:3101/cart',
  },
]

const check: StoredCheck = {
  id: 'check-1',
  runId: 'run-1',
  index: 1,
  kind: 'amounts_match',
  strength: 'rule',
  verdict: 'fail',
  reason: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  evidenceCount: 2,
}

/** The digest the runner uses, so the log this test writes is the real one. */
const fingerprint = (value: string): string =>
  [...value].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 7).toString(16)

/** The password a plan typed into the login form. */
const TYPED = 'correct-horse-battery-staple'

/**
 * The action log, written the way the runner writes it.
 *
 * **The real `summariseAction`**, so the test is about the log the arena
 * keeps and not about a log written to suit the test.
 */
const actionLogText = [
  formatActionLogEntry({
    at: 1_700_000_000_100,
    action: summariseAction(
      { type: 'navigate', url: 'http://127.0.0.1:3101/cart' },
      fingerprint,
    ),
    outcome: { status: 'ok', result: { type: 'navigate', finalUrl: 'http://127.0.0.1:3101/cart', hops: [] } },
  }),
  formatActionLogEntry({
    at: 1_700_000_000_200,
    action: summariseAction(
      { type: 'fill', selector: '#password', text: TYPED },
      fingerprint,
    ),
    outcome: { status: 'ok', result: { type: 'fill', selector: '#password' } },
  }),
  formatActionLogEntry({
    at: 1_700_000_000_300,
    action: summariseAction({ type: 'read_text', selector: '#total' }, fingerprint),
    outcome: {
      status: 'ok',
      result: {
        type: 'read_text',
        selector: '#total',
        text: { excerpt: '823.90', length: 6, fingerprint: fingerprint('823.90'), truncated: false },
      },
    },
  }),
].join('\n')

/** The evidence rows a run keeps. */
const actionLogEvidence: ReportEvidenceInput = {
  id: 'evidence-1',
  runId: 'run-1',
  type: 'action-log',
  relativePath: 'runs/run-1/actions.jsonl',
  description: 'action-log — 2048 bytes',
  createdAt: 1_700_000_000_400,
  text: actionLogText,
}

const screenshotEvidence: ReportEvidenceInput = {
  id: 'evidence-2',
  runId: 'run-1',
  stepId: 'step-1',
  type: 'screenshot',
  relativePath: 'runs/run-1/screenshots/cart.png',
  description: 'screenshot — 40960 bytes',
  createdAt: 1_700_000_000_500,
  text: 'PNG-BYTES-MUST-NEVER-BE-CARRIED',
}

/** The arena's own credential — the thing a report must not carry. */
const SECRET = 'sk-ant-the-arena-key-must-not-leave'
const watched: WatchedSecret[] = [
  { label: "the model provider's API key", value: SECRET },
]

function aReport(evidence: readonly ReportEvidenceInput[], secrets?: readonly WatchedSecret[]) {
  return buildRunReport({
    run,
    mission,
    steps,
    checks: [check],
    evidence,
    ...(secrets === undefined ? {} : { watchedSecrets: secrets }),
  })
}

describe('the report carries the evidence', () => {
  it('shows what the evidence said', () => {
    const report = aReport([actionLogEvidence], [])

    const content = report.evidence[0]?.content
    expect(content?.kind).toBe('words')
    if (content?.kind !== 'words') throw new Error('the evidence was not carried')
    expect(content.text).toContain('823.90')
    expect(content.text).toContain('http://127.0.0.1:3101/cart')
    expect(content.truncated).toBe(false)
  })

  it('never carries what the runner typed (D-036)', () => {
    const report = aReport([actionLogEvidence], [])

    // The typed text is not in the log — the log keeps a length and a digest
    // — so nothing the report carries can be the password.
    expect(JSON.stringify(report)).not.toContain(TYPED)
    const content = report.evidence[0]?.content
    if (content?.kind !== 'words') throw new Error('the evidence was not carried')
    expect(content.text).toContain(`"length":${TYPED.length}`)
    expect(content.text).toContain('"fingerprint"')
  })

  it('never carries a credential (D-050)', () => {
    const leaky: ReportEvidenceInput = {
      ...actionLogEvidence,
      text: `the page printed ${SECRET} and the run carried on`,
    }

    const report = aReport([leaky], watched)

    expect(JSON.stringify(report)).not.toContain(SECRET)
    const content = report.evidence[0]?.content
    expect(content?.kind).toBe('no words')
    if (content?.kind !== 'no words') throw new Error('the evidence was carried')
    expect(content.reason).toBe('a credential')
    // The **label** is named, never the value (D-050).
    expect(content.note?.en).toContain("the model provider's API key")
    expect(content.note?.en).not.toContain(SECRET)
    // **And the Thai is there too** ✅ ✅ — the room draws **one** language at
    // a time ✅ ✅ ⇒ and the two halves must say the **same** thing ✅ ✅ ⇒ so
    // the Thai is checked too ✅ ✅ — and it **never** carries the secret ✅ ✅
    // (D-050 ✅ ✅).
    expect(content.note?.th).not.toBe('')
    expect(content.note?.th).not.toContain(SECRET)
  })

  it('never carries a picture’s bytes', () => {
    const report = aReport([screenshotEvidence], [])

    expect(JSON.stringify(report)).not.toContain('PNG-BYTES-MUST-NEVER-BE-CARRIED')
    const content = report.evidence[0]?.content
    expect(content?.kind).toBe('no words')
    if (content?.kind !== 'no words') throw new Error('the picture was carried')
    expect(content.reason).toBe('a picture')
  })

  it('announces the cut, so a reader cannot argue from a fragment', () => {
    const long: ReportEvidenceInput = {
      ...actionLogEvidence,
      text: 'x'.repeat(MAX_CARRIED_EVIDENCE + 500),
    }

    const report = aReport([long], [])

    const content = report.evidence[0]?.content
    if (content?.kind !== 'words') throw new Error('the evidence was not carried')
    expect(content.truncated).toBe(true)
    expect(content.text).toHaveLength(MAX_CARRIED_EVIDENCE)
    expect(content.note?.en).toContain(String(MAX_CARRIED_EVIDENCE))
    expect(content.note?.en).toContain(String(MAX_CARRIED_EVIDENCE + 500))
    // **And the Thai says the same numbers** ✅ ✅ — the numbers are the
    // record's own ✅ ✅ ⇒ and a Thai reader must see them too ✅ ✅.
    expect(content.note?.th).toContain(String(MAX_CARRIED_EVIDENCE))
    expect(content.note?.th).toContain(String(MAX_CARRIED_EVIDENCE + 500))
  })

  it('carries nothing when nobody said what to look for', () => {
    const report = aReport([actionLogEvidence])

    const content = report.evidence[0]?.content
    expect(content?.kind).toBe('no words')
    if (content?.kind !== 'no words') throw new Error('the evidence was carried')
    expect(content.reason).toBe('not scanned')
  })

  it('says when the file is not in the store any more', () => {
    const pruned: ReportEvidenceInput = { ...actionLogEvidence }
    delete pruned.text

    const report = aReport([pruned], [])

    const content = report.evidence[0]?.content
    if (content?.kind !== 'no words') throw new Error('the evidence was carried')
    expect(content.reason).toBe('not in the store')
  })

  it('says what happened in words the code holds, and not in words of its own', () => {
    const report = aReport([screenshotEvidence], [])

    const content = report.evidence[0]?.content
    if (content?.kind !== 'no words') throw new Error('the picture was carried')
    expect(Object.values(EVIDENCE_WITHOUT_NOTES)).toContain(content.note)
  })

  it('exports the same words the report holds (D-114)', () => {
    const report = aReport([actionLogEvidence], [])

    const json = JSON.parse(toExportedJson(report))
    // **The words the report holds** ✅ ✅ — and the file carries the very
    // same ones ✅ ✅ (D-114 ✅ ✅): the export is a view of the report ✅ ✅,
    // never a second copy of it ✅ ✅.
    const content = report.evidence[0]?.content
    if (content?.kind !== 'words') throw new Error('the action log was not carried')
    expect(json.evidence[0].content.text).toBe(content.text)

    const markdown = toExportedMarkdown(report, DEFAULT_BRAND_NAME_EN, 'en')
    expect(markdown).toContain('823.90')
    expect(markdown).not.toContain(TYPED)
    expect(markdown).not.toContain(SECRET)
  })
})

// --- the repository: the words are read back, and the read names its person ---

let root = ''
let db: Db

afterEach(async () => {
  db?.close()
  db = undefined as unknown as Db
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-evidence-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

/** The scope these fixtures are read through (M8-T2). */
const scope = localScope('local')

describe('the evidence read', () => {
  it('reads the words back, and names the owner in the same statement (M8-T2)', async () => {
    const database = await aDatabase()
    const store = path.join(root, 'store')
    await mkdir(path.join(store, 'runs', 'run-1'), { recursive: true })
    await writeFile(
      path.join(store, 'runs', 'run-1', 'actions.jsonl'),
      'the run went here\n',
      'utf8',
    )

    saveMission(database, mission)
    saveRun(database, { ...run })
    saveEvidence(database, [
      {
        id: 'evidence-1',
        runId: 'run-1',
        type: 'action-log',
        relativePath: 'runs/run-1/actions.jsonl',
        description: 'action-log — 21 bytes',
        createdAt: 1_700_000_000_400,
      },
    ])

    const rows = listEvidence(database, 'run-1', scope, { root: store })
    expect(rows).toHaveLength(1)
    expect(rows[0]?.text).toBe('the run went here\n')

    // **The owner is the question.** A person in the room does not see a row
    // that belongs to nobody (M8-T2, D-071).
    const ada = scopeOf({ id: 'ada', isLocal: false })
    expect(listEvidence(database, 'run-1', ada, { root: store })).toHaveLength(0)
  })

  it('never reads a picture’s bytes', async () => {
    const database = await aDatabase()
    const store = path.join(root, 'store')
    await mkdir(path.join(store, 'runs', 'run-1', 'screenshots'), { recursive: true })
    await writeFile(
      path.join(store, 'runs', 'run-1', 'screenshots', 'cart.png'),
      'PNG-BYTES-MUST-NEVER-BE-CARRIED',
      'utf8',
    )

    saveMission(database, mission)
    saveRun(database, { ...run })
    saveEvidence(database, [
      {
        id: 'evidence-2',
        runId: 'run-1',
        type: 'screenshot',
        relativePath: 'runs/run-1/screenshots/cart.png',
        description: 'screenshot — 33 bytes',
        createdAt: 1_700_000_000_500,
      },
    ])

    const rows = listEvidence(database, 'run-1', scope, { root: store })
    expect(rows[0]?.text).toBeUndefined()
  })

  it('refuses a path that leaves the store’s root', async () => {
    const database = await aDatabase()
    const store = path.join(root, 'store')
    await mkdir(store, { recursive: true })
    await writeFile(path.join(root, 'outside.jsonl'), 'should never be read\n', 'utf8')

    saveMission(database, mission)
    saveRun(database, { ...run })
    saveEvidence(database, [
      {
        id: 'evidence-3',
        runId: 'run-1',
        type: 'action-log',
        relativePath: '../outside.jsonl',
        description: 'action-log — 1 bytes',
        createdAt: 1_700_000_000_600,
      },
    ])

    const rows = listEvidence(database, 'run-1', scope, { root: store })
    expect(rows[0]?.text).toBeUndefined()
    expect(resolveInside(store, '../outside.jsonl')).toBeNull()
  })
})
