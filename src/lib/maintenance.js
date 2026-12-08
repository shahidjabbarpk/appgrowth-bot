// Pure helpers for the weekly maintenance check (Part C). No network, no files — easy to test.

// GitHub workflow runs of the last 7 days (API order: newest first) -> stats per workflow.
// latestFailed = the newest run failed, i.e. the problem is still open.
export function summarizeRuns(runs, { slowMinutes = 20 } = {}) {
  const by = {};
  for (const r of runs) {
    const w = (by[r.workflow_id ?? r.name] ||= { name: r.name, total: 0, failed: 0, cancelled: 0, slow: 0, lastFail: '', latestFailed: r.conclusion === 'failure' || r.conclusion === 'timed_out' });
    w.total++;
    if (r.conclusion === 'failure' || r.conclusion === 'timed_out') { w.failed++; w.lastFail ||= r.html_url; }
    if (r.conclusion === 'cancelled') w.cancelled++;
    const mins = (Date.parse(r.updated_at) - Date.parse(r.run_started_at || r.created_at)) / 60e3;
    if (mins > slowMinutes) w.slow++;
  }
  return Object.values(by).sort((a, b) => b.failed - a.failed || a.name.localeCompare(b.name));
}

// Ledger days { 'YYYY-MM-DD': { task: { runs: [...] } } } -> failed/partial runs.
export function ledgerErrors(days) {
  const out = [];
  for (const [date, tasks] of Object.entries(days)) {
    for (const [task, entry] of Object.entries(tasks)) {
      for (const r of entry.runs || []) if (r.status === 'failed' || r.status === 'partial') out.push({ date, task, status: r.status, error: (r.error || '').slice(0, 160) });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// Hours from now until the posts of the next generator batch start (next Monday 00:00 Riyadh) + 1 day margin.
export function queueHoursNeeded(now = new Date()) {
  const riyadh = new Date(now.getTime() + 3 * 3600e3);
  const daysToMon = ((8 - riyadh.getUTCDay()) % 7) || 7;
  const mon = Date.UTC(riyadh.getUTCFullYear(), riyadh.getUTCMonth(), riyadh.getUTCDate() + daysToMon) - 3 * 3600e3;
  return Math.ceil((mon - now.getTime()) / 3600e3) + 24;
}

// Which paths may an automatic fix PR touch and still be auto-merged?
export const AUTO_MERGE_PATHS = [/^src\//, /^test\//, /^config\//];
export function autoMergeAllowed(files, { enabled }) {
  if (!enabled) return { ok: false, why: 'auto_merge_fixes: false (settings.yaml)' };
  if (!files.length) return { ok: false, why: 'PR mein koi change nahi' };
  const bad = files.filter((f) => !AUTO_MERGE_PATHS.some((re) => re.test(f.path)));
  if (bad.length) return { ok: false, why: `in files ki ijazat nahi: ${bad.map((f) => f.path).join(', ')}` };
  const del = files.filter((f) => f.status === 'removed' && f.path.startsWith('test/'));
  if (del.length) return { ok: false, why: 'test file delete ki gayi' };
  if (files.some((f) => f.path === 'config/settings.yaml')) return { ok: false, why: 'settings.yaml (caps/rules) badli — insaan check kare' };
  return { ok: true, why: '' };
}

export function isoWeekLabel(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const w = Math.ceil(((d - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-${String(w).padStart(2, '0')}`;
}

// Final verdict + texts.
export function weeklyReport({ week, checks, workflows, ledger, disabled, queue, warnings = [] }) {
  const problems = [];
  for (const c of checks) if (c.status === 'fail') problems.push(`${c.name}: ${c.detail || 'fail'}`);
  for (const w of workflows) {
    if (w.latestFailed) problems.push(`Workflow ${w.name}: aakhri run fail (${w.failed}/${w.total} is hafte) ${w.lastFail}`);
    else if (w.failed) warnings = [...warnings, `${w.name}: ${w.failed}/${w.total} runs fail huay thay, aakhri run theek`];
  }
  for (const d of disabled) problems.push(`Workflow band hai: ${d}`);
  for (const q of queue) problems.push(`Queue kam: ${q.app} – ${q.note}`);
  const ledgerFails = ledger.filter((l) => l.status === 'failed');
  if (ledgerFails.length) problems.push(`Ledger: ${ledgerFails.length} failed runs (${[...new Set(ledgerFails.map((l) => l.task))].join(', ')})`);

  const md = [
    `# Weekly bug report ${week}`, '',
    problems.length ? '## Masail' : '## Sab theek hai',
    ...problems.map((p) => `- ${p}`), '',
    '## Checks', '| status | check | detail |', '|---|---|---|',
    ...checks.map((c) => `| ${c.status} | ${c.name} | ${(c.detail || '').replace(/\|/g, '/')} |`), '',
    '## Workflows (7 din)', '| workflow | runs | fail | cancel | slow |', '|---|---|---|---|---|',
    ...workflows.map((w) => `| ${w.name} | ${w.total} | ${w.failed} | ${w.cancelled} | ${w.slow} |`), '',
    '## Ledger errors (7 din)',
    ...(ledger.length ? ledger.map((l) => `- ${l.date} ${l.task} ${l.status}: ${l.error}`) : ['- koi nahi']), '',
    ...(warnings.length ? ['## Warnings', ...warnings.map((w) => `- ${w}`), ''] : []),
  ].join('\n');

  const failedRuns = workflows.reduce((a, w) => a + w.failed, 0);
  const totalRuns = workflows.reduce((a, w) => a + w.total, 0);
  const okText = [
    `✅ Weekly check (${week}): sab theek hai`,
    `• ${checks.filter((c) => c.status === 'ok').length} checks pass, CI + tests green`,
    `• ${totalRuns} workflow runs (7 din)${failedRuns ? `, ${failedRuns} purane fail ab theek` : ', 0 fail'}`,
    `• Queue full, tokens/APIs chal rahe hain${warnings.length ? ` (${warnings.length} warning)` : ''}`,
  ].join('\n');
  return { problems, md, okText };
}
