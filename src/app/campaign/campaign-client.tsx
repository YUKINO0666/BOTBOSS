'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { FuelGauge } from '@/app/_components/fuel-gauge'
import { useLiveProgress } from '@/app/_components/live-progress'
import type { CommandFacts } from '@/domain/arena/commands'
import type { EvidencePhase, InspectedAction } from '@/domain/arena/evidence-view'
import type { SquadInput } from '@/domain/arena/squad-state'
import type {
  CampaignCardView,
  CampaignLookView,
  CampaignMarketLead,
  CampaignView,
} from '@/domain/campaign/campaign-view'
import type { BoardPin } from '@/domain/campaign/board-store'
import type { ReverifyComparison } from '@/domain/campaign/reverify'
import type { PreparedPlan, RunSummary } from '@/domain/plans/plan-view'
import { CampaignCommands, CampaignEvidence, CampaignSquad } from './campaign-regions'
import { DetectiveBoard, useBoard } from './board'

/**
 * The market, the cards and the board — the three things a player does.
 *
 * ## What the browser may and may not do
 *
 * The browser **names** things; it never supplies them. It says *"I approve
 * probe 3"*, and the server runs the copy it issued (D-044). It says *"prove
 * the check that failed in run 7"*, and the server rebuilds that probe's plan
 * from the catalogue and runs it.
 *
 * The browser never sends a plan, a price or a check of its own making — a
 * request that carries one is refused, for the same reason every action
 * schema in the project is `.strict()`.
 *
 * ## Why the page refreshes after every move
 *
 * Each of these actions changes the **rows**: the pool moves, a run is
 * written, a card appears. So after each one the page asks the server to
 * render again (`router.refresh()`), and what it renders is read from the
 * database. The page is never showing a number the rows do not hold.
 *
 * ## And the board
 *
 * The detective's board is **the player's own**, and it lives in the browser
 * (D-052's second rule). A note is not evidence and a pin is not a finding:
 * the report cannot read them, and the database has never seen them.
 */

/** Where the market is. */
type MarketPhase =
  /** Nothing has been bought. */
  | { kind: 'idle' }
  /** A probe is being looked up and priced. */
  | { kind: 'buying' }
  /** A probe is on the table, waiting for an approval. */
  | {
      kind: 'prepared'
      item: MarketItemSummary
      cost: number
      remainingAfter: number
      prepared: PreparedPlan
    }
  /** The approved probe is running. */
  | { kind: 'running'; prepared: PreparedPlan }
  /** The probe ran, and what it found is known. */
  | { kind: 'done'; run: RunSummary; prepared: PreparedPlan }
  /** Something was refused, and it is said in words. */
  | { kind: 'failed'; reason: string }

/** What the market says about the thing it is selling. */
type MarketItemSummary = {
  id: string
  /**
   * Which kind of thing this is — a **probe**, which claims something about
   * the shop, or a **quick look**, which claims nothing (D-125).
   */
  kind: 'probe' | 'look'
  titleEn: string
  titleTh: string
  saysEn: string
  saysTh: string
}

/** Where the re-verification is. */
type ReverifyPhase =
  /** Nothing is being proved. */
  | { kind: 'idle' }
  /** A card is being proved again, from a clean shop. */
  | { kind: 'running'; card: CampaignCardView }
  /** The two verdicts are side by side. */
  | { kind: 'done'; card: CampaignCardView; comparison: ReverifyComparison; run: RunSummary }
  /** Something was refused, and it is said in words. */
  | { kind: 'failed'; reason: string }

/**
 * Where the review of a finding is (M4-T4).
 *
 * The same three shapes as everywhere else: nothing has been decided, a
 * decision is being made, or a decision was made — and a refusal is said in
 * words rather than swallowed.
 */
type ReviewPhase =
  /** Nobody has decided anything. */
  | { kind: 'idle' }
  /** A decision is being written down. */
  | { kind: 'running'; card: CampaignCardView; decision: 'accept' | 'reject' }
  /** The decision was written down. */
  | { kind: 'done'; card: CampaignCardView; decision: 'accept' | 'reject'; status: string }
  /** The decision was refused, and it is said in words. */
  | { kind: 'failed'; reason: string }

