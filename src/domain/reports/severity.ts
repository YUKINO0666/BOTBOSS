import type { ResultClassification, Severity } from '@/domain/verification/result-classification'

/**
 * How serious a finding stands.
 *
 * The table is **in the code**, and it is looked up rather than asked for: a
 * report's severity is not something a plan, a model or a writer chooses. A
 * plan that could promote its own guess into a confirmed bug could certainly
 * promote it into a critical one, and the severity would then mean whatever
 * the writer wanted it to mean.
 *
 * The table reads the **classification** and the **kind of check**:
 *
 * - A **confirmed failure** is `high`. The target contradicts its own rule,
 *   so it is a bug by the target's own account — whatever the business impact
 *   is, which a test run does not know.
 * - A **suspected defect** on a **security** check is `medium`: if it is
 *   real, it is a security defect, and it is not yet established.
 * - A **suspected defect** on any other check is `low`: it needs a person,
 *   and the thing that is wrong may be the test's own expectation.
 * - Everything else is `low`.
 *
 * **`critical` is never produced, on purpose.** Critical means "this costs
 * the business something", and nothing in a run's records knows what a defect
 * costs: the arena does not know the shop's revenue, its users, or what
 * else depends on the page that broke. A report that said "critical" would be
 * guessing about a number it cannot see, and a severity that can be guessed
 * is a severity nobody can trust. The word is in the enum because the spec
 * names it, and it stays empty until something in the records can fill it.
 */

/**
 * The kinds of check the security catalogue holds (D-049).
 *
 * A finding on one of these is about a defect that would matter even if
 * nothing visible broke: a missing header, a cookie that may travel in the
 * clear, a redirect out of the origin, an error in the document the server
 * sent. The list is here rather than spread over the code because it is a
 * property of the *catalogue*, and the catalogue is one thing.
 */
export const SECURITY_CHECK_KINDS: readonly string[] = [
  'header_present',
  'header_absent',
  'location_within_origin',
  'cookie_secure_on_https',
  'cookie_flagged',
  'cookie_samesite',
  'source_lacks',
]

/** Is this kind of check one of the security ones? */
export function isSecurityCheckKind(kind: string): boolean {
  return SECURITY_CHECK_KINDS.includes(kind)
}

/**
 * The severity of a finding, from what the records know.
 *
 * The kind is a plain string because a stored row may hold a kind this
 * version of the code does not know about — a row from a newer run, read by
 * an older build. An unknown kind is not a security kind, so it lands on the
 * ordinary side of the table, and the report says which kind it was.
 */
export function severityFor(input: {
  classification: ResultClassification
  kind: string
}): Severity {
  switch (input.classification) {
    case 'confirmed_failure':
      return 'high'
    case 'suspected_defect':
      return isSecurityCheckKind(input.kind) ? 'medium' : 'low'
    case 'infrastructure_failure':
    case 'blocked':
    case 'inconclusive':
      return 'low'
  }
}
