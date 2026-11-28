'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import {
  DEFAULT_SOUND_SETTING,
  beatBetween,
  cueFor,
  cueParts,
  readSoundSetting,
  soundPhrases,
  toggleSoundSetting,
  writeSoundSetting,
  type Cue,
  type CueFacts,
  type CueKind,
  type SoundSetting,
  type SoundStorage,
} from '@/domain/arena/sound-setting'

/**
 * The game's sound and motion — the switch, the cues, and the banner
 * (M10-T9).
 *
 * ## The switch is a real setting
 *
 * It is kept in the browser's own storage, the way the detective's board
 * is kept (D-088), and the words it shows are **looked up** in
 * `src/domain/arena/sound-setting.ts` — the rule about the switch's own
 * words lives there, where a test can hold it (rule 9).
 *
 * ## The tone is a sine wave, and it may fail
 *
 * **No asset and no dependency**: the Web Audio API makes the note, so the
 * repository holds no binary and `package.json` is not touched. A browser
 * that will not let a page make a sound until the page is touched is
 * **normal**, so every step is wrapped: **a cue that cannot play is
 * silent, and the page is never broken by it.**
 *
 * ## And nothing waits for a cue
 *
 * The cue is fired **after** the state it announces, and nothing in the
 * page is allowed to be true only once a cue has played. That is what
 * keeps the e2e from becoming flaky: a tone is a courtesy at the end of a
 * move, never a step in it.
 */

/** How long the banner stays on the screen, in milliseconds. */
const BEAT_MS = 2600

/**
 * The browser's own storage, when it will hand it over.
 *
 * `null` when there is no browser (the server-rendered page) and `null`
 * when the browser refuses — a privacy mode that will not give the page
 * its storage is a browser that cannot keep a setting, and the page says
 * the default rather than pretending.
 */
function browserStorage(): SoundStorage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * Does the operating system ask for less motion?
 *
 * **A browser that cannot answer says no** — a machine that cannot say
 * *"less motion, please"* is treated as one that wants less of it.
 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * The setting, as the page holds it.
 *
 * `localStorage` does not tell a page when it changed, so the arena keeps
 * its own small store — **the same shape as the detective's board**
 * (`src/app/campaign/board.tsx`): one snapshot, and the listeners to tell
 * when it moves. The snapshot is a **word**, so it is stable by value and
 * `useSyncExternalStore` can compare it.
 */
let held: SoundSetting | undefined
const listeners = new Set<() => void>()

/** The setting, as this page last read it. */
function snapshot(): SoundSetting {
  if (held === undefined) held = readSoundSetting(browserStorage())
  return held
}

/** Tell everybody who is looking that the setting moved. */
function announce(): void {
  for (const listener of listeners) listener()
}

/** Listen for the setting moving. */
function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

/** The setting, as the server knows it: the browser's storage is not the
 * server's business, so the server says the default. */
function serverSnapshot(): SoundSetting {
  return DEFAULT_SOUND_SETTING
}

/**
 * The one audio context the page uses.
 *
 * It is created **lazily** — the first time a cue is played, which is
 * after the player has touched the page — so a page that is only looked at
 * never asks the browser for an audio device.
 */
let shared: AudioContext | null = null

/** The audio context, when there is one. */
function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null

  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (Ctor === undefined) return null

  try {
    if (shared !== null && shared.state !== 'closed') return shared
    shared = new Ctor()
    return shared
  } catch {
    return null
  }
}

/**
 * Make one note.
 *
 * **Every step may fail, and every failure is silent.** A browser that
 * blocks the audio, a machine with no audio device, a policy that says no:
 * none of them is the page's problem, and none of them may throw.
 */
function playTone(cue: Cue): void {
  const context = audioContext()
  if (context === null) return

  try {
    if (context.state === 'suspended') {
      // The browser will not let a page make a sound until the page has
      // been touched. Asking is cheap; being refused is not a failure.
      context.resume().catch(() => {})
    }

    const seconds = cue.ms / 1000
    const now = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()

    oscillator.type = 'sine'
    oscillator.frequency.value = cue.hz
    // The gain never reaches zero — an exponential ramp to zero is an
    // error, and the ramp is what makes the note fade rather than click.
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)

    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + seconds + 0.02)
  } catch {
    // A cue that cannot play is silent, and the page is never broken by it.
  }
}

/**
 * The switch.
 *
 * **A toggle button**: the label names the thing, `aria-pressed` says
 * which state it is in, and the state is written out beside it — so the
 * state is never carried by the colour alone.
 */
