/**
 * The fuel gauge — the only bar in the product.
 *
 * A resource being spent: the fill shrinks as the resource is spent, and it
 * never grows. It is not a progress bar and must never be reused as one, so
 * it is the only thing in the product that looks like a bar at all.
 *
 * ## The colour ramp
 *
 * Cyan while there is plenty, marigold below a third, ember red below a
 * sixth. The ramp is **here**, in one place, so the hunt's pool and a run's
 * action budget cannot drift into two different gauges that look alike.
 *
 * ## The number in words
 *
 * The gauge never carries a number of its own. It always sits under a label
 * that says the number out loud — the hunt's pool numbers in the panel
 * header, the run's budget in the status strip — because a colour change
 * alone is not information, and neither is a bar.
 */
export function FuelGauge({
  remaining,
  total,
  className,
  testId,
}: {
  /** How much of the resource is left. */
  remaining: number
  /** How much of it there was to begin with. */
  total: number
  /** The classes the track takes — where the gauge sits. */
  className?: string
  /** The test id, when the screen needs to name it. */
  testId?: string
}) {
  // A resource with no size cannot be a fraction of anything, so the gauge
  // shows empty rather than dividing by zero.
  const ratio = total <= 0 ? 0 : Math.max(0, remaining) / total
  const width = Math.round(ratio * 100)
  const tone =
    ratio <= 1 / 6 ? 'bg-arena-fail' : ratio <= 1 / 3 ? 'bg-arena-warn' : 'bg-arena-accent'

  return (
    <div className={className === undefined ? 'arena-fuel' : `arena-fuel ${className}`}>
      <div
        className={`arena-fuel-fill ${tone}`}
        style={{ width: `${width}%` }}
        {...(testId === undefined ? {} : { 'data-testid': testId })}
      />
    </div>
  )
}
