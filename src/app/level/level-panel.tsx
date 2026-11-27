'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { useLiveProgress } from '@/app/_components/live-progress'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'
import { roomCopyFor, roomCopyWithFor } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'
import { APP_KINDS, playableAppKinds, type AppKindId } from '@/domain/rogue/app-kinds'
import type { PublicLevel } from '@/domain/rogue/public-level'

/**
 * The level's door, as the browser sees it (M9-T10).
 *
 * Three steps, in the order D-035 puts them in:
 *
 * 1. **Prepare** — the server draws a level, arms the **app** for it, and
 *    writes a plan down. The level and the plan come back here **to be read**.
 *    **Nothing runs.**
 * 2. **Confirm** — the browser names the plan it approves and the name of the
 *    person approving it. The server runs **its own copy** of that plan, in
 *    the app it armed.
 * 3. **The result** — what the run found, and what it checked.
 *
 * The browser never sends a plan: the digest is a hash and not a secret, so a
 * client that could send a plan with a matching digest could send a plan of
 * its own making and the approval would be a formality (D-044).
 *
 * ## What the browser is shown, and what it is not
 *
 * The level's **public** face only: the boss's name, its area, its difficulty
 * and the promise it makes — never the family it belongs to, which is the
 * answer to *"which fault is this?"* (D-072 §5). The world's name is not shown
 * either: it is a capability, and a capability has no business in a browser
 * (D-079).
 */

/**
 * One item the person may carry into the next level (M9-T29).
 *
 * **A plain shape** ✅ ✅ — the id ✅ ✅ and the name ✅ ✅ — and **only** the
 * items the person has earned ✅ ✅ ✅. The door **checks** it ✅ ✅ ✅, so
 * this list is a convenience ✅ ✅ and not the permission ✅ ✅ ✅ ✅.
 */
type CarryableItem = {
  id: string
  name: string
}

/**
 * The apps a level of them can be **played** today.
 *
 * **The catalogue's own answer** (D-110) — the flag says the app has walks ✅,
 * and a test holds that flag to the server's own table ✅, so the room's choice
 * cannot drift from what can actually be played ✅. The apps with no walks yet
 * are **not** offered: the door would refuse them, in their own words ✅, and a
 * button that always refuses is a button that lies.
 */
const PLAYABLE_APPS = playableAppKinds()

/** Where the level's door is. */
type LevelPhase =
  /** Nothing has been asked for. */
  | { kind: 'idle' }
  /** A level is being drawn and the app is being armed. */
  | { kind: 'preparing' }
  /** A level and its plan are on the table, waiting for an approval. */
  | { kind: 'prepared'; prepared: PreparedPlan; level: PublicLevel; levelId: string }
  /** The run is happening. */
  | { kind: 'running'; prepared: PreparedPlan; level: PublicLevel; levelId: string }
  /** The run is over. */
  | { kind: 'done'; prepared: PreparedPlan; level: PublicLevel; levelId: string; run: RunSummary }
  /** Something was refused, and it is said in words. */
  | { kind: 'failed'; reason: string }

/** What the server answered to a prepare. */
type PreparedAnswer = {
  ok?: boolean
  reason?: string
  prepared?: PreparedPlan
  level?: PublicLevel
  levelId?: string
}

