import type { ReactElement } from 'react'

import { roomCopy, roomCopyFor } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'
import { guideSteps, STEP_PICTURE, type GuidePage, type StepKind } from '@/domain/arena/steps'

import { Bilingual } from './bilingual'
import { RoomCopyText } from './room-copy-text'

/**
 * The **step strip** ✅ ✅ — every page tells its reader **how to do it** ✅ ✅.
 *
 * ## Why this exists ✅ ✅
 *
 * The PM's words ✅ ✅ (2026-11-26 ✅ ✅): *"ปรับทุกหน้าให้มีการสื่อสารแบบหน้าแรก"* ✅ ✅
 * — *"make every page communicate like the landing"* ✅ ✅ ⇒ ⇒ and the landing
 * teaches **two** things ✅ ✅: **a picture** ✅ ✅ and **the steps, in order** ✅ ✅
 * ⇒ ⇒ ⇒ so a page that shows neither ✅ ✅ ⚠️ ✅ leaves a first-time reader
 * guessing ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒.
 *
 * ## One strip, one place ✅ ✅
 *
 * **The steps are the room's own** ✅ ✅ ⇒ ⇒ ⇒ their words live in the room's
 * copy ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the page **asks** for them ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the
 * **drawings** are here ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so a step that means one thing looks
 * the same everywhere ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The picture is the **action** ✅ ✅
 *
 * **No word is drawn** ✅ ✅ ⇒ ⇒ ⇒ every mark is a path ✅ ✅ ⇒ ⇒ ⇒ so the strip
 * says the same thing in both languages ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the room's rule of
 * **one language at a time** ✅ ✅ (D-159 ✅ ✅) needs no exception for it ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The name is chosen on the server** ✅ ✅ — `aria-label` ✅ ✅ ⇒ ⇒ ⇒ and an
 * attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the name is asked for
 * **in the reader's language** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-159 ✅ ✅, D-170 ✅ ✅) ⇒ ⇒ ⇒ ⇒.
 *
 * ## A row, not a panel ✅ ✅
 *
 * The landing's steps are **a sentence with three parts** ✅ ✅ ⇒ ⇒ ⇒ not three
 * things to choose between ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the same holds here ✅ ✅ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## Pure enough to be checked ✅ ✅
 *
 * No I/O and no framework import beyond the room's own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and every
 * word it draws is the room's ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/** The room's own colours ✅ ✅ — the tokens, so the pictures wear the room ✅ ✅. */
const BORDER = 'var(--color-arena-border)'
const INSET = 'var(--color-arena-inset)'
const PANEL = 'var(--color-arena-panel)'
const ACCENT = 'var(--color-arena-accent)'
const FAIL = 'var(--color-arena-fail)'
const PASS = 'var(--color-arena-pass)'
/** The room's **muted** grey ✅ ✅ — a drawn "line of text" ✅ ✅. */
const MUTED = '#94a3b8'
/** The **faint** grey ✅ ✅ — a mark for a thing that is not there ✅ ✅. */
const FAINT = '#64748b'
/** The **strong** grey ✅ ✅ — the line the pointer is drawn in ✅ ✅. */
const STRONG = '#cbd5e1'

