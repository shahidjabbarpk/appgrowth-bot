import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRuns, ledgerErrors, queueHoursNeeded, autoMergeAllowed, isoWeekLabel, weeklyReport } from '../src/lib/maintenance.js';

const run = (name, conclusion, mins = 2, id = 1) => ({ name, conclusion, html_url: `u/${id}`, run_started_at: '2026-12-08T00:00:00Z', updated_at: new Date(Date.parse('2026-12-08T00:00:00Z') + mins * 60e3).toISOString() });

test('maintenance: only a failing LATEST run is a problem; older failures are warnings', () => {
  const w = summarizeRuns([run('a', 'success', 2, 3), run('a', 'failure', 2, 2), run('b', 'failure', 30, 5), run('b', 'success')]);
  const a = w.find((x) => x.name === 'a'), b = w.find((x) => x.name === 'b');
  assert.equal(a.latestFailed, false); assert.equal(a.failed, 1);
  assert.equal(b.latestFailed, true); assert.equal(b.slow, 1); assert.equal(b.lastFail, 'u/5');
  const r = weeklyReport({ week: '2026-50', checks: [{ status: 'ok', name: 'x' }], workflows: w, ledger: [], disabled: [], queue: [] });
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /Workflow b: aakhri run fail/);
  assert.match(r.md, /a: 1\/2 runs fail huay thay/);
});

test('maintenance: all OK -> 3-line Roman Urdu Telegram text, no secrets', () => {
  const r = weeklyReport({ week: '2026-50', checks: [{ status: 'ok', name: 'CI' }], workflows: summarizeRuns([run('ci', 'success')]), ledger: [], disabled: [], queue: [] });
  assert.equal(r.problems.length, 0);
  const lines = r.okText.split('\n');
  assert.match(lines[0], /Weekly check \(2026-50\): sab theek hai/);
  assert.equal(lines.length, 4);
});

test('maintenance: failed checks, disabled workflows, queue and ledger become problems', () => {
  const r = weeklyReport({ week: 'w', checks: [{ status: 'fail', name: 'Health: Threads', detail: 'token expired' }], workflows: [],
    ledger: [{ date: 'd', task: 'publish', status: 'failed', error: 'e' }], disabled: ['jobs-post (disabled_inactivity)'], queue: [{ app: 'pakjob', note: '0 posts' }] });
  assert.equal(r.problems.length, 4);
});

test('maintenance: ledgerErrors keeps failed + partial only', () => {
  const e = ledgerErrors({ '2026-12-07': { publish: { runs: [{ status: 'ok' }, { status: 'partial', error: 'fb 500' }] }, digest: { runs: [{ status: 'failed', error: 'x' }] } } });
  assert.deepEqual(e.map((x) => `${x.task}:${x.status}`).sort(), ['digest:failed', 'publish:partial']);
});

test('maintenance: queue must last until next Monday (Riyadh) + 1 day', () => {
  // Friday 05:00 Riyadh -> Monday 00:00 is 67h away, +24
  assert.equal(queueHoursNeeded(new Date('2026-12-11T02:00:00Z')), 67 + 24);
  // Sunday 23:00 Riyadh -> 1h + 24
  assert.equal(queueHoursNeeded(new Date('2026-12-13T20:00:00Z')), 25);
});

test('maintenance: auto-merge only when enabled and only src/test/config, never settings or deleted tests', () => {
  const f = (path, status = 'modified') => ({ path, status });
  assert.equal(autoMergeAllowed([f('src/a.js')], { enabled: false }).ok, false);
  assert.equal(autoMergeAllowed([f('src/a.js'), f('test/a.test.js')], { enabled: true }).ok, true);
  assert.equal(autoMergeAllowed([f('.github/workflows/x.yml')], { enabled: true }).ok, false);
  assert.equal(autoMergeAllowed([f('package.json')], { enabled: true }).ok, false);
  assert.equal(autoMergeAllowed([f('test/a.test.js', 'removed')], { enabled: true }).ok, false);
  assert.equal(autoMergeAllowed([f('config/settings.yaml')], { enabled: true }).ok, false);
  assert.equal(autoMergeAllowed([], { enabled: true }).ok, false);
});

test('maintenance: ISO week label', () => {
  assert.equal(isoWeekLabel(new Date('2026-12-11T02:00:00Z')), '2026-50');
  assert.equal(isoWeekLabel(new Date('2027-01-01T02:00:00Z')), '2026-53');
});

test('maintenance: runs grouped by workflow id (old runs may carry the file path as name)', () => {
  const w = summarizeRuns([{ ...run('daily-tasks', 'success'), workflow_id: 7 }, { ...run('.github/workflows/daily-tasks.yml', 'failure'), workflow_id: 7 }]);
  assert.equal(w.length, 1);
  assert.equal(w[0].name, 'daily-tasks');
  assert.equal(w[0].latestFailed, false);
});
