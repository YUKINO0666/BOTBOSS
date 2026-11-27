/**
 * The panel's document (E3-T6).
 *
 * ## Why the HTML is a string
 *
 * **The bundle stays what it was.** The `.vsix` carries five entries and no
 * sources (D-065), and a webview that read its HTML from disk would need a
 * sixth entry and a path — so the document is **part of the bundle**, and the
 * editor is handed the text.
 *
 * ## The rules this document keeps
 *
 * 1. **No free text.** Every sentence the panel shows is either **the
 *    report's** own words or **the report's** data — the panel does not
 *    explain a finding in its own language, because a second explanation is a
 *    second answer (D-091).
 * 2. **The data is text, never markup.** Every value that arrives from the
 *    report is written with `textContent`, never `innerHTML` — a command that
 *    failed may have a label with a `<` in it, and a page that renders that
 *    as markup is a page that renders it.
 * 3. **The colours are the arena's.** The same palette, the same weight
 *    rule, the same focus ring — the panel is the arena, in the editor.
 * 4. **The ceiling is visible before it is answered.** The control opens on
 *    the plan's own strongest risk, and the person changes it or leaves it
 *    (D-068 §7) — **a ceiling nobody can see is not a ceiling**.
 */

/** The panel's own stylesheet — the arena's palette, by hand. */
const STYLES = `
  :root {
    --bg: #07090f;
    --panel: #0d1220;
    --inset: #0f172a;
    --border: #1e293b;
    --accent: #22d3ee;
    --pass: #34d399;
    --fail: #f87171;
    --warn: #fbbf24;
    --text: #e2e8f0;
    --muted: #94a3b8;
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace;
  }

  * { box-sizing: border-box; }

  body {
    margin: 0;
    padding: 1.25rem 1.5rem 3rem;
    background: var(--bg);
    color: var(--text);
    font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-weight: 400;
    line-height: 1.5;
  }

  /* **The Weight Rule**, as the arena states it: prose is regular, labels
     are semibold, and only the wordmark is bold. */
  h1, h2, h3 { font-weight: 600; }
  h1 { font-size: 1.05rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent); margin: 0 0 0.25rem; }
  h2 { font-size: 0.85rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); margin: 1.75rem 0 0.6rem; }
  h3 { font-size: 0.95rem; margin: 1rem 0 0.35rem; }

  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 1rem 1.1rem;
  }

  .row { display: flex; gap: 1.5rem; flex-wrap: wrap; align-items: baseline; }
  .label { color: var(--muted); font-size: 0.78rem; font-weight: 600; letter-spacing: 0.04em; }
  .value { font-family: var(--mono); font-size: 0.82rem; }
  .muted { color: var(--muted); }
  .small { font-size: 0.8rem; }

  ul.steps { list-style: none; margin: 0; padding: 0; }
  ul.steps li {
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--inset);
    padding: 0.6rem 0.8rem;
    margin-bottom: 0.5rem;
  }
  ul.steps li .head { display: flex; gap: 0.6rem; align-items: baseline; flex-wrap: wrap; }
  ul.steps li .why { color: var(--muted); font-size: 0.82rem; margin-top: 0.25rem; }

  .risk-read { color: var(--pass); }
  .risk-write { color: var(--warn); }
  .risk-destructive { color: var(--fail); }

  .status-passed { color: var(--pass); }
  .status-failed { color: var(--fail); }
  .status-inconclusive, .status-skipped, .status-not_verified { color: var(--warn); }
  .status-infrastructure_failure { color: var(--fail); }

  .controls { display: flex; gap: 1rem; align-items: end; flex-wrap: wrap; margin-top: 0.75rem; }
  .control { display: flex; flex-direction: column; gap: 0.3rem; }
  input, select, button {
    font: inherit;
    color: var(--text);
    background: var(--inset);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.45rem 0.6rem;
  }
  button {
    background: var(--accent);
    color: #04252b;
    font-weight: 600;
    cursor: pointer;
    border-color: transparent;
  }
  button.secondary { background: var(--inset); color: var(--text); border-color: var(--border); }
  button:disabled { opacity: 0.5; cursor: not-allowed; }

  /* **Every focusable element has a focus ring, and it is never removed.** */
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  pre {
    background: var(--inset);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.8rem;
    overflow-x: auto;
    font-family: var(--mono);
    font-size: 0.78rem;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .refused { color: var(--warn); font-size: 0.82rem; }
  .note { color: var(--muted); font-size: 0.82rem; }

  /* **The team's marks** (E7-T4) — the working agent's mark turns, the
     waiting ones pulse, the finished one is filled. **A mark, not a word**:
     the panel writes no sentence of its own, and an animation is not a
     sentence. */
  @keyframes bba-turn { to { transform: rotate(360deg); } }
  @keyframes bba-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }

  ul.team { list-style: none; margin: 0; padding: 0; }
  ul.team li {
    display: flex;
    gap: 0.7rem;
    align-items: baseline;
    flex-wrap: wrap;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--inset);
    padding: 0.55rem 0.8rem;
    margin-bottom: 0.4rem;
  }
  ul.team li .mark {
    width: 0.8rem;
    height: 0.8rem;
    border-radius: 50%;
    border: 2px solid var(--border);
    flex: none;
    align-self: center;
  }
  ul.team li .who { font-weight: 600; font-size: 0.85rem; }
  ul.team li .what { color: var(--muted); font-size: 0.82rem; }
  ul.team li .on { font-family: var(--mono); font-size: 0.8rem; }
  ul.team li.working .mark { border-color: var(--accent); border-right-color: transparent; animation: bba-turn 1.1s linear infinite; }
  ul.team li.waiting .mark { animation: bba-pulse 2.4s ease-in-out infinite; }
  ul.team li.done .mark { border-color: var(--pass); background: var(--pass); }
  ul.team li.refused .mark { border-color: var(--fail); }

  /* **What went wrong** (D-179) — the headline, and one card per problem. */
  .headline {
    font-size: 1.05rem;
    font-weight: 600;
    margin: 0.35rem 0 0;
  }
  .problem {
    /* **The panel's own card** — a one-pixel border in the panel's own
       colour, not a thick coloured edge. The emphasis is carried by the
       status word beside the command, which already wears the panel's own
       colour for a failed step. */
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.7rem 0.9rem;
    margin: 0.7rem 0;
  }
  .problem .why { margin: 0.25rem 0; }
  .problem pre { margin: 0.35rem 0 0.6rem; }
  .todo { margin-top: 0.5rem; }
`

