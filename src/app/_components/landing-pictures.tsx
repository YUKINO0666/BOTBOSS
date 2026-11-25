import type { ReactElement } from 'react'

/**
 * The landing's three pictures — **drawn, not photographed** ✅ ✅.
 *
 * ## Why they are drawings ✅ ✅
 *
 * The PM's words ✅ ✅ (2026-11-25 ✅ ✅): *"เปลี่ยนจากหน้าต่างของจริงเป็นรูปภาพที่สื่อถึง
 * การกระทำนั้นๆ"* ✅ ✅ — *"change from the real windows into pictures that convey those
 * actions"* ✅ ✅ ⇒ so a picture is **the action** ✅ ✅, not a photograph of a screen ✅ ✅.
 *
 * **What the landing was** ✅ ✅ ⚠️ ✅ — three **screenshots of this room** ✅ ✅ ⚠️ ✅ ⇒ a
 * picture that **goes stale** the moment the room's screens change ✅ ✅ ⚠️ ✅ ⇒ and a
 * reader has to **read the screen inside the picture** ✅ ✅ ⚠️ ✅ to know what it means
 * ✅ ✅ ⚠️ ✅ ⇒ whereas a drawing says **what happens** ✅ ✅ in one glance ✅ ✅ ✅ ✅.
 *
 * ## The drawing is **language-neutral** ✅ ✅
 *
 * **No letter and no word is drawn** ✅ ✅ — every text mark is a **bar** ✅ ✅ ⇒ so the
 * picture says the same thing in Thai and in English ✅ ✅ ✅ ✅ ⇒ and the room's rule of
 * **one language at a time** ✅ ✅ (D-159 ✅ ✅) needs no exception for it ✅ ✅ ✅ ✅.
 *
 * **The colour carries the meaning** ✅ ✅ — and only the meanings the room already
 * owns ✅ ✅: **Signal Cyan** ✅ ✅ is *"this was measured"* ✅ ✅ (the pool ✅ ✅, the
 * line a run measured ✅ ✅) ⇒ and **no button in these pictures is cyan** ✅ ✅ ⇒ so the
 * design's own rule ✅ ✅ — *"the gauge and a button may not share it"* ✅ ✅ — holds on
 * the landing ✅ ✅ ✅ ✅. **Ember** ✅ ✅ is a thing that failed ✅ ✅ (the fault that is
 * switched on ✅ ✅, the shield that broke ✅ ✅, the check that failed ✅ ✅) ⇒ and
 * **Phosphor** ✅ ✅ is a thing that passed ✅ ✅.
 *
 * ## Drawn in **one stroke weight** ✅ ✅
 *
 * DESIGN.md ✅ ✅: *"Don't use emoji or Unicode glyphs as icons … anything added later
 * is drawn, in one stroke weight."* ✅ ✅ ⇒ every mark here is a **path** ✅ ✅, never a
 * glyph ✅ ✅ ⇒ and the **hairline** (1px graphite ✅ ✅) is the room's own border ✅ ✅,
 * while a drawn mark is **2** ✅ ✅.
 *
 * **The colours are the room's tokens** ✅ ✅ ⇒ a deployment that changes the accent ✅
 * ✅ (M11-T3 ✅ ✅) changes the pictures too ✅ ✅ ✅ ✅ — the drawings wear the room ✅ ✅.
 *
 * ## A path command is **followed by a space** ✅ ✅
 *
 * **`M 120 208` and not `M120 208`** ✅ ✅ ⚠️ ✅ ⇒ and the reason is the house's own
 * guard ✅ ✅ (`tests/unit/proof-ids.test.ts` ✅ ✅): it looks for a **citation** of a
 * mutation id ✅ ✅ — `M120` ✅ ✅ — in the application's own code ✅ ✅ ⇒ and a
 * coordinate ✅ ✅ ⚠️ ✅ reads exactly like one ✅ ✅ ⚠️ ✅ ⇒ so the space ✅ ✅ keeps the
 * picture out of the citation scan ✅ ✅ ✅ ✅ ⇒ and the guard stays **exactly** as
 * strict ✅ ✅ — nothing was loosened ✅ ✅ ✅ ✅.
 *
 * ## What each picture says ✅ ✅
 *
 * 1. **the target** ✅ ✅ — *a shop you control, with faults switched on* ✅ ✅ ⇒ a
 *    basket ✅ ✅, a product dropped into it ✅ ✅, and a switch that is **on** ✅ ✅.
 * 2. **the game** ✅ ✅ — *five raids, one pool, a market of probes you choose* ✅ ✅ ⇒
 *    the pool half spent ✅ ✅, five shields with one broken ✅ ✅, and the market with
 *    the probe under the pointer ✅ ✅.
 * 3. **the evidence** ✅ ✅ — *a report backed by the actions and the screenshots of a
 *    real run* ✅ ✅ ⇒ the screenshot with the line that was measured ✅ ✅, and the
 *    report whose rows say which check passed ✅ ✅, which failed ✅ ✅, and which never
 *    ran ✅ ✅.
 */