export function LevelPanel({
  carryable,
  language,
}: {
  carryable: readonly CarryableItem[]
  /** The reader's language ✅ ✅ — the room draws **one** at a time ✅ ✅ (D-159 ✅ ✅). */
  language: RoomLanguage
}) {
  const [phase, setPhase] = useState<LevelPhase>({ kind: 'idle' })
  const [name, setName] = useState('the tester')
  // **The project under test** (D-110) — the person names the app ✅, and the
  // door plays the app they named ✅.
  const [app, setApp] = useState<AppKindId>(PLAYABLE_APPS[0] ?? 'shop')
  // **The item the run will carry** (M9-T29) ✅ — the person's own ✅ ✅, and
  // the door **checks** it ✅ ✅ (a client that names an item it has not
  // earned is refused ✅ ✅ ✅ ✅).
  const [itemId, setItemId] = useState('')

  // The one watch on the run. It asks only while the run is happening, and it
  // stops when the run is over — the route answers 404 then.
  const levelId = phase.kind === 'running' ? phase.levelId : undefined
  const live = useLiveProgress('level', levelId, phase.kind === 'running')

  // **The app's own name, in the reader's language** ✅ ✅ — the app kind holds
  // both halves ✅ ✅ ⇒ ⇒ and the room draws **one** at a time ✅ ✅ (D-159 ✅ ✅)
  // ⇒ ⇒ so the button names the app the reader is reading about ✅ ✅ ⇒ ⇒ and
  // never the English name in a Thai room ✅ ✅ ✅ ✅.
  const appName = language === 'th' ? APP_KINDS[app].label.th : APP_KINDS[app].label.en

  const prepare = useCallback(async (): Promise<void> => {
    setPhase({ kind: 'preparing' })

    try {
      const response = await fetch('/api/levels', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'prepare',
          app,
          // **The item** ✅ ✅ — and **nothing** when there is none ✅ ✅: the
          // request says what it means ✅ ✅ ✅.
          ...(itemId === '' ? {} : { itemId }),
        }),
      })
      const body = (await response.json().catch(() => null)) as PreparedAnswer | null

      if (
        !response.ok ||
        body?.ok !== true ||
        body.prepared === undefined ||
        body.level === undefined ||
        body.levelId === undefined
      ) {
        setPhase({
          kind: 'failed',
          reason:
            body?.reason ??
            roomCopyWithFor('arenaAnswered', { status: response.status }, language),
        })
        return
      }

      setPhase({
        kind: 'prepared',
        prepared: body.prepared,
        level: body.level,
        levelId: body.levelId,
      })
    } catch {
      setPhase({ kind: 'failed', reason: roomCopyFor('arenaNotReached', language) })
    }
  }, [app, itemId, language])

  const confirm = useCallback(
    async (prepared: PreparedPlan, level: PublicLevel, id: string): Promise<void> => {
      setPhase({ kind: 'running', prepared, level, levelId: id })

      try {
        const response = await fetch('/api/levels', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'confirm', planId: prepared.id, by: name }),
        })
        const body = (await response.json().catch(() => null)) as
          | { ok?: boolean; reason?: string; run?: RunSummary }
          | null

        if (!response.ok || body?.ok !== true || body.run === undefined) {
          setPhase({
            kind: 'failed',
            reason:
            body?.reason ??
            roomCopyWithFor('arenaAnswered', { status: response.status }, language),
          })
          return
        }

        setPhase({ kind: 'done', prepared, level, levelId: id, run: body.run })
      } catch {
        setPhase({ kind: 'failed', reason: roomCopyFor('arenaNotReached', language) })
      }
    },
    [name, language],
  )

  const level = phase.kind === 'prepared' || phase.kind === 'running' || phase.kind === 'done' ? phase.level : undefined

  return (
    <div className="arena-panel p-6" data-testid="level-panel">
      {phase.kind === 'failed' ? (
        <div className="space-y-3" data-testid="level-failed">
          <p className="text-sm text-arena-warn" data-testid="level-error">
            {phase.reason}
          </p>
          <button
            type="button"
            onClick={() => void prepare()}
            className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
            data-testid="level-prepare"
          >
            <RoomCopyText name="levelDrawAnother" className="text-sm font-semibold text-arena-accent" />
          </button>
        </div>
      ) : null}

      {phase.kind === 'idle' || phase.kind === 'preparing' ? (
        <div className="space-y-3" data-testid="level-idle">
          {/*
            **The project under test** (D-110) — the person names the app ✅, and
            only the apps that can be **played** are offered ✅.
          */}
          <div className="space-y-1" data-testid="level-apps">
            <RoomCopyText
              name="levelWhatAreWeTesting"
              className="text-xs text-slate-400"
              wrapClassName="w-full"
            />
            <div className="flex flex-wrap gap-2">
              {PLAYABLE_APPS.map((id) => {
                const chosen = app === id
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={phase.kind === 'preparing'}
                    aria-pressed={chosen}
                    onClick={() => setApp(id)}
                    className={
                      chosen
                        ? 'arena-action rounded-lg border border-arena-accent px-3 py-1 text-sm font-semibold text-arena-accent'
                        : 'rounded-lg border border-arena-border px-3 py-1 text-sm text-slate-300 hover:border-arena-accent'
                    }
                    data-testid={`level-app-${id}`}
                  >
                    {APP_KINDS[id].label.en}
                    <span className="ml-2 text-xs text-slate-400">{APP_KINDS[id].label.th}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/*
            **The item the run will carry** (M9-T29) ✅ — the person's own ✅
            ✅, and **only** what they have earned ✅ ✅ ✅. The door checks it
            ✅ ✅ — a name the person does not hold is refused ✅ ✅ ✅ ✅.
          */}
          <div className="space-y-1" data-testid="level-items">
            <RoomCopyText
              name="levelWhatDoYouCarry"
              className="text-xs text-slate-400"
              wrapClassName="w-full"
            />
            <select
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
              disabled={phase.kind === 'preparing'}
              className="w-full max-w-sm rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-slate-200"
              data-testid="level-item-choice"
              aria-label={roomCopyFor('levelItemTheRunCarries', language)}
            >
              {/* **The empty choice is the room's own word** ✅ ✅ — and an
                  `<option>` may hold **text only** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the half
                  the reader is reading is **chosen** ✅ ✅ ⇒ ⇒ and never an
                  English word in a Thai room ✅ ✅ ✅ ✅. */}
              <option value="">{roomCopyFor('levelCarryNothing', language)}</option>
              {carryable.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={phase.kind === 'preparing'}
            onClick={() => void prepare()}
            className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent disabled:opacity-50"
            data-testid="level-prepare"
          >
            {phase.kind === 'preparing'
              ? roomCopyFor('levelDrawing', language)
              : roomCopyWithFor('levelDrawA', { app: appName }, language)}
          </button>
          <RoomCopyText
            name="levelEveryPlaythrough"
            className="max-w-md text-xs text-slate-400"
          />
        </div>
      ) : null}

      {level !== undefined ? <LevelBrief level={level} /> : null}

      {phase.kind === 'prepared' ? (
        <div className="mt-4 space-y-3" data-testid="level-prepared">
          <LevelPlanView prepared={phase.prepared} />

          {/*
            **The item the plan carries** ✅ ✅ — and the person approves the
            plan **with** it ✅ ✅ (D-073 §3's rule 1 ✅ ✅: one item is
            equipped for a run ✅ ✅). The words are the **view's** ✅ ✅ — the
            item's name ✅ ✅, what it gives ✅ ✅ and its boundary ✅ ✅ ✅ ✅.
          */}
          {phase.prepared.item === undefined ? null : (
            <div className="space-y-1" data-testid="level-prepared-item">
              <p className="text-xs font-semibold text-slate-200">
                <RoomCopyText
                  name="levelTheRunCarries"
                  values={{ name: phase.prepared.item.name }}
                  className="text-xs font-semibold text-slate-200"
                />
              </p>
              <p className="max-w-md text-xs text-slate-400" data-testid="level-prepared-item-gives">
                <RoomCopyText
                  name="levelItGives"
                  values={{ gives: phase.prepared.item.gives }}
                  className="max-w-md text-xs text-slate-400"
                />
              </p>
              <p
                className="max-w-md text-xs text-slate-400"
                data-testid="level-prepared-item-boundary"
              >
                {phase.prepared.item.boundary}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 max-w-sm text-xs text-slate-400">
              <RoomCopyText name="planConfirmedBy" className="text-xs text-slate-400" />
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-slate-200"
                data-testid="level-confirm-name"
                aria-label={roomCopyFor('planWhoConfirms', language)}
              />
            </label>
            <button
              type="button"
              onClick={() => void confirm(phase.prepared, phase.level, phase.levelId)}
              className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
              data-testid="level-confirm"
            >
              <RoomCopyText
                name="levelConfirmAndPlay"
                className="text-sm font-semibold text-arena-accent"
              />
            </button>
          </div>

          <RoomCopyText name="levelPlanHasNotRun" className="max-w-md text-xs text-slate-400" />
        </div>
      ) : null}

      {phase.kind === 'running' ? (
        <div className="mt-4 space-y-2" data-testid="level-running">
          <p className="text-sm font-semibold text-arena-accent" data-testid="level-running-text">
            <RoomCopyText
              name="levelExplorerIsWalking"
              className="text-sm font-semibold text-arena-accent"
            />
          </p>
          <p className="max-w-md text-xs text-slate-400">
            <RoomCopyText
              name="levelRealBrowserIsOpen"
              values={{ origin: phase.prepared.origin }}
              className="max-w-md text-xs text-slate-400"
            />
            {live === undefined ? null : (
              <RoomCopyText
                name="levelActionsSoFar"
                values={{ count: live.actions.length }}
                className="max-w-md text-xs text-slate-400"
              />
            )}
          </p>
        </div>
      ) : null}

      {phase.kind === 'done' ? (
        <div className="mt-4 space-y-3" data-testid="level-done">
          <p className="text-sm font-semibold" data-testid="level-status">
            <RoomCopyText
              name="levelRunFinished"
              values={{ status: phase.run.status }}
              className="text-sm font-semibold"
            />
          </p>
          <p className="max-w-md text-sm text-slate-300" data-testid="level-summary">
            {phase.run.summary}
          </p>
          {phase.run.classification !== undefined ? (
            <p className="max-w-md text-sm" data-testid="level-classification">
              {phase.run.classification}
            </p>
          ) : (
            <p className="max-w-md text-sm text-slate-400" data-testid="level-classification">
              <RoomCopyText
                name="levelNothingEstablished"
                className="max-w-md text-sm text-slate-400"
              />
            </p>
          )}
          <ul className="space-y-1" data-testid="level-checks">
            {phase.run.checks.map((check) => (
              <li key={check.index} className="max-w-md text-xs text-slate-300">
                <span className="font-semibold">{check.verdict}</span> — {check.says}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/runs/${phase.run.runId}`}
              className="text-arena-accent hover:underline"
              data-testid="level-report-link"
            >
              <RoomCopyText name="levelSeeTheReport" className="text-arena-accent" />
            </Link>
            <button
              type="button"
              onClick={() => void prepare()}
              className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
              data-testid="level-prepare"
            >
              <RoomCopyText
                name="levelDrawAnother"
                className="text-sm font-semibold text-arena-accent"
              />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/**
 * The level's public face.
 *
 * The boss's **brief**: its name, its area, its difficulty and the promise it
 * makes. The family it belongs to is not here — that is the answer to *"which
 * fault is this?"*, and it stays on the server (D-072 §5).
 */
function LevelBrief({ level }: { level: PublicLevel }) {
  const brief = level.brief
  return (
    <section className="mt-4 space-y-2" data-testid="level-brief">
      <p className="text-xs font-semibold text-arena-accent" data-testid="level-brief-code">
        {brief.code} · {brief.area} · {brief.difficulty}
      </p>
      {/* The pair is written out rather than handed to `Bilingual`: the English
          side is a heading, and a heading is not phrasing content, so it
          cannot live inside the pair's `span`. **Both sides carry a `lang`**
          ✅ ✅ (2026-11-22 ✅ ✅) — the room draws **one** of them ✅ ✅, and
          the `lang` is what tells it which ✅ ✅. */}
      <div className="arena-pair">
        <h2 className="text-lg font-semibold" lang="en" data-testid="level-brief-title">
          {brief.titleEn}
        </h2>
        <p className="text-lg font-semibold" lang="th" data-testid="level-brief-title-th">
          {brief.titleTh}
        </p>
      </div>
      <Bilingual
        en={level.objectiveEn}
        th={level.objectiveTh}
        className="max-w-md text-sm text-slate-300"
        wrapClassName="mt-2"
      />
      <Bilingual
        en={brief.guaranteeEn}
        th={brief.guaranteeTh}
        className="max-w-md text-xs text-slate-400"
        wrapClassName="mt-2"
      />
    </section>
  )
}

/**
 * The plan, as the person approving it sees it.
 *
 * The text a plan types is not here (D-036): the thing a plan types into a
 * login form is a password.
 */
function LevelPlanView({ prepared }: { prepared: PreparedPlan }) {
  const steps = useMemo(() => prepared.steps, [prepared.steps])
  return (
    <div className="rounded-lg border border-arena-border p-3" data-testid="level-plan">
      <p className="text-xs font-semibold text-slate-200">
        <RoomCopyText
          name="levelThePlanFor"
          values={{
            missionId: prepared.missionId,
            plannerMode: prepared.plannerMode,
            origin: prepared.origin,
          }}
          className="text-xs font-semibold text-slate-200"
        />
      </p>
      <p className="mt-1 max-w-md text-xs text-slate-400">
        {prepared.readOnly ? (
          <RoomCopyText name="levelPlanOnlyLooks" className="max-w-md text-xs text-slate-400" />
        ) : (
          <RoomCopyText
            name="levelPlanMayChange"
            values={{ write: prepared.risk.write, read: prepared.risk.read }}
            className="max-w-md text-xs text-slate-400"
          />
        )}
      </p>
      <ol className="mt-2 space-y-1" data-testid="level-plan-steps">
        {steps.map((step) => (
          <li key={step.index} className="max-w-md text-xs text-slate-300">
            <span className="text-slate-400">{step.index}.</span>{' '}
            <code>
              <Bilingual en={step.action} th={step.actionTh ?? step.action} />
            </code>
            {step.target ? <span className="text-slate-400"> — {step.target}</span> : null}
            {step.why ? (
              <span className="text-slate-400">
                {' · '}
                <Bilingual en={step.why} th={step.whyTh ?? step.why} />
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      <ul className="mt-1 space-y-1" data-testid="level-plan-checks">
        {prepared.checks.map((check) => (
          <li key={check.index} className="max-w-md text-xs text-slate-300">
            <span className="font-semibold">{check.kind}</span> — {check.says}
          </li>
        ))}
      </ul>
    </div>
  )
}
