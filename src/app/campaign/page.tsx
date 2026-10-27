import Link from 'next/link'

import { arenaDatabase } from '@/db/database'
import { readCampaignView } from '@/db/read-campaign'
import { findActiveCampaign } from '@/db/repositories/campaigns'
import { DEMO_TARGET } from '@/runner/target/target-url'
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
 */

export const dynamic = 'force-dynamic'

export default async function CampaignPage() {
  const db = arenaDatabase()
  const campaign = findActiveCampaign(db)
  const view = campaign === undefined ? undefined : readCampaignView(db, campaign.id, DEMO_TARGET)

  if (view === undefined) {
    return (
      <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6" data-testid="campaign">
        <header className="arena-panel p-5" data-testid="campaign-header">
          <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">The hunt</p>
          <h1 className="text-2xl font-bold">No hunt is going</h1>
          <p className="mt-3 text-sm text-slate-300">
            A hunt is a pool of 150 actions, five raids, and the runs that break their shields.
            Start one and the market opens.
          </p>
          <p className="mt-2 text-sm text-slate-400" lang="th">
            การล่าคืนคือกองกำลัง 150 การกระทำ ห้ามัลติภาค และรอบการทดสอบที่ทำลายเกราะของแต่ละมัลติภาค
            เริ่มการล่าคืนเพื่อเปิดตลาด
          </p>
        </header>

        <CampaignClient view={undefined} />

        <footer className="border-t border-arena-border pt-4 text-sm">
          <Link href="/missions" className="text-arena-accent hover:underline">
            ← All missions
          </Link>
        </footer>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6" data-testid="campaign">
      <header className="arena-panel p-5" data-testid="campaign-header">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">The hunt</p>
            <h1 className="text-2xl font-bold">{view.name}</h1>
            <p className="text-sm text-slate-500" lang="th">
              การล่าคืน — {view.boss.broken} จาก {view.boss.shields} เกราะถูกทะลุแล้ว
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-4 text-center text-xs">
            <div>
              <dt className="text-slate-500">Shields broken</dt>
              <dd className="mt-1 font-semibold text-arena-warn" data-testid="campaign-shields">
                {view.boss.broken} / {view.boss.shields}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Actions left</dt>
              <dd className="mt-1 font-semibold" data-testid="campaign-remaining">
                {view.budget.remaining} / {view.budget.total}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Findings</dt>
              <dd className="mt-1 font-semibold" data-testid="campaign-findings">
                {view.findings}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <CampaignClient view={view} />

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