export function CampaignClient({
  view,
  personId,
}: {
  view: CampaignView | undefined
  /** Whose board this is. It comes from the caller's own cookie, never from
   *  the request (M8, D-071) — and the board's key names it. */
  personId: string
}) {
  const router = useRouter()
  const [market, setMarket] = useState<MarketPhase>({ kind: 'idle' })
  const [reverify, setReverify] = useState<ReverifyPhase>({ kind: 'idle' })
  const [review, setReview] = useState<ReviewPhase>({ kind: 'idle' })
  const [inspected, setInspected] = useState<InspectedAction | undefined>(undefined)
  const [name, setName] = useState('the tester')
  const [starting, setStarting] = useState(false)

  // The board is the player's own, and it lives in the browser. With no
  // campaign there is no board to keep, so it is kept under a key that no
  // campaign uses — the hooks still run, which is what React asks for. The
  // person's own id is in the key too, so two people in one browser keep two
  // boards (M8, D-071).
  const board = useBoard(view?.id ?? 'no-campaign', personId)

  const start = useCallback(async (): Promise<void> => {
    setStarting(true)
    setMarket({ kind: 'idle' })
    try {
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'start', name: 'the hunt' }),
      })
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string }
        | null

      if (!response.ok || body?.ok !== true) {
        setMarket({
          kind: 'failed',
          reason: body?.reason ?? `the arena answered ${response.status}`,
        })
        return
      }
      router.refresh()
    } catch {
      setMarket({ kind: 'failed', reason: 'the arena could not be reached' })
    } finally {
      setStarting(false)
    }
  }, [router])

  const buy = useCallback(async (item: { id: string; kind: 'probe' | 'look' }): Promise<void> => {
    setMarket({ kind: 'buying' })
    try {
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // **The market has two kinds of goods** (D-125) and the browser says
        // which one it wants: a probe is bought, a look is peeked at.
        body: JSON.stringify(
          item.kind === 'look'
            ? { action: 'peek', lookId: item.id }
            : { action: 'buy', leadId: item.id },
        ),
      })
      const body = (await response.json().catch(() => null)) as
        | {
            ok?: boolean
            reason?: string
            item?: MarketItemSummary
            cost?: number
            remainingAfter?: number
            prepared?: PreparedPlan
          }
        | null

      if (!response.ok || body?.ok !== true || body.prepared === undefined) {
        setMarket({ kind: 'failed', reason: body?.reason ?? `the arena answered ${response.status}` })
        return
      }

      setMarket({
        kind: 'prepared',
        item: body.item ?? {
          id: item.id,
          kind: item.kind,
          titleEn: item.id,
          titleTh: '',
          saysEn: '',
          saysTh: '',
        },
        cost: body.cost ?? body.prepared.steps.length,
        remainingAfter: body.remainingAfter ?? 0,
        prepared: body.prepared,
      })
    } catch {
      setMarket({ kind: 'failed', reason: 'the arena could not be reached' })
    }
  }, [])

  const confirm = useCallback(async (): Promise<void> => {
    if (market.kind !== 'prepared') return
    setMarket({ kind: 'running', prepared: market.prepared })

    try {
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', planId: market.prepared.id, by: name }),
      })
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; reason?: string; run?: RunSummary }
        | null

      if (!response.ok || body?.ok !== true || body.run === undefined) {
        setMarket({
          kind: 'failed',
          reason: body?.reason ?? `the arena answered ${response.status}`,
        })
        return
      }

      setMarket({ kind: 'done', run: body.run, prepared: market.prepared })
      router.refresh()
    } catch {
      setMarket({ kind: 'failed', reason: 'the arena could not be reached' })
    }
  }, [market, name, router])

  const proveAgain = useCallback(
    async (card: CampaignCardView): Promise<void> => {
      setReverify({ kind: 'running', card })

      try {
        const response = await fetch('/api/campaigns', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'reverify',
            runId: card.runId,
            checkIndex: card.checkIndex,
            by: name,
          }),
        })
        const body = (await response.json().catch(() => null)) as
          | { ok?: boolean; reason?: string; comparison?: ReverifyComparison; run?: RunSummary }
          | null

        if (!response.ok || body?.ok !== true || body.comparison === undefined) {
          setReverify({
            kind: 'failed',
            reason: body?.reason ?? `the arena answered ${response.status}`,
          })
          return
        }

        setReverify({
          kind: 'done',
          card,
          comparison: body.comparison,
          run: body.run ?? ({ runId: card.runId } as RunSummary),
        })
        router.refresh()
      } catch {
        setReverify({ kind: 'failed', reason: 'the arena could not be reached' })
      }
    },
    [name, router],
  )

  /**
   * Say a finding is a bug, or say it is not (M4-T4).
   *
   * The browser names the finding and the decision, and the **server** judges
   * it: whether there is a report, whether the finding was proved again, and
   * whether the person deciding is the one who may decide. A refusal comes
   * back in words and is shown.
   */
  const decide = useCallback(
    async (card: CampaignCardView, decision: 'accept' | 'reject'): Promise<void> => {
      setReview({ kind: 'running', card, decision })

      try {
        const response = await fetch('/api/campaigns', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: decision,
            runId: card.runId,
            checkIndex: card.checkIndex,
            by: name,
          }),
        })
        const body = (await response.json().catch(() => null)) as
          | { ok?: boolean; reason?: string; status?: string }
          | null

        if (!response.ok || body?.ok !== true || body.status === undefined) {
          setReview({
            kind: 'failed',
            reason: body?.reason ?? `the arena answered ${response.status}`,
          })
          return
        }

        setReview({ kind: 'done', card, decision, status: body.status })
        router.refresh()
      } catch {
        setReview({ kind: 'failed', reason: 'the arena could not be reached' })
      }
    },
    [name, router],
  )

  /**
   * Look at the last action the browser took.
   *
   * The hunt keeps the run it just did, so the last action is the run's own
   * last step — the same fact the mission door shows, in the same shape.
   */
  const inspectPrevious = useCallback((): void => {
    const run = lastRunOf(market, reverify)
    if (run === undefined) {
      setInspected(undefined)
      return
    }

    const last = run.steps[run.steps.length - 1]
    if (last === undefined) {
      setInspected(undefined)
      return
    }

    setInspected({
      index: last.index + 1,
      action: last.action,
      ...(last.target === undefined ? {} : { target: last.target }),
      status: last.status,
      ...(last.reason === undefined ? {} : { reason: last.reason }),
    })
  }, [market, reverify])

  /** The run this screen knows about, when it knows one. */
  const lastRun = lastRunOf(market, reverify)

  /** Is a wave happening right now? */
  const running = market.kind === 'running' || reverify.kind === 'running'

  // The live panel watches the hunt's own scope — the same scope the market
  // and the re-verification publish to (M4-T3).
  const live = useLiveProgress('campaign', view?.id, running)

  if (view === undefined) {
    return (
      <section className="arena-panel p-4" data-testid="campaign-market">
        <h2 className="text-sm font-semibold">Open the hunt</h2>
        <p className="mt-2 max-w-sm text-xs text-slate-400">
          The hunt has a pool of 150 actions and five raids. A probe that costs more than the pool
          has left is refused, and the refusal says how much is left.
        </p>
        <button
          type="button"
          onClick={() => void start()}
          disabled={starting}
          className="arena-action mt-3 rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent disabled:opacity-50"
          data-testid="campaign-start"
        >
          {starting ? 'Opening the hunt…' : 'Open the hunt'}
        </button>
        {market.kind === 'failed' ? (
          <p className="mt-3 text-xs text-arena-warn" data-testid="campaign-market-error">
            {market.reason}
          </p>
        ) : null}
      </section>
    )
  }

  // --- the facts the three regions are built from -------------------------

  const squad: SquadInput = {
    phase: squadPhase(market, reverify),
    ...(planOf(market) === undefined ? {} : { planSteps: planOf(market)?.steps.length ?? 0 }),
    ...(lastRun === undefined ? {} : { actionsUsed: lastRun.actionsUsed }),
    ...(lastRun === undefined
      ? {}
      : { checks: lastRun.checks.map((check) => ({ verdict: check.verdict })) }),
    ...(lastRun?.classification === undefined ? {} : { classification: lastRun.classification }),
    ...(failureOf(market, reverify) === undefined
      ? {}
      : { failureReason: failureOf(market, reverify) }),
  }

  const provable = view.cards.filter((card) => card.canProveAgain)
  const facts: CommandFacts = {
    running,
    prepared: market.kind === 'prepared',
    hasRun: lastRun !== undefined,
    hasCard: provable.length > 0,
    cardsUnprovable: view.cards.length > 0 && provable.length === 0,
    // The Explorer and the Chaos Tester speak on the mission door. The hunt's
    // edge cases are the probes the market sells, and each carries its price.
    canAskSuggestions: false,
    canInvestigate: view.market.length > 0 && !view.complete,
    huntComplete: view.complete,
    actionsLeft: view.budget.remaining,
    reportReady: view.waves.length > 0,
  }

  const evidencePhase: EvidencePhase =
    running ? 'running' : lastRun !== undefined ? 'done' : market.kind === 'prepared' ? 'prepared' : 'idle'

  /*
   * The pool is fuel, not progress: the gauge drains as the hunt spends it, and
   * it is the only bar in the product. Its colour turns as it runs low, and the
   * number beside it always says the same thing in words.
   */
  const poolTotal = Math.max(1, view.budget.total)

  return (
    /* The commands come first in the document: on a phone the hunt's three
       working commands sat at the ten thousandth pixel of scroll, below the
       market, the cards and the evidence. On a wide screen the grid places
       the command area in the first cell of the narrow column, so the
       document order, the reading order and the focus order are one thing at
       every size. */
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-start">
      {/* The commands ---------------------------------------------------- */}
      <section
        id="command"
        tabIndex={-1}
        className="arena-panel p-4 lg:col-start-1 lg:row-start-1"
        data-testid="campaign-command-area"
      >
        <h2 className="text-sm font-semibold">Your command</h2>
        <Bilingual
          en="Your command — every option either does a real thing or says why it cannot."
          th="คำสั่งของคุณ — ทุกตัวเลือกใช้งานได้จริง หรือบอกว่าทำไมถึงใช้ไม่ได้"
          className="mt-2 max-w-sm text-xs text-slate-400"
        />
        <CampaignCommands
          facts={facts}
          handlers={{
            // The hunt investigates by buying a probe, so the plan workflow
            // is the same workflow under another name. It is bound anyway,
            // so that no command can ever be a button with nothing behind it.
            'prepare-plan': () => {
              void buy({ id: view.market[0]?.id ?? '', kind: 'probe' })
            },
            'buy-probe': () => {
              void buy({ id: view.market[0]?.id ?? '', kind: 'probe' })
            },
            // The Explorer and the Chaos Tester speak on the mission door,
            // and the hunt has no such workflow — so the command area keeps
            // this one unavailable and says where the Explorer lives. The
            // binding is here anyway, because a workflow without a binding
            // behind it would be a dead button.
            'ask-suggestions': () => {
              setMarket({
                kind: 'failed',
                reason:
                  'The Explorer and the Chaos Tester speak on the mission door; on the hunt, the market’s probes are the bounded edge cases.',
              })
            },
            'inspect-previous': () => {
              inspectPrevious()
            },
            'verify-suspected': () => {
              const card = provable[0]
              if (card === undefined) return
              void proveAgain(card)
            },
            'skip-lead': () => {
              setMarket({ kind: 'idle' })
            },
            'open-report': () => {
              router.push(`/campaigns/${view.id}`)
            },
          }}
        />
      </section>

      {/* The hunt itself: the pool, the market, the cards, the evidence. It
          spans both rows of the grid on a wide screen, so it keeps the whole
          of the right-hand side. */}
      <div className="flex flex-col gap-6 lg:col-start-2 lg:row-start-1 lg:row-span-2">
        {/* The pool ------------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-pool">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">The pool</h2>
            <p className="max-w-sm text-xs text-slate-400" data-testid="campaign-pool-numbers">
              <span className="font-mono tabular-nums">{view.budget.remaining}</span> left of{' '}
              <span className="font-mono tabular-nums">{view.budget.total}</span> ·{' '}
              <span className="font-mono tabular-nums">{view.budget.spent}</span> spent ·{' '}
              <span className="font-mono tabular-nums">{view.budget.reserved}</span> claimed
            </p>
          </div>
          <FuelGauge
            remaining={view.budget.remaining}
            total={poolTotal}
            className="mt-2"
            testId="campaign-pool-bar"
          />
        </section>

        {/* The market ----------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-market">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              The market{view.currentRaid ? ` · ${view.currentRaid}` : ''}
            </h2>
            {/* The arena hunts one hunt at a time, and a hunt that is going
                cannot be abandoned from here — so the page says how to begin
                another one. The button ends this hunt and opens a fresh pool,
                and says so before it is pressed. */}
            <button
              type="button"
              onClick={() => void start()}
              disabled={starting}
              className="rounded-lg border border-arena-border px-3 py-1.5 max-w-sm text-xs text-slate-300 disabled:opacity-50"
              data-testid="campaign-restart"
            >
              {starting ? 'Opening the hunt…' : 'Start a new hunt (this one ends)'}
            </button>
          </div>
          <Bilingual
            en="The market of detectives — every lead has a real price, a real risk and a real reason."
            th="ตลาดนักสืบ — ทุกเบาะมีราคาจริง ความเสี่ยงจริง และเหตุผลจริง"
            className="mt-1 max-w-sm text-xs text-slate-400"
          />

          {view.complete ? (
            <p className="mt-3 text-sm font-semibold text-arena-accent" data-testid="campaign-complete">
              Every shield is broken. The hunt is won.
            </p>
          ) : null}

          {/* The probes are a market: two to a row, so each one is read as a
              card rather than as a line of text running the width of the
              screen. */}
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {view.market.map((lead) => (
              <MarketLeadCard key={lead.id} lead={lead} phase={market} onBuy={buy} />
            ))}
            {view.market.length === 0 ? (
              <p className="max-w-sm text-xs text-slate-400" data-testid="campaign-market-empty">
                There is nothing on sale right now.
              </p>
            ) : null}
          </div>

          {view.looks.length > 0 ? (
            <>
              <h3 className="mt-4 text-xs font-semibold text-slate-300">Quick looks</h3>
              <ul className="mt-1 grid gap-2 sm:grid-cols-2" data-testid="campaign-looks">
                {view.looks.map((look) => (
                  <LookCard key={look.id} look={look} phase={market} onBuy={buy} />
                ))}
              </ul>
            </>
          ) : null}

          <MarketPhaseView phase={market} name={name} setName={setName} onConfirm={confirm} />
        </section>

        {/* The cards ------------------------------------------------------ */}
        <section className="arena-panel p-4" data-testid="campaign-cards">
          <h2 className="text-sm font-semibold">Cards</h2>
          <p className="mt-1 max-w-sm text-xs text-slate-400">
            Every failed check is a card. Prove one again from a clean shop and the arena will say
            whether it happened again. A suspicion that reproduced may then be confirmed by the
            person who approved the proof.
          </p>

          <div className="mt-3 space-y-2">
            {view.cards.map((card) => (
              <CardView
                key={`${card.runId}-${card.checkIndex}`}
                card={card}
                phase={reverify}
                onProve={proveAgain}
                onDecide={decide}
                review={review}
                pinned={board.isPinned(card)}
                onPin={() => board.togglePin(card)}
              />
            ))}
            {view.cards.length === 0 ? (
              <p className="max-w-sm text-xs text-slate-400" data-testid="campaign-cards-empty">
                No card yet. A card appears when a check fails.
              </p>
            ) : null}
          </div>

          <ReverifyView phase={reverify} />
          <ReviewView phase={review} />
        </section>

        {/* The evidence ---------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-evidence">
          <h2 className="text-sm font-semibold">Evidence</h2>
          <CampaignEvidence
            phase={evidencePhase}
            {...(planOf(market) === undefined ? {} : { plan: planOf(market) })}
            {...(live === undefined ? {} : { live })}
            {...(lastRun === undefined ? {} : { run: lastRun })}
            {...(inspected === undefined ? {} : { inspected })}
          />
        </section>
      </div>

      <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-2">
        {/* The squad ------------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-squad">
          <h2 className="text-sm font-semibold">AI Squad</h2>
          <CampaignSquad input={squad} />
        </section>

        {/* The boss ------------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-boss">
          <h2 className="text-sm font-semibold">The shields</h2>
          <ul className="mt-3 space-y-2" data-testid="campaign-shield-list">
            {view.shields.map((shield) => (
              <li
                key={shield.raidId}
                className="rounded-lg border border-arena-border p-2"
                data-testid={`shield-${shield.raidId}`}
                data-broken={shield.broken ? 'yes' : 'no'}
              >
                <p className="text-xs font-semibold text-slate-200">{shield.title}</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  {shield.broken ? (
                    <span className="text-arena-accent">
                      Broken — {shield.findings} finding{shield.findings === 1 ? '' : 's'}
                    </span>
                  ) : shield.started ? (
                    <span className="text-arena-warn">
                      Standing — {shield.runs} wave{shield.runs === 1 ? '' : 's'}, nothing found
                    </span>
                  ) : (
                    <span className="text-slate-400">Not entered yet</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* The clues ------------------------------------------------------ */}
        <section className="arena-panel p-4" data-testid="campaign-clues">
          <h2 className="text-sm font-semibold">Clues</h2>
          <p className="mt-1 max-w-sm text-xs text-slate-400">
            A raid that finishes without a finding gives up a clue. A raid that found something does
            not.
          </p>
          <ul className="mt-2 space-y-2" data-testid="campaign-clue-list">
            {view.clues.map((clue) => (
              <li key={clue.raidId} className="rounded-lg border border-arena-border p-2">
                <p className="max-w-sm text-xs text-slate-300" lang="th">
                  {clue.hint}
                </p>
              </li>
            ))}
            {view.clues.length === 0 ? (
              <li className="max-w-sm text-xs text-slate-400" data-testid="campaign-clue-empty">
                No clue yet.
              </li>
            ) : null}
          </ul>
        </section>

        {/* The waves ------------------------------------------------------ */}
        <section className="arena-panel p-4" data-testid="campaign-waves">
          <h2 className="text-sm font-semibold">The waves</h2>
          <ol className="mt-3 space-y-1" data-testid="campaign-wave-list">
            {view.waves.map((wave) => (
              <li key={wave.runId} className="max-w-sm text-xs text-slate-300">
                <span className="text-slate-400">#{wave.depth}</span>{' '}
                {/* **A look names itself, and names no raid** (D-125): it was a
                    peek, so the raid was never entered. */}
                {wave.lookId !== undefined ? 'a quick look' : (wave.raidId ?? 'the hunt')} —{' '}
                {wave.actionsUsed} actions, {wave.findings} finding
                {wave.findings === 1 ? '' : 's'}
              </li>
            ))}
            {view.waves.length === 0 ? (
              <li className="max-w-sm text-xs text-slate-400">No wave yet.</li>
            ) : null}
          </ol>
        </section>

        {/* The board ------------------------------------------------------ */}
        <DetectiveBoard
          board={board}
          onAddNote={board.addNote}
          onRemoveNote={board.removeNote}
          onUnpin={(pin: BoardPin) => board.unpin(pin.runId, pin.checkIndex)}
        />
      </div>
    </div>
  )
}

