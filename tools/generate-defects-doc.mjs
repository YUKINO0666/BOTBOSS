/**
 * Regenerate demo/defects.md from the registry in demo/defects.mjs.
 *
 * Why generate rather than hand-write: this document is the human-readable
 * answer key for all fourteen seeded defects. Written by hand it would drift
 * the first time a defect was renamed, and a stale answer key is worse than no
 * answer key — it would describe bugs the demo no longer has.
 *
 * Output is deterministic: no timestamps, no ordering by anything but the
 * registry's own key order. tests/unit/demo-defects.test.ts regenerates and
 * compares, so forgetting to run this fails CI rather than lying quietly.
 *
 * Run: npm run docs:defects
 */

import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

import {
  DEFECTS,
  DEFECT_IDS,
  enabledDefectIds,
  isDefectEnabled,
} from '../demo/defects.mjs'

const OUTPUT = fileURLToPath(new URL('../demo/defects.md', import.meta.url))

/** Escape the characters that would break a markdown table cell.
 * @param {string} text
 * @returns {string} */
function cell(text) {
  return text.replaceAll('|', '\\|')
}

/**
 * Look a defect up, failing loudly if the id list and the registry disagree.
 * `DEFECT_IDS` is `Object.keys(DEFECTS)`, so this should be impossible — which is
 * exactly why it should be an error rather than a silently skipped section.
 *
 * @param {string} id
 */
function defectById(id) {
  const defect = DEFECTS[id]
  if (!defect) throw new Error(`DEFECT_IDS lists ${id}, which is missing from DEFECTS`)
  return defect
}

/**
 * Render the whole document. Split out from the write so that
 * tests/unit/demo-defects-doc.test.ts can compare it against the committed file
 * without touching the working tree.
 *
 * @returns {string}
 */
export function renderDefectsDoc() {
  const BY_AREA = new Map()
  for (const id of DEFECT_IDS) {
    const defect = defectById(id)
    const bucket = BY_AREA.get(defect.area) ?? []
    bucket.push(id)
    BY_AREA.set(defect.area, bucket)
  }

  /** @type {{easy: number, medium: number, hard: number}} */
  const counts = { easy: 0, medium: 0, hard: 0 }
  for (const id of DEFECT_IDS) {
    const difficulty = defectById(id).difficulty
    counts[difficulty] += 1
  }

  const lines = []

  lines.push('# Seeded defects in the demo store')
  lines.push('')
  lines.push('<!-- GENERATED FILE — do not edit by hand. Run `npm run docs:defects`. -->')
  lines.push('')
  lines.push('Every defect below is a deliberate bug in the site under test. They are the')
  lines.push('product. The demo is built correct first and verified correct by')
  lines.push('`tests/unit/demo-store.test.ts`; these are switched on one at a time, each with')
  lines.push('a characterisation test in `tests/unit/demo-defects.test.ts` that asserts the')
  lines.push('**wrong** behaviour, so that silently fixing one breaks the build.')
  lines.push('')
  lines.push('**This file is not served to the arena and the runner never reads it.** It lives')
  lines.push('in `demo/`, which is outside `src/`, and nothing in `src/` imports it.')
  lines.push('')
  // Computed, never written by hand: this line was once hardcoded as "all
  // defects ship disabled", which silently became a lie the first time a
  // mission went live — and a generated answer key that lies is worse than one
  // that is out of date, because it is regenerated on demand and looks current.
  const shippedOn = enabledDefectIds()
  lines.push(
    shippedOn.length === 0
      ? '**No defect is enabled.** `npm run demo` runs a correct store.'
      : `**${shippedOn.length} of ${DEFECT_IDS.length} defects ship enabled:** ` +
        shippedOn.map((id) => `\`${id}\``).join(', ') +
        '. Everything else runs correct, so a mission whose environment is not ' +
        'deployed shows a store that behaves correctly rather than one that breaks in a ' +
        'designed way.',
  )
  lines.push('')
  lines.push('| | Count |')
  lines.push('| --- | --- |')
  lines.push(`| Total | ${DEFECT_IDS.length} |`)
  lines.push(`| Easy | ${counts.easy} |`)
  lines.push(`| Medium | ${counts.medium} |`)
  lines.push(`| Hard | ${counts.hard} |`)
  lines.push('')
  lines.push('## Security scope')
  lines.push('')
  lines.push('Five defects touch authentication and session handling. They are only safe')
  lines.push('while every one of these holds. Treat these as preconditions rather than')
  lines.push('permissions — this document grants no authorisation to weaken anything:')
  lines.push('')
  lines.push('- the demo binds `127.0.0.1` only;')
  lines.push('- every account, password and address in the demo is invented;')
  lines.push('- `POST /__test__/reset` (with the `X-Demo-Reset: 1` header) wipes all of it;')
  lines.push("- the arena never sends the demo's credentials anywhere — it drives a browser")
  lines.push('  against a loopback origin and nothing else.')
  lines.push('')
  lines.push('If the demo is ever bound to a routable interface, disable those five first.')
  lines.push('')
  lines.push('Nothing in this document authorises weakening anything. If any precondition')
  lines.push('above stops holding, these five defects must be switched off.')
  lines.push('')
  lines.push('## Index')
  lines.push('')
  lines.push('| Id | Area | Difficulty | Enabled | Surfaced by |')
  lines.push('| --- | --- | --- | --- | --- |')
  for (const [area, ids] of BY_AREA) {
    for (const id of ids) {
      const defect = defectById(id)
      lines.push(
        `| \`${id}\` | ${cell(area)} | ${defect.difficulty} | ${
          isDefectEnabled(id) ? '**yes**' : 'no'
        } | ${defect.missions.map((m) => `\`${m}\``).join(', ')} |`,
      )
    }
  }
  lines.push('')

  for (const [area, ids] of BY_AREA) {
    lines.push(`## ${area}`)
    lines.push('')
    for (const id of ids) {
      const defect = defectById(id)
      lines.push(`### \`${id}\` — ${defect.titleEn}`)
      lines.push('')
      lines.push(`**${defect.titleTh}**`)
      lines.push('')
      lines.push(`- **Difficulty:** ${defect.difficulty}`)
      lines.push(`- **Mission:** ${defect.missions.map((m) => `\`${m}\``).join(', ')}`)
      lines.push(`- **Expected:** ${defect.expected}`)
      lines.push(`- **Actual:** ${defect.actual}`)
      lines.push(`- **Reproduction:** ${defect.repro}`)
      lines.push('')
    }
  }

  return `${lines.join('\n')}\n`
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

// Guarded so the module can be imported by the staleness test without writing
// the file as a side effect of being loaded.
if (invokedDirectly) {
  writeFileSync(OUTPUT, renderDefectsDoc(), 'utf8')
  console.log(`Wrote ${OUTPUT} (${DEFECT_IDS.length} defects)`)
}