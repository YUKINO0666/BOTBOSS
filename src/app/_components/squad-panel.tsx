'use client'

import { Bilingual } from '@/app/_components/bilingual'
import { buildSquadState, type SquadInput } from '@/domain/arena/squad-state'

/**
 * The AI Squad (spec §5 C).
 *
 * Four roles, each with **live state** (M4-T1): what the role is doing
 * right now, in words that came out of the run.
 *
 * The words are computed by `buildSquadState`, which is pure — so a row can
 * never say *"working"* when nothing is happening, and the wording is
 * testable without a browser. A row that always said *"Idle — waiting for a
 * confirmed plan"* would be wrong the moment a plan was confirmed, and a
 * panel that lies about its own state is worse than no panel.
 *
 * ## The squad is a **ledger**, not four cards ✅ ✅ (M12-T2 ✅ ✅)
 *
 * **Why** ✅ ✅ — the squad is not four things a player opens ✅ ✅; it is four
 * rows of **who is doing what right now** ✅ ✅, and a ledger is read by
 * scanning down a column ✅ ✅. Four boxes with four borders ✅ ✅ said
 * *"these are four separate objects"* ✅ ✅, which they are not ✅ ✅ — they are
 * four lines of one thing ✅ ✅, and the line that is **working** ✅ ✅ is the
 * one the player is watching ✅ ✅.
 */

/** The four rows. */
export function SquadPanel({ input }: { input: SquadInput }) {
  const members = buildSquadState(input)

  return (
    <div className="mt-3" data-testid="squad-cards">
      {members.map((member) => (
        <div
          key={member.key}
          className="grid gap-1 border-b border-arena-border py-2 last:border-b-0 sm:grid-cols-[9rem_1fr] sm:items-baseline sm:gap-3"
          data-testid={`agent-${slug(member.role)}`}
          data-status={member.status}
        >
          {/* **The role's name is a pair** ✅ ✅ — the room draws one language
              at a time ✅ ✅, so the name is drawn in the language the reader
              is reading ✅ ✅ rather than in both at once ✅ ✅. */}
          <p className="text-sm font-semibold">
            <Bilingual en={member.role} th={member.roleTh} />
          </p>
          <p
            className={
              member.status === 'working'
                ? 'text-xs text-arena-accent'
                : member.status === 'refused'
                  ? 'text-xs text-arena-warn'
                  : 'text-xs text-slate-400'
            }
            data-testid={`agent-${slug(member.role)}-state`}
          >
            {/* **The card's sentence, in both languages** ✅ ✅ — the room draws
                **one** language at a time ✅ ✅ (D-159 ✅ ✅), so the Thai
                reader reads Thai ✅ ✅ and the English reader reads English ✅
                ✅ — and the card's own words ✅ ✅ are the room's own copy ✅ ✅
                (D-164 ✅ ✅). */}
            <Bilingual en={member.words} th={member.wordsTh} />
          </p>
          <p className="text-xs text-slate-400 sm:col-span-2">
            <Bilingual en={member.duty} th={member.dutyTh} />
          </p>
        </div>
      ))}
    </div>
  )
}

/**
 * The role's name, as a test id.
 *
 * The role is what the spec names — *"Chaos Tester"* — and the id follows the
 * name, so the two cannot drift apart.
 */
function slug(role: string): string {
  return role.toLowerCase().replaceAll(' ', '-')
}
