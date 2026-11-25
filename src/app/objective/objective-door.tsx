'use client'

import { useCallback, useState } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { PlayerNamePrompt } from '@/app/_components/player-name-prompt'
import { usePlayerName } from '@/app/_components/player-name-store'
import { PlanView } from '@/app/arena/[missionId]/run-panel'
import { approvePlayerName } from '@/domain/arena/player-name'
import { placeholderFor } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'
import type { PreparedPlan } from '@/domain/plans/plan-view'

/**
 * The **objective door** (M11-T1) — the question a person wrote themselves.
 *
 * ## The words are the person's
 *
 * **One field** ✅ ✅ and **no translation** ✅ ✅ (the PM's answer,
 * 2026-11-22 ✅ ✅): the question is written as the person writes it ✅ ✅,
 * in whatever language they write it in ✅ ✅, and it is shown back to them
 * exactly as they wrote it ✅ ✅. The arena's own **labels** are bilingual ✅ ✅
 * — the house's rule ✅ ✅ — but a person's question is **content** ✅ ✅, and
 * translating it would be writing something they did not say ✅ ✅.
 *
 * ## Nothing runs until a person says yes
 *
 * The door asks the **model planner** for a plan ✅ ✅ (the scripted planner
 * refuses — rule 8 ✅ ✅: no fallback, ever ✅ ✅), shows the plan ✅ ✅, and
 * waits ✅ ✅. The browser names the plan by its id ✅ ✅ and never carries a
 * plan of its own making ✅ ✅ (D-044 ✅ ✅), and the server runs **its own
 * copy** of the plan that was shown ✅ ✅ (D-035 ✅ ✅).
 *
 * ## And the target does not move
 *
 * This door changes **the question** ✅ ✅, not **the target** ✅ ✅ — the
 * run happens against the target the arena declares ✅ ✅, and the guard is
 * the same one every run uses ✅ ✅.
 */

type Phase =
  | { kind: 'writing' }
  | { kind: 'preparing' }
  | { kind: 'prepared'; prepared: PreparedPlan }
  | { kind: 'failed'; reason: string }
  | { kind: 'ran'; summary: string }

export function ObjectiveDoor({ language }: { language: RoomLanguage }) {
  const [objective, setObjective] = useState('')
  const [expectations, setExpectations] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'writing' })
  const [name, setName] = useState('')
  const [invalid, setInvalid] = useState(false)
  const { name: remembered, remember } = usePlayerName()

  const askForPlan = useCallback(async (): Promise<void> => {
    setPhase({ kind: 'preparing' })
    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // **The browser names the question** ✅ ✅ — never a plan ✅ ✅
        // (D-044 ✅ ✅). The server builds the plan for it ✅ ✅.
        body: JSON.stringify({
          action: 'prepare',
          objective,
          expectations: expectations
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line !== ''),
        }),
      })
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string; prepared?: PreparedPlan }
        | null

      if (!response.ok || body?.ok !== true || body.prepared === undefined) {
        setPhase({
          kind: 'failed',
          reason: body?.reason ?? `the arena answered ${response.status}`,
        })
        return
      }

      setPhase({ kind: 'prepared', prepared: body.prepared })
    } catch {
      setPhase({ kind: 'failed', reason: 'the arena could not be reached' })
    }
  }, [objective, expectations])

  const confirm = useCallback(async (prepared: PreparedPlan, by: string): Promise<void> => {
    const response = await fetch('/api/runs', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'confirm', planId: prepared.id, by }),
    })
    const body = (await response.json().catch(() => null)) as
      | { ok?: boolean; reason?: string; run?: { summary?: string } }
      | null

    if (!response.ok || body?.ok !== true) {
      setPhase({
        kind: 'failed',
        reason: body?.reason ?? `the arena answered ${response.status}`,
      })
      return
    }

    setPhase({
      kind: 'ran',
      summary:
        body.run?.summary ??
        'the run is over — open its report to see what it found',
    })
  }, [])

  return (
    <div className="space-y-4" data-testid="objective-door">
      <div className="space-y-2">
        <label className="block text-xs text-slate-400" htmlFor="objective-question">
          <Bilingual
            en="What do you want checked?"
            th="อยากให้ตรวจอะไร"
          />
        </label>
        <textarea
          id="objective-question"
          value={objective}
          onChange={(event) => setObjective(event.target.value)}
          rows={4}
          placeholder={placeholderFor('theObjectivePlaceholder', language)}
          className="w-full rounded-lg border border-arena-border bg-arena-inset px-3 py-2 text-sm text-slate-200"
          data-testid="objective-question"
        />
        <p className="max-w-md text-xs text-slate-400">
          <Bilingual
            en="Your own words, in any language. The planner writes the plan for it, and you approve the plan before anything runs."
            th="เขียนด้วยคำของคุณเอง ได้ทุกภาษา ผู้วางแผนจะเขียนแผนให้ และคุณอนุมัติแผนก่อนจะมีอะไรเกิดขึ้น"
          />
        </p>
      </div>

      <div className="space-y-2">
        <label className="block text-xs text-slate-400" htmlFor="objective-expectations">
          <Bilingual
            en="What should be true afterwards? (optional — one per line)"
            th="หลังจากนั้นควรเป็นอย่างไร (ไม่บังคับ — บรรทัดละข้อ)"
          />
        </label>
        <textarea
          id="objective-expectations"
          value={expectations}
          onChange={(event) => setExpectations(event.target.value)}
          rows={3}
          className="w-full rounded-lg border border-arena-border bg-arena-inset px-3 py-2 text-sm text-slate-200"
          data-testid="objective-expectations"
        />
      </div>

      {phase.kind === 'writing' || phase.kind === 'preparing' ? (
        <button
          type="button"
          onClick={() => void askForPlan()}
          disabled={phase.kind === 'preparing' || objective.trim() === ''}
          className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent disabled:opacity-50"
          data-testid="objective-prepare"
        >
          {phase.kind === 'preparing' ? 'Writing the plan…' : 'Write the plan for me'}
        </button>
      ) : null}

      {phase.kind === 'failed' ? (
        <p className="max-w-md text-sm text-arena-warn" role="alert" data-testid="objective-failed">
          {phase.reason}
        </p>
      ) : null}

      {phase.kind === 'prepared' ? (
        <div className="space-y-3" data-testid="objective-controls">
          <p className="max-w-md text-xs text-slate-400">
            <Bilingual
              en="This is the plan for your question. Nothing runs until you confirm it."
              th="นี่คือแผนสำหรับคำถามของคุณ ยังไม่มีอะไรเกิดขึ้นจนกว่าคุณจะอนุมัติ"
            />
          </p>
          <PlanView prepared={phase.prepared} />

          <PlayerNamePrompt remembered={remembered} invalid={invalid} />

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 max-w-sm text-xs text-slate-400">
              Confirmed by
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-slate-200"
                data-testid="objective-confirm-name"
                aria-label="Who confirms the plan"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const approved = approvePlayerName({ field: name, remembered })
                if (!approved.usable) {
                  setInvalid(true)
                  return
                }
                setInvalid(false)
                remember(approved.sent)
                void confirm(phase.prepared, approved.sent)
              }}
              className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
              data-testid="objective-confirm"
            >
              Confirm this plan and run it
            </button>
          </div>
        </div>
      ) : null}

      {phase.kind === 'ran' ? (
        <p className="max-w-md text-sm text-slate-300" data-testid="objective-ran">
          {phase.summary}
        </p>
      ) : null}
    </div>
  )
}