/** The run this screen knows about, when it knows one. */
function lastRunOf(
  market: MarketPhase,
  reverify: ReverifyPhase,
): RunSummary | undefined {
  if (market.kind === 'done') return market.run
  if (reverify.kind === 'done') return reverify.run
  return undefined
}

/** Where the hunt is, in the squad's vocabulary. */
function squadPhase(
  market: MarketPhase,
  reverify: ReverifyPhase,
): SquadInput['phase'] {
  if (reverify.kind === 'running') return 'running'
  if (market.kind === 'running') return 'running'
  if (market.kind === 'buying') return 'preparing'
  if (market.kind === 'prepared') return 'prepared'
  if (market.kind === 'done' || reverify.kind === 'done') return 'done'
  if (market.kind === 'failed' || reverify.kind === 'failed') return 'failed'
  return 'idle'
}

/** The plan on the table, when there is one. */
function planOf(market: MarketPhase): PreparedPlan | undefined {
  if (market.kind === 'prepared') return market.prepared
  if (market.kind === 'running') return market.prepared
  if (market.kind === 'done') return market.prepared
  return undefined
}

/** Why something was refused, when something was. */
function failureOf(
  market: MarketPhase,
  reverify: ReverifyPhase,
): string | undefined {
  if (market.kind === 'failed') return market.reason
  if (reverify.kind === 'failed') return reverify.reason
  return undefined
}