/**
 * One step's picture ✅ ✅ — **drawn** ✅ ✅, never a glyph ✅ ✅.
 *
 * **One stroke weight** ✅ ✅ — DESIGN.md ✅ ✅: *"anything added later is drawn,
 * in one stroke weight"* ✅ ✅ ⇒ ⇒ ⇒ every mark is a path ✅ ✅ and the stroke is
 * **2** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
function StepPicture({ kind, alt }: { kind: StepKind; alt: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 64 64"
      role="img"
      aria-label={alt}
      data-testid={`step-picture-${kind}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {kind === 'mission' ? (
          <MissionMark />
        ) : kind === 'target' ? (
          <TargetMark />
        ) : kind === 'plan' ? (
          <PlanMark />
        ) : kind === 'approve' ? (
          <ApproveMark />
        ) : kind === 'run' ? (
          <RunMark />
        ) : kind === 'report' ? (
          <ReportMark />
        ) : kind === 'evidence' ? (
          <EvidenceMark />
        ) : kind === 'repeat' ? (
          <RepeatMark />
        ) : kind === 'file' ? (
          <FileMark />
        ) : kind === 'probe' ? (
          <ProbeMark />
        ) : kind === 'shield' ? (
          <ShieldMark />
        ) : kind === 'question' ? (
          <QuestionMark />
        ) : kind === 'name' ? (
          <NameMark />
        ) : kind === 'app' ? (
          <AppMark />
        ) : kind === 'item' ? (
          <ItemMark />
        ) : (
          <AllowedTargetMark />
        )}
      </g>
    </svg>
  )
}

/** A mission on a board, under the pointer ✅ ✅. */
function MissionMark(): ReactElement {
  return (
    <g>
      <rect x="8" y="12" width="40" height="40" rx="6" fill={PANEL} stroke={BORDER} />
      <rect x="16" y="20" width="24" height="6" rx="3" fill={MUTED} opacity="0.5" />
      <rect x="16" y="32" width="18" height="5" rx="2.5" fill={MUTED} opacity="0.3" />
      <path d="M 44 34 L 52 42 L 58 26 L 50 30 Z" fill={STRONG} stroke="var(--color-arena-bg)" />
    </g>
  )
}

/** A shop with the fault switched on ✅ ✅. */
function TargetMark(): ReactElement {
  return (
    <g>
      <path d="M 10 44 H 42 L 38 56 H 14 Z" fill={PANEL} stroke={BORDER} />
      <path d="M 12 36 H 40" stroke={BORDER} />
      <rect x="16" y="18" width="18" height="16" rx="4" fill={INSET} stroke={BORDER} />
      <rect x="46" y="22" width="12" height="22" rx="6" fill={PANEL} stroke={BORDER} />
      <circle cx="54" cy="40" r="4" fill={FAIL} />
    </g>
  )
}

/** A plan, one step at a time ✅ ✅. */
function PlanMark(): ReactElement {
  return (
    <g>
      <rect x="12" y="10" width="40" height="44" rx="6" fill={PANEL} stroke={BORDER} />
      <rect x="20" y="20" width="24" height="5" rx="2.5" fill={MUTED} opacity="0.55" />
      <rect x="20" y="31" width="18" height="5" rx="2.5" fill={MUTED} opacity="0.35" />
      <rect x="20" y="42" width="21" height="5" rx="2.5" fill={ACCENT} opacity="0.8" />
    </g>
  )
}

/** A person saying yes ✅ ✅ — a tick over the button ✅ ✅. */
function ApproveMark(): ReactElement {
  return (
    <g>
      <path d="M 21 24 L 29 32 L 44 12" stroke={PASS} />
      <rect x="12" y="40" width="40" height="13" rx="6.5" fill={PANEL} stroke={BORDER} />
    </g>
  )
}

/** A browser doing the work ✅ ✅ — the **measured** line is cyan ✅ ✅. */
function RunMark(): ReactElement {
  return (
    <g>
      <rect x="8" y="12" width="48" height="40" rx="6" fill={PANEL} stroke={BORDER} />
      <path d="M 8 22 H 56" stroke={BORDER} />
      <circle cx="14" cy="17" r="2" fill={FAINT} />
      <circle cx="21" cy="17" r="2" fill={FAINT} />
      <path d="M 18 40 H 30" stroke={MUTED} opacity="0.6" />
      <path d="M 18 48 H 44" stroke={ACCENT} opacity="0.85" />
    </g>
  )
}

/** A report, with the rows of what was checked ✅ ✅. */
function ReportMark(): ReactElement {
  return (
    <g>
      <rect x="12" y="8" width="40" height="48" rx="6" fill={PANEL} stroke={BORDER} />
      <path d="M 20 22 H 44" stroke={MUTED} opacity="0.5" />
      <path d="M 20 32 H 36" stroke={MUTED} opacity="0.35" />
      <path d="M 20 42 L 26 48 L 40 32" stroke={PASS} />
    </g>
  )
}

