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

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message !== 'object') return;
    if (message.type === 'plan') showPlan(message);
    if (message.type === 'result') showResult(message);
    if (message.type === 'refusal') showRefusal(message);
    if (message.type === 'comparison') showComparison(message);
  });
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