/** One probe on sale. */
function MarketLeadCard({
  lead,
  phase,
  onBuy,
}: {
  lead: CampaignMarketLead
  phase: MarketPhase
  onBuy: (item: { id: string; kind: 'probe' | 'look' }) => Promise<void>
}) {
  const busy = phase.kind === 'buying' || phase.kind === 'running'

  return (
    <div className="rounded-lg border border-arena-border p-3" data-testid={`lead-${lead.id}`}>
      {/* The title is a label, and the Thai carries the same weight as the
          English — so the two stand together rather than the Thai waiting
          underneath. */}
      <Bilingual
        en={lead.titleEn}
        th={lead.titleTh}
        className="text-xs font-semibold text-slate-200"
      />
      <Bilingual
        en={`— ${lead.saysEn}`}
        th={`— ${lead.saysTh}`}
        className="mt-1 max-w-sm text-xs text-slate-400"
      />
      <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid={`lead-cost-${lead.id}`}>
        {lead.cost} action{lead.cost === 1 ? '' : 's'} ·{' '}
        {lead.readOnly
          ? 'this one only looks'
          : `this one may change the shop: ${lead.risk.write} write, ${lead.risk.read} read`}
      </p>

      {lead.reasons.length > 0 ? (
        <ul className="mt-1 space-y-0.5" data-testid={`lead-reasons-${lead.id}`}>
          {lead.reasons.slice(0, 3).map((reason, index) => (
            <li key={index} className="max-w-sm text-xs text-slate-400">
              — {reason}
            </li>
          ))}
        </ul>
      ) : null}

      <button
        type="button"
        onClick={() => void onBuy({ id: lead.id, kind: 'probe' })}
        disabled={busy}
        className="arena-action mt-2 rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
        data-testid={`lead-buy-${lead.id}`}
      >
        Buy this probe
      </button>
    </div>
  )
}