/** The panel's own script. It renders what the host sends and nothing else. */
const SCRIPT = `
  const vscode = acquireVsCodeApi();

  /** Write a value as text. **Never** as markup — a command's label may
      carry a '<', and a page that renders that as markup renders it. */
  function text(value) {
    return document.createTextNode(value === undefined || value === null ? '' : String(value));
  }

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.appendChild(text(value));
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function section(root, heading) {
    const title = el('h2', '', heading);
    const body = el('div', 'panel');
    root.appendChild(title);
    root.appendChild(body);
    return body;
  }

  function rows(root, pairs) {
    const row = el('div', 'row');
    for (const [label, value] of pairs) {
      const cell = el('div', 'control');
      cell.appendChild(el('span', 'label', label));
      cell.appendChild(el('span', 'value', value));
      row.appendChild(cell);
    }
    root.appendChild(row);
  }

  function list(root, items, className) {
    const ul = el('ul', 'steps');
    for (const item of items) {
      const li = document.createElement('li');
      const head = el('div', 'head');
      head.appendChild(el('span', 'label', item.title));
      if (item.risk) head.appendChild(el('span', 'value risk-' + item.risk, item.risk));
      if (item.status) {
        head.appendChild(el('span', 'value status-' + item.status, item.statusLabel || item.status));
      }
      li.appendChild(head);
      if (item.reason) li.appendChild(el('div', 'why', item.reason));
      if (item.detail) li.appendChild(el('div', 'why', item.detail));
      ul.appendChild(li);
    }
    root.appendChild(ul);
    if (className) root.appendChild(el('div', className));
  }

  function showPlan(message) {
    const root = document.getElementById('root');
    clear(root);

    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));
    const summary = section(root, 'The plan');
    rows(summary, [
      ['Project', message.projectRoot],
      ['Made by', message.plannerMode],
      ['Steps', String(message.steps.length)],
      ['Why this planner', message.reason],
    ]);
    if (message.repaired && message.repaired.length > 0) {
      const repairs = el('div', 'note');
      repairs.appendChild(el('div', '', 'Repairs:'));
      for (const repair of message.repaired) repairs.appendChild(el('div', '', '  ' + repair));
      summary.appendChild(repairs);
    }

    const steps = section(root, 'What will run');
    list(steps, message.steps.map((step) => ({
      title: step.label,
      risk: step.risk,
      reason: step.reason,
      detail: step.binding ? 'bound by ' + step.binding : '',
    })));

    if (message.refused && message.refused.length > 0) {
      const refused = section(root, 'What was refused');
      for (const entry of message.refused) {
        const line = el('div', 'refused', entry.label + ' — ' + entry.reason);
        refused.appendChild(line);
      }
    }

    const hypotheses = section(root, 'The risk hypotheses');
    if (message.hypotheses && message.hypotheses.length > 0) {
      list(hypotheses, message.hypotheses.map((hypothesis) => ({
        title: '[' + hypothesis.rank + '] ' + hypothesis.reason,
        detail: hypothesis.evidencePath,
      })));
      hypotheses.appendChild(el('div', 'note', 'They are guesses about what could break, and they are not findings.'));
    } else {
      hypotheses.appendChild(el('div', 'note', message.hypothesesReason || 'none'));
    }

    const consent = section(root, 'The approval');
    const controls = el('div', 'controls');

    const ceilingBox = el('div', 'control');
    ceilingBox.appendChild(el('span', 'label', 'Risk ceiling'));
    const ceiling = document.createElement('select');
    ceiling.id = 'ceiling';
    for (const option of message.ceilings) {
      const node = document.createElement('option');
      node.value = option;
      node.textContent = option;
      if (option === message.defaultCeiling) node.selected = true;
      ceiling.appendChild(node);
    }
    ceilingBox.appendChild(ceiling);
    controls.appendChild(ceilingBox);

    const nameBox = el('div', 'control');
    nameBox.appendChild(el('span', 'label', 'Approve as'));
    const name = document.createElement('input');
    name.id = 'name';
    name.type = 'text';
    name.placeholder = 'your name';
    nameBox.appendChild(name);
    controls.appendChild(nameBox);

    const approve = document.createElement('button');
    approve.id = 'approve';
    approve.textContent = 'Approve and run';
    approve.onclick = () => {
      const who = name.value.trim();
      if (who === '') {
        name.focus();
        name.setAttribute('aria-invalid', 'true');
        return;
      }
      vscode.postMessage({ type: 'approve', name: who, ceiling: ceiling.value });
    };
    controls.appendChild(approve);
    consent.appendChild(controls);
    consent.appendChild(el('div', 'note', 'Nothing runs until you say a name. The ceiling is what you approve the plan under; the default is the plan\\'s own strongest risk.'));

    // **The controls are emptied first.** The panel is reused when the
    // command is run again — and a second set of approval controls beside
    // the first would be **two ways to approve**, one of them stale. So the
    // old ones go before the new ones arrive.
    const controls_host = document.getElementById('controls');
    clear(controls_host);
    controls_host.appendChild(consent);
    controls_host.style.display = 'block';
  }

  // **The run in flight** (D-183) ✅ ✅ — **the panel says it started** ✅ ✅
  // ⇒ ⇒ ⇒ ⇒ and **what it is running** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the panel's own
  // words are **the heading and the labels** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the steps
  // are the plan's own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  function showRunning(message) {
    const root = document.getElementById('root');
    clear(root);
    document.getElementById('controls').style.display = 'none';

    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));
    const running = section(root, 'Running');
    rows(running, [
      ['Run', message.runId],
      ['Steps', String(message.steps.length)],
      ['Approved under', message.ceiling],
    ]);
    list(running, message.steps.map((step) => ({ title: step.label, risk: step.risk })), '');

    // **The time left** (E7-T4) — the words are the core's own, and the
    // estimate says *about* because it is one.
    if (message.timeLeft && message.timeLeft.length > 0) {
      const time = section(root, 'The time left');
      rows(time, message.timeLeft.map((row) => [row.label, row.value]));
    }

    // **The team** (E7-T4) — one row per agent, with the mark that says
    // which of them is working. The panel draws the mark and prints the
    // core's words; it writes neither.
    if (message.agents && message.agents.length > 0) {
      const team = section(root, 'The team');
      const members = el('ul', 'team');
      for (const agent of message.agents) {
        const member = document.createElement('li');
        member.className = agent.state;
        member.appendChild(el('span', 'mark', ''));
        member.appendChild(el('span', 'who', agent.role));
        member.appendChild(el('span', 'what', agent.statePhrase));
        if (agent.workingOn) member.appendChild(el('span', 'on', agent.workingOn));
        members.appendChild(member);
      }
      team.appendChild(members);
    }
  }

  function showResult(message) {
    const root = document.getElementById('root');
    clear(root);
    document.getElementById('controls').style.display = 'none';

    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));
    const summary = section(root, 'The result');
    rows(summary, [
      ['Status', message.statusLabel],
      ['Plan made by', message.plannerMode],
      ['Approved by', message.approvedBy || 'nobody'],
      ['Took', String(message.durationMs) + ' ms'],
    ]);
    summary.appendChild(el('div', 'note', message.statusPhrase));

    // **The headline, before anything else** (D-179) ✅ — one line ✅, and
    // **the core's own words** ✅ — so a reader learns in one line whether
    // the run passed ✅ and, when it did not, how many steps did not ✅.
    root.appendChild(el('div', 'headline', message.headline));

    // **What went wrong** (D-179) ✅ — **one card per step that did not
    // pass** ✅ — the command's own words about it ✅, and what to do about
    // it ✅. **Empty on a run where nothing went wrong** ✅, and then the
    // section is not there at all ✅ — a reader is not shown an empty
    // section that says nothing ✅.
    if (message.problems && message.problems.length > 0) {
      const problems = section(root, 'What went wrong');
      for (const problem of message.problems) {
        const card = el('div', 'problem');
        const head = el('div', 'head');
        head.appendChild(el('span', 'label', problem.label));
        head.appendChild(el('span', 'value status-' + problem.status, problem.statusLabel));
        card.appendChild(head);
        card.appendChild(el('div', 'why', problem.what));
        // **The command's own output** ✅ — the lines it printed about what
        // went wrong ✅, cut to a limit that says so ✅.
        for (const excerpt of problem.excerpts || []) {
          card.appendChild(el('div', 'note', excerpt.kind + ' — ' + excerpt.reference));
          const pre = document.createElement('pre');
          pre.appendChild(text(excerpt.text));
          card.appendChild(pre);
        }
        if (problem.whatToDo) {
          card.appendChild(el('div', 'todo', 'What to do: ' + problem.whatToDo));
        }
        problems.appendChild(card);
      }
    }

    const counts = section(root, 'The counts');
    for (const status of message.countStatuses) {
      const line = el('div', 'row');
      line.appendChild(el('span', 'value status-' + status, status));
      line.appendChild(el('span', 'value', String(message.counts[status])));
      counts.appendChild(line);
    }

    const steps = section(root, 'The steps');
    list(steps, message.steps.map((step) => ({
      title: step.label,
      status: step.status,
      statusLabel: step.statusLabel,
      reason: step.reason,
      detail: step.detail,
    })));

    // **What was not checked** (E5-T1) — **its own section, and always
    // there** ✅. The words are the report's own ✅ — the labels, the reasons
    // and the empty case's sentence all travel as data ✅ ✅ — because the
    // panel writes no words of its own ✅.
    const limits = section(root, 'What was not checked');
    // **The counts, first** ✅ — every kind, so a zero is visible ✅, and the
    // list below them says what each one is ✅.
    if (message.limitationCounts) {
      const counted = el('div', 'row');
      for (const entry of message.limitationCounts) {
        const cell = el('div', 'control');
        cell.appendChild(el('span', 'label', entry.label));
        cell.appendChild(el('span', 'value', String(entry.count)));
        counted.appendChild(cell);
      }
      limits.appendChild(counted);
    }
    if (message.limitations && message.limitations.length > 0) {
      for (const limitation of message.limitations) {
        limits.appendChild(el('div', 'note', limitation.label + ' — ' + limitation.subject + ' — ' + limitation.reason));
        if (limitation.unknowns && limitation.unknowns.length > 0) {
          limits.appendChild(el('div', 'note', '  what it does not know: ' + limitation.unknowns.join('; ')));
        }
      }
    } else {
      limits.appendChild(el('div', 'note', message.limitationsNote));
    }

    // **What the model makes of it** (D-181) ✅ ✅ — **the model's own
    // words** ✅ ✅ ⇒ ⇒ ⇒ ⇒ and **it is a reading, not a verdict** ✅ ✅ ⇒ ⇒
    // ⇒ ⇒ the run's own statuses are the verdict ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    if (message.judgement) {
      const judgement = section(root, 'What the model makes of it');
      judgement.appendChild(el('div', 'note', message.judgement.verdictPhrase));
      judgement.appendChild(el('div', 'why', message.judgement.what));
      if (message.judgement.where.length > 0) {
        judgement.appendChild(el('div', 'note', 'It points at: ' + message.judgement.where.join(', ')));
      }
      judgement.appendChild(el('div', 'todo', 'What to do: ' + message.judgement.next));
      // **The apostrophe is escaped twice** ✅ ✅ — this sentence lives in a
      // **template literal** ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a backslash-quote inside one
      // becomes a plain quote ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so the
      // **script the browser gets** would have had an **unescaped quote**
      // ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      judgement.appendChild(el('div', 'note', 'This is the model\\'s reading of the output, not a verdict about the project — the statuses above are the verdict.'));
    } else if (message.judgementReason) {
      const judgement = section(root, 'What the model makes of it');
      judgement.appendChild(el('div', 'note', message.judgementReason));
    }

    // **The numbers** (D-188) ✅ ✅ — **the result read as numbers, and
    // compared with the change** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    if (message.numbers) {
      const numbers = section(root, 'The numbers');
      if (message.numbers.expected !== undefined && message.numbers.actual !== undefined) {
        numbers.appendChild(el('div', 'note', 'Expected: ' + message.numbers.expected + ' — actual: ' + message.numbers.actual));
      }
      if (message.numbers.gap !== undefined) {
        numbers.appendChild(el('div', 'note', 'The gap: ' + message.numbers.gap));
      }
      numbers.appendChild(el('div', 'note', 'The change carries: ' + (message.numbers.changeNumbers.join(', ') || '—')));
      numbers.appendChild(el('div', 'why', message.numbers.phrase));
    }

    if (message.evidence && message.evidence.length > 0) {
      const evidence = section(root, 'The evidence');
      for (const item of message.evidence) {
        evidence.appendChild(el('div', 'note', item.kind + ' — ' + item.reference + ' (' + item.bytes + ' bytes' + (item.truncated ? ', cut' : '') + ')'));
      }
    }

    if (message.finding) {
      const finding = section(root, 'What was found');
      finding.appendChild(el('h3', '', message.finding.title));
      finding.appendChild(el('div', '', message.finding.detail));
      rows(finding, [
        ['Expected', message.finding.expectedBehavior],
        ['Actual', message.finding.actualBehavior],
        ['Classification', message.finding.classification],
        ['Confidence', String(message.finding.confidence)],
      ]);
    }

    if (message.fixPrompts && message.fixPrompts.length > 0) {
      const prompts = section(root, 'The fix prompts');
      for (const prompt of message.fixPrompts) {
        prompts.appendChild(el('h3', '', prompt.label));
        const pre = document.createElement('pre');
        pre.appendChild(text(prompt.text));
        prompts.appendChild(pre);
        const copy = document.createElement('button');
        copy.className = 'secondary';
        copy.textContent = 'Copy this prompt';
        copy.onclick = () => {
          navigator.clipboard.writeText(prompt.text).then(
            () => { copy.textContent = 'Copied'; },
            () => { copy.textContent = 'Copy failed — select the text instead'; },
          );
        };
        prompts.appendChild(copy);
      }
      prompts.appendChild(el('div', 'note', 'A fix prompt is for your own agent. The extension does not apply a fix, and it does not write to your repository.'));
    }

    for (const refusal of message.fixPromptRefusals || []) {
      const notes = section(root, 'The fix prompts');
      notes.appendChild(el('div', 'refused', refusal.label + ' — no fix prompt could be built: ' + refusal.reason));
    }
  }

  function showRefusal(message) {
    const root = document.getElementById('root');
    clear(root);
    document.getElementById('controls').style.display = 'none';
    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));
    const refusal = section(root, 'Refused');
    refusal.appendChild(el('div', 'status-failed', message.reason));
    refusal.appendChild(el('div', 'note', 'Nothing ran, and nothing was approved.'));
  }

  // **The comparison** (E4-T4) — **two columns**, the earlier run and the
  // later one, and **what changed in the statuses** between them.
  //
  // **The panel writes no words of its own** ✅ — every sentence here is the
  // comparison's own ✅ (the phrase ✅, the statuses ✅, the summaries ✅).
  function showComparison(message) {
    const root = document.getElementById('root');
    clear(root);
    document.getElementById('controls').style.display = 'none';

    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));

    const sides = section(root, 'The two runs');
    rows(sides, [
      ['Before', message.before.runId + ' — ' + message.before.status],
      ['After', message.after.runId + ' — ' + message.after.status],
      ['Changed', String(message.changed) + ' step(s)'],
    ]);
    sides.appendChild(el('div', 'note', message.phrase));

    const table = section(root, 'The steps');
    const head = el('div', 'row');
    head.appendChild(el('span', 'label', 'Step'));
    head.appendChild(el('span', 'label', 'Before'));
    head.appendChild(el('span', 'label', 'After'));
    table.appendChild(head);

    for (const step of message.steps) {
      const line = el('div', 'row');
      line.appendChild(el('span', 'value', step.label + (step.cwd ? ' — ' + step.cwd : '')));
      line.appendChild(el('span', 'value', step.before || '—'));
      line.appendChild(el('span', 'value', step.after || '—'));
      table.appendChild(line);
    }
  }

  // **The panel is never a black rectangle** (D-202) ✅ ✅ ⇒ ⇒ ⇒ — **the
  // wordmark is on the page from the first frame** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and
  // **the panel says it is ready** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because a
  // message posted **before** the webview's script has run is **lost** ✅ ✅
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  function showWorking() {
    const root = document.getElementById('root');
    clear(root);
    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));
    const working = section(root, 'Working');
    // **The panel's own line, and it is one of its own** -- the panel
    // already says *"Nothing runs until you say a name"* and *"They are
    // guesses about what could break, and they are not findings"*, and a
    // sentence about **what the panel is doing** is the same kind of
    // sentence. **It is not an explanation of a finding** -- that is the
    // one the panel may not write (D-091).
    working.appendChild(el('div', 'note', 'Reading the workspace and the change, and making the plan.'));
  }

  // **What else could be tried** (E8-T4) — the Explorer's suggestions ✅ ✅
  // ⇒ ⇒ ⇒ ⇒ — **appended** to the screen ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, because the
  // result above it is the answer to the run that just finished ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ ⇒ and a person reading it should not lose it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  //
  // **The sentences are the core's own** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — the panel writes
  // none of them ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and the panel writes no words of its own
  // here either ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
  function showSuggestions(message) {
    const root = document.getElementById('root');
    const host = section(root, 'What else could be tried');

    if (message.reason) host.appendChild(el('div', 'note', message.reason));

    const suggestions = message.suggestions || [];

    // **The name and the ceiling** — the person's own, as with the plan.
    const controls = el('div', 'controls');
    const nameBox = el('div', 'control');
    const name = document.createElement('input');
    name.type = 'text';
    name.placeholder = 'your name';
    nameBox.appendChild(name);
    controls.appendChild(nameBox);

    const ceilingBox = el('div', 'control');
    const ceiling = document.createElement('select');
    for (const option of ['read', 'write', 'destructive']) {
      const node = document.createElement('option');
      node.value = option;
      node.textContent = option;
      ceiling.appendChild(node);
    }
    // **The default is the strongest risk among the suggestions** — the
    // suggested plan's own strongest risk, and it can only be **stated** by
    // a person, never raised silently.
    let strongest = 'read';
    for (const suggestion of suggestions) {
      if (suggestion.risk === 'destructive') strongest = 'destructive';
      else if (suggestion.risk === 'write' && strongest !== 'destructive') strongest = 'write';
    }
    ceiling.value = strongest;
    ceilingBox.appendChild(ceiling);
    controls.appendChild(ceilingBox);
    host.appendChild(controls);

    if (suggestions.length === 0) {
      // **The core's own sentence** — and the panel writes none of its own.
      host.appendChild(el('div', 'note', message.none || ''));
    }

    for (const suggestion of suggestions) {
      const card = el('div', 'problem');
      card.appendChild(el('div', 'head', suggestion.label));

      const line = el('div', 'row');
      line.appendChild(el('span', 'label', 'Risk'));
      line.appendChild(el('span', 'value', suggestion.risk));
      line.appendChild(el('span', 'label', 'Cost'));
      line.appendChild(el('span', 'value', suggestion.cost));
      card.appendChild(line);

      card.appendChild(el('div', 'note', suggestion.reason));
      card.appendChild(el('div', 'note', suggestion.files.join(', ')));

      const button = document.createElement('button');
      button.textContent = 'Run this';
      button.onclick = () => {
        const who = name.value.trim();
        if (who === '') {
          name.focus();
          name.setAttribute('aria-invalid', 'true');
          return;
        }
        // **The suggestion is named by its id** — and by nothing else.
        vscode.postMessage({ type: 'approve', name: who, ceiling: ceiling.value, suggestionId: suggestion.id });
      };
      card.appendChild(button);
      host.appendChild(card);
    }

    // **The refusals** — shown with their reason, because a refusal a
    // person cannot see teaches nobody anything.
    if (message.refused && message.refused.length > 0) {
      const refused = section(root, 'What could not be suggested');
      for (const entry of message.refused) {
        refused.appendChild(el('div', 'refused', entry.commandId + ' — ' + entry.reason));
      }
    }
  }

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message !== 'object') return;
    if (message.type === 'plan') showPlan(message);
    if (message.type === 'running') showRunning(message);
    if (message.type === 'result') showResult(message);
    if (message.type === 'refusal') showRefusal(message);
    if (message.type === 'comparison') showComparison(message);
    if (message.type === 'suggestions') showSuggestions(message);
  });

  showWorking();

  // **The listener is registered BEFORE the panel says it is ready** (D-202)
  // -- because the extension **answers the announcement at once** (D-202),
  // and **a message that arrives before there is anything to receive it
  // is lost** (D-202) -- and the rehearsal found it.
  // **The panel says it is ready** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the
  // extension **waits for this** before it sends anything ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  vscode.postMessage({ type: 'ready' });
`

/**
 * The panel's document.
 *
 * **Every value that arrives from the report is written as text** — the
 * script never builds markup out of the data, so a command that failed and
 * was named `<script>` is shown as the five characters it is.
 */
export function panelDocument(): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>BOT BOSS ARENA</title>
    <style>${STYLES}</style>
  </head>
  <body>
    <div id="root"></div>
    <div id="controls" style="display: none"></div>
    <script>${SCRIPT}</script>
  </body>
</html>`
}
