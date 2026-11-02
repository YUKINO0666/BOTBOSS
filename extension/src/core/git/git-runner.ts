import { runGit } from '../execution/executor'
import type { GitResult, GitRunner } from './diff-reader'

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
export function gitRunner(): GitRunner {
  return async (args: readonly string[], cwd: string): Promise<GitResult> => {
    const outcome = await runGit({ args, cwd })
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
            ? `${outcome.result.stderr}\ngit was killed before it answered, so its answer is not one.`
            : outcome.result.stderr,
      }
    }
    return { code: 1, stdout: '', stderr: outcome.reason }
  }
}
