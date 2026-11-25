import type { ReactNode } from 'react'

/**
 * A statement in two languages, side by side.
 *
 * The design system's rule is that English and Thai **stand together**, and
 * that the Thai carries the same weight. So a pair is two columns of the same
 * measure — not two lines of one column, where the Thai is the second line
 * and the quieter one.
 *
 * ## The same weight is enforced here, not asked for by the caller
 *
 * Both sides take **one** set of classes. There is no argument for a pair
 * whose Thai is smaller, dimmer or lighter than its English, because the
 * component has no such argument: the rule is the component's, and a caller
 * who wants a different rule has to write a different component.
 *
 * The language is still marked (`lang="th"`), so a screen reader changes its
 * voice for it and the browser breaks Thai lines where Thai breaks them.
 *
 * ## Why a wrapper, and why spans
 *
 * A pair is a grid, and a grid needs two children in two columns. Putting the
 * class on a parent would place that parent's *first* child in the first
 * column — and on a command button the first child is the label, not the
 * English. So the pair brings its own wrapper, and the two languages inside
 * it are the only two things in it.
 *
 * The wrapper and its children are **spans**, because a pair appears inside a
 * `<button>` as well as inside a panel, and a `<button>` may hold phrasing
 * content only — a `<div>` inside one is invalid HTML. As grid items the
 * spans are laid out as blocks, so they read the same as paragraphs.
 */
export function Bilingual({
  en,
  th,
  className,
  wrapClassName,
}: {
  /** The English. */
  en: ReactNode
  /** The Thai — the same statement, in the other language of the room. */
  th: ReactNode
  /** The classes both sides take: the size, the weight, the measure. */
  className?: string
  /** The classes the wrapper takes — the pair's own place in the layout. */
  wrapClassName?: string
}) {
  return (
    <span
      className={`arena-pair${wrapClassName === undefined ? '' : ` ${wrapClassName}`}`}
      data-bilingual="en-th"
    >
      <span className={className} lang="en">
        {en}
      </span>
      <span className={className} lang="th">
        {th}
      </span>
    </span>
  )
}