/**
 * One quick look.
 *
 * **It has a button** (D-125): a look was on sale with a price and nothing
 * to buy it with, so the market showed five things that looked like goods and
 * were not. Now it is bought the way a probe is bought — priced, reserved
 * from the pool, and approved by a person before it walks the shop.
 */
function LookCard({
  look,
  phase,
  onBuy,
}: {
  look: CampaignLookView
  phase: MarketPhase
  onBuy: (item: { id: string; kind: 'probe' | 'look' }) => Promise<void>
}) {
  const busy = phase.kind === 'buying' || phase.kind === 'running'

  return (
    <li className="rounded-lg border border-arena-border p-2">
      <Bilingual
        en={look.titleEn}
        th={look.titleTh}
        className="text-xs font-semibold text-slate-200"
      />
      <p className="mt-1 max-w-sm text-xs text-slate-400">— {look.saysEn}</p>
      <p className="mt-1 max-w-sm text-xs text-slate-400">
        {look.cost} action{look.cost === 1 ? '' : 's'} ·{' '}
        {look.readOnly ? 'this one only looks' : 'this one may change the shop'}
      </p>
      <button
        type="button"
        onClick={() => void onBuy({ id: look.id, kind: 'look' })}
        disabled={busy}
        className="arena-action mt-2 rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
        data-testid={`look-buy-${look.id}`}
      >
        Peek at this
      </button>
    </li>
  )
}

