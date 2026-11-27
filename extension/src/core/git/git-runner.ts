import { MAX_GIT_OUTPUT_BYTES, runGit, type ProcessFailure, type SpawnRunner } from '../execution/executor'
import type { GitResult, GitRunner } from './diff-reader'

/**
 * **Why git has no answer** — and the two ways are not the same.
 *
 * - `output_limit` — the answer was bigger than the reader allows. **The
 *   reader's own bound is the reason**, not git's fault and not the machine's.
 * - `timeout` — git ran past its time and was killed.
 *
 * **A reason that names the wrong thing sends the reader after the wrong
 * thing.** The first version of this file said "git was killed before it
 * answered" for every failure with no exit code — so a diff that was too
 * large to read was reported as a git that died, and the person went looking
 * for a broken repository instead of a bound.
 */
export function noAnswerReason(failure: ProcessFailure | undefined): string {
  if (failure === 'output_limit') {
    return `git printed more than the reader allows (${MAX_GIT_OUTPUT_BYTES} bytes), so its answer is not one — the change is too large to read.`
  }
  if (failure === 'timeout') {
    return 'git was killed before it answered, so its answer is not one.'
  }
  return 'git did not answer, so its answer is not one.'
}

/**
 * The real git runner.
 *
 * **It is a thin cloth over the executor**, and that is the whole point: the
 * only module that may spawn is the executor, and the executor refuses every
 * git subcommand that is not read-only (`diff`, `status`, `rev-parse`). A
 * runner of its own would be a second door into the machine.
 *
 * **A refusal is an error, not a crash.** The executor answers a refusal in
 * words; this turns it into a failed git call, so the diff reader sees an
 * empty diff rather than an exception — and the person sees the reason in the
 * run log.
 */
export function gitRunner(options?: { spawn?: SpawnRunner }): GitRunner {
  return async (args: readonly string[], cwd: string): Promise<GitResult> => {
    const outcome = await runGit({ args, cwd, spawn: options?.spawn })
    if (outcome.status === 'ran') {
      const code = outcome.result.code
      return {
        // **A git that was killed is a failure, not an empty answer.** The
        // diff reader treats a non-zero code as an error, and a killed git
        // has no answer at all — so it is one.
        code: code ?? 1,
        stdout: outcome.result.stdout,
        stderr:
          code === null
            ? `${outcome.result.stderr}\n${noAnswerReason(outcome.result.failure)}`
            : outcome.result.stderr,
      }
    }
    return { code: 1, stdout: '', stderr: outcome.reason }
  }
}
