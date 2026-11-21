'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { FuelGauge } from '@/app/_components/fuel-gauge'
import { useLiveProgress } from '@/app/_components/live-progress'
import { NextMoveCard } from '@/app/_components/next-move-card'
import { PlayerNamePrompt } from '@/app/_components/player-name-prompt'
import { usePlayerName } from '@/app/_components/player-name-store'
import { SoundToggle, useGameCue } from '@/app/_components/sound-toggle'
import { WaveTree } from '@/app/_components/wave-tree'
import {
  NO_PROBE_CHOSEN,
  resolveChosenProbe,
  type CommandFacts,
} from '@/domain/arena/commands'
import { nextMoveForHunt } from '@/domain/arena/next-move'
import type { EvidencePhase, InspectedAction } from '@/domain/arena/evidence-view'
import { approvePlayerName, DEFAULT_PLAYER_NAME } from '@/domain/arena/player-name'
import type { SquadInput } from '@/domain/arena/squad-state'
import { wordingFor } from '@/domain/arena/strength-wording'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { buildBossBar, type BossCellState } from '@/domain/campaign/boss-bar'
import { RECOMMENDATION_BADGE } from '@/domain/campaign/market-recommendation'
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
  const [starting, setStarting] = useState(false)
  /**
   * The name the browser remembers (GAME.md §8 item H).
   *
   * **It is a prefill, never an approval.** The box on the confirm card is
   * the person's own: what they type wins over what the browser remembers,
   * and the server is told what is in the box — the browser's copy is for
   * display (D-035, D-044).
   */
  const { name: remembered, remember } = usePlayerName()
  const [typed, setTyped] = useState<string | undefined>(undefined)
  const [invalid, setInvalid] = useState(false)

  // **The box holds what the person typed**, or what the browser remembers
  // while they have typed nothing, or the default while there is neither. An
  // empty box is a value of its own — a person who clears it meant to.
  const name = typed ?? remembered ?? DEFAULT_PLAYER_NAME
  const setName = useCallback((value: string): void => {
    setTyped(value)
  }, [])
  /**
   * The probe the player chose in the market (M10-T2).
   *
   * The hunt's *"Investigate this element"* command buys **this** probe. It
   * used to buy the first one on sale, whatever the player was looking at —
   * so the player pressed a command that read like *"look into this"* and got
   * a different probe, without being told.
   *
   * The choice is **the player's own** and it lives in the browser, like the
   * board: it is a thing the player picks, not a thing the arena decides.
   */
  const [chosenLeadId, setChosenLeadId] = useState<string | undefined>(undefined)

  // The board is the player's own, and it lives in the browser. With no
  // campaign there is no board to keep, so it is kept under a key that no
  // campaign uses — the hooks still run, which is what React asks for. The
  // person's own id is in the key too, so two people in one browser keep two
  // boards (M8, D-071).
  const board = useBoard(view?.id ?? 'no-campaign', personId)

  /*
   * The game's sound and motion (M10-T9).
   *
   * **The hook watches the hunt's own state**, so a beat is announced when
   * the state it names has arrived — and nothing on this page is ever
   * waiting for a sound: a cue is fired *after* the fact, and no cue can
   * decide anything.
   */
  const { setting: soundSetting, toggle: toggleSound, banner: soundBanner } = useGameCue({
    hasHunt: view !== undefined,
    shieldsBroken: view?.shields.filter((shield) => shield.broken).length ?? 0,
    huntComplete: view?.complete ?? false,
    refused:
      market.kind === 'failed' || reverify.kind === 'failed' || review.kind === 'failed',
    prepared: market.kind === 'prepared',
    runOutcome: market.kind === 'done' ? market.run.outcome : undefined,
    reverified: reverify.kind === 'done' ? reverify.comparison.status : undefined,
    decided: review.kind === 'done' ? review.decision : undefined,
  })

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

  const buyProbe = useCallback(async (leadId: string): Promise<void> => {
    setMarket({ kind: 'buying' })
    try {
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // **A probe is bought** ✅ ✅ — and only a probe ✅ ✅: a **look** is
        // peeked at in **one click** ✅ ✅ (M10-T8 ✅ ✅, GAME.md §8 ข้อ G ✅
        // ✅), so it never comes through here ✅ ✅. A branch nobody walks is
        // a second answer waiting to be wrong ✅ ✅.
        body: JSON.stringify({ action: 'buy', leadId }),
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
          id: leadId,
          kind: 'probe',
          titleEn: leadId,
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

  /**
   * Buy **the probe the player chose** (M10-T2).
   *
   * The hunt's *"Investigate this element"* command comes through here, and
   * it buys the probe in the market the player picked. With nothing chosen
   * there is no probe to buy, and the reason is the domain's own words — the
   * same ones the command area shows while the command is dark.
   */
  const buyChosenProbe = useCallback(
    (chosenId: string | undefined): void => {
      if (chosenId === undefined) {
        setMarket({ kind: 'failed', reason: NO_PROBE_CHOSEN.en })
        return
      }
      void buyProbe(chosenId)
    },
    [buyProbe],
  )

  /**
   * Peek at a quick look — **one click** (M10-T8, GAME.md §8 ข้อ G).
   *
   * **The PM's answer**: *"one click, and the button says what is going to
   * happen first"* ✅ ✅ — so the **plan is on the card** ✅ ✅ (the view
   * carries the look's own steps ✅ ✅), and the click **is** the approval ✅
   * ✅. The server still prepares the plan ✅ ✅, still checks it ✅ ✅, still
   * reserves it from the pool ✅ ✅ and still runs it under a **named**
   * confirmation bound to that plan's digest ✅ ✅ (D-035 ✅ ✅).
   *
   * **And it costs what it says** ✅ ✅ — the look's two actions come out of
   * the pool ✅ ✅ (D-125 ✅ ✅), and it enters **no raid** ✅ ✅ and claims
   * **nothing** ✅ ✅.
   */
  const peek = useCallback(
    async (lookId: string): Promise<void> => {
      // **The box decides** (GAME.md §8 item H) — the same rule the probe's
      // approval follows ✅ ✅: the remembered name is a prefill and never
      // stands in for what the person has in the box ✅ ✅, and an empty box
      // is refused here ✅ ✅ rather than filled from the browser ✅ ✅.
      const approved = approvePlayerName({ field: name, remembered })
      if (!approved.usable) {
        setInvalid(true)
        return
      }
      setInvalid(false)
      remember(approved.sent)

      setMarket({ kind: 'buying' })

      try {
        const response = await fetch('/api/campaigns', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'peek-run', lookId, by: approved.sent }),
        })
        const body = (await response.json().catch(() => null)) as
          | {
              ok?: boolean
              reason?: string
              run?: RunSummary
              prepared?: PreparedPlan
            }
          | null

        if (!response.ok || body?.ok !== true || body.run === undefined || body.prepared === undefined) {
          setMarket({
            kind: 'failed',
            reason: body?.reason ?? `the arena answered ${response.status}`,
          })
          return
        }

        setMarket({ kind: 'done', run: body.run, prepared: body.prepared })
        router.refresh()
      } catch {
        setMarket({ kind: 'failed', reason: 'the arena could not be reached' })
      }
    },
    [name, remembered, remember, router],
  )

  const confirm = useCallback(async (): Promise<void> => {
    if (market.kind !== 'prepared') return

    // **The box decides** (GAME.md §8 item H). The remembered name is a
    // prefill and never stands in for what the person has in the box — and
    // an empty box is refused here rather than filled from the browser.
    const approved = approvePlayerName({ field: name, remembered })
    if (!approved.usable) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    remember(approved.sent)

    setMarket({ kind: 'running', prepared: market.prepared })

    try {
      const response = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          planId: market.prepared.id,
          by: approved.sent,
        }),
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
  }, [market, name, remembered, remember, router])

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
        {soundBanner}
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
        {/* The switch is here before the hunt is, so the sound can be turned
            off before the first beat is played. */}
        <SoundToggle setting={soundSetting} onToggle={toggleSound} className="mt-3" />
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

  /**
   * The probe the player chose — and **only** it.
   *
   * The choice is resolved against the market that is on sale **now**: a hunt
   * that moved on to the next raid takes its probes with it, so a choice
   * that is no longer for sale buys nothing. That is the honest answer, and
   * it is the same answer the command area gives when the command is dark.
   */
  const chosenProbe = resolveChosenProbe(view.market, chosenLeadId)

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
    // **The hunt buys the probe the player chose** (M10-T2) — so the command
    // is dark until there is one to buy.
    ...(chosenProbe === undefined ? {} : { chosenProbeId: chosenProbe.id }),
    huntComplete: view.complete,
    actionsLeft: view.budget.remaining,
    reportReady: view.waves.length > 0,
  }

  const evidencePhase: EvidencePhase =
    running ? 'running' : lastRun !== undefined ? 'done' : market.kind === 'prepared' ? 'prepared' : 'idle'

  /*
   * The next move — **one card**, and the domain decides every word of it
   * (GAME.md §8 item A). The card is drawn from the hunt's own state: the
   * pool, the market, the cards and the shields, so it cannot point at
   * something the screen does not have.
   */
  const nextMove = nextMoveForHunt({
    view,
    running,
    prepared: market.kind === 'prepared',
    step:
      live === undefined
        ? undefined
        : { current: live.actions.length, total: live.maxActions ?? live.actions.length },
  })

  /*
   * The pool is fuel, not progress: the gauge drains as the hunt spends it, and
   * it is the only bar in the product. Its colour turns as it runs low, and the
   * number beside it always says the same thing in words.
   */
  const poolTotal = Math.max(1, view.budget.total)

  /*
   * The boss's bar: five cells, one per raid, in the order the raids come.
   *
   * The bar is **built by the domain** from the hunt's own state — the
   * shields the rows say, the waves they came from, and the findings that
   * broke them — so a cell cannot claim anything the database does not hold.
   * The page draws the cells and adds none of its own words.
   */
  const boss = buildBossBar({
    shields: view.shields,
    waves: view.waves,
    findings: view.cards.map((card) => ({ runId: card.runId, reason: card.reason })),
    ...(view.currentRaid === undefined ? {} : { currentRaid: view.currentRaid }),
  })

  return (
    /* The commands come first in the document: on a phone the hunt's three
       working commands sat at the ten thousandth pixel of scroll, below the
       market, the cards and the evidence. On a wide screen the grid places
       the command area in the first cell of the narrow column, so the
       document order, the reading order and the focus order are one thing at
       every size. */
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-start">
      {soundBanner}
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
        {/* The switch for the game's sound and motion (M10-T9) — it is the
            player's own, and it says which state it is in. */}
        <SoundToggle setting={soundSetting} onToggle={toggleSound} className="mt-3" />
        <CampaignCommands
          facts={facts}
          /* **The confirmation names the probe and its price** (M10-T3,
              GAME.md §8 item 0.3): the command area asks before a buy
              starts, and a panel that said only *"a probe"* would be a
              panel asking about something abstract. The facts travel as a
              **prop** and never as part of `CommandFacts` — the price is
              what this screen knows, not what the command area decides. */
          buy={
            chosenProbe === undefined
              ? undefined
              : {
                  title: { en: chosenProbe.titleEn, th: chosenProbe.titleTh },
                  cost: chosenProbe.cost,
                  remaining: facts.actionsLeft,
                }
          }
          handlers={{
            // The hunt investigates by buying **the probe the player chose**
            // (M10-T2) — never the first one on sale. The plan workflow is
            // the same workflow under another name, so it is bound the same
            // way: no command can ever be a button with nothing behind it.
            'prepare-plan': () => {
              buyChosenProbe(chosenProbe?.id)
            },
            'buy-probe': () => {
              buyChosenProbe(chosenProbe?.id)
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
        {/* The next move ---------------------------------------------------
            **One card, and it is built by the domain** ✅ ✅ (GAME.md §8 item A
            ✅ ✅): the state, the one action and the one button's label all
            come from `nextMoveForHunt` ✅ ✅, so the card cannot say something
            the screen does not know ✅ ✅ — and it adds **no words of its
            own** ✅ ✅ ✅. */}
        <NextMoveCard move={nextMove} />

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

        {/* The boss's bar -------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-boss-bar">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">The boss</h2>
            <p className="text-xs text-slate-400" data-testid="campaign-boss-count">
              {boss.broken} / {boss.shields} shields broken
            </p>
          </div>

          {/*
            Five cells, in the order the raids come. A cell that has fallen
            says **why** — the finding that broke it, in the target's own
            words — because a colour on its own is not information.
          */}
          <ol className="mt-3 grid grid-cols-5 gap-2" data-testid="campaign-boss-cells">
            {boss.cells.map((cell) => (
              <li
                key={cell.raidId}
                data-testid={`boss-cell-${cell.raidId}`}
                data-state={cell.state}
                className={bossCellClass(cell.state)}
              >
                <p className="text-xs font-semibold text-slate-400">
                  {cell.index + 1} / {boss.shields}
                </p>
                <Bilingual
                  en={cell.titleEn}
                  th={cell.titleTh}
                  className="mt-1 text-xs font-semibold text-slate-200"
                />
                <Bilingual
                  en={cell.says.en}
                  th={cell.says.th}
                  className={`mt-1 text-xs ${bossCellWordClass(cell.state)}`}
                />
                {cell.finding === undefined ? null : (
                  <p
                    className="mt-1 text-xs text-arena-fail"
                    data-testid={`boss-finding-${cell.raidId}`}
                  >
                    {cell.finding}
                  </p>
                )}
              </li>
            ))}
          </ol>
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
            en={`${GAME_WORDS.marketTitle.en} — every ${GAME_WORDS.probe.en} has a real price, a real risk and a real reason.`}
            th={`${GAME_WORDS.marketTitle.th} — ทุก${GAME_WORDS.probe.th}มีราคาจริง ความเสี่ยงจริง และเหตุผลจริง`}
            className="mt-1 max-w-sm text-xs text-slate-400"
          />

          {view.complete ? (
            <p className="mt-3 text-sm font-semibold text-arena-accent" data-testid="campaign-complete">
              Every shield is broken. The hunt is won.
            </p>
          ) : null}

          {/* **Which probe the command will buy** (M10-T2). The player picks
              it in the market, and the page says which one they picked — so
              the command is never a surprise. */}
          <p className="mt-2 max-w-sm text-xs text-slate-400" data-testid="campaign-chosen-probe">
            {chosenProbe === undefined
              ? 'No probe is chosen yet — choose one below, and the command will buy that one.'
              : `The command will buy: ${chosenProbe.titleEn}`}
          </p>

          {/* The probes are a market: two to a row, so each one is read as a
              card rather than as a line of text running the width of the
              screen. */}
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {view.market.map((lead) => (
              <MarketLeadCard
                key={lead.id}
                lead={lead}
                phase={market}
                onBuy={buyProbe}
                chosen={chosenLeadId === lead.id}
                onChoose={setChosenLeadId}
                recommendation={
                  view.recommendation?.leadId === lead.id ? view.recommendation : undefined
                }
              />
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
                  <LookCard key={look.id} look={look} phase={market} onPeek={peek} />
                ))}
              </ul>
            </>
          ) : null}

          <MarketPhaseView
            phase={market}
            name={name}
            setName={setName}
            onConfirm={confirm}
            remembered={remembered}
            invalid={invalid}
          />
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
          {/* The shield's word comes from the **vocabulary** (GAME.md §8 item
              D) — the hunt's pages and the command area now say the same
              word, and this heading had no Thai at all. */}
          <h2 className="text-sm font-semibold">
            <Bilingual en="The shields" th={GAME_WORDS.shield.th} />
          </h2>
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
            {/* **The waves are a tree, not a line** (GAME.md §8 item E): a wave
                that follows another wave hangs under it, and a chain that
                closes on itself is opened and marked. The tree asks the pure
                judgement (`buildWaveTree`) for the shape — the page does not
                arrange the waves itself. */}
            <WaveTree waves={view.waves} />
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

/**
 * How a cell of the boss's bar is drawn.
 *
 * Three looks, and they are told apart at a glance: a shield that has fallen
 * is red, the raid being fought has a bright frame, and a raid that has not
 * been reached is faded.
 */
function bossCellClass(state: BossCellState): string {
  switch (state) {
    case 'broken':
      return 'rounded-lg border border-arena-fail bg-arena-fail/10 p-2'
    case 'playing':
      return 'rounded-lg border-2 border-arena-accent bg-arena-accent/10 p-2'
    case 'ahead':
      return 'rounded-lg border border-arena-border bg-arena-inset/40 p-2 opacity-70'
  }
}

/** The colour of a cell's own words. */
function bossCellWordClass(state: BossCellState): string {
  switch (state) {
    case 'broken':
      return 'text-arena-fail'
    case 'playing':
      return 'text-arena-accent'
    case 'ahead':
      return 'text-slate-400'
  }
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
  chosen,
  onChoose,
  recommendation,
}: {
  lead: CampaignMarketLead
  phase: MarketPhase
  onBuy: (leadId: string) => Promise<void>
  /** Is this the probe the player chose for the command? */
  chosen: boolean
  /** The player chose this probe for the command (M10-T2). */
  onChoose: (leadId: string) => void
  /**
   * The market's advice about **this** probe, when it has one.
   *
   * **A recommendation, never a choice** ✅ ✅ — the card keeps its own
   * button ✅ ✅, and the badge says what the market would pick and why ✅ ✅
   * (GAME.md §8 ข้อ J ✅ ✅). A player who disagrees still has every probe on
   * sale ✅ ✅.
   */
  recommendation?: { readonly reason: { readonly en: string; readonly th: string } }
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

      {recommendation !== undefined ? (
        /* **The market's advice** ✅ ✅ — on **this** card ✅ ✅, and with the
            reason the market weighed it by ✅ ✅. It is **advice** ✅ ✅: the
            card keeps its own button ✅ ✅, and the words come from the
            market's own catalogue ✅ ✅ (the page writes none of its own
            ✅ ✅). */
        <p
          className="mt-1 max-w-sm rounded border border-arena-accent px-2 py-1 text-xs text-arena-accent"
          data-testid={`lead-recommended-${lead.id}`}
        >
          <Bilingual en={RECOMMENDATION_BADGE.en} th={RECOMMENDATION_BADGE.th} />
          <Bilingual en={recommendation.reason.en} th={recommendation.reason.th} />
        </p>
      ) : null}

      {lead.reasons.length > 0 ? (
        <ul className="mt-1 space-y-0.5" data-testid={`lead-reasons-${lead.id}`}>
          {lead.reasons.slice(0, 3).map((reason, index) => (
            <li key={index} className="max-w-sm text-xs text-slate-400">
              — {reason}
            </li>
          ))}
        </ul>
      ) : null}

      {/* **Choosing, not buying** (M10-T2). The radio says which probe the
          *"Investigate this element"* command will buy; the button below
          buys this probe straight away. They are two different things, so
          they are two different controls — a market where choosing a probe
          also bought it would be a market with one button wearing two
          names. */}
      <label className="mt-2 flex max-w-sm items-center gap-2 text-xs text-slate-300">
        <input
          type="radio"
          name="campaign-chosen-probe"
          value={lead.id}
          checked={chosen}
          onChange={() => onChoose(lead.id)}
          data-testid={`lead-choose-${lead.id}`}
        />
        <span>Choose this probe for the command</span>
        {chosen ? (
          <span className="font-semibold text-arena-accent" data-testid={`lead-chosen-${lead.id}`}>
            Chosen
          </span>
        ) : null}
      </label>

      <button
        type="button"
        onClick={() => void onBuy(lead.id)}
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
  onPeek,
}: {
  look: CampaignLookView
  phase: MarketPhase
  onPeek: (lookId: string) => Promise<void>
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

      {/* **The plan is on the card, before the click** ✅ ✅ — the PM's
          answer ✅ ✅ (GAME.md §8 ข้อ G ✅ ✅): the click **is** the approval
          ✅ ✅, so the person must have read what is going to happen ✅ ✅.
          The steps are the look's **own** steps ✅ ✅ — the plan the server
          will build ✅ ✅ — and they say **nothing** about the shop's
          defects ✅ ✅ (D-023 rule 3 ✅ ✅). */}
      <ul className="mt-1 space-y-0.5" data-testid={`look-plan-${look.id}`}>
        {look.steps.map((step, index) => (
          <li key={index} className="max-w-sm text-xs text-slate-400">
            — {step.action}
            {step.target === undefined ? '' : ` → ${step.target}`}
            {step.why === undefined ? '' : `: ${step.why}`}
          </li>
        ))}
      </ul>
      {/* **And what it claims** ✅ ✅ — nothing ✅ ✅ (D-125 ✅ ✅), so the
          player is not left wondering why a peek found no defect ✅ ✅. */}
      <p className="mt-1 max-w-sm text-xs text-slate-400" data-testid={`look-claims-${look.id}`}>
        {look.checks === 0
          ? 'This one checks nothing — it shows what the shop said, and claims nothing.'
          : `This one carries ${look.checks} check${look.checks === 1 ? '' : 's'}.`}
      </p>

      <button
        type="button"
        onClick={() => void onPeek(look.id)}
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
  remembered,
  invalid,
}: {
  phase: MarketPhase
  name: string
  setName: (name: string) => void
  onConfirm: () => Promise<void>
  /** What the browser remembers (GAME.md §8 item H) — for the prompt only. */
  remembered: string | null
  /** Whether the player tried to approve with a name that is not one. */
  invalid: boolean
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
              {/* **The meaning, not the label** (M10-T5): a rule says the
                  target contradicts itself, a value says it is still a
                  suspicion — and the strength is the check kind's, in code. */}
              <Bilingual
                en={wordingFor(check.strength).en}
                th={wordingFor(check.strength).th}
                className="text-slate-400"
              />
            </li>
          ))}
          {prepared.checks.length === 0 ? (
            <li className="max-w-sm text-xs text-slate-400">
              This probe claims nothing — it shows you what the shop said.
            </li>
          ) : null}
        </ul>
      </div>

      <PlayerNamePrompt remembered={remembered} invalid={invalid} />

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
        {/* **The meaning, not the label** (M10-T5): the word "rule" or
            "value" said nothing to a player. A rule says the target
            contradicts itself; a value says it is still a suspicion — and
            the strength is the check kind's, in code. */}
        <span data-testid={`card-strength-${card.runId}-${card.checkIndex}`}>
          <Bilingual
            en={wordingFor(card.strength).en}
            th={wordingFor(card.strength).th}
            className="font-semibold"
          />
        </span>
        {' · '}
        {card.kind} · run {card.runId}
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
