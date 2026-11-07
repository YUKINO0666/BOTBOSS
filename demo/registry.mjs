/**
 * The **defect registry** — one table shape, one predicate, every app.
 *
 * ## Why this file exists
 *
 * The demo hosts **more than one app** now (D-085): the shop of today and the
 * task board. Each app has its own table of seeded defects — the shop's in
 * `defects.mjs`, the board's in `board-defects.mjs` — and each table ships its
 * own flags.
 *
 * What must **not** happen is for the two to answer the same question
 * differently. "Is this fault switched on?" has **one** answer in this store,
 * and it is answered the same way for every app:
 *
 * 1. a **test's override** wins — the characterisation suite switches a
 *    defect on and off in-process, and the scenario must not be able to make
 *    those tests lie about the store;
 * 2. otherwise the **world's armed faults** answer — a level is a world with
 *    one fault switched on (M9-T3);
 * 3. otherwise the **registry's shipped flag** answers — the store as it has
 *    always been.
 *
 * So the predicate lives here, once, and each app's table is handed to it. A
 * second copy of these three rules would be a second answer to the same
 * question, and "armed" would mean two different things depending on which
 * module asked.
 *
 * ## The shipped state
 *
 * An entry is `enabled: true` only while a **deployed mission** is designed to
 * surface it. The board has no deployed mission yet, so every one of its
 * faults ships **off** — a board nobody armed is a correct board, and a
 * correct board is the state the rule-9 proofs compare against.
 */

/**
 * Build a registry from a table of entries.
 *
 * The table is the only thing that varies: the ids come from it, and the
 * shipped flag is read from it. Everything else about an entry is
 * documentation — the predicate never looks at it.
 *
 * @template {{enabled: boolean}} Entry
 * @param {Record<string, Entry>} entries
 */
export function makeDefectRegistry(entries) {
  const ids = Object.keys(entries)

  /**
   * Runtime overrides, used only by tests. Empty at startup and never written
   * by the server, so `npm run demo` reflects the registry's `enabled` flags
   * exactly. A Map rather than a Set so an override can say "off" as well as
   * "on" — a Set would make it impossible to disable a defect that ships
   * enabled.
   *
   * @type {Map<string, boolean>}
   */
  const overrides = new Map()

  /**
   * Whether a defect is switched on.
   *
   * @param {string} id
   * @param {string[]} [armedFaults] the active scenario's armed faults
   * @returns {boolean}
   */
  function isDefectEnabled(id, armedFaults) {
    const override = overrides.get(id)
    if (override !== undefined) return override
    if (Array.isArray(armedFaults)) {
      return entries[id] !== undefined && armedFaults.includes(id)
    }
    return entries[id]?.enabled === true
  }

  return {
    /** The ids this registry knows, in the table's own order. */
    DEFECT_IDS: ids,

    isDefectEnabled,

    /** The defects that are switched on right now. @returns {string[]} */
    enabledDefectIds() {
      return ids.filter((id) => isDefectEnabled(id))
    },

    /**
     * Enable or disable a defect for the lifetime of this process. Test-only:
     * the server never calls this, so it cannot influence a real demo run.
     *
     * @param {string} id
     * @param {boolean} enabled
     */
    setDefectEnabled(id, enabled) {
      if (!ids.includes(id)) throw new Error(`Unknown defect id: ${id}`)
      overrides.set(id, enabled)
    },

    /** Drop every override, returning to the registry's shipped flags. */
    resetDefectOverrides() {
      overrides.clear()
    },
  }
}