/** The probe on the table, and what happens next. */
function MarketPhaseView({
  phase,
  name,
  setName,
  onConfirm,
}: {
  phase: MarketPhase
  name: string
  setName: (name: string) => void
  onConfirm: () => Promise<void>
}) {
  if (phase.kind === 'idle') return null

  if (phase.kind === 'buying') {
    return (
      <p className="mt-3 text-sm font-semibold text-arena-accent" data-testid="campaign-buying">
        Looking up the probe…
      </p>
    )
  }

  if (phase.kind === 'failed') {
    return (
      <p className="mt-3 text-xs text-arena-warn" data-testid="campaign-market-error">
        {phase.reason}
      </p>
    )
  }

  if (phase.kind === 'running') {
    return (
      <p className="mt-3 text-sm font-semibold text-arena-accent" data-testid="campaign-running">
        Running against the demo store…
      </p>
    )
  }

  if (phase.kind === 'done') {
    return (
      <div className="mt-3 space-y-2" data-testid="campaign-run-result">
        <p className="text-sm font-semibold">The probe finished: {phase.run.status}</p>
        <p className="max-w-sm text-xs text-slate-400">{phase.run.summary}</p>
        {phase.run.classification ? (
          <p className="text-xs">
            Classification: <strong>{phase.run.classification}</strong>
          </p>
        ) : null}
        <p className="text-xs">
          <Link
            href={`/runs/${phase.run.runId}`}
            className="text-arena-accent hover:underline"
            data-testid="campaign-run-report-link"
          >
            Read the report for this run
          </Link>
        </p>
      </div>
    )
  }

  const { prepared } = phase

  return (
    <div className="mt-3 space-y-3" data-testid="campaign-prepared">
      <div className="rounded-lg border border-arena-border p-3">
        <p className="text-xs font-semibold text-slate-200">
          {phase.item.titleEn} · {phase.cost} action{phase.cost === 1 ? '' : 's'} ·{' '}
          {phase.remainingAfter} left after
        </p>
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          {prepared.readOnly
            ? 'This probe only looks; it changes nothing.'
            : `This probe may change the shop: ${prepared.risk.write} write, ${prepared.risk.read} read.`}
        </p>

        <ol className="mt-2 space-y-1" data-testid="campaign-plan-steps">
          {prepared.steps.map((step) => (
            <li key={step.index} className="max-w-sm text-xs text-slate-300">
              <span className="text-slate-400">{step.index}.</span> <code>{step.action}</code>
              {step.target ? <span className="text-slate-400"> {step.target}</span> : null}{' '}
              <span className="text-slate-400">({step.risk})</span>
              {step.why ? <span className="block text-slate-400">— {step.why}</span> : null}
              {step.note ? <span className="block text-slate-400">{step.note}</span> : null}
            </li>
          ))}
        </ol>

        <p className="mt-2 text-xs font-semibold text-slate-300">What it expects to find</p>
        <ul className="mt-1 space-y-1" data-testid="campaign-plan-checks">
          {prepared.checks.map((check) => (
            <li key={check.index} className="max-w-sm text-xs text-slate-300">
              <span className="text-slate-400">{check.index}.</span> {check.says}{' '}
              <span className="text-slate-400">({check.strength})</span>
            </li>
          ))}
          {prepared.checks.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400">
              This probe claims nothing — it shows you what the shop said.
            </li>
          ) : null}
        </ul>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex-1 max-w-sm text-xs text-slate-400">
          Confirmed by
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded-lg border border-arena-border bg-arena-inset px-2 py-1 text-sm text-slate-200"
            data-testid="campaign-confirm-name"
            aria-label="Who confirms the probe"
          />
        </label>
        <button
          type="button"
          onClick={() => void onConfirm()}
          className="arena-action rounded-lg border border-arena-accent px-3 py-2 text-sm font-semibold text-arena-accent"
          data-testid="campaign-confirm"
        >
          Buy it and run it
        </button>
      </div>

      <Bilingual
        en="Nothing has run yet — confirm it first, and then a real browser opens."
        th="ยังไม่มีอะไรถูกรัน — ต้องกดยืนยันก่อน แล้วเบราว์เซอร์จริงจะเปิดขึ้น"
        className="max-w-sm text-xs text-slate-400"
      />
    </div>
  )
}