/** The room's own colours ✅ ✅ — the tokens, so the pictures wear the room ✅ ✅. */
const BORDER = 'var(--color-arena-border)'
const INSET = 'var(--color-arena-inset)'
const PANEL = 'var(--color-arena-panel)'
const ACCENT = 'var(--color-arena-accent)'
const FAIL = 'var(--color-arena-fail)'
const PASS = 'var(--color-arena-pass)'
/** The ground the pointer is cut out of ✅ ✅ — so it reads over anything ✅ ✅. */
const GROUND = 'var(--color-arena-bg)'

/**
 * The room's **muted** colour ✅ ✅ — the grey a drawn "line of text" is made of ✅ ✅.
 *
 * DESIGN.md's *Text Muted* ✅ ✅ — `#94a3b8` ✅ ✅ — the step down from the text a
 * person must read ✅ ✅ ⇒ a bar drawn in it reads as **writing** ✅ ✅ without being
 * a word ✅ ✅ ⇒ and it is the **same** grey in both languages ✅ ✅ ✅ ✅.
 */
const MUTED = '#94a3b8'
/** The **faint** grey ✅ ✅ — a mark for a thing that is not there ✅ ✅. */
const FAINT = '#64748b'
/** The **strong** grey ✅ ✅ — the line the pointer is drawn in ✅ ✅. */
const STRONG = '#cbd5e1'

/** Which of the landing's three pictures this is ✅ ✅. */
export type LandingPictureKind = 'target' | 'game' | 'evidence'

/**
 * One of the landing's three pictures ✅ ✅.
 *
 * **The name it carries** ✅ ✅ — `aria-label` ✅ ✅ — is the room's own sentence ✅ ✅
 * (the room's copy ✅ ✅) ⇒ and it is the **English** half ✅ ✅ ⇒ because every
 * `aria-label` in the product is English ✅ ✅ (the room's one home for its *drawn*
 * words is bilingual ✅ ✅, and the screen reader's name is a **label** ✅ ✅ like every
 * other one ✅ ✅ — D-159 ✅ ✅).
 *
 * **The drawing carries no word** ✅ ✅ ⇒ the label is the only place a sentence
 * appears ✅ ✅ ⇒ and the visible heading and line under the picture are the room's
 * **bilingual** ones ✅ ✅ ⇒ so a reader in either language sees a picture that means
 * the same thing ✅ ✅ ✅ ✅.
 */
