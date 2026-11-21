import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { arenaDatabase, type Db } from '@/db/database'
import { readCampaignView } from '@/db/read-campaign'
import { findActiveCampaign } from '@/db/repositories/campaigns'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { CampaignView } from '@/domain/campaign/campaign-view'
import type { PersonScope } from '@/domain/people/scope'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { pageScope } from '../_lib/scope'
import { CampaignClient } from './campaign-client'

/**
 * The hunt.
 *
 * This page is a **function of the stored rows** — the same rule the report
 * follows (M5). It asks the database what the campaign is, and renders that.
 * It never keeps a number of its own, so a page that says "118 actions left"
 * and a database that says "118 actions left" are the same statement.
 *
 * The **client** part is only the part that has to be a client: buying a
 * probe, approving it, proving a card again, and the detective's board. Every
 * one of those ends in a `router.refresh()`, which re-renders this page from
 * the rows again — so the page is never showing a state the database does not
 * hold.
 *
 * ## One hunt per person (M8-T2, D-071)
 *
 * The hunt that is shown is the one **this person's** rows describe. In the
 * room two people may each be hunting, and neither sees the other's — the
 * page asks the database through the caller's scope, and the database answers
 * with that person's rows only.
 */

export const dynamic = 'force-dynamic'

export default async function CampaignPage() {
  const db = arenaDatabase()
  const scope = await pageScope()
  const view = scope === null ? undefined : currentCampaignView(db, scope)
  // Whose board the page shows. It is the caller's own id — the one the
  // cookie proves — and the board's key names it (M8, D-071). Nobody gets
  // somebody else's board, and nobody gets a board at all without an id.
  const personId = scope?.personId ?? ''

  if (view === undefined) {
    return (
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6"
        data-density="console"
        data-testid="campaign"
      >
        <header className="arena-panel p-5" data-testid="campaign-header">
          <h1 className="text-2xl font-bold">No hunt is going</h1>
          <Bilingual
            en="A hunt is a pool of 150 actions, five raids, and the runs that break their shields. Start one and the market opens."
            th={`${GAME_WORDS.hunt.th}คือ${GAME_WORDS.pool.th} 150 การกระทำ ห้ามัลติภาค และรอบการทดสอบที่ทำลาย${GAME_WORDS.shield.th}ของแต่ละมัลติภาค เริ่ม${GAME_WORDS.hunt.th}เพื่อเปิดตลาด`}
            className="mt-3 max-w-md text-sm text-slate-300"
          />
        </header>

        <CampaignClient view={undefined} personId={personId} />

        <footer className="border-t border-arena-border pt-4 text-sm">
          <Link href="/missions" className="text-arena-accent hover:underline">
            ← All missions
          </Link>
        </footer>
      </main>
    )
  }

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6"
      data-density="console"
      data-testid="campaign"
    >
      <header className="arena-panel p-5" data-testid="campaign-header">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* The pair is written out rather than handed to `Bilingual`: the
              English side is a heading, and a heading is not phrasing
              content, so it cannot live inside the pair's span. */}
          <div className="arena-pair">
            <h1 className="text-2xl font-bold">{view.name}</h1>
            <p className="text-2xl font-bold" lang="th">
              {GAME_WORDS.hunt.th} — {view.boss.broken} จาก {view.boss.shields} {GAME_WORDS.shield.th}ถูกทะลุแล้ว
            </p>
          </div>

          {/* Three telemetry pairs: one column on a phone, three on a desk. */}
          <dl className="grid grid-cols-1 gap-4 text-center text-xs sm:grid-cols-3">
            <div>
              <dt className="text-slate-400">Shields broken</dt>
              <dd
                className="mt-1 font-mono font-semibold tabular-nums text-arena-warn"
                data-testid="campaign-shields"
              >
                {view.boss.broken} / {view.boss.shields}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Actions left</dt>
              <dd className="mt-1 font-mono font-semibold tabular-nums" data-testid="campaign-remaining">
                {view.budget.remaining} / {view.budget.total}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Findings</dt>
              <dd className="mt-1 font-mono font-semibold tabular-nums" data-testid="campaign-findings">
                {view.findings}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <CampaignClient view={view} personId={personId} />

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-arena-border pt-4 text-sm">
        <Link href="/missions" className="text-arena-accent hover:underline">
          ← All missions
        </Link>
        <Link href={`/campaigns/${view.id}`} className="text-arena-accent hover:underline">
          Read the campaign report →
        </Link>
      </footer>
    </main>
  )
}

/**
 * The hunt this person is running, as the page reads it.
 *
 * **The campaign that is found is the person's.** It is looked for through the
 * scope, so a second person in the room finds their own hunt — or none — and
 * never somebody else's, whatever they navigate to.
 */
function currentCampaignView(db: Db, scope: PersonScope): CampaignView | undefined {
  const campaign = findActiveCampaign(db, scope)
  if (campaign === undefined) return undefined
  return readCampaignView(db, campaign.id, scope, DEMO_TARGET)
}