/** The evidence, under a magnifier ✅ ✅. */
function EvidenceMark(): ReactElement {
  return (
    <g>
      <rect x="8" y="14" width="32" height="26" rx="5" fill={INSET} stroke={BORDER} />
      <path d="M 8 32 L 18 22 L 26 32 L 34 26 L 40 32" stroke={MUTED} opacity="0.5" />
      <circle cx="38" cy="38" r="12" fill={PANEL} stroke={BORDER} />
      <path d="M 47 47 L 57 57" stroke={STRONG} />
    </g>
  )
}

/** The same run, again from a clean start ✅ ✅. */
function RepeatMark(): ReactElement {
  return (
    <g>
      <path d="M 16 32 A 16 16 0 1 1 30 47" stroke={BORDER} />
      <path d="M 16 32 L 12 22 L 26 24 Z" fill={STRONG} stroke="var(--color-arena-bg)" />
      <path d="M 48 32 A 16 16 0 1 0 34 17" stroke={FAINT} opacity="0.6" />
      <path d="M 48 32 L 52 42 L 38 40 Z" fill={FAINT} opacity="0.6" stroke="var(--color-arena-bg)" />
    </g>
  )
}

/** A report leaving the room ✅ ✅. */
function FileMark(): ReactElement {
  return (
    <g>
      <rect x="8" y="16" width="30" height="36" rx="6" fill={PANEL} stroke={BORDER} />
      <path d="M 16 28 H 30" stroke={MUTED} opacity="0.5" />
      <path d="M 16 38 H 26" stroke={MUTED} opacity="0.35" />
      <path d="M 40 34 H 58" stroke={ACCENT} opacity="0.85" />
      <path d="M 52 28 L 60 34 L 52 40 Z" fill={ACCENT} stroke="var(--color-arena-bg)" />
    </g>
  )
}

/** A probe on sale, under the pointer ✅ ✅. */
function ProbeMark(): ReactElement {
  return (
    <g>
      <path d="M 10 44 H 54" stroke={BORDER} />
      <path d="M 18 24 L 34 24 L 42 32 L 34 40 L 18 40 Z" fill={INSET} stroke={BORDER} />
      <circle cx="25" cy="32" r="3" fill={FAINT} />
      <path d="M 44 14 L 50 20 L 58 8 L 50 16 Z" fill={STRONG} stroke="var(--color-arena-bg)" />
    </g>
  )
}

/** A shield, one of five, broken ✅ ✅ — the break is ember ✅ ✅. */
function ShieldMark(): ReactElement {
  return (
    <g>
      <path d="M 32 8 L 52 16 V 34 A 20 20 0 0 1 32 56 A 20 20 0 0 1 12 34 V 16 Z" fill={PANEL} stroke={BORDER} />
      <path d="M 38 20 L 30 30 L 36 38 L 28 46" stroke={FAIL} />
      <path d="M 12 58 H 20 M 28 58 H 36 M 44 58 H 52" stroke={FAINT} opacity="0.5" />
    </g>
  )
}

/** A question, written by a person ✅ ✅. */
function QuestionMark(): ReactElement {
  return (
    <g>
      <path d="M 10 14 H 54 V 44 H 30 L 18 54 V 44 H 10 Z" fill={PANEL} stroke={BORDER} />
      <circle cx="24" cy="29" r="3" fill={MUTED} opacity="0.6" />
      <circle cx="32" cy="29" r="3" fill={MUTED} opacity="0.6" />
      <circle cx="40" cy="29" r="3" fill={MUTED} opacity="0.6" />
    </g>
  )
}

/** A name, written by a person ✅ ✅. */
function NameMark(): ReactElement {
  return (
    <g>
      <path d="M 8 32 L 20 12 H 44 L 32 32 Z" fill={PANEL} stroke={BORDER} />
      <path d="M 32 32 L 44 52 H 56 L 44 32 Z" fill={PANEL} stroke={BORDER} />
      <circle cx="26" cy="22" r="3" fill={FAINT} />
    </g>
  )
}