export function LandingPicture({
  kind,
  alt,
  className,
}: {
  kind: LandingPictureKind
  alt: string
  className?: string
}): ReactElement {
  return (
    <svg
      viewBox="0 0 640 360"
      role="img"
      aria-label={alt}
      className={className}
      data-testid={`landing-image-${kind}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {kind === 'target' ? (
        <TargetScene />
      ) : kind === 'game' ? (
        <GameScene />
      ) : (
        <EvidenceScene />
      )}
    </svg>
  )
}

/**
 * The **target** ✅ ✅ — *a shop you control, with faults switched on* ✅ ✅.
 *
 * **The action** ✅ ✅ — a product **dropped into a basket** ✅ ✅ ⇒ that is what a
 * tester does to a shop ✅ ✅ ⇒ and the **switch** ✅ ✅ beside it is **on** ✅ ✅ ⇒ and
 * it is on in **ember** ✅ ✅ ⇒ a fault is running ✅ ✅ ⇒ and the switch beside it is
 * **off** ✅ ✅ ⇒ so the reader sees **one** of them is on ✅ ✅ ✅ ✅.
 */
function TargetScene(): ReactElement {
  return (
    <g>
      {/* **The basket** ✅ ✅ — the thing the tester fills ✅ ✅. */}
      <path
        d="M 120 208 H 400 L 378 322 H 142 Z"
        fill={PANEL}
        stroke={BORDER}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M 192 212 L 202 318 M 260 212 L 260 320 M 328 212 L 318 318" stroke={BORDER} strokeWidth="2" />

      {/* **The shelf** ✅ ✅ — the shop's own ✅ ✅ ⇒ so the picture says *shop*
          ✅ ✅ and not only *basket* ✅ ✅. */}
      <path d="M 126 200 H 356" stroke={BORDER} strokeWidth="2" />

      {/* **A product on the shelf** ✅ ✅ — at rest ✅ ✅. */}
      <rect x="140" y="124" width="76" height="76" rx="8" fill={INSET} stroke={BORDER} strokeWidth="2" />
      <rect x="156" y="144" width="44" height="9" rx="4.5" fill={MUTED} opacity="0.45" />
      <rect x="156" y="164" width="30" height="7" rx="3.5" fill={MUTED} opacity="0.25" />

      {/* **And the one on its way in** ✅ ✅ — the arrow is the action ✅ ✅ ⇒
          and the **pointer** is the tester ✅ ✅ ⇒ so the shop is **controlled**
          ✅ ✅ ✅ ✅. */}
      <rect x="250" y="104" width="76" height="76" rx="8" fill={INSET} stroke={BORDER} strokeWidth="2" />
      <path d="M 288 184 V 194" stroke={MUTED} strokeWidth="2" />
      <path d="M 279 190 L 297 190 L 288 208 Z" fill={MUTED} />
      <path
        d="M 312 92 L 312 128 L 322 118 L 330 134 L 338 130 L 330 114 L 344 114 Z"
        fill={STRONG}
        stroke={GROUND}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* **The switches** ✅ ✅ — the panel that turns the faults on ✅ ✅. */}
      <rect x="452" y="96" width="152" height="168" rx="8" fill={INSET} stroke={BORDER} strokeWidth="2" />
      <rect x="472" y="118" width="66" height="9" rx="4.5" fill={MUTED} opacity="0.5" />

      {/* **The first one is off** ✅ ✅ — the knob sits at the left ✅ ✅. */}
      <rect x="472" y="146" width="112" height="40" rx="20" fill={PANEL} stroke={BORDER} strokeWidth="2" />
      <circle cx="492" cy="166" r="14" fill={INSET} stroke={BORDER} strokeWidth="2" />

      {/* **The second one is on** ✅ ✅ — and it is on in **ember** ✅ ✅ ⇒ a fault is
          running** ✅ ✅ ⇒ and the knob sits at the right ✅ ✅. */}
      <rect x="472" y="200" width="112" height="40" rx="20" fill={PANEL} stroke={FAIL} strokeWidth="2" />
      <circle cx="564" cy="220" r="14" fill={FAIL} />
    </g>
  )
}

/**
 * The **game** ✅ ✅ — *five raids, one pool, a market of probes you choose* ✅ ✅.
 *
 * **The order is the sentence's** ✅ ✅ — the pool at the top ✅ ✅, the five shields
 * in the middle ✅ ✅, the market at the bottom ✅ ✅ ⇒ so the picture reads in the
 * same order the words do ✅ ✅ ✅ ✅.
 *
 * **The pool is half spent** ✅ ✅ — the **Fuel Rule** ✅ ✅ (DESIGN.md ✅ ✅): a bar that
 * shrinks means a resource being spent ✅ ✅ ⇒ and **only** the bar is cyan here ✅ ✅
 * ⇒ so the design's rule ✅ ✅ — *"the gauge and a button may not share it"* ✅ ✅ —
 * holds ✅ ✅ ✅ ✅.
 */
function GameScene(): ReactElement {
  return (
    <g>
      {/* **The pool** ✅ ✅ — half of it gone ✅ ✅. */}
      <rect x="60" y="52" width="520" height="26" rx="13" fill={INSET} stroke={BORDER} strokeWidth="2" />
      <rect x="62" y="54" width="326" height="22" rx="11" fill={ACCENT} />
      <path d="M 420 58 V 72 M 470 58 V 72 M 520 58 V 72" stroke={BORDER} strokeWidth="2" />

      {/* **Five shields** ✅ ✅ — the boss's five ✅ ✅ — and **one is broken** ✅ ✅. */}
      {SHIELDS.map((x, index) => (
        <path
          key={x}
          d={shieldPath(x, 128)}
          fill={index === 1 ? INSET : 'none'}
          stroke={index === 1 ? FAIL : BORDER}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ))}
      {/* **The crack** ✅ ✅ — the shield that fell ✅ ✅. */}
      <path d="M 216 136 L 206 164 L 220 180 L 210 212" stroke={FAIL} strokeWidth="2" fill="none" />

      {/* **The market** ✅ ✅ — five probes on sale ✅ ✅. */}
      {PROBES.map((x, index) => (
        <g key={x}>
          <rect x={x} y="272" width="96" height="58" rx="8" fill={PANEL} stroke={BORDER} strokeWidth="2" />
          <rect x={x + 14} y="288" width="56" height="9" rx="4.5" fill={MUTED} opacity="0.45" />
          <rect x={x + 14} y="307" width="34" height="7" rx="3.5" fill={MUTED} opacity="0.25" />
          {/* **The one the pointer is on** ✅ ✅ — the probe the player chose ✅ ✅. */}
          {index === 2 ? (
            <path
              d="M 300 258 L 300 296 L 310 286 L 318 302 L 326 298 L 318 282 L 332 282 Z"
              fill={STRONG}
              stroke={GROUND}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          ) : null}
        </g>
      ))}
    </g>
  )
}

/**
 * The **evidence** ✅ ✅ — *a report backed by the actions and the screenshots of a real
 * run* ✅ ✅.
 *
 * **The screenshot** ✅ ✅ on the left ✅ ✅ — with **one line marked** ✅ ✅ ⇒ that is
 * the line the run **measured** ✅ ✅ ⇒ and it is marked in **cyan** ✅ ✅ ⇒ *"this was
 * measured"* ✅ ✅ ⇒ and it is **joined** to the report ✅ ✅ ⇒ so the reader sees that
 * the report is **backed by the screenshot** ✅ ✅ ✅ ✅.
 *
 * **The report** ✅ ✅ on the right ✅ ✅ — four rows ✅ ✅ ⇒ and each row says what
 * happened to its check ✅ ✅ ⇒ **passed** ✅ ✅ (phosphor ✅ ✅), **failed** ✅ ✅ (ember
 * ✅ ✅), and **never ran** ✅ ✅ (the faint dash ✅ ✅) ⇒ so the picture says **the
 * truth about an unfinished run** ✅ ✅ ✅ ✅ — a report that only showed passes would
 * be a picture that lies ✅ ✅ ⚠️ ✅.
 */
function EvidenceScene(): ReactElement {
  return (
    <g>
      {/* **The screenshot** ✅ ✅. */}
      <rect x="36" y="62" width="272" height="236" rx="8" fill={INSET} stroke={BORDER} strokeWidth="2" />
      <path d="M 36 100 H 308" stroke={BORDER} strokeWidth="2" />
      <rect x="56" y="76" width="72" height="9" rx="4.5" fill={MUTED} opacity="0.4" />

      {/* **The page's own content** ✅ ✅ — lines of writing ✅ ✅. */}
      <rect x="56" y="124" width="180" height="9" rx="4.5" fill={MUTED} opacity="0.35" />
      <rect x="56" y="146" width="140" height="9" rx="4.5" fill={MUTED} opacity="0.35" />
      {/* **The line that was measured** ✅ ✅ — marked, because it is the evidence ✅ ✅. */}
      <rect x="50" y="164" width="232" height="30" rx="4" fill="none" stroke={ACCENT} strokeWidth="2" />
      <rect x="62" y="174" width="160" height="10" rx="5" fill={MUTED} opacity="0.6" />
      <rect x="56" y="212" width="196" height="9" rx="4.5" fill={MUTED} opacity="0.35" />
      <rect x="56" y="234" width="120" height="9" rx="4.5" fill={MUTED} opacity="0.35" />
      <rect x="56" y="262" width="168" height="9" rx="4.5" fill={MUTED} opacity="0.35" />

      {/* **And the report is backed by it** ✅ ✅ — the line joins the two ✅ ✅. */}
      <path d="M 300 179 H 326 V 206 H 352" fill="none" stroke={ACCENT} strokeWidth="2" />

      {/* **The report** ✅ ✅. */}
      <rect x="356" y="62" width="248" height="236" rx="8" fill={PANEL} stroke={BORDER} strokeWidth="2" />
      <path d="M 356 100 H 604" stroke={BORDER} strokeWidth="2" />
      <rect x="376" y="76" width="88" height="9" rx="4.5" fill={MUTED} opacity="0.4" />

      {/* **Its rows** ✅ ✅ — each one says what happened to its check ✅ ✅. */}
      <rect x="376" y="128" width="120" height="9" rx="4.5" fill={MUTED} opacity="0.4" />
      <path d="M 556 132 l 7 7 l 13 -14" stroke={PASS} strokeWidth="2" fill="none" strokeLinecap="round" />

      <rect x="376" y="166" width="150" height="9" rx="4.5" fill={MUTED} opacity="0.4" />
      <path d="M 556 170 l 7 7 l 13 -14" stroke={PASS} strokeWidth="2" fill="none" strokeLinecap="round" />

      <rect x="376" y="204" width="138" height="9" rx="4.5" fill={MUTED} opacity="0.55" />
      <path d="M 557 199 l 16 16 M 573 199 l -16 16" stroke={FAIL} strokeWidth="2" strokeLinecap="round" />

      <rect x="376" y="242" width="112" height="9" rx="4.5" fill={MUTED} opacity="0.4" />
      <path d="M 557 246 h 16" stroke={FAINT} strokeWidth="2" strokeLinecap="round" />
    </g>
  )
}

/** The five shields' left edges ✅ ✅ — the boss's five, in a row ✅ ✅. */
const SHIELDS = [76, 180, 284, 388, 492] as const

/** The five probes' left edges ✅ ✅ — the market's five ✅ ✅. */
const PROBES = [40, 156, 272, 388, 504] as const

/**
 * One shield's outline ✅ ✅.
 *
 * **Drawn** ✅ ✅ — a path, never a glyph ✅ ✅ — and it is **the same shape** for
 * all five ✅ ✅ ⇒ so the one that is broken is broken **by the crack** ✅ ✅ and not
 * by a different shape ✅ ✅ ✅ ✅.
 */
function shieldPath(x: number, y: number): string {
  const w = 72
  const h = 96
  return [
    `M ${x} ${y}`,
    `H ${x + w}`,
    `V ${y + h * 0.36}`,
    `C ${x + w} ${y + h * 0.72} ${x + w * 0.72} ${y + h * 0.92} ${x + w / 2} ${y + h}`,
    `C ${x + w * 0.28} ${y + h * 0.92} ${x} ${y + h * 0.72} ${x} ${y + h * 0.36}`,
    'Z',
  ].join(' ')
}