export function SoundToggle({
  setting,
  onToggle,
  className,
}: {
  /** Which state the setting is in. */
  setting: SoundSetting
  /** Turn it off, or on again. */
  onToggle: () => void
  /** The classes the button takes — where it stands on the page. */
  className?: string
}) {
  const phrases = soundPhrases(setting)

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`w-full rounded-lg border border-arena-border px-3 py-2 text-left text-xs text-arena-body${
        className === undefined ? '' : ` ${className}`
      }`}
      data-testid="sound-toggle"
      data-sound={setting}
      aria-pressed={setting === 'on'}
      title={phrases.actionEn}
    >
      <Bilingual en={phrases.labelEn} th={phrases.labelTh} className="text-xs font-semibold" />
      <Bilingual
        en={phrases.stateEn}
        th={phrases.stateTh}
        className="text-xs text-arena-mute"
        wrapClassName="mt-0.5"
      />
    </button>
  )
}

/**
 * The banner a cue shows.
 *
 * **It is out of the page's way**: fixed at the top, it takes no space in
 * the document, and it takes no clicks either (`pointer-events: none`) —
 * so a banner that is on the screen can never stand between a player and
 * a button.
 */
function BeatBanner({ cue, motion }: { cue: Cue; motion: boolean }) {
  return (
    <div
      className="arena-beat"
      data-testid="campaign-beat"
      data-beat={cue.kind}
      data-motion={motion ? 'on' : 'off'}
      role="status"
      aria-live="polite"
    >
      <Bilingual en={cue.saysEn} th={cue.saysTh} className="text-xs font-semibold" />
    </div>
  )
}

/** What the game's cues can do. */
export type GameCue = {
  /** Which state the setting is in. */
  readonly setting: SoundSetting
  /** Turn the cues off, or on again. */
  readonly toggle: () => void
  /**
   * Announce a beat.
   *
   * **It never decides anything**: it is fired after the state it
   * announces, and the state is already true whether or not a tone was
   * made.
   */
  readonly play: (kind: CueKind) => void
  /** The banner to show, when there is one. */
  readonly banner: ReactNode
}

/**
 * The game's cues.
 *
 * The hook reads the setting from the browser's own storage (the server
 * knows nothing about it), watches the operating system's answer about
 * motion, and holds the banner for a moment.
 *
 * **A beat is a change**, so the hook watches the hunt's own state and
 * asks the domain which beat happened between the state before and the
 * state after (`beatBetween`). Nothing on the page waits for it: the cue
 * is fired *after* the state it announces, and no cue decides anything.
 */
export function useGameCue(world: CueFacts): GameCue {
  const setting = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const reduced = useSyncExternalStore(subscribeToMotion, motionSnapshot, serverMotionSnapshot)
  const [beat, setBeat] = useState<Cue | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seen = useRef<CueFacts | undefined>(undefined)

  const play = useCallback(
    (kind: CueKind): void => {
      const parts = cueParts(setting, reduced)
      if (!parts.words) return

      const cue = cueFor(kind)
      if (parts.tone) playTone(cue)
      setBeat(cue)
    },
    [reduced, setting],
  )

  // The beat between the last state of the hunt and this one.
  useEffect(() => {
    const before = seen.current
    seen.current = world
    // The first state is not a beat: the page has just opened.
    if (before === undefined) return
    const kind = beatBetween(before, world)
    if (kind !== undefined) play(kind)
  }, [play, world])

  // The banner goes away by itself, and a new beat replaces the old one.
  useEffect(() => {
    if (beat === undefined) return undefined

    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setBeat(undefined)
      timer.current = null
    }, BEAT_MS)

    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current)
        timer.current = null
      }
    }
  }, [beat])

  const toggle = useCallback((): void => {
    const next = toggleSoundSetting(snapshot())
    // The page's own copy moves first, so a browser that will not keep the
    // setting still has a switch that works for this session.
    held = next
    writeSoundSetting(browserStorage(), next)
    // **A cue that is switched off says nothing at all** — not even the
    // words it had already said.
    if (next === 'off') setBeat(undefined)
    announce()
  }, [])

  const parts = cueParts(setting, reduced)
  const banner = beat === undefined ? null : <BeatBanner cue={beat} motion={parts.motion} />

  return { setting, toggle, play, banner }
}

/** Listen for the operating system's answer about motion changing. */
function subscribeToMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }

  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', onChange)
  return () => {
    query.removeEventListener('change', onChange)
  }
}

/** What the operating system says about motion, right now. */
function motionSnapshot(): boolean {
  return prefersReducedMotion()
}

/** What the server says about motion: the browser's setting is not the
 * server's business, so the server says no. */
function serverMotionSnapshot(): boolean {
  return false
}
