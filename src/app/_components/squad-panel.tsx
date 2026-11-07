'use client'

import { Bilingual } from '@/app/_components/bilingual'
import { buildSquadState, type SquadInput } from '@/domain/arena/squad-state'

/**
 * The AI Squad (spec §5 C).
 *
 * Four role cards, each with **live state** (M4-T1): what the role is doing
 * right now, in words that came out of the run.
 *
 * The words are computed by `buildSquadState`, which is pure — so a card can
 * never say *"working"* when nothing is happening, and the wording is
 * testable without a browser. A card that always said *"Idle — waiting for a
 * confirmed plan"* would be wrong the moment a plan was confirmed, and a
 * panel that lies about its own state is worse than no panel.
 */

/** The four cards. */
export function SquadPanel({ input }: { input: SquadInput }) {
  const members = buildSquadState(input)

  return (
    <div className="mt-3 grid gap-2" data-testid="squad-cards">
      {members.map((member) => (
        <div
          key={member.key}
          className="rounded-lg border border-arena-border p-3"
          data-testid={`agent-${slug(member.role)}`}
          data-status={member.status}
        >
          <p className="text-sm font-semibold">
            {member.role} <span className="text-slate-400">· {member.roleTh}</span>
          </p>
          <Bilingual
            en={member.duty}
            th={member.dutyTh}
            className="max-w-sm text-xs text-slate-400"
            wrapClassName="mt-1"
          />
          <p
            className={
              member.status === 'working'
                ? 'mt-2 text-xs text-arena-accent'
                : member.status === 'refused'
                  ? 'mt-2 text-xs text-arena-warn'
                  : 'mt-2 max-w-sm text-xs text-slate-400'
            }
            data-testid={`agent-${slug(member.role)}-state`}
          >
            {member.words}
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