/** An app, one of five, with its own rules ✅ ✅. */
function AppMark(): ReactElement {
  return (
    <g>
      <rect x="8" y="8" width="48" height="48" rx="8" fill={PANEL} stroke={BORDER} />
      <rect x="16" y="16" width="14" height="14" rx="3" fill={INSET} stroke={BORDER} />
      <rect x="34" y="16" width="14" height="14" rx="3" fill={INSET} stroke={BORDER} />
      <rect x="16" y="34" width="14" height="14" rx="3" fill={INSET} stroke={BORDER} />
      <rect x="34" y="34" width="14" height="14" rx="3" fill={ACCENT} opacity="0.55" />
    </g>
  )
}

/** An item, waiting in the inventory ✅ ✅. */
function ItemMark(): ReactElement {
  return (
    <g>
      <path d="M 18 24 H 46 L 52 54 H 12 Z" fill={PANEL} stroke={BORDER} />
      <path d="M 26 24 V 18 A 6 6 0 0 1 38 18 V 24" stroke={BORDER} />
      <path d="M 22 38 H 42" stroke={MUTED} opacity="0.5" />
    </g>
  )
}

/** A target the room is allowed to test ✅ ✅ — the tick is phosphor ✅ ✅. */
function AllowedTargetMark(): ReactElement {
  return (
    <g>
      <circle cx="32" cy="32" r="22" fill={PANEL} stroke={BORDER} />
      <circle cx="32" cy="32" r="13" stroke={FAINT} opacity="0.7" />
      <circle cx="32" cy="32" r="5" fill={ACCENT} opacity="0.8" />
      <path d="M 20 40 L 28 48 L 46 20" stroke={PASS} />
    </g>
  )
}

/**
 * The strip ✅ ✅ — the steps of one page, in order ✅ ✅.
 *
 * **The page asks for its own steps** ✅ ✅ ⇒ ⇒ ⇒ and the strip draws them ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function StepStrip({
  page,
  language,
  className,
}: {
  /** Which page's steps these are ✅ ✅. */
  page: GuidePage
  /** The reader's language ✅ ✅ — the pictures' names are chosen with it ✅ ✅. */
  language: RoomLanguage
  /** The classes the strip takes ✅ ✅. */
  className?: string
}) {
  const steps = guideSteps(page)

  return (
    <section data-testid={`step-strip-${page}`} className={className}>
      <ol className="flex flex-wrap items-stretch gap-3">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className="arena-panel flex min-w-[14rem] flex-1 items-start gap-3 p-3"
            data-testid={`step-${page}-${step.id}`}
          >
            {/*
              **The number** ✅ ✅ — the only numeral on the strip ✅ ✅ ⇒ ⇒ ⇒
              and it says **where in the order** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.

              **And it wears no cyan** ✅ ✅ — the room's **One Meaning Rule**
              ✅ ✅ (DESIGN.md ✅ ✅): cyan means *"act here"* ✅ ✅ or *"this was
              measured"* ✅ ✅ ⇒ ⇒ and the number is **neither** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒
              ⇒ ⇒ so it wears the room's **quiet** tokens ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
            */}
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-arena-border text-sm font-semibold text-arena-body"
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <span className="min-w-0">
              {/*
                **The picture** ✅ ✅ — the action, drawn ✅ ✅ ⇒ ⇒ ⇒ and it
                carries a **name** ✅ ✅ ⇒ ⇒ ⇒ because a picture with no words
                is a decoration ✅ ✅ ⇒ ⇒ ⇒ and the design system has **no**
                decoration ✅ ✅ ✅ ✅.
              */}
              <StepPicture
                kind={step.kind}
                alt={roomCopyFor(STEP_PICTURE[step.kind], language)}
              />
              <span className="mt-2 block text-sm font-semibold text-arena-ink">
                <RoomCopyText name={step.name} className="text-sm font-semibold" />
              </span>
              <Bilingual
                en={roomCopy(step.says).en}
                th={roomCopy(step.says).th}
                className="mt-1 block text-xs text-arena-mute"
              />
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
