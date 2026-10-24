/** The levels of browser console a run may ask for. */
export type ConsoleLevel = 'error' | 'warning' | 'info'

/**
 * True when a browser console message belongs to a level.
 *
 * The browser's own names are used: `console.error` arrives as 'error',
 * `console.warn` as 'warning', and everything else — `console.log`,
 * `console.info`, `console.debug`, a page error — arrives as 'info'.
 *
 * The mapping is deliberately literal. A level that quietly included the
 * others would make "no errors" mean "no errors *and* no warnings", and a
 * report that says the wrong thing about a page is worse than a report that
 * says less.
 */
export function consoleMatchesLevel(type: string, level: ConsoleLevel): boolean {
  switch (level) {
    case 'error':
      return type === 'error'
    case 'warning':
      return type === 'warning'
    case 'info':
      return type !== 'error' && type !== 'warning'
  }
}
