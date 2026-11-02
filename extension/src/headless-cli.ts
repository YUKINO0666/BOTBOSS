import { main } from './headless'

/**
 * The headless program.
 *
 * **One line, and one job**: run the core with no editor present and let the
 * exit code say what happened. The logic is in `./headless.ts` — which
 * imports no editor either — so that a test can import it without running
 * it.
 */
void main(process.argv.slice(2)).then((code) => {
  process.exitCode = code
})