/**
 * One card.
 *
 * The card is a **question**, and the three things a player may do with it are
 * the three things there are: prove it again, say it is a bug, or say it is
 * not. The last two are the review (M4-T4), and the card only offers the
 * ones the server will accept — the same judgement, asked without a person,
 * so a button that would be refused is not shown.
 */
function CardView({
  card,
  phase,
  onProve,
  onDecide,
  review,
  pinned,
  onPin,
}: {
  card: CampaignCardView
  phase: ReverifyPhase
  onProve: (card: CampaignCardView) => Promise<void>
  onDecide: (card: CampaignCardView, decision: 'accept' | 'reject') => Promise<void>
  review: ReviewPhase
  pinned: boolean
  onPin: () => void
}) {
  const running = phase.kind === 'running' && phase.card.runId === card.runId
  const deciding =
    review.kind === 'running' &&
    review.card.runId === card.runId &&
    review.card.checkIndex === card.checkIndex

  return (
    <div
      className="rounded-lg border border-arena-border p-3"
      data-testid={`card-${card.runId}-${card.checkIndex}`}
    >
      <p className="text-xs font-semibold text-slate-200">{card.says ?? card.kind}</p>
      <p className="mt-1 max-w-sm text-xs text-slate-400">— {card.reason}</p>
      <p className="mt-1 max-w-sm text-xs text-slate-400">
        {card.strength} · {card.kind} · run {card.runId}
      </p>

      {card.reviewStatus === undefined ? null : (
        <p className="mt-1 text-xs" data-testid={`card-review-status-${card.runId}-${card.checkIndex}`}>
          <span className="text-slate-400">stands as:</span>{' '}
          <strong className={card.reviewStatus === 'verified' ? 'text-arena-accent' : 'text-slate-300'}>
            {card.reviewStatus}
          </strong>
          {card.raisedBy === undefined ? null : (
            <span className="text-slate-400"> · raised by {card.raisedBy}</span>
          )}
          {card.proofApprovedBy === undefined ? null : (
            <span className="text-slate-400"> · proof approved by {card.proofApprovedBy}</span>
          )}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {card.canProveAgain ? (
          <button
            type="button"
            onClick={() => void onProve(card)}
            disabled={running}
            className="arena-action rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
            data-testid={`card-prove-${card.runId}-${card.checkIndex}`}
          >
            {running ? 'Proving it again…' : 'Prove this again'}
          </button>
        ) : (
          <p className="max-w-sm text-xs text-slate-400" data-testid={`card-cannot-${card.runId}-${card.checkIndex}`}>
            This card cannot be proved again: the probe that raised it is not one the market sells
            any more, so its plan cannot be rebuilt.
          </p>
        )}

        {card.canConfirm ? (
          <button
            type="button"
            onClick={() => void onDecide(card, 'accept')}
            disabled={deciding}
            className="arena-action rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
            data-testid={`card-confirm-${card.runId}-${card.checkIndex}`}
          >
            {deciding ? 'Writing it down…' : 'Confirm this finding'}
          </button>
        ) : null}

        {card.canReject ? (
          <button
            type="button"
            onClick={() => void onDecide(card, 'reject')}
            disabled={deciding}
            className="rounded-lg border border-arena-border px-3 py-1.5 max-w-sm text-xs text-slate-300 disabled:opacity-50"
            data-testid={`card-reject-${card.runId}-${card.checkIndex}`}
          >
            This is not a bug
          </button>
        ) : null}

        {card.whyNot === undefined ? null : (
          <p className="w-full max-w-sm text-xs text-slate-400" data-testid={`card-why-not-${card.runId}-${card.checkIndex}`}>
            {card.whyNot}
          </p>
        )}

        <button
          type="button"
          onClick={onPin}
          className="rounded-lg border border-arena-border px-3 py-1.5 max-w-sm text-xs text-slate-400"
          data-testid={`card-pin-${card.runId}-${card.checkIndex}`}
        >
          {pinned ? 'Unpin from my board' : 'Pin to my board'}
        </button>
      </div>
    </div>
  )
}

/** The two verdicts, side by side. */
function ReverifyView({ phase }: { phase: ReverifyPhase }) {
  if (phase.kind === 'idle') return null

  if (phase.kind === 'running') {
    return (
      <p className="mt-3 text-sm font-semibold text-arena-accent" data-testid="campaign-reverifying">
        Proving it again from a clean shop…
      </p>
    )
  }

  if (phase.kind === 'failed') {
    return (
      <p className="mt-3 text-xs text-arena-warn" data-testid="campaign-reverify-error">
        {phase.reason}
      </p>
    )
  }

  const { comparison } = phase

  return (
    <div className="mt-3 space-y-2" data-testid="campaign-reverify-result">
      <p className="text-xs font-semibold text-slate-300">The two verdicts</p>
      <p className="text-xs" data-testid="campaign-reverify-status">
        <span className="text-slate-400">first run:</span> {comparison.before} →{' '}
        <span className="text-slate-400">second run:</span> {comparison.after} —{' '}
        <strong
          className={
            comparison.status === 'reproduced'
              ? 'text-arena-fail'
              : comparison.status === 'not_reproduced'
                ? 'text-arena-accent'
                : 'text-slate-400'
          }
        >
          {comparison.status === 'reproduced'
            ? 'reproduced'
            : comparison.status === 'not_reproduced'
              ? 'not reproduced'
              : 'still inconclusive'}
        </strong>
      </p>
      <p className="max-w-sm text-xs text-slate-400">{comparison.reason}</p>
      <p className="text-xs">
        <Link
          href={`/runs/${phase.run.runId}`}
          className="text-arena-accent hover:underline"
          data-testid="campaign-reverify-report-link"
        >
          Read the report for the second run
        </Link>
      </p>
    </div>
  )
}

/** What the person decided about a finding (M4-T4). */
function ReviewView({ phase }: { phase: ReviewPhase }) {
  if (phase.kind === 'idle') return null

  if (phase.kind === 'running') {
    return (
      <p className="mt-3 text-sm font-semibold text-arena-accent" data-testid="campaign-reviewing">
        Writing the decision down…
      </p>
    )
  }

  if (phase.kind === 'failed') {
    return (
      <p className="mt-3 text-xs text-arena-warn" data-testid="campaign-review-error">
        {phase.reason}
      </p>
    )
  }

  return (
    <div className="mt-3 space-y-2" data-testid="campaign-review-result">
      <p className="text-xs font-semibold text-slate-300" data-testid="campaign-review-status">
        The finding now stands as <strong>{phase.status}</strong>.
      </p>
      <p className="max-w-sm text-xs text-slate-400">
        {phase.decision === 'accept'
          ? 'A person looked at the evidence and confirmed it, so the report says so.'
          : 'A person looked at the evidence and said it is not a bug, so the report says that.'}
      </p>
      <p className="text-xs">
        <Link
          href={`/runs/${phase.card.runId}`}
          className="text-arena-accent hover:underline"
          data-testid="campaign-review-report-link"
        >
          Read the report for this run
        </Link>
      </p>
    </div>
  )
}
